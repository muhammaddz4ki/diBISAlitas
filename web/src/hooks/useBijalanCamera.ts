import { useRef, useCallback, useState } from "react";

export function useBijalanCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment", // Kamera belakang
          width: { ideal: 640 },
          height: { ideal: 640 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        // Penting untuk iOS safari
        videoRef.current.setAttribute("playsinline", "true");
        const playPromise = videoRef.current.play();
        if (playPromise !== undefined) {
          playPromise.catch((error) => {
            console.log("Video play was interrupted (expected in strict mode):", error);
          });
        }
      }
    } catch (err) {
      console.error("Error accessing the camera:", err);
      setCameraError("Izin kamera ditolak atau kamera tidak tersedia di perangkat ini.");
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      const tracks = stream.getTracks();
      tracks.forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
  }, []);

  return {
    videoRef,
    canvasRef,
    cameraError,
    startCamera,
    stopCamera,
  };
}
