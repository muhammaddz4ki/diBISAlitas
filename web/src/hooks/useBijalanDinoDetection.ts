import { useState, useRef, useEffect, useCallback } from "react";
import * as ort from "onnxruntime-web";
import { DINO_INPUT_SIZE, extractDinoNchwTensor } from "../utils/bijalanDinoProcessing";
import {
  analyzeFullDinoFrame,
  renderDinoHeatmap,
  type DinoNavigationResult,
} from "../utils/bijalanDinoInference";

export type DinoBackend = "webgpu" | "wasm" | null;

const DINO_VISION_MODEL_PATH = "/models/DinoVision/dinov2_vision_fp32.onnx";
const DINO_DEPTH_MODEL_PATH = "/models/DinoVision/dinov2_nyu_dpt_fp32.onnx";
const DINO_INTERVAL_MS = 180;
const CALIBRATION_STORAGE_KEY = "bijalan_dino_cal_scale";

async function createVerifiedSession(
  modelPath: string,
  buildDummyFeeds: () => Record<string, ort.Tensor>
): Promise<{ session: ort.InferenceSession; backend: "webgpu" | "wasm" }> {
  if (typeof navigator !== "undefined" && "gpu" in navigator) {
    const feeds = buildDummyFeeds();
    try {
      const s = await ort.InferenceSession.create(modelPath, {
        executionProviders: ["webgpu"],
      });
      const warmOut = await s.run(feeds);
      for (const k of Object.keys(warmOut)) warmOut[k]?.dispose?.();
      for (const k of Object.keys(feeds)) feeds[k]?.dispose?.();
      return { session: s, backend: "webgpu" };
    } catch (err) {
      for (const k of Object.keys(feeds)) feeds[k]?.dispose?.();
      console.warn(`WebGPU warmup gagal untuk ${modelPath}, fallback ke WASM:`, err);
    }
  }

  const feeds = buildDummyFeeds();
  const s = await ort.InferenceSession.create(modelPath, {
    executionProviders: ["wasm"],
  });
  const warmOut = await s.run(feeds);
  for (const k of Object.keys(warmOut)) warmOut[k]?.dispose?.();
  for (const k of Object.keys(feeds)) feeds[k]?.dispose?.();
  return { session: s, backend: "wasm" };
}

