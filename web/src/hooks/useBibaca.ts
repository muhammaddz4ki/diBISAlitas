import { useRef, useState, useCallback, useEffect } from "react";
import { createWorker, PSM, type Worker } from "tesseract.js";
import {
  analyzeBibacaFrame,
  evaluateFrameQuality,
  extractOrderedLinesFromBlocks,
  type BibacaGuidanceResult,
  type BibacaLanguage,
} from "../utils/bibacaGuidance";

const PROBE_COOLDOWN_MS = 900;
const POST_SPEECH_COOLDOWN_MS = 900;
const GUIDANCE_SPEECH_THROTTLE_MS = 2600;

/**
 * Menghitung area sumber pada video yang benar-benar terlihat di elemen <video>
 * dengan CSS `object-cover`, agar deteksi posisi tepi & pemindaian OCR akurat 1:1.
 */
function getVisibleVideoCrop(video: HTMLVideoElement): {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
} {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const cw = video.clientWidth;
  const ch = video.clientHeight;
  if (!vw || !vh || !cw || !ch) {
    return { sx: 0, sy: 0, sw: vw, sh: vh };
  }
  const videoAspect = vw / vh;
  const boxAspect = cw / ch;
  if (Math.abs(videoAspect - boxAspect) < 0.02) {
    return { sx: 0, sy: 0, sw: vw, sh: vh };
  }
  if (videoAspect > boxAspect) {
    const visibleW = Math.round(vh * boxAspect);
    const sx = Math.max(0, Math.floor((vw - visibleW) / 2));
    return { sx, sy: 0, sw: Math.min(vw, visibleW), sh: vh };
  }
  const visibleH = Math.round(vw / boxAspect);
  const sy = Math.max(0, Math.floor((vh - visibleH) / 2));
  return { sx: 0, sy, sw: vw, sh: Math.min(vh, visibleH) };
}

/**
 * Preprocessing gambar untuk OCR yang bersih & tahan pencahayaan tidak merata:
 * (1) upscale tulisan kecil dengan interpolasi halus, (2) ubah ke grayscale,
 * (3) normalisasi pencahayaan lokal (membagi bayangan latar halus) tanpa menguatkan noise.
 */
function preprocessForOcr(
  source: CanvasImageSource,
  sw: number,
  sh: number,
  targetMaxLongSide: number = 2000,
  minLongSide: number = 1600
): HTMLCanvasElement {
  const longSide = Math.max(sw, sh);
  let scale = 1;
  if (longSide < minLongSide) {
    scale = Math.min(minLongSide / longSide, 2.5);
  } else if (longSide > targetMaxLongSide) {
    scale = targetMaxLongSide / longSide;
  }

  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);

  // Estimasi iluminasi latar belakang lewat versi blur sangat kecil (menghilangkan bayangan miring)
  const bgW = Math.max(16, Math.round(w / 24));
  const bgH = Math.max(16, Math.round(h / 24));
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = bgW;
  bgCanvas.height = bgH;
  const bgCtx = bgCanvas.getContext("2d", { willReadFrequently: true });
  if (bgCtx) {
    bgCtx.imageSmoothingEnabled = true;
    bgCtx.imageSmoothingQuality = "medium";
    bgCtx.drawImage(canvas, 0, 0, bgW, bgH);
    const upBgCanvas = document.createElement("canvas");
    upBgCanvas.width = w;
    upBgCanvas.height = h;
    const upBgCtx = upBgCanvas.getContext("2d", { willReadFrequently: true });
    if (upBgCtx) {
      upBgCtx.imageSmoothingEnabled = true;
      upBgCtx.imageSmoothingQuality = "high";
      upBgCtx.drawImage(bgCanvas, 0, 0, w, h);

      const fgData = ctx.getImageData(0, 0, w, h);
      const bgData = upBgCtx.getImageData(0, 0, w, h).data;
      const d = fgData.data;

      for (let i = 0; i < d.length; i += 4) {
        const fgLum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const bgLum = Math.max(48, 0.299 * bgData[i] + 0.587 * bgData[i + 1] + 0.114 * bgData[i + 2]);
        // Normalisasi kecerahan relatif terhadap latar lokal, lalu rentangkan kontras secara lembut
        let norm = (fgLum / bgLum) * 235;
        if (norm > 255) norm = 255;
        if (norm < 0) norm = 0;
        d[i] = norm;
        d[i + 1] = norm;
        d[i + 2] = norm;
      }
      ctx.putImageData(fgData, 0, 0);
      return canvas;
    }
  }

  // Fallback grayscale sederhana
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    d[i] = g;
    d[i + 1] = g;
    d[i + 2] = g;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function pickVoiceForLang(lang: BibacaLanguage): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !window.speechSynthesis) return undefined;
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang === "en" ? "en" : "id";
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
    voices.find((v) => v.lang.toLowerCase().includes(prefix))
  );
}

