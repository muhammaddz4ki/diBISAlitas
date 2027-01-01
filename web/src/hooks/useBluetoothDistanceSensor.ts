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

export type ToFConnectionMode = "wifi" | "ble" | null;

const ESP_HOST_STORAGE_KEY = "bijalan_esp8266_host_v1";
const DEFAULT_ESP8266_HOST = "192.168.4.1";

function normalizeEspHost(input: string): string {
  const cleaned = input
    .trim()
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    ?.trim();
  return cleaned || DEFAULT_ESP8266_HOST;
}

export function useBluetoothDistanceSensor() {
  const [distanceCm, setDistanceCm] = useState<number | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [connectionMode, setConnectionMode] = useState<ToFConnectionMode>(null);
  const [espHost, setEspHostState] = useState<string>(() => {
    if (typeof window === "undefined") return DEFAULT_ESP8266_HOST;
    try {
      const saved = window.localStorage.getItem(ESP_HOST_STORAGE_KEY);
      return saved ? normalizeEspHost(saved) : DEFAULT_ESP8266_HOST;
    } catch {
      return DEFAULT_ESP8266_HOST;
    }
  });

  const connectionModeRef = useRef<ToFConnectionMode>(null);
  const wifiHostRef = useRef<string>(espHost);
  const wifiIntervalRef = useRef<number | null>(null);
  const wifiAbortRef = useRef<AbortController | null>(null);
  const wifiPollingInFlightRef = useRef<boolean>(false);
  const wifiSmoothedRef = useRef<number | null>(null);
  const wifiFailCountRef = useRef<number>(0);

  const setEspHost = useCallback((nextHost: string) => {
    const normalized = normalizeEspHost(nextHost);
    wifiHostRef.current = normalized;
    setEspHostState(normalized);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(ESP_HOST_STORAGE_KEY, normalized);
      } catch {
        // Ignore storage quota errors
      }
    }
    return normalized;
  }, []);

  const stopWifiPolling = useCallback(() => {
    if (wifiIntervalRef.current !== null) {
      window.clearInterval(wifiIntervalRef.current);
      wifiIntervalRef.current = null;
    }
    if (wifiAbortRef.current) {
      wifiAbortRef.current.abort();
      wifiAbortRef.current = null;
    }
    wifiPollingInFlightRef.current = false;
    wifiSmoothedRef.current = null;
    wifiFailCountRef.current = 0;
  }, []);

  useEffect(() => {
    return () => {
      stopWifiPolling();
    };
  }, [stopWifiPolling]);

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
      if (connectionModeRef.current === "wifi") {
        // ESP8266 hanya berfungsi sebagai sensor jarak ToF tanpa motor getar
        return;
      }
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
  const connectBle = useCallback(async () => {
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

  const connect = useCallback(async () => {
    stopWifiPolling();
    connectionModeRef.current = "ble";
    setConnectionMode("ble");
    await connectBle();
  }, [connectBle, stopWifiPolling]);

  const disconnectSensor = useCallback(() => {
    stopWifiPolling();
    disconnect();
    connectionModeRef.current = null;
    setConnectionMode(null);
  }, [disconnect, stopWifiPolling]);

  const connectWifi = useCallback(
    async (hostOverride?: string) => {
      const targetHost = setEspHost(hostOverride ?? wifiHostRef.current);
      stopWifiPolling();
      disconnect();
      connectionModeRef.current = null;
      setConnectionMode(null);

      if (
        typeof window !== "undefined" &&
        window.location.protocol === "https:" &&
        window.location.hostname !== "localhost" &&
        window.location.hostname !== "127.0.0.1"
      ) {
        setErrorMessage(
          "Browser HTTPS memblokir koneksi lokal ESP8266. Buka web lewat http://localhost:3000 (atau gunakan adb reverse)."
        );
        return;
      }

      setIsConnecting(true);
      setErrorMessage(null);
      wifiSmoothedRef.current = null;
      wifiFailCountRef.current = 0;

      const fetchStatusFromHost = async (host: string, timeoutMs: number) => {
        const controller = new AbortController();
        wifiAbortRef.current = controller;
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(`http://${host}/status`, {
            method: "GET",
            mode: "cors",
            cache: "no-store",
            signal: controller.signal,
          });
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const data = (await res.json()) as {
            ok?: boolean;
            distanceCm?: number;
          };
          return data;
        } finally {
          window.clearTimeout(timer);
          if (wifiAbortRef.current === controller) {
            wifiAbortRef.current = null;
          }
        }
      };

      const discoverEspHost = async (): Promise<string | null> => {
        // 1. Coba mDNS jika didukung OS/browser
        try {
          await fetchStatusFromHost("bijalan-tof.local", 1100);
          return "bijalan-tof.local";
        } catch {
          // Lanjut ke auto-discovery lewat backend lokal
        }

        // 2. Coba endpoint discovery Next.js (UDP beacon / scan subnet hotspot)
        try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 4500);
          const res = await fetch("/api/tof/discover", {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          });
          window.clearTimeout(timer);
          if (res.ok) {
            const payload = (await res.json()) as { ok?: boolean; ip?: string | null };
            if (payload?.ok && payload?.ip) {
              return payload.ip;
            }
          }
        } catch {
          // Abaikan jika backend discovery tidak tersedia
        }

        return null;
      };

      const applyDistanceSample = (rawCm: unknown) => {
        if (typeof rawCm !== "number" || !Number.isFinite(rawCm)) return;
        if (rawCm >= 999 || rawCm <= 0) {
          wifiSmoothedRef.current = null;
          setDistanceCm(null);
          return;
        }
        const prev = wifiSmoothedRef.current;
        const smoothed = prev === null ? rawCm : 0.6 * rawCm + 0.4 * prev;
        wifiSmoothedRef.current = smoothed;
        setDistanceCm(Math.round(smoothed));
      };

      let resolvedHost = targetHost;
      try {
        let initial: { ok?: boolean; distanceCm?: number };
        try {
          initial = await fetchStatusFromHost(resolvedHost, 1600);
        } catch (firstErr) {
          if (hostOverride && hostOverride.trim().length > 0) {
            throw firstErr;
          }
          const discovered = await discoverEspHost();
          if (!discovered) {
            throw firstErr;
          }
          resolvedHost = setEspHost(discovered);
          initial = await fetchStatusFromHost(resolvedHost, 2000);
        }

        connectionModeRef.current = "wifi";
        setConnectionMode("wifi");
        setIsConnected(true);
        setIsConnecting(false);
        setErrorMessage(null);
        applyDistanceSample(initial.distanceCm);

        wifiIntervalRef.current = window.setInterval(() => {
          if (
            connectionModeRef.current !== "wifi" ||
            wifiPollingInFlightRef.current
          ) {
            return;
          }
          wifiPollingInFlightRef.current = true;
          fetchStatusFromHost(resolvedHost, 1400)
            .then((sample) => {
              wifiFailCountRef.current = 0;
              applyDistanceSample(sample.distanceCm);
            })
            .catch(() => {
              wifiFailCountRef.current += 1;
              if (wifiFailCountRef.current >= 10) {
                stopWifiPolling();
                connectionModeRef.current = null;
                setConnectionMode(null);
                setIsConnected(false);
                setDistanceCm(null);
                setErrorMessage(
                  `Sinyal Wi-Fi ESP8266 (${resolvedHost}) terputus.`
                );
              }
            })
            .finally(() => {
              wifiPollingInFlightRef.current = false;
            });
        }, 120);
      } catch {
        stopWifiPolling();
        connectionModeRef.current = null;
        setConnectionMode(null);
        setIsConnected(false);
        setIsConnecting(false);
        setErrorMessage(
          `ESP8266 belum ditemukan (${resolvedHost}). Pastikan ESP8266 & perangkat ini tersambung ke Wi-Fi/Hotspot yang sama.`
        );
      }
    },
    [disconnect, setEspHost, stopWifiPolling]
  );

  return {
    distanceCm,
    isConnected,
    isConnecting,
    errorMessage,
    connectionMode: isConnected ? connectionMode : null,
    espHost,
    setEspHost,
    connect,
    connectWifi,
    disconnect: disconnectSensor,
    sendHapticLevel,
  };
}
