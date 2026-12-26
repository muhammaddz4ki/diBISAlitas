"use client";

import React, { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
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
  UserCheck,
  Users,
} from "lucide-react";
import { useBijalanCamera } from "../hooks/useBijalanCamera";
import { useBijalanDinoDetection } from "../hooks/useBijalanDinoDetection";
import { useBijalanFaceRecognition } from "../hooks/useBijalanFaceRecognition";
import { useBijalanTTS } from "../hooks/useBijalanTTS";
import { useBluetoothDistanceSensor, type BleHapticLevel } from "../hooks/useBluetoothDistanceSensor";
import { DINO_INPUT_SIZE } from "../utils/bijalanDinoProcessing";
import { applyRecognizedPersonToDinoResult } from "../utils/bijalanDinoInference";
import { useLanguage } from "@/lib/LanguageContext";

const emptySubscribe = () => () => { };

interface BijalanCameraDetectorProps {
  voiceSpeed?: number;
  isVoiceMuted?: boolean;
}

export default function BijalanCameraDetector({
  voiceSpeed,
  isVoiceMuted,
}: BijalanCameraDetectorProps = {}) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const {
    videoRef,
    cameraError,
    facingMode,
    startCamera,
    stopCamera,
  } = useBijalanCamera();
  const {
    registeredFaces,
    recognizedMatch,
    recognizedMatches,
    faceDiagnostics,
    isFaceModelReady,
    recognizeFaceFromVideo,
    getActiveRecognizedMatch,
  } = useBijalanFaceRecognition(true);

  const resolveRecognizedPerson = useCallback(() => {
    const active = getActiveRecognizedMatch();
    if (!active) return null;
    return {
      name: active.name,
      zone: active.zone,
      confidence: active.confidence,
    };
  }, [getActiveRecognizedMatch]);

  const {
    distanceCm,
    isConnected: isBleConnected,
    isConnecting: isBleConnecting,
    errorMessage: bleError,
    connect: connectBle,
    disconnect: disconnectBle,
    sendHapticLevel,
  } = useBluetoothDistanceSensor();

  const {
    dinoResult,
    isModelLoading,
    loadError,
    isCalibrated,
    isAutoCalibratedByToF,
    calibrateAtDistance,
    detectDinoFrame,
  } = useBijalanDinoDetection(videoRef, true, language, resolveRecognizedPerson, {
    isConnected: isBleConnected,
    distanceCm,
  });
  const {
    speakDinoGuidance,
    speakAnnouncement,
    cancelTTS,
  } = useBijalanTTS(language, {
    baseSpeed: voiceSpeed,
    isMuted: isVoiceMuted,
  });
  const isClientReady = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const dinoWorkCanvasRef = useRef<HTMLCanvasElement>(null);
  const wasBleConnectedRef = useRef(false);
  const hasAnnouncedAutoCalRef = useRef(false);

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
        recognizeFaceFromVideo(videoRef.current);
      }
    }, 140);

    return () => {
      window.clearInterval(timer);
    };
  }, [isModelLoading, detectDinoFrame, recognizeFaceFromVideo, videoRef]);

  const res = useMemo(
    () =>
      applyRecognizedPersonToDinoResult(
        dinoResult,
        recognizedMatch
          ? {
            name: recognizedMatch.name,
            zone: recognizedMatch.zone,
            confidence: recognizedMatch.confidence,
          }
          : null,
        language
      ),
    [dinoResult, recognizedMatch, language]
  );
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
    if (isAutoCalibratedByToF && !hasAnnouncedAutoCalRef.current) {
      hasAnnouncedAutoCalRef.current = true;
      speakAnnouncement(
        isEn
          ? "Automatic camera calibration with ToF sensor active."
          : "Kalibrasi kamera otomatis dengan sensor ToF aktif."
      );
    }
    if (!isBleConnected) {
      hasAnnouncedAutoCalRef.current = false;
    }
  }, [isAutoCalibratedByToF, isBleConnected, isEn, speakAnnouncement]);

  useEffect(() => {
    if (isBleConnected) {
      sendHapticLevel(level);
    }
  }, [isBleConnected, level, sendHapticLevel]);

  useEffect(() => {
    if (!res) return;

    if (tofOverrideActive && distanceCm !== null) {
      const overrideText = isEn
        ? `Warning! Obstacle ${distanceCm} centimeters ahead.`
        : `Awas! Halangan ${distanceCm} sentimeter di depan.`;
      speakDinoGuidance(
        {
          ...res,
          hazardLevel: tofLevel,
          recommendedAction: tofLevel === 2 ? "berhenti" : res.recommendedAction,
          speechText: overrideText,
        },
        distanceCm
      );
      return;
    }

    speakDinoGuidance(res, distanceCm);
  }, [res, distanceCm, tofLevel, tofOverrideActive, isEn, speakDinoGuidance]);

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
      className="notranslate relative w-full h-full bg-slate-950 overflow-hidden flex flex-col justify-center items-center"
    >
      {/* Video Stream Kamera Utama Full Layar */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-label={isEn ? "BiJALAN walking guide camera active" : "Kamera pemandu jalan BiJALAN aktif"}
        className={`absolute inset-0 w-full h-full object-cover ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
      />

      {/* Canvas Tersembunyi untuk Inferensi Unified DINOv2 */}
      <canvas ref={dinoWorkCanvasRef} width={DINO_INPUT_SIZE} height={DINO_INPUT_SIZE} className="hidden" />

      {/* Kontrol Kiri Atas: Sensor ToF BLE & Kalibrasi 30cm */}
      {isClientReady && (
        <div className="absolute top-8 left-3 z-20 flex flex-wrap items-center gap-2 max-w-[56%]">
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
            className={`min-h-[44px] px-3 rounded-2xl flex items-center gap-1.5 border backdrop-blur-md text-xs font-extrabold shadow-lg active:scale-95 transition ${isBleConnected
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
                    ? isAutoCalibratedByToF
                      ? `ToF ${distanceCm} cm · Auto`
                      : `ToF ${distanceCm} cm`
                    : isEn
                      ? "ToF Ready"
                      : "ToF Aktif"
                  : isEn
                    ? "Connect ToF"
                    : "Sensor ToF"}
            </span>
          </button>

          {!isCalibrated && !isBleConnected && (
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
        <div className="absolute bottom-4 left-3 right-3 z-20 space-y-2" role="status" aria-live="polite">
          {recognizedMatches.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {recognizedMatches.map((m) => {
                const pct = Math.round(m.confidence * 100);
                const zoneLabel = isEn
                  ? m.zone === "kiri"
                    ? "Left"
                    : m.zone === "kanan"
                      ? "Right"
                      : "Front"
                  : m.zone === "kiri"
                    ? "Kiri"
                    : m.zone === "kanan"
                      ? "Kanan"
                      : "Depan";
                return (
                  <div
                    key={m.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-teal-600/95 text-white text-xs font-extrabold border border-teal-300 shadow-lg backdrop-blur-md"
                  >
                    <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {isEn
                        ? `${m.name} · ${pct}% · ${zoneLabel}`
                        : `Dikenali: ${m.name} · ${pct}% · ${zoneLabel}`}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : registeredFaces.length > 0 ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 text-white/95 text-[11px] font-bold border border-white/20 shadow-lg backdrop-blur-md">
              <Users className="w-3.5 h-3.5 shrink-0 text-teal-300" aria-hidden="true" />
              <span>
                {!isFaceModelReady
                  ? isEn
                    ? "Loading face AI..."
                    : "Menyiapkan AI wajah..."
                  : faceDiagnostics.facesInFrame > 0
                    ? isEn
                      ? `Face seen, not matched (${faceDiagnostics.closestDistance ?? "-"})`
                      : `Wajah terlihat, belum cocok (jarak: ${faceDiagnostics.closestDistance ?? "-"})`
                    : isEn
                      ? `Scanning faces (${registeredFaces.length} saved)`
                      : `Mencari wajah (${registeredFaces.length} terdaftar)`}
              </span>
            </div>
          ) : null}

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
