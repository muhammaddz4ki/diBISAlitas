"use client";

import React from "react";
import Link from "next/link";
import { Home, Compass, AlertTriangle } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";

/**
 * Halaman fallback 404 bertema gelap (#090e17, #1B9981) untuk rute tak terduga,
 * mendukung dwibahasa ID / EN serta mode PWA Standalone.
 */
export default function NotFound() {
  const { language } = useLanguage();
  const isEn = language === "en";

  return (
    <main className="min-h-screen bg-[#090e17] text-slate-100 flex items-center justify-center px-6 py-16">
      <div className="max-w-md w-full rounded-3xl bg-white/[0.03] border border-white/10 p-8 text-center shadow-2xl space-y-6">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#1B9981]/15 border border-[#1B9981]/40 flex items-center justify-center text-[#1B9981]">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-[#1B9981]">
            404 - {isEn ? "Page Not Found" : "Halaman Tidak Ditemukan"}
          </p>
          <h1 className="text-2xl font-extrabold text-white">
            <span className="notranslate" translate="no">diBISAlitas</span>{" "}
            {isEn ? "Navigation" : "Navigasi"}
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            {isEn
              ? "The page you are looking for has moved or is not available in this view. Return to the home page to continue."
              : "Halaman yang Anda cari telah berpindah atau belum tersedia. Silakan kembali ke beranda untuk melanjutkan."}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-[#1B9981] hover:bg-[#15806c] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            {isEn ? "Back to Home" : "Kembali ke Beranda"}
          </Link>
          <Link
            href="/demo"
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Compass className="w-4 h-4" />
            {isEn ? "Open Demo" : "Buka Demo"}
          </Link>
        </div>
      </div>
    </main>
  );
}
