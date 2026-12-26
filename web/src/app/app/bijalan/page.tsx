"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Navigation,
  Sparkles,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
} from "lucide-react";
import { motion, Variants } from "framer-motion";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLanguage } from "@/lib/LanguageContext";
import { loadRegisteredFaces } from "@/utils/bijalanFaceRegistry";

const BijalanCameraDetector = dynamic(
  () => import("@/components/BijalanCameraDetector"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full bg-slate-950 flex flex-col items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#2a9d8f]/30 border-t-[#2a9d8f] rounded-full animate-spin mb-4" />
        <p className="text-slate-300 font-medium text-[13px]">Menyiapkan Kamera AI...</p>
      </div>
    ),
  }
);

const BijalanFaceRegistryView = dynamic(
  () => import("@/components/BijalanFaceRegistryView"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[360px] bg-[#f4f6fc] rounded-[28px] shadow-3d border border-white animate-pulse flex flex-col items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#2a9d8f]/30 border-t-[#2a9d8f] rounded-full animate-spin mb-4" />
        <p className="text-slate-500 font-medium text-[13px]">Menyiapkan Pendaftaran Wajah...</p>
      </div>
    ),
  }
);

type BijalanMode = "menu" | "camera" | "faces";

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 26 } },
};

const emptySubscribe = () => () => { };

