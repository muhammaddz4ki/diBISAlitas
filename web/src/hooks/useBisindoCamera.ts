import { useState, useEffect, RefObject } from "react";
import { useLanguage } from "@/lib/LanguageContext";

/**
 * Custom Hook untuk mengelola siklus hidup aliran (stream) kamera web (navigator.mediaDevices).
 * Menggunakan resolusi adaptif 640x480 untuk performa optimal di HP & laptop.
 */
export function useBisindoCamera(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>
) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");

  const toggleCamera = () => {
    setFacingMode((prev) => (prev === "user" ? "environment" : "user"));
  };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let isMounted = true;
    const videoEl = videoRef.current;
    setIsCameraReady(false);
    setCameraError(null);

    const initCamera = async () => {
      try {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          if (isMounted) {
            setCameraError(
              isEn
                ? "Camera is not supported on this device or browser."
                : "Kamera tidak didukung pada perangkat atau browser ini."
            );
          }
          return;
        }

        const acquiredStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });

        if (!isMounted) {
          acquiredStream.getTracks().forEach((track) => track.stop());
          return;
        }

        stream = acquiredStream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute("playsinline", "true");
          videoRef.current.onloadedmetadata = () => {
            if (!isMounted) return;
            videoRef.current?.play().catch(() => {
              // Abaikan AbortError saat navigasi cepat
            });
            setIsCameraReady(true);
            if (canvasRef.current && videoRef.current) {
              canvasRef.current.width = videoRef.current.videoWidth;
              canvasRef.current.height = videoRef.current.videoHeight;
            }
          };
        }
      } catch (err) {
        console.error("Camera Error:", err);
        if (isMounted) {
          setCameraError(
            isEn
              ? "Failed to access camera. Please ensure camera permission is granted."
              : "Gagal mengakses kamera. Pastikan izin kamera telah diberikan."
          );
        }
      }
    };

    initCamera();

    // Fungsi pembersihan (Cleanup) saat hook di-unmount agar lampu kamera mati & memori tidak bocor
    return () => {
      isMounted = false;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (videoEl && videoEl.srcObject) {
        const activeStream = videoEl.srcObject as MediaStream;
        activeStream.getTracks().forEach((track) => track.stop());
        videoEl.srcObject = null;
      }
    };
  }, [videoRef, canvasRef, facingMode, isEn]);

  return { isCameraReady, cameraError, toggleCamera, facingMode };
}
