"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Filter,
  History,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
} from "lucide-react";
import { motion, type Variants } from "framer-motion";
import { safeFormatDate } from "@/lib/adminDemoData";
import { useFamilyPortalData } from "@/hooks/useFamilyPortalData";

export default function KeluargaSosPage() {
  const { linkedMemberSos, activeSosCount, loadingMembers, resolveSos } = useFamilyPortalData();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");

  const getStatusBadge = (status?: string) => {
    const isCompleted =
      status?.toLowerCase() === "selesai" || status?.toLowerCase() === "resolved";

    if (isCompleted) {
      return (
        <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full neo-pressed text-slate-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span className="text-xs font-bold uppercase tracking-wider">Selesai Ditangani</span>
        </div>
      );
    }

    return (
      <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full neo-flat text-amber-500">
        <ShieldAlert className="w-3.5 h-3.5 animate-pulse" />
        <span className="text-xs font-bold uppercase tracking-wider">Butuh Pertolongan</span>
      </div>
    );
  };

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.08 },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 16 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 90, damping: 14 } },
  };

  const filteredReports = useMemo(() => {
    const queryStr = searchQuery.toLowerCase();
    return linkedMemberSos.filter((report) => {
      const nameMatch = (report.userName || "").toLowerCase().includes(queryStr);
      const phoneMatch = (report.userPhone || "").toLowerCase().includes(queryStr);
      const typeMatch = (report.disabilityType || "").toLowerCase().includes(queryStr);

      let statusMatch = true;
      const isCompleted =
        report.status?.toLowerCase() === "selesai" ||
        report.status?.toLowerCase() === "resolved";
      if (statusFilter === "Selesai") statusMatch = isCompleted;
      if (statusFilter === "Butuh Pertolongan") statusMatch = !isCompleted;

      return (nameMatch || phoneMatch || typeMatch) && statusMatch;
    });
  }, [linkedMemberSos, searchQuery, statusFilter]);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header (seragam dengan Riwayat Darurat Pemerintah) */}
      <header className="mb-10 flex flex-col sm:flex-row sm:items-start justify-between gap-5">
        <div className="flex gap-4 sm:gap-5">
          <div className="p-3.5 sm:p-4 neo-icon-btn rounded-2xl text-[#00B894] h-fit shrink-0">
            <ShieldAlert className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.5} />
          </div>
          <div className="pt-1 sm:pt-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              SOS Keluarga
            </h1>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base font-medium leading-relaxed">
              Pantau dan tindak lanjuti riwayat sinyal darurat dari anggota keluarga tertaut
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 mt-2 sm:mt-0">
          <div className="flex items-center gap-2.5 neo-pressed px-5 py-2.5 rounded-full">
            <span className="relative flex h-2.5 w-2.5">
              {activeSosCount > 0 && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  activeSosCount > 0 ? "bg-rose-500" : "bg-[#00B894]"
                }`}
              />
            </span>
            <span className="text-sm font-bold text-slate-600 tracking-wide">
              {activeSosCount > 0 ? `${activeSosCount} Butuh Bantuan` : "Semua Aman"}
            </span>
          </div>
        </div>
      </header>

      {/* Main Table Card (mengikuti struktur Riwayat Darurat Pemerintah) */}
      <div className="neo-flat p-4 sm:p-6 overflow-hidden">
        <div className="px-4 py-2 mb-4 flex flex-col lg:flex-row items-start lg:items-center justify-between border-b border-white/20 pb-4 gap-4">
          <div className="flex items-center gap-3 w-full lg:w-auto">
            <h2 className="font-extrabold text-lg text-slate-800 tracking-tight">
              Daftar Riwayat SOS
            </h2>
            <span className="text-xs font-bold neo-pressed text-[#00B894] px-4 py-2 rounded-full whitespace-nowrap">
              {filteredReports.length} Laporan
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
            <div className="relative w-full sm:w-64">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="h-4 w-4 text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Cari anggota atau nomor..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-2.5 rounded-xl neo-pressed border-none text-sm font-extrabold text-slate-700 focus:outline-none placeholder:text-slate-400"
              />
            </div>
            <div className="relative w-full sm:w-auto shrink-0">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto appearance-none pl-4 pr-10 py-2.5 rounded-xl neo-pressed border-none text-sm font-extrabold text-slate-700 focus:outline-none bg-transparent cursor-pointer"
              >
                <option value="Semua">Semua Status</option>
                <option value="Butuh Pertolongan">Butuh Pertolongan</option>
                <option value="Selesai">Selesai</option>
              </select>
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                <Filter className="h-4 w-4 text-slate-400" />
              </div>
            </div>
          </div>
        </div>

        {loadingMembers ? (
          <div className="flex flex-col gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="neo-flat h-[110px] lg:h-[82px] w-full rounded-2xl overflow-hidden shimmer"
              />
            ))}
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="p-16 text-center flex flex-col items-center neo-pressed rounded-3xl mt-4 border-none">
            <div className="w-16 h-16 neo-icon-btn rounded-2xl flex items-center justify-center mb-5 border-none">
              <History className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-slate-700 font-extrabold text-xl">Riwayat SOS Kosong</h3>
            <p className="text-slate-500 text-sm mt-1.5 font-bold max-w-md">
              Belum ada laporan darurat dari anggota keluarga yang tertaut sesuai filter saat ini.
            </p>
          </div>
        ) : (
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="flex flex-col gap-4"
          >
            {/* Header Row (Desktop Only) */}
            <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 items-center neo-flat px-6 py-4 mb-2">
              <div className="col-span-2 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                Waktu Kejadian
              </div>
              <div className="col-span-3 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                Anggota
              </div>
              <div className="col-span-2 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                Status
              </div>
              <div className="col-span-3 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                Titik Lokasi
              </div>
              <div className="col-span-2 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider text-right">
                Aksi
              </div>
            </div>

            {/* Data Rows */}
            {filteredReports.map((report) => {
              const isResolved =
                report.status?.toLowerCase() === "selesai" ||
                report.status?.toLowerCase() === "resolved";

              return (
                <motion.div
                  variants={itemVariants}
                  key={report.id}
                  className="neo-flat transition-all duration-300 hover:-translate-y-1 flex flex-col lg:grid lg:grid-cols-12 lg:items-center p-5 lg:px-6 lg:py-5 gap-5 lg:gap-4 border-none"
                >
                  {/* Waktu Kejadian */}
                  <div className="col-span-2">
                    <div className="flex lg:hidden text-[11px] font-extrabold text-slate-400 mb-1.5 uppercase tracking-wider">
                      Waktu Kejadian
                    </div>
                    <div className="flex items-center gap-2 text-slate-600 font-extrabold tracking-wide text-[13px]">
                      <Clock className="w-4 h-4 text-[#00B894] shrink-0" />
                      {safeFormatDate(report.createdAt ?? report.timestamp)}
                    </div>
                  </div>

                  {/* Anggota */}
                  <div className="col-span-3 min-w-0">
                    <div className="flex lg:hidden text-[11px] font-extrabold text-slate-400 mb-1.5 uppercase tracking-wider">
                      Anggota
                    </div>
                    <div className="font-extrabold text-slate-800 tracking-tight text-[14px]">
                      {report.userName || "Anggota Keluarga"}
                    </div>
                    <div className="text-xs font-bold text-[#00B894] mt-0.5">
                      {report.disabilityType}
                    </div>
                    {report.userPhone && (
                      <div className="text-xs font-bold text-slate-500 mt-0.5">
                        {report.userPhone}
                      </div>
                    )}
                  </div>

                  {/* Status */}
                  <div className="col-span-2">
                    <div className="flex lg:hidden text-[11px] font-extrabold text-slate-400 mb-2 uppercase tracking-wider">
                      Status
                    </div>
                    {getStatusBadge(report.status)}
                  </div>

                  {/* Titik Lokasi */}
                  <div className="col-span-3">
                    <div className="flex lg:hidden text-[11px] font-extrabold text-slate-400 mb-2 uppercase tracking-wider">
                      Titik Lokasi
                    </div>
                    <div className="flex flex-row lg:flex-col gap-2.5 lg:gap-2">
                      <span className="text-[12px] font-bold text-slate-500 font-mono neo-pressed px-3 py-1.5 rounded-lg w-fit">
                        Lat: {report.latitude?.toFixed(5) || "-"}
                      </span>
                      <span className="text-[12px] font-bold text-slate-500 font-mono neo-pressed px-3 py-1.5 rounded-lg w-fit">
                        Lng: {report.longitude?.toFixed(5) || "-"}
                      </span>
                    </div>
                  </div>

                  {/* Aksi */}
                  <div className="col-span-2 mt-2 lg:mt-0 flex items-center lg:justify-end gap-2.5">
                    <a
                      href={`https://www.google.com/maps?q=${report.latitude},${report.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 lg:flex-none inline-flex items-center justify-center gap-2 px-4 py-3 lg:py-2.5 neo-flat-primary rounded-xl font-bold text-sm transition-colors border-none hover:-translate-y-[2px]"
                    >
                      <MapPin className="w-4 h-4 shrink-0" />
                      Peta
                    </a>

                    {!isResolved ? (
                      <button
                        type="button"
                        onClick={() => resolveSos(report.id)}
                        title="Tandai sudah ditangani keluarga"
                        aria-label={`Tandai aman ${report.userName}`}
                        className="w-12 h-12 lg:w-11 lg:h-11 shrink-0 rounded-xl flex items-center justify-center font-bold neo-icon-btn text-[#00B894] border-none hover:text-white hover:bg-[#00B894] transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-5 h-5" />
                      </button>
                    ) : (
                      report.userPhone && (
                        <a
                          href={`tel:${report.userPhone}`}
                          title="Hubungi anggota keluarga"
                          className="w-12 h-12 lg:w-11 lg:h-11 shrink-0 rounded-xl flex items-center justify-center font-bold neo-icon-btn text-slate-500 hover:text-[#00B894] border-none transition-colors"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                      )
                    )}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>
    </div>
  );
}