export function useBijalanDinoDetection(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  enabled: boolean
) {
  const [dinoResult, setDinoResult] = useState<DinoNavigationResult | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [backend, setBackend] = useState<DinoBackend>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inferenceMs, setInferenceMs] = useState<number>(0);
  const [fps, setFps] = useState<number>(0);
  const [calibrationScale, setCalibrationScale] = useState<number>(1.0);

  const depthSessionRef = useRef<ort.InferenceSession | null>(null);
  const visionSessionRef = useRef<ort.InferenceSession | null>(null);
  const visionBackendRef = useRef<"webgpu" | "wasm" | null>(null);
  const depthBackendRef = useRef<"webgpu" | "wasm" | null>(null);
  const isInferringRef = useRef(false);
  const lastRunMsRef = useRef(0);
  const smoothZonesRef = useRef<{ leftCm: number; centerCm: number; rightCm: number; floorCm: number } | null>(null);
  const calibrationScaleRef = useRef<number>(1.0);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(CALIBRATION_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    calibrationScaleRef.current = calibrationScale;
  }, [calibrationScale]);

  const calibrateAtDistance = useCallback((targetCm: number = 30) => {
    const currentCenter = smoothZonesRef.current?.centerCm;
    if (!currentCenter || currentCenter <= 0) return false;
    const unscaledCenter = currentCenter / calibrationScaleRef.current;
    const nextScale = Math.max(0.35, Math.min(2.5, Number((targetCm / unscaledCenter).toFixed(3))));
    calibrationScaleRef.current = nextScale;
    setCalibrationScale(nextScale);
    smoothZonesRef.current = null;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CALIBRATION_STORAGE_KEY, String(nextScale));
    }
    return true;
  }, []);

  const resetCalibration = useCallback(() => {
    calibrationScaleRef.current = 1.0;
    setCalibrationScale(1.0);
    smoothZonesRef.current = null;
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(CALIBRATION_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let isMounted = true;
    let localDepth: ort.InferenceSession | null = null;
    let localVision: ort.InferenceSession | null = null;

    const initModels = async () => {
      try {
        setIsModelLoading(true);
        setLoadError(null);
        ort.env.wasm.wasmPaths = "/wasm/";

        const visionInit = await createVerifiedSession(DINO_VISION_MODEL_PATH, () => ({
          pixel_values: new ort.Tensor("float32", new Float32Array(3 * DINO_INPUT_SIZE * DINO_INPUT_SIZE), [
            1,
            3,
            DINO_INPUT_SIZE,
            DINO_INPUT_SIZE,
          ]),
        }));
        localVision = visionInit.session;

        const grid = DINO_INPUT_SIZE / 14;
        const depthInit = await createVerifiedSession(DINO_DEPTH_MODEL_PATH, () => ({
          depth_maps: new ort.Tensor("float32", new Float32Array(4 * 384 * grid * grid), [4, 384, grid, grid]),
          depth_cls: new ort.Tensor("float32", new Float32Array(4 * 384), [4, 384]),
        }));
        localDepth = depthInit.session;

        if (isMounted) {
          visionSessionRef.current = localVision;
          depthSessionRef.current = localDepth;
          visionBackendRef.current = visionInit.backend;
          depthBackendRef.current = depthInit.backend;
          setBackend(visionInit.backend);
          setIsModelLoading(false);
        } else {
          await localDepth.release();
          await localVision.release();
        }
      } catch (err: unknown) {
        console.error("Failed to load Full DINOv2 models:", err);
        if (isMounted) {
          const message = err instanceof Error ? err.message : "Gagal memuat model Full DINOv2.";
          setLoadError(message);
          setIsModelLoading(false);
        }
      }
    };

    initModels();

    return () => {
      isMounted = false;
      isInferringRef.current = false;
      smoothZonesRef.current = null;
      if (localDepth) localDepth.release().catch(() => {});
      if (localVision) localVision.release().catch(() => {});
      depthSessionRef.current = null;
      visionSessionRef.current = null;
      visionBackendRef.current = null;
      depthBackendRef.current = null;
      setBackend(null);
    };
  }, [enabled]);

  const detectDinoFrame = useCallback(
    async (workCanvas: HTMLCanvasElement, heatmapCanvas?: HTMLCanvasElement | null) => {
      if (
        !enabled ||
        !depthSessionRef.current ||
        !visionSessionRef.current ||
        !videoRef.current ||
        videoRef.current.readyState < 2
      ) {
        return;
      }
      if (isInferringRef.current) return;

      const now = performance.now();
      if (now - lastRunMsRef.current < DINO_INTERVAL_MS) return;

      isInferringRef.current = true;
      lastRunMsRef.current = now;

      try {
        const depthSession = depthSessionRef.current;
        const visionSession = visionSessionRef.current;
        if (!depthSession || !visionSession) return;
        const ctx = workCanvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;

        const video = videoRef.current;
        const size = DINO_INPUT_SIZE;
        if (workCanvas.width !== size || workCanvas.height !== size) {
          workCanvas.width = size;
          workCanvas.height = size;
        }

        const scale = Math.max(size / video.videoWidth, size / video.videoHeight);
        const scaledW = video.videoWidth * scale;
        const scaledH = video.videoHeight * scale;
        const offsetX = (size - scaledW) / 2;
        const offsetY = (size - scaledH) / 2;

        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(video, offsetX, offsetY, scaledW, scaledH);

        const { tensor, avgBrightness } = extractDinoNchwTensor(workCanvas, size);
        const t0 = performance.now();

        // 1. Jalankan backbone resmi DINOv2 1x pass -> Seg ADE20K MS + Cls ImageNet + fitur Depth [2, 5, 8, 11]
        const visInName = visionSession.inputNames[0] || "pixel_values";
        const visRes = await visionSession.run({ [visInName]: tensor });
        const segTensor = visRes["seg_logits"] ?? visRes[visionSession.outputNames[0]];
        const clsTensor = visRes["cls_logits"] ?? visRes[visionSession.outputNames[1]];
        const mapsTensor = visRes["depth_maps"] ?? visRes[visionSession.outputNames[2]];
        const dclsTensor = visRes["depth_cls"] ?? visRes[visionSession.outputNames[3]];

        const segLogits = segTensor ? new Float32Array((await segTensor.getData()) as Float32Array) : null;
        const clsLogits = clsTensor ? new Float32Array((await clsTensor.getData()) as Float32Array) : null;

        // 2. Jalankan Meta Official NYU-Depth-V2 DPT Head memakai fitur dari backbone yang sama
        let depthRes: ort.InferenceSession.OnnxValueMapType;
        if (visionBackendRef.current === depthBackendRef.current) {
          depthRes = await depthSession.run({ depth_maps: mapsTensor, depth_cls: dclsTensor });
        } else {
          const cpuMaps = new ort.Tensor("float32", new Float32Array((await mapsTensor.getData()) as Float32Array), mapsTensor.dims);
          const cpuCls = new ort.Tensor("float32", new Float32Array((await dclsTensor.getData()) as Float32Array), dclsTensor.dims);
          depthRes = await depthSession.run({ depth_maps: cpuMaps, depth_cls: cpuCls });
          cpuMaps.dispose();
          cpuCls.dispose();
        }

        const depthOutTensor = depthRes["predicted_depth"] ?? depthRes[depthSession.outputNames[0]];
        const depthData = new Float32Array((await depthOutTensor.getData()) as Float32Array);

        for (const k of Object.keys(visRes)) visRes[k]?.dispose?.();
        for (const k of Object.keys(depthRes)) depthRes[k]?.dispose?.();

        const elapsed = performance.now() - t0;

        const calScale = calibrationScaleRef.current;
        const analysis = analyzeFullDinoFrame(
          depthData,
          segLogits,
          clsLogits,
          size,
          avgBrightness,
          calScale,
          smoothZonesRef.current
        );
        smoothZonesRef.current = analysis.zones;

        setDinoResult(analysis);
        setInferenceMs(Math.round(elapsed));
        setFps(elapsed > 0 ? Math.min(30, Number((1000 / Math.max(elapsed, DINO_INTERVAL_MS)).toFixed(1))) : 0);

        if (heatmapCanvas) {
          renderDinoHeatmap(depthData, heatmapCanvas, size, calScale);
        }

        tensor.dispose();
      } catch (err: unknown) {
        console.error("Full DINOv2 inference error:", err);
        const message = err instanceof Error ? err.message : "Gagal memproses frame DINOv2.";
        setLoadError(message);
      } finally {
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
    calibrateAtDistance,
    resetCalibration,
    detectDinoFrame,
  };
}
