"use client";

import { useState } from "react";
import { AlertTriangle, Megaphone } from "lucide-react";
import { safeFormatDate } from "@/lib/adminDemoData";
import { useFamilyPortalData } from "@/hooks/useFamilyPortalData";

export default function KeluargaInfoPage() {
  const { obstacles, announcements } = useFamilyPortalData();
  const [activeTab, setActiveTab] = useState<"rintangan" | "pengumuman">("rintangan");

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <header className="mb-10 flex flex-col sm:flex-row sm:items-start justify-between gap-5">
        <div className="flex gap-4 sm:gap-5">
          <div className="p-3.5 sm:p-4 neo-icon-btn rounded-2xl text-[#00B894] h-fit shrink-0">
            <Megaphone className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.5} />
          </div>
          <div className="pt-1 sm:pt-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Rintangan & Info
            </h1>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base font-medium leading-relaxed">
              Pantau laporan rintangan trotoar dan pengumuman resmi pemerintah untuk keluarga
            </p>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 neo-pressed p-1.5 rounded-2xl self-start shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("rintangan")}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer border-none transition-all ${
              activeTab === "rintangan"
                ? "neo-flat text-[#00B894]"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            Rintangan Jalur ({obstacles.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("pengumuman")}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer border-none transition-all ${
              activeTab === "pengumuman"
                ? "neo-flat text-[#00B894]"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Megaphone className="w-4 h-4" />
            Pengumuman ({announcements.length})
          </button>
        </div>
      </header>

      {/* Content */}
      <div className="neo-flat p-5 sm:p-6">
        {activeTab === "rintangan" ? (
          <>
            <div className="flex items-center justify-between border-b border-white/20 pb-4 mb-6">
              <h2 className="font-extrabold text-lg text-slate-800 tracking-tight">
                Laporan Rintangan Jalur Publik
              </h2>
              <span className="text-xs font-extrabold neo-pressed text-amber-500 px-4 py-2 rounded-full">
                {obstacles.length} Laporan
              </span>
            </div>

            {obstacles.length === 0 ? (
              <div className="py-16 text-center neo-pressed rounded-2xl text-sm font-bold text-slate-500">
                Belum ada laporan rintangan terkini.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {obstacles.map((obs) => (
                  <div key={obs.id} className="p-4 rounded-2xl neo-pressed space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 text-sm">
                        {obs.obstacleType}
                      </span>
                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-extrabold neo-flat shrink-0 ${
                          obs.isResolved ? "text-[#00B894]" : "text-amber-500"
                        }`}
                      >
                        {obs.isResolved ? "Sudah Diperbaiki" : "Perlu Waspada"}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-600 leading-relaxed">
                      {obs.description}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-400">
                      {safeFormatDate(obs.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-white/20 pb-4 mb-6">
              <h2 className="font-extrabold text-lg text-slate-800 tracking-tight">
                Pengumuman Pemerintah & Layanan
              </h2>
              <span className="text-xs font-extrabold neo-pressed text-[#00B894] px-4 py-2 rounded-full">
                {announcements.length} Info
              </span>
            </div>

            {announcements.length === 0 ? (
              <div className="py-16 text-center neo-pressed rounded-2xl text-sm font-bold text-slate-500">
                Belum ada pengumuman resmi saat ini.
              </div>
            ) : (
              <div className="space-y-4">
                {announcements.map((ann) => (
                  <div key={ann.id} className="p-5 rounded-2xl neo-pressed space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-extrabold text-slate-900 text-base">{ann.title}</h3>
                      <span className="text-[11px] font-extrabold text-[#00B894] neo-flat px-3 py-1 rounded-full uppercase">
                        {ann.category}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-600 leading-relaxed">
                      {ann.content}
                    </p>
                    <p className="text-xs font-semibold text-slate-400">
                      {safeFormatDate(ann.createdAt)} · {ann.author || "Admin BiPANTAU"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
