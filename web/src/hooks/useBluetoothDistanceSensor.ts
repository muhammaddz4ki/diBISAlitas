import { useState, useCallback, useRef, useEffect } from "react";

// UUID GATT Service & Characteristic (harus persis sama dengan yang dipancarkan oleh ESP32)
const BIJALAN_SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
const DISTANCE_CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8";
const HAPTIC_CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a9";

const HAPTIC_HEARTBEAT_MS = 900;

export type BleHapticLevel = 0 | 1 | 2;

interface BleCharacteristicLike {
  value?: DataView | null;
  startNotifications: () => Promise<unknown>;
  addEventListener: (
    type: string,
    listener: (event: { target: { value: DataView } }) => void
  ) => void;
  writeValue: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
}

interface BleServiceLike {
  getCharacteristic: (uuid: string) => Promise<BleCharacteristicLike>;
}

interface BleGattServerLike {
  connected: boolean;
  connect: () => Promise<BleGattServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<BleServiceLike>;
}

interface BleDeviceLike {
  gatt?: BleGattServerLike;
  addEventListener: (type: string, listener: () => void) => void;
}

interface NavigatorWithBluetooth {
  bluetooth: {
    requestDevice: (options: {
      filters: Array<{ namePrefix: string }>;
      optionalServices: string[];
    }) => Promise<BleDeviceLike>;
  };
}

export function useBluetoothDistanceSensor() {
  const [distanceCm, setDistanceCm] = useState<number | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const deviceRef = useRef<BleDeviceLike | null>(null);
  const hapticCharRef = useRef<BleCharacteristicLike | null>(null);
  const smoothedDistanceRef = useRef<number | null>(null);
  const isWritingRef = useRef(false);
  const pendingLevelRef = useRef<BleHapticLevel | null>(null);
  const lastSentHapticRef = useRef<{ level: BleHapticLevel; at: number }>({ level: 0, at: 0 });

  const flushHapticQueue = useCallback(async () => {
    if (isWritingRef.current || pendingLevelRef.current === null) return;
    const hapticChar = hapticCharRef.current;
    if (!hapticChar) {
      pendingLevelRef.current = null;
      return;
    }

    isWritingRef.current = true;
    try {
      while (pendingLevelRef.current !== null && hapticCharRef.current) {
        const nextLevel = pendingLevelRef.current;
        pendingLevelRef.current = null;
        const payload = new TextEncoder().encode(String(nextLevel));

        if (typeof hapticCharRef.current.writeValueWithoutResponse === "function") {
          await hapticCharRef.current.writeValueWithoutResponse(payload);
        } else {
          await hapticCharRef.current.writeValue(payload);
        }

        lastSentHapticRef.current = { level: nextLevel, at: Date.now() };
      }
    } catch {
      // Abaikan kegagalan sesaat saat perangkat baru terputus atau sibuk
    } finally {
      isWritingRef.current = false;
    }
  }, []);

  /**
   * Mengirim level getaran (0 = mati, 1 = waspada, 2 = bahaya) ke motor vibrator ESP32 via BLE
   */
  const sendHapticLevel = useCallback(
    (level: BleHapticLevel) => {
      if (!hapticCharRef.current) return;
      const now = Date.now();
      const sameLevel = lastSentHapticRef.current.level === level;
      const needsHeartbeat = level > 0 && now - lastSentHapticRef.current.at >= HAPTIC_HEARTBEAT_MS;

      if (sameLevel && !needsHeartbeat) return;

      pendingLevelRef.current = level;
      void flushHapticQueue();
    },
    [flushHapticQueue]
  );

  /**
   * Menyambungkan ke modul fisik sensor jarak & getar via Web Bluetooth API (Google Chrome / Edge di Android)
   */
  const connect = useCallback(async () => {
    setErrorMessage(null);

    if (typeof window === "undefined" || !("bluetooth" in navigator)) {
      setErrorMessage(
        "Peramban Anda belum mendukung Web Bluetooth API. Gunakan peramban Google Chrome di perangkat Android."
      );
      return;
    }

    try {
      setIsConnecting(true);

      const bluetooth = (navigator as unknown as NavigatorWithBluetooth).bluetooth;
      const device = await bluetooth.requestDevice({
        filters: [{ namePrefix: "BiJALAN" }],
        optionalServices: [BIJALAN_SERVICE_UUID],
      });

      deviceRef.current = device;

      device.addEventListener("gattserverdisconnected", () => {
        setIsConnected(false);
        setDistanceCm(null);
        smoothedDistanceRef.current = null;
        hapticCharRef.current = null;
        pendingLevelRef.current = null;
        lastSentHapticRef.current = { level: 0, at: 0 };
      });

      const server = await device.gatt?.connect();
      const service = await server?.getPrimaryService(BIJALAN_SERVICE_UUID);
      const characteristic = await service?.getCharacteristic(DISTANCE_CHAR_UUID);

      // Characteristic haptic opsional agar tetap kompatibel dengan firmware lama tanpa motor
      try {
        hapticCharRef.current = (await service?.getCharacteristic(HAPTIC_CHAR_UUID)) ?? null;
      } catch {
        hapticCharRef.current = null;
      }

      await characteristic?.startNotifications();
      characteristic?.addEventListener(
        "characteristicvaluechanged",
        (event) => {
          const rawString = new TextDecoder().decode(event.target.value);
          const parsedValue = parseInt(rawString, 10);

          if (!isNaN(parsedValue)) {
            if (parsedValue >= 999) {
              setDistanceCm(null);
              smoothedDistanceRef.current = null;
              return;
            }

            if (smoothedDistanceRef.current === null) {
              smoothedDistanceRef.current = parsedValue;
            } else {
              smoothedDistanceRef.current = Math.round(
                0.6 * parsedValue + 0.4 * smoothedDistanceRef.current
              );
            }

            setDistanceCm(smoothedDistanceRef.current);
          }
        }
      );

      setIsConnected(true);
    } catch (err: unknown) {
      const errorObj = err instanceof Error ? err : null;
      if (errorObj?.name !== "NotFoundError") {
        setErrorMessage(
          errorObj?.message || "Gagal menghubungkan ke modul sensor jarak fisik."
        );
      }
    } finally {
      setIsConnecting(false);
    }
  }, []);

  /**
   * Memutuskan sambungan Bluetooth secara aman
   */
  const disconnect = useCallback(() => {
    hapticCharRef.current = null;
    pendingLevelRef.current = null;
    lastSentHapticRef.current = { level: 0, at: 0 };
    if (deviceRef.current && deviceRef.current.gatt?.connected) {
      deviceRef.current.gatt.disconnect();
    }
    setIsConnected(false);
    setDistanceCm(null);
    smoothedDistanceRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      hapticCharRef.current = null;
      if (deviceRef.current && deviceRef.current.gatt?.connected) {
        deviceRef.current.gatt.disconnect();
      }
    };
  }, []);

  return {
    distanceCm,
    isConnected,
    isConnecting,
    errorMessage,
    connect,
    disconnect,
    sendHapticLevel,
  };
}
