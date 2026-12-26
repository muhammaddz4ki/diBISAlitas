"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Glasses,
  Image as ImageIcon,
  Info,
  Minimize2,
  Maximize2,
  RotateCcw,
  ScanText,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLanguage } from "@/lib/LanguageContext";
import { useBibaca } from "@/hooks/useBibaca";
import type { BibacaGuidanceStatus } from "@/utils/bibacaGuidance";

function getGuidanceVisual(status?: BibacaGuidanceStatus) {
  switch (status) {
    case "ready":
      return {
        accent: "#059669",
        frameBorder: "border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.4)]",
        Icon: CheckCircle2,
      };
    case "cut_left":
      return {
        accent: "#D97706",
        frameBorder: "border-amber-400",
        Icon: ArrowLeft,
      };
    case "cut_right":
      return {
        accent: "#D97706",
        frameBorder: "border-amber-400",
        Icon: ArrowRight,
      };
    case "cut_top":
      return {
        accent: "#D97706",
        frameBorder: "border-amber-400",
        Icon: ArrowUp,
      };
    case "cut_bottom":
      return {
        accent: "#D97706",
        frameBorder: "border-amber-400",
        Icon: ArrowDown,
      };
    case "too_close":
      return {
        accent: "#E11D48",
        frameBorder: "border-rose-400",
        Icon: Minimize2,
      };
    case "too_far":
      return {
        accent: "#D97706",
        frameBorder: "border-amber-400",
        Icon: Maximize2,
      };
    case "too_dark":
      return {
        accent: "#E11D48",
        frameBorder: "border-rose-400",
        Icon: Sun,
      };
    case "blurry":
      return {
        accent: "#D97706",
        frameBorder: "border-amber-400",
        Icon: Info,
      };
    default:
      return {
        accent: "#7C3AED",
        frameBorder: "border-white/45",
        Icon: ScanText,
      };
  }
}

