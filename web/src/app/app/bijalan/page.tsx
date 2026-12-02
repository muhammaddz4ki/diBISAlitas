"use client";
import LanguageSwitcher from "@/components/LanguageSwitcher";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Navigation } from "lucide-react";
import dynamic from "next/dynamic";
import { motion, Variants } from "framer-motion";

// Memastikan component menggunakan object navigator kamera hanya dirender di klien
const BijalanCameraDetector = dynamic(
  () => import("@/components/BijalanCameraDetector"),
  {
    ssr: false, loading: () => (
      <div className="w-full h-[400px] bg-slate-100 animate-pulse flex flex-col items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#2a9d8f]/30 border-t-[#2a9d8f] rounded-full animate-spin mb-4" />
        <p className="text-slate-400 font-medium text-[13px]">Menyiapkan Kamera AI...</p>
      </div>
    )
  }
);

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.1 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 26 } },
};

export default function BijalanScreen() {
  return (
    <div className="min-h-[100dvh] bg-[#f4f6fc] selection:bg-[#2a9d8f]/20 flex flex-col pb-4 relative overflow-x-hidden">

      {/* Header — Sticky 3D Neumorphism */}
      <div className="sticky top-0 z-50 px-6 pt-5 pb-5 bg-[#f4f6fc]/95 backdrop-blur-xl border-b border-white shadow-3d rounded-b-[2rem] shrink-0 mb-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] flex items-center justify-center shrink-0 bubble-3d text-white">
                <Navigation className="w-7 h-7 text-white drop-shadow-md" strokeWidth={2.5} />
              </div>
              <div className="min-w-0">
                <h1 className="text-[24px] font-black text-slate-800 tracking-tight leading-tight text-3d"><span className="notranslate" translate="no">BiJALAN</span> Indoor</h1>
                <p className="text-slate-500 text-[13px] leading-snug line-clamp-2 max-w-[190px] mt-0.5 text-3d">
                  Deteksi rintangan jalan secara real-time.
                </p>
              </div>
            </div>
            <LanguageSwitcher variant="pill" className="shrink-0" />
          </div>
          
          <Link
            href="/app/dashboard"
            aria-label="Kembali"
            className="w-10 h-10 flex items-center justify-center rounded-full bg-[#f4f6fc] shadow-[inset_2px_2px_5px_rgba(0,0,0,0.05),_inset_-3px_-3px_7px_rgba(255,255,255,1)] border border-white active:scale-95 transition-transform shrink-0 mt-2"
          >
            <ArrowLeft className="w-4 h-4 text-[#2a9d8f]" strokeWidth={3} />
          </Link>
        </div>
      </div>

      <main className="flex-1 w-full px-5 pt-4 relative z-20 flex flex-col gap-4 pb-4">

        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="flex flex-col gap-5"
        >
          {/* Camera Card */}
          <motion.div variants={itemVariants} className="bg-[#f4f6fc] rounded-[32px] p-2 shadow-3d border border-white overflow-hidden relative group">
            
            <div className="rounded-[24px] overflow-hidden relative w-full min-h-[430px] bg-slate-900 flex shadow-inner">
              {/* Render Kamera Asli */}
              <div className="relative z-10 w-full h-full flex flex-1">
                <BijalanCameraDetector />
              </div>
            </div>

          </motion.div>

        </motion.div>
      </main>
    </div>
  );
}
