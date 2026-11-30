"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Smartphone, Monitor, Share, PlusSquare, CheckCircle2, Download } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstalled: boolean;
  isIOS: boolean;
}

/**
 * Modal panduan instalasi PWA dwibahasa (ID / EN) bertema gelap (#090e17, #1B9981)
 * untuk perangkat yang tidak mendukung `beforeinstallprompt` (mis. iOS Safari)
 * atau ketika aplikasi sudah terpasang.
 * Dirender melalui React Portal langsung ke document.body agar tidak terpotong oleh
 * header yang memiliki backdrop-blur/transform.
 */
export default function PWAInstallModal({
  isOpen,
  onClose,
  isInstalled,
  isIOS,
}: PWAInstallModalProps) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
      onClick={onClose}
    >
      <div
        className="relative my-auto w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-[#090e17] border border-white/15 shadow-2xl p-6 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={isEn ? "Close guide" : "Tutup panduan"}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-[#1B9981]/20 border border-[#1B9981]/40 flex items-center justify-center text-[#1B9981]">
            {isInstalled ? <CheckCircle2 className="w-6 h-6" /> : <Download className="w-6 h-6" />}
          </div>
          <div>
            <h2 id="pwa-install-title" className="text-lg font-bold text-white">
              {isInstalled
                ? isEn
                  ? "App Already Installed"
                  : "Aplikasi Sudah Terpasang"
                : isEn
                  ? "Install App"
                  : "Pasang Aplikasi"}{" "}
              <span className="notranslate text-[#1B9981]" translate="no">
                diBISAlitas
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              {isEn
                ? "Standalone PWA access for Mobile & Desktop"
                : "Akses PWA Standalone untuk HP & Laptop"}
            </p>
          </div>
        </div>

        {isInstalled ? (
          <div className="rounded-xl bg-[#1B9981]/10 border border-[#1B9981]/30 p-4 text-sm text-slate-200 space-y-2">
            <p>
              {isEn ? (
                <>
                  <span className="notranslate font-bold" translate="no">diBISAlitas</span> is already installed on your device. Open it from your Home Screen or App Launcher for full-screen standalone mode.
                </>
              ) : (
                <>
                  <span className="notranslate font-bold" translate="no">diBISAlitas</span> sudah terpasang di perangkat Anda. Buka langsung dari Layar Utama atau App Launcher untuk mode standalone layar penuh.
                </>
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            {isIOS ? (
              <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-[#1B9981]">
                  <Smartphone className="w-4 h-4" />
                  <span>{isEn ? "Safari (iPhone / iPad)" : "Safari (iPhone / iPad)"}</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-300 text-xs leading-relaxed">
                  <li>
                    {isEn ? "Tap the " : "Ketuk tombol "}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 text-white font-semibold">
                      <Share className="w-3 h-3" /> {isEn ? "Share" : "Bagikan"}
                    </span>
                    {isEn ? " icon in Safari's toolbar." : " di bilah menu Safari."}
                  </li>
                  <li>
                    {isEn ? "Scroll down and tap " : "Gulir ke bawah lalu pilih "}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 text-white font-semibold">
                      <PlusSquare className="w-3 h-3" /> {isEn ? "Add to Home Screen" : "Tambah ke Layar Utama"}
                    </span>
                    .
                  </li>
                  <li>
                    {isEn ? "Tap Add to finish installing." : "Ketuk Tambah untuk menyelesaikan pemasangan."}
                  </li>
                </ol>
              </div>
            ) : (
              <>
                <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-[#1B9981]">
                    <Smartphone className="w-4 h-4" />
                    <span>{isEn ? "Android (Chrome / Edge)" : "Android (Chrome / Edge)"}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isEn
                      ? "Open the browser menu (three dots) and tap 'Install app' or 'Add to Home screen'."
                      : "Buka menu browser (titik tiga di pojok kanan atas), lalu pilih 'Instal aplikasi' atau 'Tambahkan ke layar utama'."}
                  </p>
                </div>

                <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-[#1B9981]">
                    <Monitor className="w-4 h-4" />
                    <span>{isEn ? "Desktop (Chrome / Edge)" : "Laptop / PC (Chrome / Edge)"}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isEn
                      ? "Click the Install icon on the right side of the address bar, or open browser Menu -> Save and share -> Install page as app."
                      : "Klik ikon Instal di sebelah kanan bilah alamat URL, atau buka Menu browser -> Simpan dan bagikan -> Instal halaman sebagai aplikasi."}
                  </p>
                </div>
              </>
            )}
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-full bg-[#1B9981] hover:bg-[#15806c] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {isEn ? "Got it" : "Mengerti"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
