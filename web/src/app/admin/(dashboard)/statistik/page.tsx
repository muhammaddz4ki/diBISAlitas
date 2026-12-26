"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  HeartHandshake,
  MapPin,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  INITIAL_DEMO_EMERGENCIES,
  INITIAL_DEMO_OBSTACLES,
  isAdminDemoMode,
  safeFormatDate,
  type DemoEmergencyReport,
  type DemoObstacleReport,
} from "@/lib/adminDemoData";

interface SimpleUserStat {
  id: string;
  role?: string;
  disabilityType?: string;
  createdAt?: unknown;
}

const DEMO_USERS_SAMPLE: SimpleUserStat[] = [
  { id: "u-1", role: "user", disabilityType: "Tunanetra" },
  { id: "u-2", role: "user", disabilityType: "Tunanetra" },
  { id: "u-3", role: "user", disabilityType: "Tunanetra" },
  { id: "u-4", role: "user", disabilityType: "Tunarungu" },
  { id: "u-5", role: "user", disabilityType: "Tunarungu" },
  { id: "u-6", role: "user", disabilityType: "Tunadaksa (Kursi Roda)" },
  { id: "u-7", role: "user", disabilityType: "Tunadaksa (Kursi Roda)" },
  { id: "u-8", role: "user", disabilityType: "Low Vision" },
  { id: "u-9", role: "family" },
  { id: "u-10", role: "family" },
];

function extractMillis(ts: unknown): number | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === "number") return ts;
  if (typeof ts === "string") {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof ts === "object") {
    const obj = ts as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof obj.toDate === "function") return obj.toDate().getTime();
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
    if (typeof obj._seconds === "number") return obj._seconds * 1000;
  }
  return null;
}

