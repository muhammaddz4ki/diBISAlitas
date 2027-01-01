"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
  Wifi,
} from "lucide-react";
import { useBijalanCamera } from "../hooks/useBijalanCamera";
import { useBijalanDinoDetection } from "../hooks/useBijalanDinoDetection";
import { useBijalanFaceRecognition } from "../hooks/useBijalanFaceRecognition";
import { useBijalanTTS } from "../hooks/useBijalanTTS";
import { useBluetoothDistanceSensor, type BleHapticLevel } from "../hooks/useBluetoothDistanceSensor";
import { DINO_INPUT_SIZE } from "../utils/bijalanDinoProcessing";
import { applyRecognizedPersonToDinoResult } from "../utils/bijalanDinoInference";
import { formatExpressionLabel } from "../utils/bijalanFaceRegistry";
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
    primaryFaceExpression,
    faceDiagnostics,
    isFaceModelReady,
    faceModelError,
    recognizeFaceFromVideo,
    getActiveRecognizedMatch,
    getActiveFaceExpression,
  } = useBijalanFaceRecognition(true);

  const resolveRecognizedPerson = useCallback(() => {
    const active = getActiveRecognizedMatch();
    if (active) {
      return {
        name: active.name,
        zone: active.zone,
        confidence: active.confidence,
        expression: active.expression,
        expressionConfidence: active.expressionConfidence,
      };
    }
    const expr = getActiveFaceExpression();
    if (expr) {
      return {
        zone: expr.zone,
        confidence: expr.confidence,
        expression: expr.expression,
        expressionConfidence: expr.confidence,
      };
    }
    return null;
  }, [getActiveFaceExpression, getActiveRecognizedMatch]);

  const {
    distanceCm,
    isConnected: isBleConnected,
    isConnecting: isBleConnecting,
    errorMessage: bleError,
    connectionMode,
    espHost,
    connect: connectBle,
    connectWifi,
    disconnect: disconnectBle,
    sendHapticLevel,
  } = useBluetoothDistanceSensor();
  const [showEspSettings, setShowEspSettings] = useState(false);
  const [espHostDraft, setEspHostDraft] = useState(espHost);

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
            expression: recognizedMatch.expression,
            expressionConfidence: recognizedMatch.expressionConfidence,
          }
          : primaryFaceExpression
            ? {
              zone: primaryFaceExpression.zone,
              confidence: primaryFaceExpression.confidence,
              expression: primaryFaceExpression.expression,
              expressionConfidence: primaryFaceExpression.confidence,
            }
            : null,
        language
      ),
    [dinoResult, recognizedMatch, primaryFaceExpression, language]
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

      {/* Kontrol Kiri Atas: Sensor ToF (ESP8266 Wi-Fi / BLE) & Kalibrasi 30cm */}
      {isClientReady && (
        <div className="absolute top-8 left-3 z-20 flex flex-wrap items-center gap-1.5 max-w-[60%]">
          <button
            type="button"
            onClick={isBleConnected ? disconnectBle : () => void connectWifi()}
            disabled={isBleConnecting}
            aria-pressed={isBleConnected}
            aria-label={
              isBleConnected
                ? isEn
                  ? "ToF sensor connected. Tap to disconnect"
                  : "Sensor ToF tersambung. Ketuk untuk memutuskan"
                : isEn
                  ? "Connect BiJALAN ToF sensor via Wi-Fi"
                  : "Hubungkan sensor ToF BiJALAN lewat Wi-Fi"
            }
            className={`min-h-[44px] px-3 rounded-2xl flex items-center gap-1.5 border backdrop-blur-md text-xs font-extrabold shadow-lg active:scale-95 transition ${isBleConnected
              ? "bg-teal-600/95 hover:bg-teal-700 text-white border-teal-300"
              : "bg-slate-900/85 hover:bg-slate-900 text-white border-white/25"
              } disabled:opacity-60`}
          >
            {isBleConnected && connectionMode === "ble" ? (
              <BluetoothConnected className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : connectionMode === "ble" ? (
              <Bluetooth className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Wifi className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isBleConnecting
                ? isEn
                  ? "ToF · Connecting..."
                  : "ToF · Menyambung..."
                : isBleConnected
                  ? isEn
                    ? "ToF · Connected"
                    : "ToF · Tersambung"
                  : isEn
                    ? "ToF · Not Connected"
                    : "ToF · Belum Konek"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEspSettings((prev) => {
                const next = !prev;
                if (next) setEspHostDraft(espHost);
                return next;
              });
            }}
            aria-expanded={showEspSettings}
            aria-label={isEn ? "ESP8266 Wi-Fi Settings" : "Atur IP ESP8266"}
            title={isEn ? "ESP8266 IP / BLE fallback" : "Atur IP ESP8266 / BLE"}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-slate-900/75 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-slate-800/90 active:scale-95"
          >
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>

          {showEspSettings && (
            <div className="absolute left-0 top-full mt-2 z-30 w-64 rounded-2xl border border-white/20 bg-slate-950/95 p-3 text-white shadow-2xl backdrop-blur-xl">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  {isEn ? "ESP8266 Wi-Fi Sensor" : "Sensor ESP8266 Wi-Fi"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowEspSettings(false)}
                  className="text-xs text-slate-400 hover:text-white"
                  aria-label="Tutup"
                >
                  ✕
                </button>
              </div>
              <p className="mb-2 text-[11px] leading-snug text-slate-300">
                {isEn
                  ? 'Connect to Wi-Fi "BiJALAN-Sensor" (default IP 192.168.4.1) or enter ESP8266 LAN IP.'
                  : 'Sambung ke Wi-Fi "BiJALAN-Sensor" (IP default 192.168.4.1) atau masukkan IP LAN ESP8266.'}
              </p>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={espHostDraft}
                  onChange={(e) => setEspHostDraft(e.target.value)}
                  placeholder="192.168.4.1"
                  className="w-full rounded-lg border border-white/20 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowEspSettings(false);
                    void connectWifi(espHostDraft);
                  }}
                  className="shrink-0 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  {isEn ? "Connect" : "Konek"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowEspSettings(false);
                  void connectBle();
                }}
                className="mt-2 w-full rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/10"
              >
                {isEn ? "Use Bluetooth BLE (ESP32 Fallback)" : "Mode Bluetooth BLE (Opsional)"}
              </button>
            </div>
          )}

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
                const exprLabel = m.expression
                  ? formatExpressionLabel(m.expression, language)
                  : "";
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
                        ? `${m.name}${exprLabel ? ` (${exprLabel})` : ""} · ${pct}% · ${zoneLabel}`
                        : `Dikenali: ${m.name}${exprLabel ? ` (${exprLabel})` : ""} · ${pct}% · ${zoneLabel}`}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : primaryFaceExpression ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 text-white text-xs font-extrabold border border-teal-400/50 shadow-lg backdrop-blur-md">
              <Users className="w-3.5 h-3.5 shrink-0 text-teal-300" aria-hidden="true" />
              <span>
                {isEn
                  ? `Person (${formatExpressionLabel(primaryFaceExpression.expression, "en")} ${Math.round(primaryFaceExpression.confidence * 100)}%) · ${primaryFaceExpression.zone === "kiri" ? "Left" : primaryFaceExpression.zone === "kanan" ? "Right" : "Front"}`
                  : `Orang (${formatExpressionLabel(primaryFaceExpression.expression, "id")} ${Math.round(primaryFaceExpression.confidence * 100)}%) · ${primaryFaceExpression.zone === "kiri" ? "Kiri" : primaryFaceExpression.zone === "kanan" ? "Kanan" : "Depan"}`}
              </span>
            </div>
          ) : faceModelError ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-900/85 text-white text-[11px] font-bold border border-rose-400/50 shadow-lg backdrop-blur-md">
              <Users className="w-3.5 h-3.5 shrink-0 text-rose-300" aria-hidden="true" />
              <span>{faceModelError}</span>
            </div>
          ) : !isFaceModelReady ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 text-white/95 text-[11px] font-bold border border-white/20 shadow-lg backdrop-blur-md">
              <Users className="w-3.5 h-3.5 shrink-0 text-teal-300" aria-hidden="true" />
              <span>
                {isEn ? "Loading face & expression AI..." : "Menyiapkan AI wajah & ekspresi..."}
              </span>
            </div>
          ) : registeredFaces.length > 0 ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/80 text-white/95 text-[11px] font-bold border border-white/20 shadow-lg backdrop-blur-md">
              <Users className="w-3.5 h-3.5 shrink-0 text-teal-300" aria-hidden="true" />
              <span>
                {faceDiagnostics.facesInFrame > 0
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
