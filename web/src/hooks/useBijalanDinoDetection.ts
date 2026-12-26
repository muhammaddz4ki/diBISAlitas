import { useState, useRef, useEffect, useCallback } from "react";
import * as ort from "onnxruntime-web";
import { DINO_INPUT_SIZE, extractDinoNchwTensor } from "../utils/bijalanDinoProcessing";
import {
  analyzeFullDinoFrame,
  MAX_CALIBRATION_SCALE,
  MIN_CALIBRATION_SCALE,
  renderDinoHeatmap,
  type DinoLanguage,
  type DinoNavigationResult,
  type DinoRecognizedPersonInput,
} from "../utils/bijalanDinoInference";

export type DinoBackend = "webgpu" | "wasm" | null;

const DINO_UNIFIED_MODEL_PATH = "/models/DinoVision/dinov2_unified_fp32.onnx";
const MIN_IDLE_COOLDOWN_MS = 240;
const CALIBRATION_STORAGE_KEY = "bijalan_dino_cal_scale";
const TOF_AUTO_CAL_MIN_CM = 25;
const TOF_AUTO_CAL_MAX_CM = 180;
const TOF_AUTO_CAL_MIN_SCALE = 0.25;
const TOF_AUTO_CAL_MAX_SCALE = 2.2;
const TOF_AUTO_CAL_INTERVAL_MS = 1400;

export interface DinoTofReading {
  isConnected: boolean;
  distanceCm: number | null;
}

interface TofCalibrationSample {
  tofCm: number;
  unscaledCm: number;
  at: number;
}

async function createVerifiedSession(
  modelPath: string
): Promise<{ session: ort.InferenceSession; backend: "webgpu" | "wasm" }> {
  const buildDummyFeed = () => ({
    pixel_values: new ort.Tensor("float32", new Float32Array(3 * DINO_INPUT_SIZE * DINO_INPUT_SIZE), [
      1,
      3,
      DINO_INPUT_SIZE,
      DINO_INPUT_SIZE,
    ]),
  });

  if (typeof navigator !== "undefined" && "gpu" in navigator) {
    const feeds = buildDummyFeed();
    try {
      const s = await ort.InferenceSession.create(modelPath, {
        executionProviders: ["webgpu"],
        logSeverityLevel: 3,
      });
      const warmOut = await s.run(feeds);
      for (const k of Object.keys(warmOut)) warmOut[k]?.dispose?.();
      feeds.pixel_values.dispose();
      return { session: s, backend: "webgpu" };
    } catch (err) {
      feeds.pixel_values.dispose();
      console.warn(`WebGPU warmup gagal untuk ${modelPath}, fallback ke WASM:`, err);
    }
  }

  const feeds = buildDummyFeed();
  const s = await ort.InferenceSession.create(modelPath, {
    executionProviders: ["wasm"],
    logSeverityLevel: 3,
  });
  const warmOut = await s.run(feeds);
  for (const k of Object.keys(warmOut)) warmOut[k]?.dispose?.();
  feeds.pixel_values.dispose();
  return { session: s, backend: "wasm" };
}