export default function BijalanScreen() {
  const { language } = useLanguage();
  const isEn = language === "en";
  const [mode, setMode] = useState<BijalanMode>("menu");
  const [voiceSpeed, setVoiceSpeed] = useState<number>(1);
  const [isVoiceMuted, setIsVoiceMuted] = useState<boolean>(false);
  const isClientReady = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const registeredFaces = isClientReady ? loadRegisteredFaces() : [];

  const speedLabel = voiceSpeed < 0.75 ? "0.5x" : voiceSpeed > 1.5 ? "2x" : "1x";
  const cycleSpeed = () => {
    if (voiceSpeed < 0.75) setVoiceSpeed(1);
    else if (voiceSpeed <= 1.5) setVoiceSpeed(2);
    else setVoiceSpeed(0.5);
  };

  const toggleVoiceMute = () => {
    setIsVoiceMuted((prev) => {
      const next = !prev;
      if (next && typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  };

  return (
    <div className="h-full w-full bg-[#f4f6fc] selection:bg-[#2a9d8f]/20 flex flex-col relative overflow-hidden">
      {/* Header — Sticky 3D Neumorphism */}
      <div
        className={`sticky top-0 z-50 px-4 pt-5 pb-4 bg-[#f4f6fc]/95 backdrop-blur-xl border-b border-white shadow-3d rounded-b-[2rem] shrink-0 ${
          mode === "camera" ? "mb-0" : "mb-2"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === "menu" ? (
              <Link
                href="/app/dashboard"
                aria-label={isEn ? "Back to Dashboard" : "Kembali ke Beranda"}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-[#f4f6fc] shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),_inset_-3px_-3px_7px_rgba(255,255,255,1)] border border-white active:scale-95 transition-transform shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-[#2a9d8f]" strokeWidth={3} />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setMode("menu")}
                aria-label={isEn ? "Back to BiJALAN Menu" : "Kembali ke Menu BiJALAN"}
                className="w-9 h-9 flex items-center justify-center rounded-full bg-[#f4f6fc] shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),_inset_-3px_-3px_7px_rgba(255,255,255,1)] border border-white active:scale-95 transition-transform shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-[#2a9d8f]" strokeWidth={3} />
              </button>
            )}

            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] flex items-center justify-center shrink-0 bubble-3d text-white">
              <Navigation className="w-5 h-5 text-white drop-shadow-md" strokeWidth={2.5} />
            </div>

            <div className="min-w-0">
              <h1 className="text-[19px] font-black text-slate-800 tracking-tight leading-tight text-3d truncate">
                <span className="notranslate" translate="no">
                  BiJALAN
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {mode === "camera" && (
              <>
                <button
                  type="button"
                  onClick={cycleSpeed}
                  aria-label={
                    isEn
                      ? `Current voice speed ${speedLabel}. Tap to change.`
                      : `Kecepatan suara saat ini ${speedLabel}. Ketuk untuk mengubah.`
                  }
                  className="h-9 min-w-[38px] px-2.5 rounded-full bg-[#f4f6fc] shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),_inset_-3px_-3px_7px_rgba(255,255,255,1)] border border-white text-[11px] font-black text-slate-700 hover:text-[#2a9d8f] active:scale-95 transition"
                >
                  {speedLabel}
                </button>

                <button
                  type="button"
                  onClick={toggleVoiceMute}
                  aria-pressed={isVoiceMuted}
                  aria-label={
                    isVoiceMuted
                      ? isEn
                        ? "Unmute voice guidance"
                        : "Aktifkan panduan suara"
                      : isEn
                        ? "Mute voice guidance"
                        : "Bisukan panduan suara"
                  }
                  className={`w-9 h-9 rounded-full flex items-center justify-center border border-white active:scale-95 transition ${
                    isVoiceMuted
                      ? "bg-rose-500 text-white shadow-[0_4px_10px_rgba(244,63,94,0.35)]"
                      : "bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white shadow-[0_4px_10px_rgba(42,157,143,0.35)]"
                  }`}
                >
                  {isVoiceMuted ? (
                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </>
            )}

            <LanguageSwitcher variant="pill" className="shrink-0" />
          </div>
        </div>
      </div>

      <main
        className={
          mode === "camera"
            ? "flex-1 min-h-0 -mt-6 w-full relative z-20 overflow-hidden flex flex-col"
            : "flex-1 min-h-0 w-full px-5 pt-3 relative z-20 flex flex-col gap-4 pb-6 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none']"
        }
      >
        {mode === "menu" && (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="flex flex-col gap-4"
          >
            <motion.div variants={itemVariants} className="flex items-center justify-between px-1">
              <h2 className="font-extrabold text-slate-800 text-[16px] tracking-tight text-3d">
                {isEn ? "Select BiJALAN Feature" : "Pilih Menu BiJALAN"}
              </h2>
              <Sparkles className="w-4 h-4 text-[#2a9d8f]" strokeWidth={2.5} />
            </motion.div>

            {/* Menu 1: Langsung ke BiJALAN */}
            <motion.button
              variants={itemVariants}
              type="button"
              onClick={() => setMode("camera")}
              className="w-full text-left group active:scale-[0.98] transition-all"
            >
              <div className="bg-transparent p-4 rounded-[26px] shadow-3d shadow-3d-hover shadow-3d-active border border-white flex items-center gap-4 transition-all">
                <div className="w-14 h-14 bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] rounded-[18px] flex items-center justify-center shrink-0 bubble-3d text-white">
                  <Camera className="w-7 h-7 text-white drop-shadow-md" strokeWidth={2.4} />
                </div>

                <div className="flex-1 min-w-0 py-0.5">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-black text-slate-800 text-[16px] leading-snug text-3d">
                      {isEn ? "Start BiJALAN" : "Mulai BiJALAN"}
                    </h3>
                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-100/90 px-2 py-0.5 rounded-full border border-white">
                      {isEn ? "Navigation AI" : "Navigasi AI"}
                    </span>
                  </div>
                  <p className="text-slate-500 text-[12px] leading-relaxed font-medium">
                    {isEn
                      ? "Open walking guide camera for obstacles, distance, and registered people."
                      : "Buka kamera pemandu jalan untuk rintangan, jarak, dan kenalan terdaftar."}
                  </p>
                </div>

                <div className="w-10 h-10 rounded-full flex items-center justify-center shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),_inset_-3px_-3px_7px_rgba(255,255,255,1)] border border-white shrink-0 text-[#2a9d8f] group-hover:translate-x-0.5 transition-transform">
                  <ChevronRight className="w-5 h-5" strokeWidth={2.5} />
                </div>
              </div>
            </motion.button>

            {/* Menu 2: Daftarkan Wajah */}
            <motion.button
              variants={itemVariants}
              type="button"
              onClick={() => setMode("faces")}
              className="w-full text-left group active:scale-[0.98] transition-all"
            >
              <div className="bg-transparent p-4 rounded-[26px] shadow-3d shadow-3d-hover shadow-3d-active border border-white flex items-center gap-4 transition-all">
                <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-teal-500 rounded-[18px] flex items-center justify-center shrink-0 bubble-3d text-white">
                  <UserPlus className="w-7 h-7 text-white drop-shadow-md" strokeWidth={2.4} />
                </div>

                <div className="flex-1 min-w-0 py-0.5">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-black text-slate-800 text-[16px] leading-snug text-3d">
                      {isEn ? "Register Faces" : "Daftarkan Wajah"}
                    </h3>
                    <span className="text-[10px] font-black text-teal-700 bg-teal-100/90 px-2 py-0.5 rounded-full border border-white">
                      {registeredFaces.length}{" "}
                      {isEn ? "Saved" : "Tersimpan"}
                    </span>
                  </div>
                  <p className="text-slate-500 text-[12px] leading-relaxed font-medium">
                    {isEn
                      ? "Take a photo & save a name so BiJALAN says who is in front of you."
                      : "Foto dan simpan nama orang agar BiJALAN menyebut namanya bukan sekadar 'orang'."}
                  </p>
                </div>

                <div className="w-10 h-10 rounded-full flex items-center justify-center shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),_inset_-3px_-3px_7px_rgba(255,255,255,1)] border border-white shrink-0 text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                  <ChevronRight className="w-5 h-5" strokeWidth={2.5} />
                </div>
              </div>
            </motion.button>

            {/* Ringkasan Wajah Terdaftar */}
            <motion.div
              variants={itemVariants}
              className="mt-1 rounded-[24px] p-4 bg-[#f4f6fc] shadow-[inset_2px_2px_6px_rgba(163,177,198,0.22),_inset_-3px_-3px_7px_rgba(255,255,255,0.9)] border border-white space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#2a9d8f]" />
                  <span>
                    {isEn ? "Active Face Profiles" : "Profil Wajah Aktif"}
                  </span>
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  {registeredFaces.length} {isEn ? "people" : "orang"}
                </span>
              </div>

              {registeredFaces.length === 0 ? (
                <p className="text-xs text-slate-500 font-medium leading-relaxed">
                  {isEn
                    ? "No faces registered yet. Tap 'Register Faces' to capture a demo photo before starting BiJALAN."
                    : "Belum ada wajah terdaftar. Ketuk 'Daftarkan Wajah' untuk foto & simpan nama sebelum memulai BiJALAN."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {registeredFaces.map((face) => (
                    <span
                      key={face.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-800 shadow-sm"
                    >
                      {face.thumbnail && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={face.thumbnail}
                          alt={face.name}
                          className="w-5 h-5 rounded-full object-cover"
                        />
                      )}
                      <span>{face.name}</span>
                    </span>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}

        {mode === "camera" && (
          <div className="w-full h-full flex-1 bg-slate-950 overflow-hidden flex flex-col">
            <BijalanCameraDetector voiceSpeed={voiceSpeed} isVoiceMuted={isVoiceMuted} />
          </div>
        )}

        {mode === "faces" && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <BijalanFaceRegistryView onStartBijalan={() => setMode("camera")} />
          </motion.div>
        )}
      </main>
    </div>
  );
}
