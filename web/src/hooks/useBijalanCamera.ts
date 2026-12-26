import { useRef, useCallback, useState } from "react";

interface ZoomableMediaCapabilities extends MediaTrackCapabilities {
  zoom?: { min: number; max: number; step?: number };
}

export function useBijalanCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const facingModeRef = useRef<"environment" | "user">("environment");

  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      const tracks = stream.getTracks();
      tracks.forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (preferredMode?: "environment" | "user") => {
      const targetMode = preferredMode ?? facingModeRef.current;
      try {
        stopCamera();
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: targetMode,
            width: { ideal: 800 },
            height: { ideal: 600 },
            aspectRatio: { ideal: 4 / 3 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: false,
        });

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack && typeof videoTrack.getCapabilities === "function") {
        try {
          const caps = videoTrack.getCapabilities() as ZoomableMediaCapabilities;
          if (caps.zoom && Number.isFinite(caps.zoom.min)) {
            await videoTrack.applyConstraints({
              advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet],
            });
          }
        } catch {
          // Abaikan jika perangkat tidak mengizinkan pengaturan zoom hardware
        }
      }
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
  }, [stopCamera]);

  const toggleFacingMode = useCallback(() => {
    const nextMode = facingModeRef.current === "environment" ? "user" : "environment";
    facingModeRef.current = nextMode;
    setFacingMode(nextMode);
    startCamera(nextMode);
  }, [startCamera]);

  return {
    videoRef,
    canvasRef,
    cameraError,
    facingMode,
    toggleFacingMode,
    startCamera,
    stopCamera,
  };
}