export default function BibacaScreen() {
  const { language } = useLanguage();
  const isEn = language === "en";

  const {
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
  } = useBibaca(language);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  const speedLabel = speechRate < 0.75 ? "0.5x" : speechRate > 1.5 ? "2x" : "1x";
  const cycleSpeed = () => {
    if (speechRate < 0.75) setSpeechRate(1);
    else if (speechRate <= 1.5) setSpeechRate(2);
    else setSpeechRate(0.5);
  };

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const msg = isEn
        ? "Camera ready. Point at text for live reading."
        : "Kamera disiapkan. Arahkan ke tulisan untuk membaca otomatis.";
      const u = new SpeechSynthesisUtterance(msg);
      u.lang = isEn ? "en-US" : "id-ID";
      window.speechSynthesis.speak(u);
    }
    startCamera();
    return () => {
      stopCamera();
    };
  }, [isEn, startCamera, stopCamera]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    readFromFile(file);
    e.target.value = "";
  };

  const handleCopyText = async () => {
    if (!scannedText || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(scannedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Abaikan jika clipboard dibatasi browser
    }
  };

  const visual = getGuidanceVisual(guidance?.status);
  const GuidanceIcon = visual.Icon;

  const liveHeadline =
    guidance?.headline ??
    (isEn ? "Point Camera at Text" : "Arahkan Kamera ke Tulisan");
  const liveInstruction =
    guidance?.instruction ??
    (isEn
      ? "Auto-guide reads the visible page continuously from top to bottom."
      : "Panduan otomatis membaca halaman dari atas ke bawah secara kontinu.");

  return (
    <div className="h-full w-full bg-[#f4f6fc] selection:bg-purple-500/20 flex flex-col relative overflow-hidden">
      {/* Header — Sticky 3D Neumorphism */}
      <div className="sticky top-0 z-50 px-4 pt-5 pb-4 bg-[#f4f6fc]/95 backdrop-blur-xl border-b border-white shadow-3d rounded-b-[2rem] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/app/dashboard"
              aria-label={isEn ? "Back to Dashboard" : "Kembali ke Beranda"}
              className="w-9 h-9 flex items-center justify-center rounded-full bg-[#f4f6fc] shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),_inset_-3px_-3px_7px_rgba(255,255,255,1)] border border-white active:scale-95 transition-transform shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-purple-600" strokeWidth={3} />
            </Link>

            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-400 to-purple-600 flex items-center justify-center shrink-0 bubble-3d text-white">
              <Glasses className="w-5 h-5 text-white drop-shadow-md" strokeWidth={2.5} />
            </div>

            <div className="min-w-0">
              <h1 className="text-[19px] font-black text-slate-800 tracking-tight leading-tight text-3d truncate">
                <span className="notranslate" translate="no">
                  BiBACA
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={cycleSpeed}
              aria-label={
                isEn
                  ? `Voice speed ${speedLabel}. Tap to change.`
                  : `Kecepatan suara ${speedLabel}. Ketuk untuk ubah.`
              }
              className="h-9 min-w-[38px] px-2.5 rounded-full bg-[#f4f6fc] shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),_inset_-3px_-3px_7px_rgba(255,255,255,1)] border border-white text-[11px] font-black text-slate-700 hover:text-purple-600 active:scale-95 transition"
            >
              {speedLabel}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={isMuted}
              aria-label={
                isMuted
                  ? isEn
                    ? "Unmute voice"
                    : "Aktifkan suara"
                  : isEn
                  ? "Mute voice"
                  : "Bisukan suara"
              }
              className={`w-9 h-9 rounded-full flex items-center justify-center border border-white active:scale-95 transition ${
                isMuted
                  ? "bg-rose-500 text-white shadow-[0_4px_10px_rgba(244,63,94,0.35)]"
                  : "bg-gradient-to-br from-purple-500 to-purple-600 text-white shadow-[0_4px_10px_rgba(147,51,234,0.35)]"
              }`}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <LanguageSwitcher variant="pill" className="shrink-0" />
          </div>
        </div>
      </div>

      {/* Kamera Full Seukuran Layar HP Tanpa Scroll */}
      <main className="flex-1 min-h-0 -mt-6 w-full relative z-20 overflow-hidden flex flex-col bg-slate-950">
        {/* Top Bar di Atas Kamera (turun sedikit agar tidak tertutup sudut header) */}
        <div className="absolute top-8 left-3 right-3 z-30 flex items-center justify-between gap-2">
          <div className="bg-slate-950/75 backdrop-blur-md border border-white/20 px-3 py-1.5 rounded-full flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                isProcessing
                  ? "bg-amber-400 animate-pulse"
                  : capturedUrl
                  ? "bg-emerald-400"
                  : isAutoMode
                  ? "bg-purple-400 animate-pulse"
                  : "bg-slate-300"
              }`}
            />
            <span className="text-white text-[10px] font-extrabold tracking-wider uppercase">
              {isProcessing
                ? isEn
                  ? "READING..."
                  : "MEMBACA..."
                : capturedUrl
                ? isEn
                  ? "PHOTO LOCKED"
                  : "FOTO TERKUNCI"
                : isAutoMode
                ? "AUTO LIVE"
                : "MANUAL"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsAutoMode((v) => !v)}
            aria-pressed={isAutoMode}
            className={`min-h-[36px] px-3 rounded-full text-[11px] font-extrabold flex items-center gap-1.5 border backdrop-blur-md shadow-md active:scale-95 transition ${
              isAutoMode
                ? "bg-purple-600/90 text-white border-purple-300"
                : "bg-slate-900/80 text-white border-white/25"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isAutoMode ? "Auto: ON" : "Auto: OFF"}</span>
          </button>
        </div>

        {/* Video Stream Full Screen */}
        <div className="relative w-full h-full flex-1 flex flex-col items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            aria-label={
              isEn
                ? "Live camera for real-time text reading"
                : "Kamera langsung untuk membaca teks"
            }
            aria-hidden={!!capturedUrl}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />

          {capturedUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={capturedUrl}
              alt={isEn ? "Scanned page" : "Foto yang dipindai"}
              className="absolute inset-0 w-full h-full object-cover z-10"
            />
          )}

          {/* Bingkai Panduan Visual */}
          {isCameraReady && !capturedUrl && !isProcessing && (
            <div className="pointer-events-none absolute inset-0 z-20 px-4 pt-20 pb-48">
              <div
                className={`w-full h-full rounded-2xl border-2 border-dashed transition-colors duration-300 ${visual.frameBorder}`}
              />
              {guidance?.textCoverageBox && (
                <div
                  className="absolute rounded-lg border-2 border-purple-300/85 bg-purple-400/10 transition-all duration-300"
                  style={{
                    left: `${Math.max(0, guidance.textCoverageBox.x0Pct)}%`,
                    top: `${Math.max(0, guidance.textCoverageBox.y0Pct)}%`,
                    width: `${Math.min(
                      100,
                      Math.max(8, guidance.textCoverageBox.x1Pct - guidance.textCoverageBox.x0Pct)
                    )}%`,
                    height: `${Math.min(
                      100,
                      Math.max(6, guidance.textCoverageBox.y1Pct - guidance.textCoverageBox.y0Pct)
                    )}%`,
                  }}
                />
              )}
            </div>
          )}

          {!isCameraReady && !error && !capturedUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/85 z-20">
              <div className="w-10 h-10 border-4 border-purple-500/30 border-t-purple-500 rounded-full animate-spin mb-3" />
              <p className="text-white font-medium text-[13px]">
                {isEn ? "Accessing Camera..." : "Mengakses Kamera..."}
              </p>
            </div>
          )}

          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 z-30 p-6 text-center">
              <Info className="w-10 h-10 text-rose-500 mb-3" />
              <p className="text-white font-medium text-[13px]">{error}</p>
              <div className="mt-4 flex items-center gap-2">
                {capturedUrl ? (
                  <button
                    type="button"
                    onClick={reset}
                    className="px-4 py-2 bg-white/10 border border-white/30 rounded-full text-white text-[12px] font-bold active:scale-95 transition-transform"
                  >
                    {isEn ? "Back to Live" : "Kembali Live"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="px-4 py-2 bg-white/10 border border-white/30 rounded-full text-white text-[12px] font-bold active:scale-95 transition-transform"
                  >
                    {isEn ? "Try Again" : "Coba Lagi"}
                  </button>
                )}
              </div>
            </div>
          )}

          <AnimatePresence>
            {isProcessing && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-40 bg-purple-950/75 backdrop-blur-sm flex flex-col items-center justify-center"
              >
                <div className="w-12 h-12 border-4 border-white/30 border-t-white rounded-full animate-spin mb-4" />
                <p className="text-white font-bold tracking-widest text-[14px] uppercase mb-2">
                  {isEn ? "Reading Text..." : "Membaca Teks..."}
                </p>
                <div className="w-48 bg-white/20 rounded-full h-1.5 mb-1 overflow-hidden">
                  <div
                    className="bg-white h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${progress * 100}%` }}
                  />
                </div>
                <p className="text-white/80 text-[10px] font-bold">
                  {(progress * 100).toFixed(0)}%
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Overlay Bawah: Panduan Arah / Hasil Bacaan Live + Tombol Aksi */}
        <div className="absolute bottom-4 left-3 right-3 z-30 space-y-2.5">
          {!capturedUrl && !isProcessing && isAutoMode && (
            <div
              role="status"
              aria-live="polite"
              className="bg-white/95 backdrop-blur-md rounded-2xl px-3.5 py-2.5 border-2 shadow-xl flex items-center gap-3"
              style={{ borderColor: visual.accent }}
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${visual.accent}1f` }}
              >
                <GuidanceIcon
                  className="w-5 h-5"
                  strokeWidth={2.5}
                  style={{ color: visual.accent }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p
                  className="font-black text-[14px] leading-tight truncate"
                  style={{ color: visual.accent }}
                >
                  {liveHeadline}
                </p>
                <p className="text-slate-600 text-[11px] font-semibold leading-snug mt-0.5 line-clamp-2">
                  {liveInstruction}
                </p>
              </div>
            </div>
          )}

          {scannedText && (
            <div
              aria-live="polite"
              aria-atomic="true"
              className="bg-white/95 backdrop-blur-md rounded-3xl p-3.5 shadow-2xl border border-purple-200 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-black text-slate-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{isEn ? "Reading Result" : "Hasil Bacaan"}</span>
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 flex items-center gap-1 active:scale-95 transition"
                  >
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copied ? (isEn ? "Copied" : "Disalin") : isEn ? "Copy" : "Salin"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={reset}
                    className="px-2.5 py-1 rounded-full bg-purple-100 hover:bg-purple-200 text-[11px] font-bold text-purple-700 active:scale-95 transition"
                  >
                    {capturedUrl ? (isEn ? "Live" : "Live") : isEn ? "Clear" : "Hapus"}
                  </button>
                </div>
              </div>
              <div className="max-h-[120px] overflow-y-auto pr-1 text-left">
                <p className="text-[13px] text-slate-800 leading-relaxed font-semibold whitespace-pre-line">
                  {scannedText}
                </p>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />

          <div className="flex items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              aria-label={isEn ? "Choose from gallery" : "Pilih dari galeri"}
              className="w-12 h-12 bg-[#f4f6fc] border border-white rounded-full shadow-[0_4px_16px_rgba(0,0,0,0.45)] flex items-center justify-center active:scale-90 transition-transform disabled:opacity-50"
            >
              <ImageIcon className="w-5 h-5 text-purple-600" strokeWidth={2.4} />
            </button>

            {capturedUrl && !isProcessing ? (
              <button
                type="button"
                onClick={reset}
                aria-label={isEn ? "Back to live camera" : "Kembali ke kamera live"}
                className="w-14 h-14 bg-[#f4f6fc] rounded-full shadow-[0_4px_20px_rgba(0,0,0,0.55)] flex items-center justify-center active:scale-90 transition-transform border-4 border-white"
              >
                <div className="w-10 h-10 bg-purple-600 rounded-full flex items-center justify-center shadow-inner">
                  <RotateCcw className="w-5 h-5 text-white" />
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={captureAndRead}
                disabled={isProcessing || !isCameraReady}
                aria-label={isEn ? "Take picture & scan" : "Ambil foto & pindai"}
                className="w-14 h-14 bg-[#f4f6fc] rounded-full shadow-[0_4px_20px_rgba(0,0,0,0.55)] flex items-center justify-center active:scale-90 transition-transform disabled:opacity-50 border-4 border-white"
              >
                <div className="w-10 h-10 bg-purple-600 rounded-full flex items-center justify-center shadow-inner">
                  <ScanText className="w-5 h-5 text-white" />
                </div>
              </button>
            )}

            {scannedText ? (
              <button
                type="button"
                onClick={() => (isSpeaking ? stopSpeaking() : speak(scannedText))}
                aria-label={isSpeaking ? "Hentikan suara" : "Putar ulang suara"}
                className={`w-12 h-12 rounded-full border border-white shadow-[0_4px_16px_rgba(0,0,0,0.45)] flex items-center justify-center active:scale-90 transition-transform ${
                  isSpeaking ? "bg-rose-500 text-white" : "bg-purple-600 text-white"
                }`}
              >
                {isSpeaking ? (
                  <VolumeX className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>
            ) : (
              <div className="w-12 h-12" aria-hidden="true" />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
