"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Bluetooth,
  BluetoothConnected,
  Compass,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  OctagonAlert,
  Ruler,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useBijalanCamera } from "../hooks/useBijalanCamera";
import { useBijalanDinoDetection } from "../hooks/useBijalanDinoDetection";
import { useBijalanTTS } from "../hooks/useBijalanTTS";
import { useBluetoothDistanceSensor, type BleHapticLevel } from "../hooks/useBluetoothDistanceSensor";
import { DINO_INPUT_SIZE } from "../utils/bijalanDinoProcessing";
import { useLanguage } from "@/lib/LanguageContext";

const emptySubscribe = () => () => {};

export default function BijalanCameraDetector() {
  const { language } = useLanguage();
  const isEn = language === "en";
  const { videoRef, cameraError, startCamera, stopCamera } = useBijalanCamera();
  const {
    dinoResult,
    isModelLoading,
    loadError,
    isCalibrated,
    calibrateAtDistance,
    detectDinoFrame,
  } = useBijalanDinoDetection(videoRef, true, language);
  const {
    speakDinoGuidance,
    speakAnnouncement,
    cancelTTS,
    baseSpeed,
    setBaseSpeed,
    isMuted,
    toggleMute,
  } = useBijalanTTS(language);
  const {
    distanceCm,
    isConnected: isBleConnected,
    isConnecting: isBleConnecting,
    errorMessage: bleError,
    connect: connectBle,
    disconnect: disconnectBle,
    sendHapticLevel,
  } = useBluetoothDistanceSensor();
  const isClientReady = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const dinoWorkCanvasRef = useRef<HTMLCanvasElement>(null);
  const wasBleConnectedRef = useRef(false);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
      cancelTTS();
    };
  }, [startCamera, stopCamera, cancelTTS]);

  useEffect(() => {
    if (isModelLoading) return;

    const timer = window.setInterval(() => {
      if (dinoWorkCanvasRef.current && videoRef.current) {
        detectDinoFrame(dinoWorkCanvasRef.current);
      }
    }, 140);

    return () => {
      window.clearInterval(timer);
    };
  }, [isModelLoading, detectDinoFrame, videoRef]);

  const res = dinoResult;
  const tofLevel: BleHapticLevel =
    isBleConnected && distanceCm !== null && distanceCm > 0
      ? distanceCm < 25
        ? 2
        : distanceCm < 50
        ? 1
        : 0
      : 0;
  const dinoLevel: BleHapticLevel = res?.hazardLevel ?? 0;
  const level: BleHapticLevel = tofLevel > dinoLevel ? tofLevel : dinoLevel;
  const tofOverrideActive = tofLevel > 0 && dinoLevel === 0;

  useEffect(() => {
    if (wasBleConnectedRef.current !== isBleConnected) {
      wasBleConnectedRef.current = isBleConnected;
      speakAnnouncement(
        isBleConnected
          ? isEn
            ? "BiJALAN ToF sensor connected."
            : "Sensor ToF BiJALAN terhubung."
          : isEn
          ? "BiJALAN ToF sensor disconnected."
          : "Sensor ToF BiJALAN terputus."
      );
    }
  }, [isBleConnected, isEn, speakAnnouncement]);

  useEffect(() => {
    if (isBleConnected) {
      sendHapticLevel(level);
    }
  }, [isBleConnected, level, sendHapticLevel]);

  useEffect(() => {
    if (!dinoResult) return;

    if (tofOverrideActive && distanceCm !== null) {
      const overrideText = isEn
        ? `Warning! Obstacle ${distanceCm} centimeters ahead.`
        : `Awas! Halangan ${distanceCm} sentimeter di depan.`;
      speakDinoGuidance(
        {
          ...dinoResult,
          hazardLevel: tofLevel,
          recommendedAction: tofLevel === 2 ? "berhenti" : dinoResult.recommendedAction,
          speechText: overrideText,
        },
        distanceCm
      );
      return;
    }

    speakDinoGuidance(dinoResult, distanceCm);
  }, [dinoResult, distanceCm, tofLevel, tofOverrideActive, isEn, speakDinoGuidance]);

  const speedLabel = isEn
    ? baseSpeed < 0.95
      ? "Slow"
      : baseSpeed > 1.2
      ? "Fast"
      : "Normal"
    : baseSpeed < 0.95
    ? "Pelan"
    : baseSpeed > 1.2
    ? "Cepat"
    : "Normal";
  const cycleSpeed = () => {
    if (baseSpeed < 0.95) setBaseSpeed(1.05);
    else if (baseSpeed <= 1.2) setBaseSpeed(1.3);
    else setBaseSpeed(0.85);
  };

  const handleCalibrate30 = () => {
    const ok = calibrateAtDistance(30);
    if (ok) {
      speakAnnouncement(
        isEn
          ? "30 centimeter distance calibration saved."
          : "Kalibrasi jarak 30 sentimeter berhasil disimpan."
      );
    } else {
      speakAnnouncement(
        isEn
          ? "Point camera at an object about 30 centimeters away, then tap again."
          : "Arahkan kamera ke benda sekitar 30 sentimeter lalu ketuk lagi."
      );
    }
  };

  const accent = level === 2 ? "#E11D48" : level === 1 ? "#D97706" : "#059669";

  const title = tofOverrideActive
    ? tofLevel === 2
      ? isEn
        ? `Stop! Obstacle ${distanceCm} cm`
        : `Berhenti! Halangan ${distanceCm} cm`
      : isEn
      ? `Caution! Object ${distanceCm} cm`
      : `Waspada! Benda ${distanceCm} cm`
    : res?.headline ?? (isEn ? "Scanning Path Ahead..." : "Memindai Jalur Depan...");
  const spokenSubtitle = tofOverrideActive
    ? isEn
      ? "Laser ToF sensor detected a close obstacle ahead."
      : "Sensor laser ToF mendeteksi halangan dekat di depan."
    : res?.subtitle ??
      (isEn
        ? "Point the camera forward, voice guidance will start automatically."
        : "Arahkan kamera ke depan, panduan suara akan aktif otomatis.");

  const ActionIcon =
    tofOverrideActive && tofLevel === 2
      ? OctagonAlert
      : res?.recommendedAction === "berhenti"
      ? OctagonAlert
      : res?.recommendedAction === "geser_kiri"
      ? ArrowLeft
      : res?.recommendedAction === "geser_kanan"
      ? ArrowRight
      : ArrowUp;

  return (
    <div
      translate="no"
      className="notranslate relative w-full h-[64vh] min-h-[430px] bg-slate-950 rounded-3xl overflow-hidden shadow-2xl ring-4 ring-[#00B894]/25 flex flex-col justify-center items-center"
    >
      {/* Video Stream Kamera Utama */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-label={isEn ? "BiJALAN walking guide camera active" : "Kamera pemandu jalan BiJALAN aktif"}
        className="absolute w-full h-full object-cover"
      />

      {/* Canvas Tersembunyi untuk Inferensi Unified DINOv2 */}
      <canvas ref={dinoWorkCanvasRef} width={DINO_INPUT_SIZE} height={DINO_INPUT_SIZE} className="hidden" />

      {/* Kontrol Kiri Atas: Sensor ToF BLE & Kalibrasi 30cm */}
      {isClientReady && (
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 max-w-[52%]">
          <button
            type="button"
            onClick={isBleConnected ? disconnectBle : connectBle}
            disabled={isBleConnecting}
            aria-pressed={isBleConnected}
            aria-label={
              isBleConnected
                ? isEn
                  ? "Disconnect BiJALAN ToF and vibration sensor"
                  : "Putuskan sensor ToF dan getar BiJALAN"
                : isEn
                ? "Connect BiJALAN ToF and vibration sensor via Bluetooth"
                : "Hubungkan sensor ToF dan getar BiJALAN lewat Bluetooth"
            }
            className={`min-h-[44px] px-3 rounded-2xl flex items-center gap-1.5 border backdrop-blur-md text-xs font-extrabold shadow-lg active:scale-95 transition ${
              isBleConnected
                ? "bg-teal-600/95 hover:bg-teal-700 text-white border-teal-300"
                : "bg-slate-900/85 hover:bg-slate-900 text-white border-white/25"
            } disabled:opacity-60`}
          >
            {isBleConnected ? (
              <BluetoothConnected className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Bluetooth className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isBleConnecting
                ? isEn
                  ? "Pairing..."
                  : "Menyambung..."
                : isBleConnected
                ? distanceCm !== null
                  ? `ToF ${distanceCm} cm`
                  : isEn
                  ? "ToF Ready"
                  : "ToF Aktif"
                : isEn
                ? "Connect ToF"
                : "Sensor ToF"}
            </span>
          </button>

          {!isCalibrated && (
            <button
              type="button"
              onClick={handleCalibrate30}
              aria-label={
                isEn
                  ? "30 centimeter distance calibration. Point at an object 30 centimeters away and tap."
                  : "Kalibrasi jarak 30 sentimeter. Arahkan ke benda sejauh 30 sentimeter lalu ketuk."
              }
              className="min-h-[44px] px-3 rounded-2xl flex items-center gap-1.5 bg-slate-900/85 hover:bg-slate-900 text-white border border-white/25 backdrop-blur-md text-xs font-extrabold shadow-lg active:scale-95 transition"
            >
              <Ruler className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{isEn ? "Calibrate 30cm" : "Kalibrasi 30cm"}</span>
            </button>
          )}
        </div>
      )}

      {/* Kontrol Suara Aksesibel (Kanan Atas, Tombol Besar >= 44px) */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={cycleSpeed}
          aria-label={
            isEn
              ? `Current voice speed ${speedLabel}. Tap to change.`
              : `Kecepatan suara saat ini ${speedLabel}. Ketuk untuk mengubah.`
          }
          className="min-h-[44px] px-3.5 rounded-2xl bg-slate-900/85 hover:bg-slate-900 text-white border border-white/25 backdrop-blur-md text-xs font-extrabold shadow-lg active:scale-95 transition"
        >
          {isEn ? `Voice: ${speedLabel}` : `Suara: ${speedLabel}`}
        </button>

        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={isMuted}
          aria-label={
            isMuted
              ? isEn
                ? "Unmute voice guidance"
                : "Aktifkan panduan suara"
              : isEn
              ? "Mute voice guidance"
              : "Bisukan panduan suara"
          }
          title={
            isMuted
              ? isEn
                ? "Unmute voice"
                : "Aktifkan suara"
              : isEn
              ? "Mute voice"
              : "Bisukan suara"
          }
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
            {isEn ? "Preparing AI Walking Guide..." : "Menyiapkan Pemandu Jalan AI..."}
          </p>
          <p className="text-slate-300 text-xs mt-1.5 max-w-xs">
            {isEn
              ? "Please wait a moment, camera and voice guidance are starting."
              : "Mohon tunggu sebentar, kamera dan panduan suara sedang diaktifkan."}
          </p>
        </div>
      )}

      {/* Pesan Error */}
      {(cameraError || loadError || bleError) && (
        <div
          role="alert"
          className="absolute top-20 left-4 right-4 z-30 bg-rose-700 text-white text-sm font-bold p-3.5 rounded-2xl shadow-xl"
        >
          {cameraError ??
            bleError ??
            (isEn ? `Failed to load AI: ${loadError}` : `Gagal memuat AI: ${loadError}`)}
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