export function useBibaca(language: BibacaLanguage = "id") {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const workerPromiseRef = useRef<Promise<Worker> | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const isProbingRef = useRef(false);
  const lastProbeFinishedRef = useRef(0);
  const lastSpeechFinishedRef = useRef(0);
  const lastGuidanceSpeechRef = useRef<{ status: string; at: number }>({ status: "", at: 0 });
  const languageRef = useRef<BibacaLanguage>(language);

  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isAutoMode, setIsAutoMode] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [scannedText, setScannedText] = useState("");
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [guidance, setGuidance] = useState<BibacaGuidanceResult | null>(null);

  const isMutedRef = useRef(isMuted);
  const speechRateRef = useRef(speechRate);
  const isProcessingRef = useRef(isProcessing);
  const isSpeakingRef = useRef(isSpeaking);
  const capturedUrlRef = useRef(capturedUrl);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    speechRateRef.current = speechRate;
  }, [speechRate]);

  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    capturedUrlRef.current = capturedUrl;
  }, [capturedUrl]);

  // ── Text-to-Speech ────────────────────────────────────────────
  const speak = useCallback((text: string) => {
    if (isMutedRef.current) return;
    if (!text || typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    const lang = languageRef.current;
    utterance.lang = lang === "en" ? "en-US" : "id-ID";
    utterance.rate = speechRateRef.current;
    utterance.onstart = () => {
      isSpeakingRef.current = true;
      setIsSpeaking(true);
    };
    utterance.onend = () => {
      isSpeakingRef.current = false;
      lastSpeechFinishedRef.current = performance.now();
      setIsSpeaking(false);
    };
    utterance.onerror = () => {
      isSpeakingRef.current = false;
      lastSpeechFinishedRef.current = performance.now();
      setIsSpeaking(false);
    };

    const voice = pickVoiceForLang(lang);
    if (voice) utterance.voice = voice;

    utteranceRef.current = utterance;
    isSpeakingRef.current = true;
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      isSpeakingRef.current = false;
      lastSpeechFinishedRef.current = performance.now();
      setIsSpeaking(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) stopSpeaking();
      return next;
    });
  }, [stopSpeaking]);

  const speakGuidance = useCallback((result: BibacaGuidanceResult) => {
    if (isMutedRef.current || !result.speechText) return;
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    if (window.speechSynthesis.speaking) return;

    const now = Date.now();
    const last = lastGuidanceSpeechRef.current;
    if (
      last.status === result.status &&
      now - last.at < GUIDANCE_SPEECH_THROTTLE_MS
    ) {
      return;
    }
    if (now - last.at < 1400) return;

    lastGuidanceSpeechRef.current = { status: result.status, at: now };

    const lang = languageRef.current;
    const u = new SpeechSynthesisUtterance(result.speechText);
    u.lang = lang === "en" ? "en-US" : "id-ID";
    u.rate = Math.min(1.35, speechRateRef.current + 0.05);
    const voice = pickVoiceForLang(lang);
    if (voice) u.voice = voice;
    window.speechSynthesis.speak(u);
  }, []);

  // ── Worker lifecycle ──────────────────────────────────────────
  const ensureWorker = useCallback(async (): Promise<Worker> => {
    if (workerRef.current) return workerRef.current;
    if (!workerPromiseRef.current) {
      workerPromiseRef.current = createWorker("ind", 1, {
        logger: (m: { status: string; progress: number }) => {
          if (m.status === "recognizing text" && isProcessingRef.current) {
            setProgress(m.progress);
          }
        },
      }).then(async (w) => {
        // Model "ind" lebih bersih untuk teks Indonesia + angka/huruf Latin tanpa bias kamus Inggris
        await w.setParameters({
          tessedit_pageseg_mode: PSM.AUTO,
          preserve_interword_spaces: "1",
          user_defined_dpi: "300",
        });
        workerRef.current = w;
        return w;
      });
    }
    return workerPromiseRef.current;
  }, []);

  // ── Camera lifecycle ──────────────────────────────────────────
  const startCamera = useCallback(async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Kamera tidak didukung di perangkat ini.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
          setIsCameraReady(true);
        } catch (playErr) {
          if ((playErr as Error).name !== "AbortError") throw playErr;
        }
      }
    } catch (err) {
      console.error("Camera error:", err);
      const name = (err as Error)?.name;
      const isEn = languageRef.current === "en";
      if (name === "NotAllowedError") {
        setError(
          isEn
            ? "Camera permission denied. Enable camera access in browser settings."
            : "Izin kamera ditolak. Aktifkan akses kamera di pengaturan browser."
        );
      } else if (name === "NotFoundError") {
        setError(
          isEn
            ? "Camera not found on this device."
            : "Kamera tidak ditemukan pada perangkat ini."
        );
      } else {
        setError(
          isEn
            ? "Failed to access camera. Try reloading the page."
            : "Gagal mengakses kamera. Coba muat ulang halaman."
        );
      }
      setIsCameraReady(false);
    }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setIsCameraReady(false);
    stopSpeaking();
  }, [stopSpeaking]);

  // ── OCR core (Resolusi Penuh + Pengurutan Atas-ke-Bawah) ──────
  const runOcr = useCallback(
    async (
      source: CanvasImageSource,
      sw: number,
      sh: number,
      autoSpeak: boolean = true
    ) => {
      isProcessingRef.current = true;
      setIsProcessing(true);
      setProgress(0);
      setScannedText("");
      setError(null);
      try {
        const worker = await ensureWorker();
        const processed = preprocessForOcr(source, sw, sh, 2000);
        const { data } = await worker.recognize(
          processed,
          {},
          { blocks: true, text: true }
        );

        const { orderedText } = extractOrderedLinesFromBlocks(
          data.blocks,
          data.text ?? ""
        );

        if (!orderedText) {
          setError(
            languageRef.current === "en"
              ? "No readable text found. Move closer or improve lighting."
              : "Tidak ada teks yang terbaca. Coba dekatkan atau perbaiki pencahayaan."
          );
        } else {
          setScannedText(orderedText);
          if (autoSpeak) {
            speak(orderedText);
          }
        }
      } catch (err) {
        console.error("OCR error:", err);
        setError(
          languageRef.current === "en"
            ? "Failed to read text. Please try again."
            : "Gagal membaca teks. Silakan coba lagi."
        );
      } finally {
        isProcessingRef.current = false;
        setIsProcessing(false);
        setProgress(1);
      }
    },
    [ensureWorker, speak]
  );

  // Ambil foto DIAM resolusi penuh dari kamera
  const captureAndRead = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || isProcessingRef.current) return;
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      setError(
        languageRef.current === "en"
          ? "Camera is not ready yet, try again shortly."
          : "Kamera belum siap, coba lagi sebentar."
      );
      return;
    }
    const { sx, sy, sw, sh } = getVisibleVideoCrop(video);
    if (sw <= 0 || sh <= 0) return;
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);

    const previewUrl = canvas.toDataURL("image/jpeg", 0.92);
    capturedUrlRef.current = previewUrl;
    setCapturedUrl(previewUrl);
    await runOcr(canvas, sw, sh, true);
  }, [runOcr]);

  // ── Loop Real-Time Kontinu (Scan & Baca Ulang Terus Tanpa Kunci) ─
  const runRealtimeProbe = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    if (
      !isAutoMode ||
      !isCameraReady ||
      capturedUrlRef.current ||
      isProcessingRef.current ||
      isSpeakingRef.current ||
      isProbingRef.current
    ) {
      return;
    }

    if (typeof window !== "undefined" && window.speechSynthesis?.speaking) {
      return;
    }

    const now = performance.now();
    if (now - lastProbeFinishedRef.current < PROBE_COOLDOWN_MS) return;
    if (now - lastSpeechFinishedRef.current < POST_SPEECH_COOLDOWN_MS) return;

    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

    isProbingRef.current = true;
    try {
      const { sx, sy, sw, sh } = getVisibleVideoCrop(video);
      if (sw <= 0 || sh <= 0) return;

      if (!probeCanvasRef.current) {
        probeCanvasRef.current = document.createElement("canvas");
      }
      const probeCanvas = probeCanvasRef.current;
      const targetW = Math.min(1280, sw);
      const scale = targetW / sw;
      const targetH = Math.max(1, Math.round(sh * scale));
      if (probeCanvas.width !== targetW || probeCanvas.height !== targetH) {
        probeCanvas.width = targetW;
        probeCanvas.height = targetH;
      }

      const ctx = probeCanvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);

      const quality = evaluateFrameQuality(probeCanvas);
      if (quality.isTooDark || quality.isBlurry) {
        const earlyGuidance = analyzeBibacaFrame(
          targetW,
          targetH,
          quality,
          null,
          "",
          languageRef.current
        );
        setGuidance(earlyGuidance);
        speakGuidance(earlyGuidance);
        return;
      }

      const worker = await ensureWorker();
      if (!isAutoMode || capturedUrlRef.current || isProcessingRef.current) return;

      const processed = preprocessForOcr(probeCanvas, targetW, targetH, 1800, 1500);
      const { data } = await worker.recognize(
        processed,
        {},
        { blocks: true, text: true }
      );

      if (!isAutoMode || capturedUrlRef.current || isProcessingRef.current) return;

      const analysis = analyzeBibacaFrame(
        processed.width,
        processed.height,
        quality,
        data.blocks,
        data.text ?? "",
        languageRef.current
      );

      setGuidance(analysis);

      if (!analysis.isAligned) {
        speakGuidance(analysis);
        return;
      }

      const liveText = analysis.orderedText.trim();
      if (!liveText) return;

      // Selalu perbarui dengan hasil scan terbaru dan bacakan ulang secara berulang selama halaman terlihat
      setError(null);
      setScannedText(liveText);
      speak(liveText);
    } catch (err) {
      console.warn("BiBACA real-time probe error:", err);
    } finally {
      lastProbeFinishedRef.current = performance.now();
      isProbingRef.current = false;
    }
  }, [ensureWorker, isAutoMode, isCameraReady, speak, speakGuidance]);

  useEffect(() => {
    if (!isAutoMode || !isCameraReady || capturedUrl) return;
    const timer = window.setInterval(() => {
      void runRealtimeProbe();
    }, 260);
    return () => {
      window.clearInterval(timer);
    };
  }, [isAutoMode, isCameraReady, capturedUrl, runRealtimeProbe]);

  // Baca dari galeri / file
  const readFromFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      setError(null);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      const img = new Image();
      img.onload = () => {
        capturedUrlRef.current = url;
        setCapturedUrl(url);
        void runOcr(img, img.naturalWidth, img.naturalHeight, true);
      };
      img.onerror = () => {
        setError(
          languageRef.current === "en"
            ? "Failed to load image. Try another file."
            : "Gagal memuat gambar. Coba file lain."
        );
        URL.revokeObjectURL(url);
        objectUrlRef.current = null;
      };
      img.src = url;
    },
    [runOcr]
  );

  const reset = useCallback(() => {
    setScannedText("");
    setError(null);
    setProgress(0);
    setGuidance(null);
    capturedUrlRef.current = null;
    setCapturedUrl(null);
    stopSpeaking();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, [stopSpeaking]);

  useEffect(() => {
    void ensureWorker();
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      const w = workerRef.current;
      workerRef.current = null;
      workerPromiseRef.current = null;
      if (w) void w.terminate();
    };
  }, [ensureWorker]);

  return {
    videoRef,
    canvasRef,
    isCameraReady,
    isProcessing,
    isSpeaking,
    isAutoMode,
    setIsAutoMode,
    isMuted,
    toggleMute,
    speechRate,
    setSpeechRate,
    guidance,
    scannedText,
    capturedUrl,
    progress,
    error,
    startCamera,
    stopCamera,
    captureAndRead,
    readFromFile,
    speak,
    stopSpeaking,
    reset,
  };
}
