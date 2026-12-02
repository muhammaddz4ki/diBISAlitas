import { useState, useRef, useEffect, useCallback } from "react";
import * as ort from "onnxruntime-web";
import { parseBijalanDynamicTensor, BijalanDetectionResult } from "../utils/bijalanYoloInference";
import { extractBijalanNchwTensor } from "../utils/bijalanImageProcessing";

// Untuk mencegah ort-wasm loading berulang kali
let isOrtInitialized = false;

export function useBijalanDetection(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  enabled: boolean = true,
  intervalMs: number = 100
) {
  const [detections, setDetections] = useState<BijalanDetectionResult[]>([]);
  const [isModelLoading, setIsModelLoading] = useState(enabled);
  const sessionRef = useRef<ort.InferenceSession | null>(null);
  const isInferringRef = useRef(false);

  // Throttle timer
  const lastProcessingTime = useRef<number>(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let isMounted = true;
    let localSession: ort.InferenceSession | null = null;

    const initModel = async () => {
      try {
        setIsModelLoading(true);
        if (!isOrtInitialized) {
          ort.env.wasm.wasmPaths = "/wasm/";
          isOrtInitialized = true;
        }

        let session: ort.InferenceSession | null = null;
        if (typeof navigator !== "undefined" && "gpu" in navigator) {
          try {
            session = await ort.InferenceSession.create("/models/IndoorObstacle/model.onnx", {
              executionProviders: ["webgpu"],
            });
          } catch {
            // Fallback ke WASM jika WebGPU tidak mendukung salah satu operator YOLO
          }
        }
        if (!session) {
          session = await ort.InferenceSession.create("/models/IndoorObstacle/model.onnx", {
            executionProviders: ["wasm"],
          });
        }

        localSession = session;
        if (isMounted) {
          sessionRef.current = session;
          setIsModelLoading(false);
        } else {
          session.release();
        }
      } catch (err) {
        console.error("Failed to load BiJALAN model:", err);
      }
    };

    initModel();
    return () => {
      isMounted = false;
      isInferringRef.current = false;
      // Lepaskan sesi WASM agar memori tidak bocor saat berpindah halaman atau mode AI.
      localSession?.release();
      sessionRef.current = null;
    };
  }, [enabled]);

  const detectFrame = useCallback(async (canvas: HTMLCanvasElement) => {
    if (!enabled || !sessionRef.current || !videoRef.current || videoRef.current.readyState < 2) {
      return;
    }
    if (isInferringRef.current) return;

    const now = Date.now();
    if (now - lastProcessingTime.current < intervalMs) {
      return;
    }
    lastProcessingTime.current = now;
    isInferringRef.current = true;

    try {
      const session = sessionRef.current;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      const video = videoRef.current;
      // Gunakan aspect ratio cover agar gambar pas 640x640 tanpa distorsi berlebihan
      const size = 640;
      const scale = Math.max(size / video.videoWidth, size / video.videoHeight);
      const scaledW = video.videoWidth * scale;
      const scaledH = video.videoHeight * scale;
      const offsetX = (size - scaledW) / 2;
      const offsetY = (size - scaledH) / 2;

      ctx.clearRect(0, 0, size, size);
      // TANPA FLIP HORIZONTAL KARENA KAMERA BELAKANG
      ctx.drawImage(video, offsetX, offsetY, scaledW, scaledH);

      const inputTensor = extractBijalanNchwTensor(canvas);

      const results = await session.run({ images: inputTensor });

      const outputKey = Object.keys(results)[0];
      const outDims = results[outputKey].dims;
      const data = results[outputKey].data as Float32Array;

      const allDetections = parseBijalanDynamicTensor(data, outDims);
      setDetections(allDetections);
      inputTensor.dispose();
      results[outputKey]?.dispose?.();
    } catch (err) {
      console.error("Inference error:", err);
    } finally {
      isInferringRef.current = false;
    }
  }, [enabled, intervalMs, videoRef]);

  return {
    detections: enabled ? detections : [],
    isModelLoading: enabled && isModelLoading,
    detectFrame,
  };
}
