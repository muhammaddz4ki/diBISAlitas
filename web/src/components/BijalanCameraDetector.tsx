"use client";

import React, { useEffect, useRef } from "react";
import {
  AlertTriangle,
  Compass,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  OctagonAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useBijalanCamera } from "../hooks/useBijalanCamera";
import { useBijalanDinoDetection } from "../hooks/useBijalanDinoDetection";
import { useBijalanTTS } from "../hooks/useBijalanTTS";

export default function BijalanCameraDetector() {
  const { videoRef, startCamera, stopCamera } = useBijalanCamera();
  const { dinoResult, isModelLoading, loadError, detectDinoFrame } = useBijalanDinoDetection(videoRef, true);
  const { speakDinoGuidance, cancelTTS, baseSpeed, setBaseSpeed, isMuted, toggleMute } =
    useBijalanTTS();

  const animationFrameId = useRef<number>(0);
  const dinoWorkCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
      cancelTTS();
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [startCamera, stopCamera, cancelTTS]);

  useEffect(() => {
    if (isModelLoading) return;

    const renderLoop = () => {
      if (dinoWorkCanvasRef.current && videoRef.current) {
        detectDinoFrame(dinoWorkCanvasRef.current);
      }
      animationFrameId.current = requestAnimationFrame(renderLoop);
    };

    renderLoop();
    return () => {
      if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
      }
    };
  }, [isModelLoading, detectDinoFrame, videoRef]);

  useEffect(() => {
    if (dinoResult) {
      speakDinoGuidance(dinoResult);
    }
  }, [dinoResult, speakDinoGuidance]);

  const speedLabel = baseSpeed < 0.95 ? "Pelan" : baseSpeed > 1.2 ? "Cepat" : "Normal";
  const cycleSpeed = () => {
    if (baseSpeed < 0.95) setBaseSpeed(1.05);
    else if (baseSpeed <= 1.2) setBaseSpeed(1.3);
    else setBaseSpeed(0.85);
  };

  const res = dinoResult;
  const level: 0 | 1 | 2 = res?.hazardLevel ?? 0;
  const accent = level === 2 ? "#E11D48" : level === 1 ? "#D97706" : "#059669";

  const title = res?.headline ?? "Memindai Jalur Depan...";
  const spokenSubtitle = res?.subtitle ?? "Arahkan kamera ke depan, panduan suara akan aktif otomatis.";

  const ActionIcon =
    res?.recommendedAction === "berhenti"
      ? OctagonAlert
      : res?.recommendedAction === "geser_kiri"
      ? ArrowLeft
      : res?.recommendedAction === "geser_kanan"
      ? ArrowRight
      : ArrowUp;

  return (
    <div className="relative w-full h-[64vh] min-h-[430px] bg-slate-950 rounded-3xl overflow-hidden shadow-2xl ring-4 ring-[#00B894]/25 flex flex-col justify-center items-center">
      {/* Video Stream Kamera Utama */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-label="Kamera pemandu jalan BiJALAN aktif"
        className="absolute w-full h-full object-cover"
      />

      {/* Canvas Tersembunyi untuk Inferensi Full DINOv2 */}
      <canvas ref={dinoWorkCanvasRef} width={252} height={252} className="hidden" />

      {/* Kontrol Suara Aksesibel (Kanan Atas, Tombol Besar >= 44px) */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={`Kecepatan suara saat ini ${speedLabel}. Ketuk untuk mengubah.`}
          className="min-h-[44px] px-3.5 rounded-2xl bg-slate-900/85 hover:bg-slate-900 text-white border border-white/25 backdrop-blur-md text-xs font-extrabold shadow-lg active:scale-95 transition"
        >
          Suara: {speedLabel}
        </button>

        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={isMuted}
          aria-label={isMuted ? "Aktifkan panduan suara" : "Bisukan panduan suara"}
          title={isMuted ? "Aktifkan suara" : "Bisukan suara"}
          className={`w-11 h-11 rounded-2xl flex items-center justify-center border backdrop-blur-md shadow-lg active:scale-95 transition ${
            isMuted
              ? "bg-rose-600/95 text-white border-rose-300"
              : "bg-emerald-600/95 text-white border-emerald-300"
          }`}
        >
          {isMuted ? (
            <VolumeX className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Volume2 className="w-5 h-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Loading State Aksesibel */}
      {isModelLoading && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-md z-30 px-6 text-center"
        >
          <div className="w-12 h-12 border-4 border-[#00B894]/30 border-t-[#00B894] rounded-full animate-spin mb-4" />
          <p className="text-white font-bold tracking-wide text-base">
            Menyiapkan Pemandu Jalan AI...
          </p>
          <p className="text-slate-300 text-xs mt-1.5 max-w-xs">
            Mohon tunggu sebentar, kamera dan panduan suara sedang diaktifkan.
          </p>
        </div>
      )}

      {/* Pesan Error */}
      {loadError && (
        <div
          role="alert"
          className="absolute top-20 left-4 right-4 z-30 bg-rose-700 text-white text-sm font-bold p-3.5 rounded-2xl shadow-xl"
        >
          Gagal memuat AI: {loadError}
        </div>
      )}

      {/* Kartu Panduan Utama Ramah Disabilitas (Kontras Tinggi, Fokus pada Instruksi Suara & Arah) */}
      {!isModelLoading && (
        <div className="absolute bottom-3 left-3 right-3 z-20" role="status" aria-live="polite">
          <div
            className="bg-white/95 backdrop-blur-md rounded-3xl p-4 border-2"
            style={{
              borderColor: accent,
              boxShadow: `0 14px 40px -8px ${accent}66`,
            }}
          >
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${accent}1f` }}
                aria-hidden="true"
              >
                {level > 0 ? (
                  <AlertTriangle className="w-6 h-6" strokeWidth={2.5} style={{ color: accent }} />
                ) : (
                  <Compass className="w-6 h-6" strokeWidth={2.5} style={{ color: accent }} />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p
                  className="font-black text-[18px] leading-snug"
                  style={{ color: level > 0 ? accent : "#0f172a" }}
                >
                  {title}
                </p>
                <p className="text-slate-700 font-semibold text-[13px] leading-snug mt-1">
                  {spokenSubtitle}
                </p>
              </div>

              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${accent}1f` }}
                aria-hidden="true"
              >
                <ActionIcon className="w-6 h-6" strokeWidth={3} style={{ color: accent }} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