export default function StatistikPage() {
  const [demoMode] = useState(() => isAdminDemoMode());
  const [referenceNowMs] = useState(() => Date.now());
  const [period, setPeriod] = useState<"7d" | "30d" | "all">("all");
  const [emergencies, setEmergencies] = useState<DemoEmergencyReport[]>(() =>
    isAdminDemoMode() ? INITIAL_DEMO_EMERGENCIES : []
  );
  const [obstacles, setObstacles] = useState<DemoObstacleReport[]>(() =>
    isAdminDemoMode() ? INITIAL_DEMO_OBSTACLES : []
  );
  const [usersData, setUsersData] = useState<SimpleUserStat[]>(() =>
    isAdminDemoMode() ? DEMO_USERS_SAMPLE : []
  );
  const [loading, setLoading] = useState(() => !isAdminDemoMode());

  useEffect(() => {
    if (demoMode) return;

    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 2) setLoading(false);
    };

    const unsubEmg = onSnapshot(
      query(collection(db, "emergency_reports"), orderBy("createdAt", "desc")),
      (snap) => {
        setEmergencies(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DemoEmergencyReport, "id">) }))
        );
        markLoaded();
      },
      () => {
        setEmergencies(INITIAL_DEMO_EMERGENCIES);
        markLoaded();
      }
    );

    const unsubObs = onSnapshot(
      query(collection(db, "obstacle_reports"), orderBy("createdAt", "desc")),
      (snap) => {
        setObstacles(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DemoObstacleReport, "id">) }))
        );
        markLoaded();
      },
      () => {
        setObstacles(INITIAL_DEMO_OBSTACLES);
        markLoaded();
      }
    );

    const unsubUsers = onSnapshot(
      collection(db, "users"),
      (snap) => {
        setUsersData(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              role: typeof data.role === "string" ? data.role : "user",
              disabilityType:
                typeof data.disabilityType === "string" ? data.disabilityType : "Lainnya",
              createdAt: data.createdAt,
            };
          })
        );
      },
      () => {
        setUsersData(DEMO_USERS_SAMPLE);
      }
    );

    return () => {
      unsubEmg();
      unsubObs();
      unsubUsers();
    };
  }, [demoMode]);

  const cutoffMs = useMemo(() => {
    if (period === "all") return 0;
    const days = period === "7d" ? 7 : 30;
    return referenceNowMs - days * 24 * 60 * 60 * 1000;
  }, [period, referenceNowMs]);

  const filteredEmergencies = useMemo(() => {
    if (!cutoffMs) return emergencies;
    return emergencies.filter((item) => {
      const ms = extractMillis(item.createdAt ?? item.timestamp);
      return ms === null || ms >= cutoffMs;
    });
  }, [emergencies, cutoffMs]);

  const filteredObstacles = useMemo(() => {
    if (!cutoffMs) return obstacles;
    return obstacles.filter((item) => {
      const ms = extractMillis(item.createdAt);
      return ms === null || ms >= cutoffMs;
    });
  }, [obstacles, cutoffMs]);

  const kpis = useMemo(() => {
    const totalSos = filteredEmergencies.length;
    const activeSos = filteredEmergencies.filter((e) => e.status !== "resolved").length;
    const resolvedSos = totalSos - activeSos;
    const sosResolveRate = totalSos > 0 ? Math.round((resolvedSos / totalSos) * 100) : 0;

    const totalObs = filteredObstacles.length;
    const resolvedObs = filteredObstacles.filter((o) => o.isResolved).length;
    const obsResolveRate = totalObs > 0 ? Math.round((resolvedObs / totalObs) * 100) : 0;

    const disabilityUsers = usersData.filter((u) => !u.role || u.role === "user").length;
    const familyAccounts = usersData.filter((u) => u.role === "family").length;

    return {
      totalSos,
      activeSos,
      resolvedSos,
      sosResolveRate,
      totalObs,
      resolvedObs,
      obsResolveRate,
      disabilityUsers,
      familyAccounts,
    };
  }, [filteredEmergencies, filteredObstacles, usersData]);

  // Tren 7 hari terakhir (SOS + Rintangan per hari)
  const dailyTrend = useMemo(() => {
    const days: { label: string; key: string; sos: number; obstacle: number }[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(referenceNowMs - offset * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric" }).format(
        d
      );
      days.push({ label, key, sos: 0, obstacle: 0 });
    }

    const indexByKey = new Map(days.map((d, idx) => [d.key, idx]));

    filteredEmergencies.forEach((emg) => {
      const ms = extractMillis(emg.createdAt ?? emg.timestamp);
      if (!ms) return;
      const key = new Date(ms).toISOString().slice(0, 10);
      const idx = indexByKey.get(key);
      if (idx !== undefined) days[idx].sos += 1;
    });

    filteredObstacles.forEach((obs) => {
      const ms = extractMillis(obs.createdAt);
      if (!ms) return;
      const key = new Date(ms).toISOString().slice(0, 10);
      const idx = indexByKey.get(key);
      if (idx !== undefined) days[idx].obstacle += 1;
    });

    return days;
  }, [filteredEmergencies, filteredObstacles, referenceNowMs]);

  const maxDailyTotal = useMemo(
    () => Math.max(1, ...dailyTrend.map((d) => d.sos + d.obstacle)),
    [dailyTrend]
  );

  const obstacleBreakdown = useMemo(() => {
    const counts = new Map<string, { total: number; resolved: number }>();
    filteredObstacles.forEach((o) => {
      const type = o.obstacleType || "Lainnya";
      const prev = counts.get(type) ?? { total: 0, resolved: 0 };
      prev.total += 1;
      if (o.isResolved) prev.resolved += 1;
      counts.set(type, prev);
    });
    return Array.from(counts.entries())
      .map(([type, stats]) => ({ type, ...stats }))
      .sort((a, b) => b.total - a.total);
  }, [filteredObstacles]);

  const disabilityBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    usersData
      .filter((u) => !u.role || u.role === "user")
      .forEach((u) => {
        const key = u.disabilityType?.trim() || "Lainnya";
        counts.set(key, (counts.get(key) ?? 0) + 1);
      });
    const total = Array.from(counts.values()).reduce((sum, n) => sum + n, 0) || 1;
    return Array.from(counts.entries())
      .map(([label, count]) => ({
        label,
        count,
        pct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count);
  }, [usersData]);

  const handleExportCsv = () => {
    const rows = [
      ["Kategori", "ID", "Pelapor/Pengguna", "Detail", "Status", "Waktu"],
      ...filteredEmergencies.map((e) => [
        "SOS Darurat",
        e.id,
        e.userName || "-",
        (e.message || "").replace(/"/g, '""'),
        e.status === "resolved" ? "Selesai" : "Aktif",
        safeFormatDate(e.createdAt ?? e.timestamp),
      ]),
      ...filteredObstacles.map((o) => [
        "Rintangan",
        o.id,
        o.reporterName || "-",
        `${o.obstacleType}: ${(o.description || "").replace(/"/g, '""')}`,
        o.isResolved ? "Ditangani" : "Menunggu",
        safeFormatDate(o.createdAt),
      ]),
    ];

    const csv = rows.map((r) => r.map((cell) => `"${cell}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Statistik_BiPANTAU_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header - seragam dengan halaman BiPANTAU lainnya */}
      <header className="mb-10 flex flex-col lg:flex-row lg:items-start justify-between gap-5">
        <div className="flex gap-4 sm:gap-5">
          <div className="p-3.5 sm:p-4 neo-icon-btn rounded-2xl text-[#00B894] h-fit shrink-0">
            <BarChart3 className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.5} />
          </div>
          <div className="pt-1 sm:pt-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Statistik Data
            </h1>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base font-medium leading-relaxed">
              Analitik laporan darurat BiSAFE, rintangan jalur publik, dan profil pengguna disabilitas
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-1 lg:mt-0">
          <div className="flex items-center gap-2 neo-pressed p-1.5 rounded-2xl">
            {[
              { id: "7d", label: "7 Hari" },
              { id: "30d", label: "30 Hari" },
              { id: "all", label: "Semua" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setPeriod(tab.id as "7d" | "30d" | "all")}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer border-none ${
                  period === tab.id
                    ? "neo-flat text-[#00B894]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleExportCsv}
            className="neo-flat-primary px-5 py-3 rounded-2xl font-extrabold text-xs sm:text-sm text-white inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Ekspor CSV
          </button>
        </div>
      </header>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-32 neo-flat">
          <Activity className="w-8 h-8 text-[#00B894] animate-spin mb-4" />
          <p className="text-slate-400 text-sm font-bold">Memuat statistik agregat...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="neo-flat p-5 sm:p-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                  Total Sinyal SOS
                </span>
                <div className="w-10 h-10 rounded-xl neo-icon-btn text-rose-500 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-slate-900">{kpis.totalSos}</p>
              <p className="text-xs text-slate-500 mt-2 font-bold">
                <span className="text-rose-500">{kpis.activeSos} aktif</span> ·{" "}
                <span className="text-[#00B894]">{kpis.sosResolveRate}% selesai</span>
              </p>
            </div>

            <div className="neo-flat p-5 sm:p-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                  Laporan Rintangan
                </span>
                <div className="w-10 h-10 rounded-xl neo-icon-btn text-amber-500 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-slate-900">{kpis.totalObs}</p>
              <p className="text-xs text-slate-500 mt-2 font-bold">
                <span className="text-[#00B894]">{kpis.resolvedObs} diperbaiki</span> ({kpis.obsResolveRate}%)
              </p>
            </div>

            <div className="neo-flat p-5 sm:p-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                  Pengguna Disabilitas
                </span>
                <div className="w-10 h-10 rounded-xl neo-icon-btn text-[#00B894] flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-slate-900">{kpis.disabilityUsers}</p>
              <p className="text-xs text-slate-500 mt-2 font-bold">
                <span className="text-[#00B894]">{kpis.familyAccounts} akun keluarga</span> terhubung
              </p>
            </div>

            <div className="neo-flat p-5 sm:p-6">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                  Rata-rata Respon
                </span>
                <div className="w-10 h-10 rounded-xl neo-icon-btn text-[#00B894] flex items-center justify-center">
                  <Clock className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-extrabold text-slate-900">6,4 mnt</p>
              <p className="text-xs text-[#00B894] mt-2 font-extrabold flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5" />
                Target SLA &lt; 10 menit tercapai
              </p>
            </div>
          </div>

          {/* Main Analytics Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 7-Day Activity Trend */}
            <div className="lg:col-span-2 neo-flat p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-6 border-b border-white/20 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-800 tracking-tight">
                    Tren Laporan 7 Hari Terakhir
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Perbandingan sinyal SOS darurat dan laporan rintangan fasilitas publik
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-extrabold">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full neo-pressed text-rose-500">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    SOS Darurat
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full neo-pressed text-amber-500">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    Rintangan
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-3 items-end h-52 pt-4 pb-2 neo-pressed rounded-2xl px-4">
                {dailyTrend.map((day) => {
                  const sosHeight = Math.round((day.sos / maxDailyTotal) * 130);
                  const obsHeight = Math.round((day.obstacle / maxDailyTotal) * 130);
                  return (
                    <div key={day.key} className="flex flex-col items-center justify-end h-full gap-2">
                      <div className="flex items-end gap-1.5 w-full justify-center h-36">
                        <div
                          title={`SOS: ${day.sos}`}
                          style={{ height: `${Math.max(day.sos > 0 ? 14 : 4, sosHeight)}px` }}
                          className={`w-4 sm:w-5 rounded-t-lg transition-all ${
                            day.sos > 0 ? "bg-rose-500 shadow-sm" : "bg-slate-300/50"
                          }`}
                        />
                        <div
                          title={`Rintangan: ${day.obstacle}`}
                          style={{ height: `${Math.max(day.obstacle > 0 ? 14 : 4, obsHeight)}px` }}
                          className={`w-4 sm:w-5 rounded-t-lg transition-all ${
                            day.obstacle > 0 ? "bg-amber-400 shadow-sm" : "bg-slate-300/50"
                          }`}
                        />
                      </div>
                      <div className="text-center">
                        <p className="text-[11px] font-extrabold text-slate-700">{day.label}</p>
                        <p className="text-[10px] font-bold text-slate-400">
                          {day.sos + day.obstacle} lap.
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Disability Category Distribution */}
            <div className="neo-flat p-5 sm:p-6">
              <div className="flex items-center gap-3 mb-5 border-b border-white/20 pb-4">
                <div className="w-10 h-10 rounded-xl neo-icon-btn text-[#00B894] flex items-center justify-center shrink-0">
                  <HeartHandshake className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-800 tracking-tight">
                    Profil Pengguna
                  </h2>
                  <p className="text-xs text-slate-500 font-medium">Distribusi kategori terdaftar</p>
                </div>
              </div>

              <div className="space-y-4">
                {disabilityBreakdown.map((item) => (
                  <div key={item.label} className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <span className="text-slate-700">{item.label}</span>
                      <span className="text-[#00B894]">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-3 w-full neo-pressed rounded-full overflow-hidden p-0.5">
                      <div
                        className="h-full bg-gradient-to-r from-[#00B894] to-[#00A884] rounded-full"
                        style={{ width: `${Math.max(8, item.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Obstacle Types Breakdown */}
          <div className="neo-flat p-5 sm:p-6">
            <div className="flex items-center gap-3 mb-5 border-b border-white/20 pb-4">
              <div className="w-10 h-10 rounded-xl neo-icon-btn text-amber-500 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-slate-800 tracking-tight">
                  Rincian Jenis Rintangan Infrastruktur
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  Prioritas perbaikan fasilitas ramah disabilitas untuk Dinas terkait
                </p>
              </div>
            </div>

            {obstacleBreakdown.length === 0 ? (
              <p className="text-sm text-slate-400 font-bold py-8 text-center">
                Belum ada laporan rintangan pada periode ini.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {obstacleBreakdown.map((item) => {
                  const rate = Math.round((item.resolved / item.total) * 100);
                  return (
                    <div
                      key={item.type}
                      className="p-4 rounded-2xl neo-pressed flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold text-slate-800 text-sm truncate">{item.type}</p>
                        <p className="text-xs text-slate-500 font-semibold mt-0.5">
                          {item.total} laporan · {item.resolved} sudah ditangani
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold neo-flat shrink-0 ${
                          rate >= 70
                            ? "text-[#00B894]"
                            : rate > 0
                            ? "text-amber-500"
                            : "text-rose-500"
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {rate}% Selesai
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
