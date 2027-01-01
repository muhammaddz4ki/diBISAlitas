import { useState, useRef, useEffect, useCallback } from "react";
import {
  loadRegisteredFaces,
  upsertRegisteredFaceBatch,
  deleteRegisteredFace,
  clearRegisteredFaces,
  matchFaceDescriptor,
  euclideanFaceDistance,
  pickDominantExpression,
  type FaceExpressionKey,
  type RegisteredFaceProfile,
  type RecognizedFaceMatch,
} from "../utils/bijalanFaceRegistry";

type FaceApiModule = typeof import("@vladmandic/face-api");

const FACE_MODEL_URL = "/models/FaceApi";
const RECOGNITION_COOLDOWN_MS = 450;
const MATCH_HOLD_WINDOW_MS = 900;
const MIN_IDENTITY_DET_SCORE = 0.58;
const MIN_IDENTITY_BOX_PX = 44;

let cachedFaceApiPromise: Promise<FaceApiModule> | null = null;
let cachedFastModelsPromise: Promise<void> | null = null;
let cachedRecognitionModelsPromise: Promise<void> | null = null;

async function ensureTfReady(faceapi: FaceApiModule): Promise<void> {
  const tfRuntime = faceapi.tf as unknown as { ready?: () => Promise<void> } | undefined;
  if (tfRuntime && typeof tfRuntime.ready === "function") {
    await tfRuntime.ready();
  }
}

/**
 * Memuat paket model ringan (~878 KB total) untuk deteksi wajah, landmark akurat & 7 ekspresi secepat mungkin.
 */
async function loadFastExpressionModels(): Promise<FaceApiModule> {
  if (!cachedFaceApiPromise) {
    cachedFaceApiPromise = import("@vladmandic/face-api");
  }
  const faceapi = await cachedFaceApiPromise;

  if (!cachedFastModelsPromise) {
    cachedFastModelsPromise = (async () => {
      await ensureTfReady(faceapi);
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(FACE_MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(FACE_MODEL_URL),
        faceapi.nets.faceExpressionNet.loadFromUri(FACE_MODEL_URL),
      ]);
    })().catch((err) => {
      cachedFastModelsPromise = null;
      throw err;
    });
  }

  await cachedFastModelsPromise;
  if (!faceapi.nets.faceExpressionNet.isLoaded) {
    await faceapi.nets.faceExpressionNet.loadFromUri(FACE_MODEL_URL);
  }
  if (!faceapi.nets.faceLandmark68Net.isLoaded) {
    await faceapi.nets.faceLandmark68Net.loadFromUri(FACE_MODEL_URL);
  }
  return faceapi;
}

/**
 * Memuat paket model lengkap (~12 MB) untuk ekstraksi & pencocokan embedding identitas wajah.
 */
async function loadFaceApiModels(): Promise<FaceApiModule> {
  const faceapi = await loadFastExpressionModels();

  if (!cachedRecognitionModelsPromise) {
    cachedRecognitionModelsPromise = (async () => {
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(FACE_MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(FACE_MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(FACE_MODEL_URL),
      ]);
    })().catch((err) => {
      cachedRecognitionModelsPromise = null;
      throw err;
    });
  }

  await cachedRecognitionModelsPromise;
  return faceapi;
}

function createFaceThumbnail(
  source: HTMLCanvasElement,
  box: { x: number; y: number; width: number; height: number }
): string | undefined {
  try {
    const padX = box.width * 0.25;
    const padY = box.height * 0.3;
    const sx = Math.max(0, Math.floor(box.x - padX));
    const sy = Math.max(0, Math.floor(box.y - padY));
    const sw = Math.min(source.width - sx, Math.ceil(box.width + padX * 2));
    const sh = Math.min(source.height - sy, Math.ceil(box.height + padY * 2));
    if (sw <= 0 || sh <= 0) return undefined;

    const thumb = document.createElement("canvas");
    thumb.width = 96;
    thumb.height = 96;
    const tCtx = thumb.getContext("2d");
    if (!tCtx) return undefined;
    tCtx.drawImage(source, sx, sy, sw, sh, 0, 0, 96, 96);
    return thumb.toDataURL("image/jpeg", 0.8);
  } catch {
    return undefined;
  }
}