export function useBijalanDinoDetection(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  enabled: boolean,
  language: DinoLanguage = "id",
  resolveRecognizedPerson?: () => DinoRecognizedPersonInput | null,
  tofReading?: DinoTofReading
) {
  const [dinoResult, setDinoResult] = useState<DinoNavigationResult | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [backend, setBackend] = useState<DinoBackend>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inferenceMs, setInferenceMs] = useState<number>(0);
  const [fps, setFps] = useState<number>(0);
  const [calibrationScale, setCalibrationScale] = useState<number>(() => {
    if (typeof window === "undefined") return 1.0;
    try {
      const raw = window.localStorage.getItem(CALIBRATION_STORAGE_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          return Math.max(MIN_CALIBRATION_SCALE, Math.min(MAX_CALIBRATION_SCALE, parsed));
        }
      }
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
    return 1.0;
  });

  const [isCalibrated, setIsCalibrated] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(CALIBRATION_STORAGE_KEY) !== null;
    } catch {
      return false;
    }
  });
  const [isAutoCalibratedByToF, setIsAutoCalibratedByToF] = useState<boolean>(false);

  const sessionRef = useRef<ort.InferenceSession | null>(null);
  const isInferringRef = useRef(false);
  const lastFinishedMsRef = useRef(0);
  const lastElapsedMsRef = useRef(0);
  const smoothZonesRef = useRef<{ leftCm: number; centerCm: number; rightCm: number; floorCm: number } | null>(null);
  const calibrationScaleRef = useRef<number>(calibrationScale);
  const languageRef = useRef<DinoLanguage>(language);
  const resolveRecognizedPersonRef = useRef(resolveRecognizedPerson);
  const tofReadingRef = useRef<DinoTofReading | undefined>(tofReading);
  const tofStableSamplesRef = useRef<TofCalibrationSample[]>([]);
  const hasAutoCalibratedRef = useRef(false);
  const lastAutoCalMsRef = useRef(0);

  useEffect(() => {
    calibrationScaleRef.current = calibrationScale;
  }, [calibrationScale]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    resolveRecognizedPersonRef.current = resolveRecognizedPerson;
  }, [resolveRecognizedPerson]);

  useEffect(() => {
    tofReadingRef.current = tofReading;
    if (!tofReading?.isConnected) {
      tofStableSamplesRef.current = [];
      hasAutoCalibratedRef.current = false;
    }
  }, [tofReading]);

  const calibrateAtDistance = useCallback((targetCm: number = 30) => {
    const currentCenter = smoothZonesRef.current?.centerCm;
    if (!currentCenter || currentCenter <= 0) return false;
    const unscaledCenter = currentCenter / calibrationScaleRef.current;
    const nextScale = Math.max(
      MIN_CALIBRATION_SCALE,
      Math.min(MAX_CALIBRATION_SCALE, Number((targetCm / unscaledCenter).toFixed(3)))
    );
    calibrationScaleRef.current = nextScale;
    setCalibrationScale(nextScale);
    setIsCalibrated(true);
    smoothZonesRef.current = null;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(CALIBRATION_STORAGE_KEY, String(nextScale));
      } catch {
        // Abaikan jika localStorage penuh/dibatasi
      }
    }
    return true;
  }, []);

  const resetCalibration = useCallback(() => {
    calibrationScaleRef.current = 1.0;
    setCalibrationScale(1.0);
    setIsCalibrated(false);
    smoothZonesRef.current = null;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(CALIBRATION_STORAGE_KEY);
      } catch {
        // Abaikan jika localStorage tidak tersedia
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let isMounted = true;
    let localSession: ort.InferenceSession | null = null;

    const initModel = async () => {
      try {
        setIsModelLoading(true);
        setLoadError(null);
        ort.env.logLevel = "error";
        ort.env.wasm.wasmPaths = "/wasm/";
        if (typeof navigator !== "undefined") {
          const canThread = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated;
          ort.env.wasm.numThreads = canThread
            ? Math.min(4, Math.max(1, navigator.hardwareConcurrency || 2))
            : 1;
        }

        const init = await createVerifiedSession(DINO_UNIFIED_MODEL_PATH);
        localSession = init.session;

        if (isMounted) {
          sessionRef.current = localSession;
          setBackend(init.backend);
          setIsModelLoading(false);
        } else {
          await localSession.release();
        }
      } catch (err: unknown) {
        console.error("Failed to load Unified DINOv2 model:", err);
        if (isMounted) {
          const message = err instanceof Error ? err.message : "Gagal memuat model DINOv2.";
          setLoadError(message);
          setIsModelLoading(false);
        }
      }
    };

    initModel();

    return () => {
      isMounted = false;
      isInferringRef.current = false;
      smoothZonesRef.current = null;
      if (localSession) localSession.release().catch(() => {});
      sessionRef.current = null;
      setBackend(null);
    };
  }, [enabled]);

  const detectDinoFrame = useCallback(
    async (workCanvas: HTMLCanvasElement, heatmapCanvas?: HTMLCanvasElement | null) => {
      if (typeof document !== "undefined" && document.hidden) return;
      const video = videoRef.current;
      if (
        !enabled ||
        !sessionRef.current ||
        !video ||
        video.readyState < 2 ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        return;
      }
      if (isInferringRef.current) return;

      // Beri jeda istirahat adaptif SETELAH frame sebelumnya selesai agar UI & kamera HP tetap mulus (tidak nge-lag)
      const now = performance.now();
      const adaptiveCooldown = Math.max(MIN_IDLE_COOLDOWN_MS, lastElapsedMsRef.current * 0.95);
      if (now - lastFinishedMsRef.current < adaptiveCooldown) return;

      isInferringRef.current = true;

      try {
        const session = sessionRef.current;
        if (!session) return;
        const ctx = workCanvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;

        const size = DINO_INPUT_SIZE;
        if (workCanvas.width !== size || workCanvas.height !== size) {
          workCanvas.width = size;
          workCanvas.height = size;
        }

        // Skalakan full-frame ke 196x196 agar seluruh sudut kiri/kanan & lantai bawah terbaca tanpa crop atau bar hitam
        ctx.drawImage(video, 0, 0, size, size);

        const { tensor, avgBrightness, lumaData } = extractDinoNchwTensor(workCanvas, size);
        const t0 = performance.now();

        const inName = session.inputNames[0] || "pixel_values";
        const res = await session.run({ [inName]: tensor });
        const segTensor = res["seg_logits"] ?? res[session.outputNames[0]];
        const clsTensor = res["cls_logits"] ?? res[session.outputNames[1]];
        const depthTensor = res["predicted_depth"] ?? res[session.outputNames[2]];

        const [segRaw, clsRaw, depthRaw] = await Promise.all([
          segTensor ? segTensor.getData() : Promise.resolve(null),
          clsTensor ? clsTensor.getData() : Promise.resolve(null),
          depthTensor.getData(),
        ]);

        const segLogits = segRaw instanceof Float32Array ? segRaw : null;
        const clsLogits = clsRaw instanceof Float32Array ? clsRaw : null;
        const depthData = depthRaw as Float32Array;

        const elapsed = performance.now() - t0;
        lastElapsedMsRef.current = elapsed;

        const calScale = calibrationScaleRef.current;
        const recognizedPerson = resolveRecognizedPersonRef.current?.() ?? null;
        const analysis = analyzeFullDinoFrame(
          depthData,
          segLogits,
          clsLogits,
          size,
          avgBrightness,
          calScale,
          smoothZonesRef.current,
          lumaData,
          languageRef.current,
          recognizedPerson
        );
        smoothZonesRef.current = analysis.zones;

        // Kalibrasi skala DINOv2 otomatis menggunakan pembacaan ToF yang stabil (25-180 cm)
        const tof = tofReadingRef.current;
        const tofCm = tof?.distanceCm ?? null;
        if (
          !tof?.isConnected ||
          tofCm === null ||
          !Number.isFinite(tofCm) ||
          tofCm < TOF_AUTO_CAL_MIN_CM ||
          tofCm > TOF_AUTO_CAL_MAX_CM ||
          analysis.isTooDark ||
          analysis.floorAlert !== "aman"
        ) {
          tofStableSamplesRef.current = [];
        } else {
          const unscaledCenter = analysis.zones.centerCm / calScale;
          if (unscaledCenter > 0 && Number.isFinite(unscaledCenter)) {
            const nowMs = Date.now();
            const recent = tofStableSamplesRef.current.filter((s) => nowMs - s.at <= 4000);
            recent.push({ tofCm, unscaledCm: unscaledCenter, at: nowMs });
            if (recent.length > 5) recent.shift();
            tofStableSamplesRef.current = recent;

            if (recent.length >= 4 && nowMs - lastAutoCalMsRef.current >= TOF_AUTO_CAL_INTERVAL_MS) {
              const tofVals = recent.map((s) => s.tofCm);
              const dinoVals = recent.map((s) => s.unscaledCm);
              const tofSpread = Math.max(...tofVals) - Math.min(...tofVals);
              const dinoSpread = Math.max(...dinoVals) - Math.min(...dinoVals);

              if (tofSpread <= 12 && dinoSpread <= 22) {
                const avgTof = tofVals.reduce((a, b) => a + b, 0) / tofVals.length;
                const avgUnscaled = dinoVals.reduce((a, b) => a + b, 0) / dinoVals.length;
                const rawTargetScale = Math.max(
                  TOF_AUTO_CAL_MIN_SCALE,
                  Math.min(TOF_AUTO_CAL_MAX_SCALE, avgTof / avgUnscaled)
                );
                const alpha = !hasAutoCalibratedRef.current ? 0.65 : 0.2;
                const blendedScale = Math.max(
                  MIN_CALIBRATION_SCALE,
                  Math.min(
                    MAX_CALIBRATION_SCALE,
                    Number((calScale * (1 - alpha) + rawTargetScale * alpha).toFixed(3))
                  )
                );

                calibrationScaleRef.current = blendedScale;
                lastAutoCalMsRef.current = nowMs;
                hasAutoCalibratedRef.current = true;
                setCalibrationScale(blendedScale);
                setIsCalibrated(true);
                setIsAutoCalibratedByToF(true);
                if (typeof window !== "undefined") {
                  try {
                    window.localStorage.setItem(CALIBRATION_STORAGE_KEY, String(blendedScale));
                  } catch {
                    // Abaikan jika localStorage penuh/dibatasi
                  }
                }
              }
            }
          }
        }

        setDinoResult(analysis);
        setInferenceMs(Math.round(elapsed));
        setFps(elapsed > 0 ? Math.min(30, Number((1000 / Math.max(elapsed, MIN_IDLE_COOLDOWN_MS)).toFixed(1))) : 0);

        if (heatmapCanvas) {
          renderDinoHeatmap(depthData, heatmapCanvas, size, calScale);
        }

        for (const k of Object.keys(res)) res[k]?.dispose?.();
        tensor.dispose();
      } catch (err: unknown) {
        console.error("Unified DINOv2 inference error:", err);
        const message = err instanceof Error ? err.message : "Gagal memproses frame DINOv2.";
        setLoadError(message);
      } finally {
        lastFinishedMsRef.current = performance.now();
        isInferringRef.current = false;
      }
    },
    [enabled, videoRef]
  );

  return {
    dinoResult,
    isModelLoading,
    backend,
    loadError,
    inferenceMs,
    fps,
    calibrationScale,
    isCalibrated,
    isAutoCalibratedByToF,
    calibrateAtDistance,
    resetCalibration,
    detectDinoFrame,
  };
}