function createMirroredCanvas(source: HTMLCanvasElement): HTMLCanvasElement | null {
  const mirrored = document.createElement("canvas");
  mirrored.width = source.width;
  mirrored.height = source.height;
  const ctx = mirrored.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.translate(source.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(source, 0, 0);
  return mirrored;
}

function drawResizedFrame(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  maxWidth: number
): HTMLCanvasElement | null {
  if (srcWidth <= 0 || srcHeight <= 0) return null;
  const scale = Math.min(1, maxWidth / srcWidth);
  const w = Math.max(1, Math.round(srcWidth * scale));
  const h = Math.max(1, Math.round(srcHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

export interface RegisterFaceResponse {
  ok: boolean;
  error?: string;
  samplesAdded?: number;
  profiles?: RegisteredFaceProfile[];
}

export interface FaceDiagnostics {
  facesInFrame: number;
  closestName?: string;
  closestDistance?: number;
}

export interface DetectedFaceExpression {
  zone: "kiri" | "depan" | "kanan";
  expression: FaceExpressionKey;
  confidence: number;
  detectedAt: number;
}

export function useBijalanFaceRecognition(shouldPreload: boolean = false) {
  const [registeredFaces, setRegisteredFaces] = useState<RegisteredFaceProfile[]>(() =>
    loadRegisteredFaces()
  );
  const [isFaceModelLoading, setIsFaceModelLoading] = useState(false);
  const [isFaceModelReady, setIsFaceModelReady] = useState(false);
  const [faceModelError, setFaceModelError] = useState<string | null>(null);
  const [recognizedMatch, setRecognizedMatch] = useState<RecognizedFaceMatch | null>(null);
  const [recognizedMatches, setRecognizedMatches] = useState<RecognizedFaceMatch[]>([]);
  const [primaryFaceExpression, setPrimaryFaceExpression] = useState<DetectedFaceExpression | null>(null);
  const [faceDiagnostics, setFaceDiagnostics] = useState<FaceDiagnostics>({ facesInFrame: 0 });

  const registeredFacesRef = useRef<RegisteredFaceProfile[]>(registeredFaces);
  const recognizedMatchRef = useRef<RecognizedFaceMatch | null>(null);
  const pendingCandidateRef = useRef<{ id: string; hits: number }>({ id: "", hits: 0 });
  const primaryFaceExpressionRef = useRef<DetectedFaceExpression | null>(null);
  const isRecognizingRef = useRef(false);
  const lastRunMsRef = useRef(0);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    registeredFacesRef.current = registeredFaces;
  }, [registeredFaces]);

  const ensureFaceModels = useCallback(async (): Promise<FaceApiModule> => {
    setIsFaceModelLoading(true);
    setFaceModelError(null);
    try {
      const api = await loadFaceApiModels();
      setIsFaceModelReady(true);
      setIsFaceModelLoading(false);
      return api;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat model pengenalan wajah.";
      setFaceModelError(msg);
      setIsFaceModelLoading(false);
      throw err;
    }
  }, []);

  useEffect(() => {
    if (!shouldPreload || isFaceModelReady) return;
    let active = true;
    loadFastExpressionModels()
      .then((api) => {
        if (active) setIsFaceModelReady(true);
        if (registeredFacesRef.current.length > 0 && !api.nets.faceRecognitionNet.isLoaded) {
          void loadFaceApiModels().catch(() => {});
        }
      })
      .catch((err) => {
        if (active) {
          setFaceModelError(
            err instanceof Error ? err.message : "Gagal memuat model wajah & ekspresi."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [shouldPreload, isFaceModelReady]);

  const extractBestFaceFromCanvas = useCallback(
    async (faceapi: FaceApiModule, canvas: HTMLCanvasElement) => {
      const ssdOpts = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.58, maxResults: 3 });
      const detections = await faceapi
        .detectAllFaces(canvas, ssdOpts)
        .withFaceLandmarks()
        .withFaceDescriptors();

      if (detections.length === 0) return null;
      // Ambil wajah terbesar / paling dekat di frame
      let best = detections[0];
      let bestArea = best.detection.box.width * best.detection.box.height;
      for (let i = 1; i < detections.length; i++) {
        const area = detections[i].detection.box.width * detections[i].detection.box.height;
        if (area > bestArea) {
          bestArea = area;
          best = detections[i];
        }
      }
      if (best.detection.score < 0.62) return null;
      return best;
    },
    []
  );

  const registerFaceFromCanvas = useCallback(
    async (canvas: HTMLCanvasElement, name: string, isEn: boolean = false): Promise<RegisterFaceResponse> => {
      const cleanName = name.trim();
      if (!cleanName) {
        return {
          ok: false,
          error: isEn ? "Please enter a name first." : "Masukkan nama orang terlebih dahulu.",
        };
      }

      try {
        const faceapi = await ensureFaceModels();
        const best = await extractBestFaceFromCanvas(faceapi, canvas);

        if (!best) {
          return {
            ok: false,
            error: isEn
              ? "No clear face found. Face the camera directly with good lighting."
              : "Wajah tidak terlihat jelas. Hadapkan wajah ke kamera di tempat cukup terang.",
          };
        }

        const descriptors: Array<Float32Array | number[]> = [best.descriptor];

        // Tambahkan sampel versi mirror agar cocok baik dengan kamera depan (selfie) maupun kamera belakang
        const mirrored = createMirroredCanvas(canvas);
        if (mirrored) {
          const mirroredDet = await extractBestFaceFromCanvas(faceapi, mirrored);
          if (mirroredDet) {
            descriptors.push(mirroredDet.descriptor);
          }
        }

        const thumbnail = createFaceThumbnail(canvas, best.detection.box);
        const nextProfiles = upsertRegisteredFaceBatch(cleanName, descriptors, thumbnail);
        registeredFacesRef.current = nextProfiles;
        setRegisteredFaces(nextProfiles);

        return { ok: true, samplesAdded: descriptors.length, profiles: nextProfiles };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : isEn
              ? "Failed to process face registration."
              : "Gagal memproses pendaftaran wajah.",
        };
      }
    },
    [ensureFaceModels, extractBestFaceFromCanvas]
  );

  const registerFaceFromVideo = useCallback(
    async (
      video: HTMLVideoElement,
      name: string,
      isEn: boolean = false,
      onProgress?: (step: number, total: number) => void
    ): Promise<RegisterFaceResponse> => {
      const cleanName = name.trim();
      if (!cleanName) {
        return {
          ok: false,
          error: isEn ? "Please enter a name first." : "Masukkan nama orang terlebih dahulu.",
        };
      }
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return {
          ok: false,
          error: isEn ? "Camera is not ready yet." : "Kamera belum siap.",
        };
      }

      try {
        const faceapi = await ensureFaceModels();
        const totalBurst = 3;
        const collectedDescriptors: Array<Float32Array | number[]> = [];
        let bestCanvas: HTMLCanvasElement | null = null;
        let bestBox: { x: number; y: number; width: number; height: number } | null = null;

        for (let step = 1; step <= totalBurst; step++) {
          onProgress?.(step, totalBurst);
          const canvas = drawResizedFrame(video, video.videoWidth, video.videoHeight, 640);
          if (canvas) {
            const det = await extractBestFaceFromCanvas(faceapi, canvas);
            if (det) {
              collectedDescriptors.push(det.descriptor);
              if (!bestCanvas) {
                bestCanvas = canvas;
                bestBox = det.detection.box;
              }
            }
          }
          if (step < totalBurst) {
            await new Promise((r) => setTimeout(r, 150));
          }
        }

        if (collectedDescriptors.length === 0 || !bestCanvas || !bestBox) {
          return {
            ok: false,
            error: isEn
              ? "No clear face found. Face the camera directly with good lighting."
              : "Wajah tidak terlihat jelas. Hadapkan wajah ke kamera di tempat cukup terang.",
          };
        }

        const thumbnail = createFaceThumbnail(bestCanvas, bestBox);
        const nextProfiles = upsertRegisteredFaceBatch(
          cleanName,
          collectedDescriptors,
          thumbnail
        );
        registeredFacesRef.current = nextProfiles;
        setRegisteredFaces(nextProfiles);

        return { ok: true, samplesAdded: collectedDescriptors.length, profiles: nextProfiles };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : isEn
              ? "Failed to process face registration."
              : "Gagal memproses pendaftaran wajah.",
        };
      }
    },
    [ensureFaceModels, extractBestFaceFromCanvas]
  );

  const registerFaceFromFile = useCallback(
    async (file: File, name: string, isEn: boolean = false): Promise<RegisterFaceResponse> => {
      try {
        const objectUrl = URL.createObjectURL(file);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error("Invalid image file"));
            el.src = objectUrl;
          });
          const canvas = drawResizedFrame(img, img.naturalWidth, img.naturalHeight, 720);
          if (!canvas) {
            return {
              ok: false,
              error: isEn ? "Failed to read image file." : "Gagal membaca file foto.",
            };
          }
          return await registerFaceFromCanvas(canvas, name, isEn);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        return {
          ok: false,
          error: isEn ? "Failed to load selected photo." : "Gagal memuat foto yang dipilih.",
        };
      }
    },
    [registerFaceFromCanvas]
  );

  const removeRegisteredFace = useCallback((id: string) => {
    const next = deleteRegisteredFace(id);
    registeredFacesRef.current = next;
    setRegisteredFaces(next);
    if (recognizedMatchRef.current?.id === id) {
      recognizedMatchRef.current = null;
      setRecognizedMatch(null);
    }
    setRecognizedMatches((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const clearAllFaces = useCallback(() => {
    const next = clearRegisteredFaces();
    registeredFacesRef.current = next;
    recognizedMatchRef.current = null;
    setRegisteredFaces(next);
    setRecognizedMatch(null);
    setRecognizedMatches([]);
  }, []);

  const getActiveRecognizedMatch = useCallback((): RecognizedFaceMatch | null => {
    const current = recognizedMatchRef.current;
    if (!current) return null;
    if (Date.now() - current.detectedAt <= MATCH_HOLD_WINDOW_MS) {
      return current;
    }
    return null;
  }, []);

  const getActiveFaceExpression = useCallback((): DetectedFaceExpression | null => {
    const current = primaryFaceExpressionRef.current;
    if (!current) return null;
    if (Date.now() - current.detectedAt <= MATCH_HOLD_WINDOW_MS) {
      return current;
    }
    return null;
  }, []);

  const recognizeFaceFromVideo = useCallback(
    async (video: HTMLVideoElement | null): Promise<RecognizedFaceMatch | null> => {
      if (typeof document !== "undefined" && document.hidden) return getActiveRecognizedMatch();
      const profiles = registeredFacesRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return getActiveRecognizedMatch();
      }

      const now = performance.now();
      if (isRecognizingRef.current || now - lastRunMsRef.current < RECOGNITION_COOLDOWN_MS) {
        return getActiveRecognizedMatch();
      }

      isRecognizingRef.current = true;
      lastRunMsRef.current = now;

      try {
        const faceapi = await loadFastExpressionModels();
        if (!isFaceModelReady) setIsFaceModelReady(true);

        const canRunIdentity =
          profiles.length > 0 &&
          faceapi.nets.ssdMobilenetv1.isLoaded &&
          faceapi.nets.faceLandmark68Net.isLoaded &&
          faceapi.nets.faceRecognitionNet.isLoaded;

        if (profiles.length > 0 && !canRunIdentity) {
          void loadFaceApiModels().catch(() => {});
        }

        if (!workCanvasRef.current) {
          workCanvasRef.current = document.createElement("canvas");
        }
        const canvas = workCanvasRef.current;
        const targetW = Math.min(canRunIdentity ? 640 : 416, video.videoWidth);
        const scale = targetW / video.videoWidth;
        const targetH = Math.max(1, Math.round(video.videoHeight * scale));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return getActiveRecognizedMatch();
        ctx.drawImage(video, 0, 0, targetW, targetH);

        const detections = canRunIdentity
          ? await faceapi
              .detectAllFaces(
                canvas,
                new faceapi.SsdMobilenetv1Options({ minConfidence: 0.38, maxResults: 4 })
              )
              .withFaceLandmarks()
              .withFaceExpressions()
              .withFaceDescriptors()
          : (
              await faceapi
                .detectAllFaces(
                  canvas,
                  new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.36 })
                )
                .withFaceLandmarks()
                .withFaceExpressions()
            ).map((d) => ({
              ...d,
              descriptor: null as Float32Array | null,
            }));

        let bestMatch: RecognizedFaceMatch | null = null;
        let bestBoxArea = 0;
        let bestFaceExpr: DetectedFaceExpression | null = null;
        let bestExprArea = 0;
        let closestName: string | undefined;
        let closestDistance = Infinity;
        const matchedById = new Map<string, { match: RecognizedFaceMatch; area: number }>();

        for (const det of detections) {
          const box = det.detection.box;
          const area = box.width * box.height;
          const centerXRatio = (box.x + box.width / 2) / targetW;
          const zone: "kiri" | "depan" | "kanan" =
            centerXRatio < 0.34 ? "kiri" : centerXRatio > 0.66 ? "kanan" : "depan";

          const expr = pickDominantExpression(
            det.expressions as unknown as Record<string, number> | undefined
          );

          if (expr && area >= bestExprArea) {
            bestExprArea = area;
            bestFaceExpr = {
              zone,
              expression: expr.key,
              confidence: expr.confidence,
              detectedAt: Date.now(),
            };
          }

          if (
            det.descriptor &&
            profiles.length > 0 &&
            det.detection.score >= MIN_IDENTITY_DET_SCORE &&
            box.width >= MIN_IDENTITY_BOX_PX &&
            box.height >= MIN_IDENTITY_BOX_PX
          ) {
            for (const profile of profiles) {
              for (const sample of profile.descriptors) {
                const d = euclideanFaceDistance(det.descriptor, sample);
                if (d < closestDistance) {
                  closestDistance = d;
                  closestName = profile.name;
                }
              }
            }

            const matched = matchFaceDescriptor(det.descriptor, profiles, zone);
            if (matched) {
              if (expr) {
                matched.expression = expr.key;
                matched.expressionConfidence = expr.confidence;
              }
              const prev = matchedById.get(matched.id);
              if (!prev || matched.confidence > prev.match.confidence) {
                matchedById.set(matched.id, { match: matched, area });
              }
              if (area >= bestBoxArea) {
                bestBoxArea = area;
                bestMatch = matched;
              }
            }
          }
        }

        if (bestFaceExpr) {
          primaryFaceExpressionRef.current = bestFaceExpr;
          setPrimaryFaceExpression(bestFaceExpr);
        } else if (!getActiveFaceExpression() && primaryFaceExpressionRef.current !== null) {
          primaryFaceExpressionRef.current = null;
          setPrimaryFaceExpression(null);
        }

        setFaceDiagnostics({
          facesInFrame: detections.length,
          closestName,
          closestDistance: Number.isFinite(closestDistance)
            ? Number(closestDistance.toFixed(2))
            : undefined,
        });

        const sortedMatches = Array.from(matchedById.values())
          .sort((a, b) => b.area - a.area)
          .map((item) => item.match);

        if (bestMatch) {
          const prevCand = pendingCandidateRef.current;
          const nextHits = prevCand.id === bestMatch.id ? prevCand.hits + 1 : 1;
          pendingCandidateRef.current = { id: bestMatch.id, hits: nextHits };

          // Konfirmasi 2 frame berturut-turut kecuali sangat yakin (distance <= 0.35)
          const isConfirmed = nextHits >= 2 || bestMatch.distance <= 0.35;
          if (isConfirmed) {
            recognizedMatchRef.current = bestMatch;
            setRecognizedMatch(bestMatch);
            setRecognizedMatches(sortedMatches);
            return bestMatch;
          }
          return null;
        }

        pendingCandidateRef.current = { id: "", hits: 0 };

        // Jika terlihat wajah di kamera tetapi tidak cocok dengan profil mana pun, langsung bersihkan identitas lama agar tidak menempel ke orang asing
        if (detections.length > 0) {
          if (recognizedMatchRef.current !== null) {
            recognizedMatchRef.current = null;
            setRecognizedMatch(null);
            setRecognizedMatches([]);
          }
          return null;
        }

        const active = getActiveRecognizedMatch();
        if (!active && recognizedMatchRef.current !== null) {
          recognizedMatchRef.current = null;
          setRecognizedMatch(null);
          setRecognizedMatches([]);
        }
        return active;
      } catch (err) {
        console.warn("Face recognition frame error:", err);
        return getActiveRecognizedMatch();
      } finally {
        isRecognizingRef.current = false;
      }
    },
    [getActiveFaceExpression, getActiveRecognizedMatch, isFaceModelReady]
  );

  return {
    registeredFaces,
    recognizedMatch,
    recognizedMatches,
    primaryFaceExpression,
    faceDiagnostics,
    isFaceModelLoading,
    isFaceModelReady,
    faceModelError,
    ensureFaceModels,
    registerFaceFromVideo,
    registerFaceFromFile,
    removeRegisteredFace,
    clearAllFaces,
    recognizeFaceFromVideo,
    getActiveRecognizedMatch,
    getActiveFaceExpression,
  };
}
