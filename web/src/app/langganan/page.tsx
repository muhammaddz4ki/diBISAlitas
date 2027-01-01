"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  Minus,
  Sparkles,
  ShieldCheck,
  Users,
  Building2,
  Landmark,
  HeartHandshake,
  Cpu,
  Headphones,
  ArrowRight,
  Lock,
  Globe,
  CheckCircle2,
  X,
  FileText,
  BadgeCheck,
  Code,
  BarChart,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import { useLanguage } from "@/lib/LanguageContext";

type SegmentTab = "b2c" | "b2b";

interface InquiryPlan {
  id: string;
  name: string;
  priceLabel: string;
  subPrice?: string;
  ctaLabel: string;
  type: "b2c-pro" | "b2b-trial" | "b2b-proposal" | "hardware";
}

const CITIZEN_BENEFITS = [
  {
    title: "Aplikasi Web diBISAlitas PWA (100% Offline-First)",
    desc: "Akses penuh fitur inti tanpa perlu kuota internet setelah terpasang.",
  },
  {
    title: "biJALAN (Mode Kamera Edge AI)",
    desc: "Deteksi rintangan pejalan kaki berbasis Edge AI (YOLOv8n) langsung di perangkat.",
  },
  {
    title: "biBACA (Pemindai Teks & Suara)",
    desc: "Pemindai teks cetak, label obat, dan rambu jalan (Tesseract.js OCR) dengan pembacaan suara Bahasa Indonesia.",
  },
  {
    title: "biSAPA & biPINTAR",
    desc: "Penerjemah isyarat dua arah dengan Avatar 3D BISINDO (Rian POLMAN), kamus, serta kelas & kuis interaktif BISINDO dan Hijaiyah.",
  },
  {
    title: "biSAFE (Dasar)",
    desc: "Tombol darurat SOS satu sentuhan dengan pengiriman koordinat GPS via SMS native.",
  },
  {
    title: "Komunitas & Peta Aksesibilitas",
    desc: "Pelaporan rintangan trotoar (crowdsourcing) dan akses forum komunitas disabilitas.",
  },
  {
    title: "Privasi Penuh (Zero-Cloud Video)",
    desc: "Seluruh pemrosesan kamera dilakukan lokal di perangkat sesuai UU PDP No. 27/2022.",
  },
];

const FAMILY_PRO_BENEFITS = [
  {
    title: "Semua fitur paket Citizen (Gratis)",
    desc: "Mencakup 6 modul inti PWA offline, Edge AI, OCR, Avatar 3D BISINDO, dan SOS dasar.",
  },
  {
    title: "Companion Portal (Live GPS Tracking)",
    desc: "Pemantauan lokasi pejalan kaki secara langsung beserta riwayat rute perjalanan (trip route history).",
  },
  {
    title: "Notifikasi Jatuh Otomatis (biSAFE Watchdog)",
    desc: "Peringatan darurat otomatis ke dashboard keluarga jika terdeteksi benturan keras (>2.8g) disertai ketidakaktifan 10 detik.",
  },
  {
    title: "Monitoring Baterai Wearable",
    desc: "Pantau status daya sensor biJALAN secara jarak jauh agar tidak kehabisan baterai di jalan.",
  },
  {
    title: "Keamanan & Privasi Terenkripsi",
    desc: "Dilindungi persetujuan kriptografi 2FA, enkripsi AES-256, dan penghapusan data lokasi otomatis setelah 48 jam (auto-purge).",
  },
];

const B2C_COMPARISON_ROWS: {
  label: string;
  citizen: string | boolean;
  familyPro: string | boolean;
}[] = [
  { label: "Harga", citizen: "Rp 0 / bulan", familyPro: "Rp 29.000 / bulan" },
  { label: "6 Modul Inti PWA (Offline Edge AI)", citizen: true, familyPro: true },
  { label: "Deteksi Rintangan, OCR & Avatar 3D BISINDO", citizen: true, familyPro: true },
  { label: "Privasi Lokal (Zero-Cloud Video)", citizen: true, familyPro: true },
  { label: "Koneksi ke biJALAN Wearable Kit (Web BLE)", citizen: true, familyPro: true },
  { label: "Tombol SOS Manual via SMS GPS", citizen: true, familyPro: true },
  { label: "Companion Portal & Live GPS Tracking Keluarga", citizen: false, familyPro: true },
  { label: "Riwayat Rute Perjalanan (Trip History)", citizen: false, familyPro: true },
  { label: "Notifikasi Deteksi Jatuh Otomatis ke Keluarga", citizen: false, familyPro: true },
  { label: "Monitoring Baterai Sensor Jarak Jauh", citizen: false, familyPro: true },
  { label: "Enkripsi AES-256, 2FA & Auto-Purge 48 Jam", citizen: false, familyPro: true },
];

const B2B_PLANS = [
  {
    id: "cloud-core",
    name: "Cloud Core",
    tag: "Self-Serve Web Compliance",
    price: "USD 14",
    period: "/ bulan",
    idrEstimate: "~Rp 250.000 / bulan",
    billingNote: "Kontrak tahunan, dibayar bulanan",
    audience: "UMKM, portal kampus (.ac.id), sekolah (.sch.id), yayasan (.or.id), dan website skala kecil–menengah.",
    icon: Code,
    iconGradient: "bg-gradient-to-br from-blue-400 to-blue-600 shadow-[0_8px_20px_rgba(59,130,246,0.35)]",
    badgeClass: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20",
    highlighted: false,
    ctaLabel: "Coba Gratis 30 Hari",
    ctaType: "b2b-trial" as const,
    features: [
      "Uji Coba Gratis 30 Hari (30-day free Cloud API audit trial)",
      "Accessibility Cloud API: Skrip ringan dengan client-side DOM mutation engine untuk perbaikan WCAG 2.1 AA nyata (bukan overlay palsu)",
      "Immutable DOM Audit Log: Catatan audit transparan untuk kepatuhan UU No. 8/2016",
      "Self-Serve Onboarding: Pemasangan cepat dan mandiri untuk 1 domain organisasi",
    ],
  },
  {
    id: "cloud-enterprise",
    name: "Cloud Enterprise",
    tag: "Paling Direkomendasikan (B2B)",
    price: "USD 49",
    period: "/ bulan",
    idrEstimate: "~Rp 877.000 / bulan",
    billingNote: "Kontrak tahunan, dibayar bulanan",
    audience: "Perbankan, FinTech, e-commerce, korporasi besar, dan portal layanan publik dengan trafik tinggi.",
    icon: Building2,
    iconGradient: "bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] shadow-[0_8px_20px_rgba(42,157,143,0.4)]",
    badgeClass: "bg-[#2a9d8f]/15 text-[#2a9d8f] dark:text-[#4fd1c5] border border-[#2a9d8f]/25",
    highlighted: true,
    ctaLabel: "Coba Gratis 30 Hari",
    ctaType: "b2b-trial" as const,
    features: [
      "Semua fitur dari paket Cloud Core",
      "Integrasi Widget Avatar 3D BISINDO (Rian POLMAN): Terjemahan bahasa isyarat interaktif langsung di website institusi",
      "Laporan Audit Kepatuhan Berkala: Before/after scan fix rate dan laporan kuartalan siap audit",
      "Dedicated Account Manager & Priority Support via WhatsApp/Slack dengan SLA tinggi",
    ],
  },
  {
    id: "csr-healthcare",
    name: "Corporate CSR & Healthcare",
    tag: "Dampak ESG & Layanan Publik",
    price: "Rp 15.000.000",
    period: "/ tahun",
    idrEstimate: "~$838 / tahun",
    billingNote: "Pembayaran tahunan (upfront)",
    audience: "Rumah sakit, klinik, BUMN, dan divisi CSR/ESG perusahaan swasta.",
    icon: HeartHandshake,
    iconGradient: "bg-gradient-to-br from-purple-400 to-purple-600 shadow-[0_8px_20px_rgba(168,85,247,0.35)]",
    badgeClass: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20",
    highlighted: false,
    ctaLabel: "Hubungi Tim / Ajukan Proposal",
    ctaType: "b2b-proposal" as const,
    features: [
      "Subsidi 30–40 Unit biJALAN Wearable Kit atas nama CSR perusahaan dengan pelacakan distribusi transparan",
      "Akses Layanan Loket biSAPA: Komunikasi isyarat BISINDO dua arah (frasa medis/layanan publik)",
      "Audit Aksesibilitas Website Institusi lengkap untuk portal korporasi/rumah sakit",
      "Workshop & Co-Design Inklusi bersama staf layanan disabilitas dan komunitas lokal",
      "Sertifikat & Laporan Dampak ESG selaras dengan target UN SDGs (3, 4, 8, 10, 11, dan 17)",
    ],
  },
  {
    id: "city-gis",
    name: "City GIS License (biPANTAU)",
    tag: "Smart City / B2G",
    price: "Rp 24.000.000",
    period: "/ tahun",
    idrEstimate: "~$1.341 / tahun",
    billingNote: "Tersedia jalur pengadaan resmi LKPP e-Katalog",
    audience: "Pemerintah Kota/Kabupaten (Dinas PUPR, Dishub, Dinsos, Bappeda, Smart City).",
    icon: BarChart,
    iconGradient: "bg-gradient-to-br from-amber-400 to-orange-500 shadow-[0_8px_20px_rgba(245,158,11,0.35)]",
    badgeClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20",
    highlighted: false,
    ctaLabel: "Hubungi Tim / Ajukan Proposal",
    ctaType: "b2b-proposal" as const,
    features: [
      "Dashboard biPANTAU Command Center: Peta GIS interaktif (Leaflet) dengan heatmap kerusakan trotoar & rintangan real-time",
      "Portal biKELOLA: Moderasi laporan warga, riwayat darurat, dan pengumuman kota",
      "Data Anonim Berbasis Bukti: Anonimisasi klaster grid 50 meter (patuh UU PDP) sebagai dasar penyusunan anggaran APBD",
      "Pelaporan Siklus Perbaikan 60 Hari terintegrasi untuk Dinas PUPR",
      "Onboarding & Pelatihan Operasional Staf Pemda untuk dashboard GIS",
    ],
  },
];

const B2B_COMPARISON_ROWS: {
  label: string;
  core: string | boolean;
  enterprise: string | boolean;
  csr: string | boolean;
  city: string | boolean;
}[] = [
  {
    label: "Harga",
    core: "USD 14 / bln (~Rp 250 rb)",
    enterprise: "USD 49 / bln (~Rp 877 rb)",
    csr: "Rp 15 jt / thn (~$838)",
    city: "Rp 24 jt / thn (~$1.341)",
  },
  {
    label: "Skema Tagihan",
    core: "Bulanan (kontrak tahunan)",
    enterprise: "Bulanan (kontrak tahunan)",
    csr: "Tahunan (upfront)",
    city: "Lisensi Tahunan (LKPP)",
  },
  {
    label: "Uji Coba Gratis 30 Hari",
    core: true,
    enterprise: true,
    csr: false,
    city: "Pilot Kota",
  },
  {
    label: "Audit & Perbaikan Web WCAG 2.1 AA",
    core: true,
    enterprise: true,
    csr: true,
    city: false,
  },
  {
    label: "Immutable DOM Audit Log",
    core: true,
    enterprise: true,
    csr: true,
    city: false,
  },
  {
    label: "Widget Avatar 3D BISINDO di Web",
    core: false,
    enterprise: true,
    csr: "Opsi loket",
    city: false,
  },
  {
    label: "Laporan Kepatuhan Kuartalan & Dedicated Support",
    core: false,
    enterprise: true,
    csr: true,
    city: true,
  },
  {
    label: "Komunikasi Loket 2 Arah (biSAPA Medis/Publik)",
    core: false,
    enterprise: false,
    csr: true,
    city: false,
  },
  {
    label: "Sponsor 30–40 Kit biJALAN + Laporan ESG/SDGs",
    core: false,
    enterprise: false,
    csr: true,
    city: false,
  },
  {
    label: "Workshop Pelatihan Staf Disabilitas",
    core: false,
    enterprise: false,
    csr: true,
    city: "Pelatihan Staf GIS",
  },
  {
    label: "Dashboard Heatmap Trotoar (biPANTAU & biKELOLA)",
    core: false,
    enterprise: false,
    csr: false,
    city: true,
  },
];

function ComparisonCell({ value, highlight = false }: { value: string | boolean; highlight?: boolean }) {
  if (value === true) {
    return (
      <span
        className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
          highlight
            ? "bg-[#2a9d8f]/15 text-[#2a9d8f] dark:bg-[#4fd1c5]/15 dark:text-[#4fd1c5]"
            : "bg-[#2a9d8f]/10 text-[#2a9d8f] dark:text-[#4fd1c5]"
        }`}
        aria-label="Termasuk"
      >
        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex h-6 w-6 items-center justify-center text-slate-300 dark:text-slate-600" aria-label="Tidak termasuk">
        <Minus className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className={`text-xs font-semibold ${highlight ? "text-[#2a9d8f] dark:text-[#4fd1c5]" : "text-slate-700 dark:text-slate-200"}`}>
      {value}
    </span>
  );
}

export default function LanggananPage() {
  const { language } = useLanguage();
  const isEn = language === "en";

  const [activeTab, setActiveTab] = useState<SegmentTab>("b2c");
  const [selectedPlan, setSelectedPlan] = useState<InquiryPlan | null>(null);
  const [orgName, setOrgName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [includeWearable, setIncludeWearable] = useState(false);
  const [includeHeadphones, setIncludeHeadphones] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const openPlanModal = (plan: InquiryPlan) => {
    setSelectedPlan(plan);
    setSubmittedRef(null);
    setIncludeWearable(plan.id === "wearable-kit");
    setIncludeHeadphones(false);
  };

  const handleSubmitInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    const code = `DB-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    setSubmittedRef(code);
  };

  return (
    <div className="min-h-screen bg-[#FDFEFE] dark:bg-black text-slate-800 dark:text-slate-100 selection:bg-[#2a9d8f]/20 transition-colors duration-300 overflow-hidden relative z-0 flex flex-col">
      <Navbar />

      {/* Background Ambient Gradients (konsisten dengan halaman Demo & Beranda) */}
      <div className="absolute top-[-8%] left-[-10%] w-[400px] md:w-[600px] h-[400px] md:h-[600px] bg-[#2a9d8f]/30 dark:bg-[#2a9d8f]/15 blur-[100px] md:blur-[150px] rounded-full pointer-events-none -z-10" />
      <div className="absolute top-[30%] right-[-5%] w-[500px] md:w-[750px] h-[500px] md:h-[750px] bg-[#4fd1c5]/25 dark:bg-[#4fd1c5]/10 blur-[120px] md:blur-[180px] rounded-full pointer-events-none -z-10" />
      <div className="absolute bottom-[5%] left-[12%] w-[400px] md:w-[650px] h-[400px] md:h-[600px] bg-teal-500/25 dark:bg-teal-500/10 blur-[100px] md:blur-[150px] rounded-full pointer-events-none -z-10" />

      <main className="flex-1 pt-40 sm:pt-44 pb-24 px-4 sm:px-6 relative z-10">
        <div className="max-w-7xl mx-auto">
          {/* Hero Header */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="text-center max-w-3xl mx-auto mb-12 space-y-4 relative"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#2a9d8f]/10 dark:bg-[#2a9d8f]/20 border border-[#2a9d8f]/20 dark:border-[#2a9d8f]/40 text-[#2a9d8f] dark:text-[#4fd1c5] text-xs font-bold uppercase tracking-wider">
              <HeartHandshake className="w-4 h-4 shrink-0" />
              <span>&ldquo;Institutions Pay, Citizens Ride Free&rdquo;</span>
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-slate-900 dark:text-white leading-[1.12]">
              {isEn ? (
                <>
                  Fair Pricing with <br />
                  <em className="italic text-[#2a9d8f] dark:text-[#4fd1c5]">Social Cross-Subsidy</em>
                </>
              ) : (
                <>
                  Paket Langganan <br />
                  <em className="italic text-[#2a9d8f] dark:text-[#4fd1c5]">Subsidi Silang Inklusif</em>
                </>
              )}
            </h1>

            <p className="text-slate-500 dark:text-slate-400 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
              Pendapatan dari institusi, layanan kepatuhan aksesibilitas web, serta paket opsional keluarga mendanai{" "}
              <strong className="text-slate-800 dark:text-white">akses gratis seumur hidup</strong> bagi penyandang disabilitas di seluruh Indonesia.
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Estimasi konversi USD ke Rupiah menggunakan kurs referensi <strong>Rp 17.900 / USD</strong>.
            </p>

            {/* Segmented Toggle Tab */}
            <div className="pt-4 flex justify-center">
              <div className="inline-flex flex-wrap justify-center p-1.5 rounded-full bg-white/90 dark:bg-[#1f1f1f]/90 border border-slate-100 dark:border-white/5 shadow-[0_8px_30px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.45)] backdrop-blur-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab("b2c")}
                  className={`relative px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer ${
                    activeTab === "b2c"
                      ? "text-white"
                      : "text-slate-600 dark:text-slate-300 hover:text-[#2a9d8f] dark:hover:text-[#4fd1c5]"
                  }`}
                >
                  {activeTab === "b2c" && (
                    <motion.span
                      layoutId="pricing-segment-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] shadow-[0_8px_20px_rgba(42,157,143,0.4)]"
                    />
                  )}
                  <Users className="w-4 h-4 relative z-10 shrink-0" />
                  <span className="relative z-10">Personal &amp; Keluarga (B2C)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("b2b")}
                  className={`relative px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-colors flex items-center gap-2 cursor-pointer ${
                    activeTab === "b2b"
                      ? "text-white"
                      : "text-slate-600 dark:text-slate-300 hover:text-[#2a9d8f] dark:hover:text-[#4fd1c5]"
                  }`}
                >
                  {activeTab === "b2b" && (
                    <motion.span
                      layoutId="pricing-segment-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] shadow-[0_8px_20px_rgba(42,157,143,0.4)]"
                    />
                  )}
                  <Building2 className="w-4 h-4 relative z-10 shrink-0" />
                  <span className="relative z-10">Bisnis, Institusi &amp; Pemerintah (B2B/B2G)</span>
                </button>
              </div>
            </div>
          </motion.section>

          <AnimatePresence mode="wait">
            {activeTab === "b2c" ? (
              <motion.div
                key="tab-b2c"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28 }}
                className="space-y-14"
              >
                {/* B2C Cards Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-5xl mx-auto">
                  {/* Card 1: Citizen */}
                  <div className="flex flex-col rounded-[2rem] bg-white dark:bg-[#1f1f1f] border border-slate-100 dark:border-white/5 p-7 sm:p-9 shadow-[0_12px_40px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)] transition-transform hover:-translate-y-1">
                    <div className="flex items-center justify-between gap-3 mb-5">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-[14px] flex items-center justify-center text-white bg-gradient-to-br from-emerald-400 to-teal-600 shadow-[0_8px_20px_rgba(16,185,129,0.35)]">
                          <Users className="w-5 h-5" />
                        </div>
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#2a9d8f]/10 text-[#2a9d8f] dark:text-[#4fd1c5] border border-[#2a9d8f]/20">
                          Gratis Selamanya
                        </span>
                      </div>
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Personal B2C</span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">Citizen</h2>
                    <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-300 leading-relaxed font-light">
                      Untuk penyandang disabilitas (tunanetra, tuli/teman tuli, dan tunadaksa) guna mobilitas &amp; komunikasi mandiri harian.
                    </p>

                    <div className="mt-6 pb-6 border-b border-slate-100 dark:border-white/10">
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-black text-slate-900 dark:text-white">Rp 0</span>
                        <span className="text-sm font-medium text-slate-500 dark:text-slate-400">/ bulan ($0)</span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#2a9d8f] dark:text-[#4fd1c5] font-bold">
                        Didanai penuh oleh program subsidi silang institusi
                      </p>
                    </div>

                    <ul className="mt-6 space-y-3.5 flex-1">
                      {CITIZEN_BENEFITS.map((item) => (
                        <li key={item.title} className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2a9d8f]/15 text-[#2a9d8f] dark:text-[#4fd1c5]">
                            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                          </span>
                          <div className="text-xs sm:text-sm leading-relaxed">
                            <span className="font-bold text-slate-900 dark:text-white">{item.title}: </span>
                            <span className="text-slate-500 dark:text-slate-300">{item.desc}</span>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-8 flex flex-col sm:flex-row gap-3">
                      <Link
                        href="/app/register"
                        className="flex-1 py-3.5 px-6 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm text-center hover:opacity-90 hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(15,23,42,0.18)]"
                      >
                        <span>Mulai Gratis</span>
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                      <Link
                        href="/demo"
                        className="py-3.5 px-5 rounded-full bg-white dark:bg-[#171717] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold text-xs sm:text-sm text-center shadow-[0_6px_15px_rgba(0,0,0,0.05)] hover:-translate-y-0.5 transition-all"
                      >
                        Coba Demo
                      </Link>
                    </div>
                  </div>

                  {/* Card 2: Family Pro */}
                  <div className="relative flex flex-col rounded-[2rem] bg-white dark:bg-[#1f1f1f] border-2 border-[#2a9d8f]/80 dark:border-[#4fd1c5]/60 p-7 sm:p-9 shadow-[0_20px_50px_rgba(42,157,143,0.18)] dark:shadow-[0_20px_50px_rgba(42,157,143,0.28)] transition-transform hover:-translate-y-1">
                    <div className="absolute -top-3.5 right-7 px-4 py-1 rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white text-[11px] font-black uppercase tracking-wider shadow-[0_8px_20px_rgba(42,157,143,0.4)] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Paling Populer untuk Keluarga</span>
                    </div>

                    <div className="flex items-center justify-between gap-3 mb-5">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-[14px] flex items-center justify-center text-white bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] shadow-[0_8px_20px_rgba(42,157,143,0.4)]">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#2a9d8f]/15 text-[#2a9d8f] dark:text-[#4fd1c5]">
                          Keluarga &amp; Caregiver
                        </span>
                      </div>
                      <span className="text-xs font-bold text-[#2a9d8f] dark:text-[#4fd1c5] uppercase tracking-wider">Family Pro</span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">Family Pro</h2>
                    <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-300 leading-relaxed font-light">
                      Untuk keluarga atau pendamping (caregiver) yang menginginkan pemantauan keamanan jarak jauh secara real-time.
                    </p>

                    <div className="mt-6 pb-6 border-b border-slate-100 dark:border-white/10">
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-black text-slate-900 dark:text-white">Rp 29.000</span>
                        <span className="text-sm font-medium text-slate-500 dark:text-slate-400">/ bulan</span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
                        Estimasi ~$1,62/bln atau ~$19,44/thn
                      </p>
                    </div>

                    <ul className="mt-6 space-y-3.5 flex-1">
                      {FAMILY_PRO_BENEFITS.map((item) => (
                        <li key={item.title} className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2a9d8f]/15 text-[#2a9d8f] dark:text-[#4fd1c5]">
                            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                          </span>
                          <div className="text-xs sm:text-sm leading-relaxed">
                            <span className="font-bold text-slate-900 dark:text-white">{item.title}: </span>
                            <span className="text-slate-500 dark:text-slate-300">{item.desc}</span>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-8">
                      <button
                        type="button"
                        onClick={() =>
                          openPlanModal({
                            id: "family-pro",
                            name: "Family Pro",
                            priceLabel: "Rp 29.000 / bulan",
                            subPrice: "~$1,62/bln atau ~$19,44/thn",
                            ctaLabel: "Upgrade ke Family Pro",
                            type: "b2c-pro",
                          })
                        }
                        className="w-full py-3.5 px-6 rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white font-bold text-sm shadow-[0_8px_20px_rgba(42,157,143,0.4)] hover:shadow-[0_10px_30px_rgba(42,157,143,0.5)] hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Upgrade ke Family Pro</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Hardware Add-On Section */}
                <section className="max-w-5xl mx-auto rounded-[2rem] bg-white dark:bg-[#1f1f1f] border border-slate-100 dark:border-white/5 p-6 sm:p-9 shadow-[0_12px_40px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#2a9d8f] dark:text-[#4fd1c5]">
                        Add-on Perangkat Keras (Beli Putus / One-Time Purchase)
                      </span>
                      <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                        Dukungan Wearable Fisik <span className="text-[#2a9d8f] dark:text-[#4fd1c5] notranslate" translate="no">biJALAN</span>
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-full bg-[#2a9d8f]/10 text-[#2a9d8f] dark:text-[#4fd1c5] border border-[#2a9d8f]/20">
                      <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                      <span>Tersedia gratis/bersubsidi lewat jalur mitra CSR &amp; yayasan</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="rounded-[1.5rem] border border-slate-100 dark:border-white/5 bg-slate-50/80 dark:bg-[#161616] p-6 flex flex-col justify-between shadow-sm">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-[14px] bg-gradient-to-br from-[#2a9d8f] to-[#1e7b6d] text-white flex items-center justify-center shadow-[0_8px_20px_rgba(42,157,143,0.4)] shrink-0">
                              <Cpu className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="font-black text-base text-slate-900 dark:text-white">
                                biJALAN Wearable Kit
                              </h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">Beli putus 1x</p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-lg font-black text-slate-900 dark:text-white">Rp 350.000</div>
                            <div className="text-[11px] font-semibold text-[#2a9d8f] dark:text-[#4fd1c5]">~$19,55</div>
                          </div>
                        </div>
                        <p className="mt-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-light">
                          Sensor dada berbasis laser ToF (+12°) untuk mendeteksi rintangan setinggi kepala &amp; kaca berbingkai (peringatan dini 120 cm, berhenti darurat &lt;80 cm), koneksi Web BLE (&lt;80 ms), getar haptik, baterai 600 mAh (~9,9 jam), casing 3D tahan percikan IP54 + <em>rain visor</em>, dan garansi.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openPlanModal({
                            id: "wearable-kit",
                            name: "biJALAN Wearable Kit (One-Time)",
                            priceLabel: "Rp 350.000",
                            subPrice: "~$19,55 · Gratis/bersubsidi via CSR & Yayasan",
                            ctaLabel: "Pesan / Ajukan Subsidi Kit",
                            type: "hardware",
                          })
                        }
                        className="mt-5 w-full py-2.5 px-4 rounded-full bg-white dark:bg-[#1f1f1f] border border-[#2a9d8f]/35 text-[#2a9d8f] dark:text-[#4fd1c5] text-xs font-bold shadow-[0_6px_15px_rgba(0,0,0,0.04)] hover:bg-[#2a9d8f]/10 hover:-translate-y-0.5 transition-all cursor-pointer"
                      >
                        Pesan / Cek Jalur Subsidi CSR
                      </button>
                    </div>

                    <div className="rounded-[1.5rem] border border-slate-100 dark:border-white/5 bg-slate-50/80 dark:bg-[#161616] p-6 flex flex-col justify-between shadow-sm">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-[14px] bg-gradient-to-br from-blue-400 to-blue-600 text-white flex items-center justify-center shadow-[0_8px_20px_rgba(59,130,246,0.35)] shrink-0">
                              <Headphones className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="font-black text-base text-slate-900 dark:text-white">
                                Open-Ear Bone-Conduction Headphones
                              </h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">Opsional · Beli putus 1x</p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-lg font-black text-slate-900 dark:text-white">Rp 125.000</div>
                            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Aksesori opsional</div>
                          </div>
                        </div>
                        <p className="mt-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-light">
                          Audio navigasi suara biJALAN dan biBACA yang jernih tanpa menutup daun telinga, sehingga pengguna tetap dapat mendengar suara lalu lintas dan lingkungan sekitar dengan aman.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openPlanModal({
                            id: "bone-conduction",
                            name: "Open-Ear Bone-Conduction Headphones",
                            priceLabel: "Rp 125.000",
                            subPrice: "Add-on audio navigasi aman",
                            ctaLabel: "Tambahkan ke Pesanan",
                            type: "hardware",
                          })
                        }
                        className="mt-5 w-full py-2.5 px-4 rounded-full bg-white dark:bg-[#1f1f1f] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold shadow-[0_6px_15px_rgba(0,0,0,0.04)] hover:bg-slate-100 dark:hover:bg-white/10 hover:-translate-y-0.5 transition-all cursor-pointer"
                      >
                        Pesan Add-on Headphones
                      </button>
                    </div>
                  </div>
                </section>

                {/* B2C Comparison Table */}
                <section className="max-w-5xl mx-auto">
                  <div className="text-center mb-6">
                    <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                      Perbandingan Paket <span className="text-[#2a9d8f] dark:text-[#4fd1c5]">Personal &amp; Keluarga</span>
                    </h3>
                  </div>

                  <div className="overflow-x-auto rounded-[2rem] border border-slate-100 dark:border-white/5 bg-white dark:bg-[#1f1f1f] shadow-[0_12px_40px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
                    <table className="w-full text-left border-collapse min-w-[540px]">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03]">
                          <th className="py-4 px-6 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Fitur
                          </th>
                          <th className="py-4 px-6 text-center text-sm font-black text-slate-900 dark:text-white w-44">
                            Citizen (Gratis)
                          </th>
                          <th className="py-4 px-6 text-center text-sm font-black text-[#2a9d8f] dark:text-[#4fd1c5] w-44 bg-[#2a9d8f]/5">
                            Family Pro
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {B2C_COMPARISON_ROWS.map((row) => (
                          <tr key={row.label} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
                            <td className="py-3.5 px-6 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                              {row.label}
                            </td>
                            <td className="py-3.5 px-6 text-center">
                              <ComparisonCell value={row.citizen} />
                            </td>
                            <td className="py-3.5 px-6 text-center bg-[#2a9d8f]/[0.03]">
                              <ComparisonCell value={row.familyPro} highlight />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </motion.div>
            ) : (
              <motion.div
                key="tab-b2b"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28 }}
                className="space-y-14"
              >
                {/* B2B Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
                  {B2B_PLANS.map((plan) => {
                    const PlanIcon = plan.icon;
                    return (
                      <div
                        key={plan.id}
                        className={`relative flex flex-col rounded-[2rem] bg-white dark:bg-[#1f1f1f] p-6 sm:p-7 transition-all hover:-translate-y-1 ${
                          plan.highlighted
                            ? "border-2 border-[#2a9d8f]/80 dark:border-[#4fd1c5]/60 shadow-[0_20px_50px_rgba(42,157,143,0.18)] dark:shadow-[0_20px_50px_rgba(42,157,143,0.28)]"
                            : "border border-slate-100 dark:border-white/5 shadow-[0_12px_40px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
                        }`}
                      >
                        {plan.highlighted && (
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-4 py-1 rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white text-[10px] font-black uppercase tracking-wider shadow-[0_8px_20px_rgba(42,157,143,0.4)] flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            <span>Paling Direkomendasikan</span>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 mb-4">
                          <div className={`w-10 h-10 rounded-[12px] flex items-center justify-center text-white shrink-0 ${plan.iconGradient}`}>
                            <PlanIcon className="w-5 h-5" />
                          </div>
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold text-right ${plan.badgeClass}`}>
                            {plan.tag}
                          </span>
                        </div>

                        <h2 className="text-xl font-black text-slate-900 dark:text-white leading-snug">
                          {plan.name}
                        </h2>

                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-300 leading-relaxed min-h-[54px] font-light">
                          {plan.audience}
                        </p>

                        <div className="mt-5 pb-5 border-b border-slate-100 dark:border-white/10">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-3xl font-black text-slate-900 dark:text-white">
                              {plan.price}
                            </span>
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {plan.period}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-bold text-[#2a9d8f] dark:text-[#4fd1c5]">
                            {plan.idrEstimate}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            {plan.billingNote}
                          </div>
                        </div>

                        <ul className="mt-5 space-y-3 flex-1">
                          {plan.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#2a9d8f]/15 text-[#2a9d8f] dark:text-[#4fd1c5]">
                                <Check className="h-3 w-3 stroke-[2.5]" />
                              </span>
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-6 pt-2">
                          <button
                            type="button"
                            onClick={() =>
                              openPlanModal({
                                id: plan.id,
                                name: plan.name,
                                priceLabel: `${plan.price} ${plan.period}`,
                                subPrice: `${plan.idrEstimate} · ${plan.billingNote}`,
                                ctaLabel: plan.ctaLabel,
                                type: plan.ctaType,
                              })
                            }
                            className={`w-full py-3 px-4 rounded-full font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                              plan.highlighted
                                ? "bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white shadow-[0_8px_20px_rgba(42,157,143,0.4)] hover:shadow-[0_10px_30px_rgba(42,157,143,0.5)] hover:-translate-y-0.5"
                                : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 hover:-translate-y-0.5 shadow-[0_6px_15px_rgba(0,0,0,0.12)]"
                            }`}
                          >
                            <span>{plan.ctaLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Cross-Subsidy Impact Banner */}
                <div className="rounded-[2rem] bg-white dark:bg-[#1f1f1f] border border-[#2a9d8f]/30 p-6 sm:p-7 shadow-[0_12px_40px_rgba(42,157,143,0.12)] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white flex items-center justify-center shrink-0 shadow-[0_8px_20px_rgba(42,157,143,0.4)]">
                      <HeartHandshake className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#2a9d8f] dark:text-[#4fd1c5]">
                        Dampak Sosial Subsidi Silang
                      </div>
                      <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                        Setiap langganan organisasi Anda secara langsung mensubsidi akses aplikasi gratis dan perangkat bantu bagi warga disabilitas Indonesia.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-xs font-bold text-[#2a9d8f] dark:text-[#4fd1c5] bg-[#2a9d8f]/10 px-4 py-2.5 rounded-full border border-[#2a9d8f]/25">
                    <Landmark className="w-4 h-4" />
                    <span>Siap Pengadaan LKPP e-Katalog</span>
                  </div>
                </div>

                {/* B2B Comparison Table */}
                <section>
                  <div className="text-center mb-6">
                    <h3 className="text-2xl font-black text-slate-900 dark:text-white">
                      Perbandingan Paket <span className="text-[#2a9d8f] dark:text-[#4fd1c5]">Bisnis, Institusi &amp; Pemerintah</span>
                    </h3>
                  </div>

                  <div className="overflow-x-auto rounded-[2rem] border border-slate-100 dark:border-white/5 bg-white dark:bg-[#1f1f1f] shadow-[0_12px_40px_rgba(0,0,0,0.05)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
                    <table className="w-full text-left border-collapse min-w-[780px]">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03]">
                          <th className="py-4 px-6 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Fitur / Cakupan
                          </th>
                          <th className="py-4 px-4 text-center text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                            Cloud Core
                          </th>
                          <th className="py-4 px-4 text-center text-xs sm:text-sm font-black text-[#2a9d8f] dark:text-[#4fd1c5] bg-[#2a9d8f]/5">
                            Cloud Enterprise
                          </th>
                          <th className="py-4 px-4 text-center text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                            CSR &amp; Healthcare
                          </th>
                          <th className="py-4 px-4 text-center text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                            City GIS (biPANTAU)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {B2B_COMPARISON_ROWS.map((row) => (
                          <tr key={row.label} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
                            <td className="py-3.5 px-6 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                              {row.label}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <ComparisonCell value={row.core} />
                            </td>
                            <td className="py-3.5 px-4 text-center bg-[#2a9d8f]/[0.03]">
                              <ComparisonCell value={row.enterprise} highlight />
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <ComparisonCell value={row.csr} />
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <ComparisonCell value={row.city} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Trust & Compliance Strip */}
          <section className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            <div className="rounded-[1.75rem] bg-white dark:bg-[#1f1f1f] border border-slate-100 dark:border-white/5 p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.35)] flex items-start gap-4">
              <div className="w-10 h-10 rounded-[12px] bg-[#2a9d8f]/10 text-[#2a9d8f] dark:text-[#4fd1c5] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Patuh UU PDP No. 27/2022</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Pemrosesan kamera Edge AI lokal tanpa mengunggah video pengguna ke cloud dan auto-purge lokasi 48 jam.
                </p>
              </div>
            </div>
            <div className="rounded-[1.75rem] bg-white dark:bg-[#1f1f1f] border border-slate-100 dark:border-white/5 p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.35)] flex items-start gap-4">
              <div className="w-10 h-10 rounded-[12px] bg-[#2a9d8f]/10 text-[#2a9d8f] dark:text-[#4fd1c5] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Standar WCAG 2.1 AA &amp; UU No. 8/2016</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Audit DOM nyata dengan catatan perubahan permanen (Immutable Audit Log) untuk perlindungan kepatuhan institusi.
                </p>
              </div>
            </div>
            <div className="rounded-[1.75rem] bg-white dark:bg-[#1f1f1f] border border-slate-100 dark:border-white/5 p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.35)] flex items-start gap-4">
              <div className="w-10 h-10 rounded-[12px] bg-[#2a9d8f]/10 text-[#2a9d8f] dark:text-[#4fd1c5] flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Integrasi Cepat API &amp; Widget</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Pasang widget Avatar 3D BISINDO &amp; Cloud API di portal organisasi lewat dokumentasi{" "}
                  <Link href="/developer" className="text-[#2a9d8f] dark:text-[#4fd1c5] font-bold hover:underline">
                    Developer API
                  </Link>
                  .
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Footer seragam dengan halaman utama */}
      <footer className="bg-slate-50 dark:bg-black text-slate-500 dark:text-slate-400 py-16 border-t border-slate-200 dark:border-white/10 px-6 transition-colors duration-300 relative z-20">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo/logo.png" alt="diBISAlitas" className="w-8 h-8 object-contain" />
              <span className="text-lg font-black text-slate-900 dark:text-white transition-colors duration-300 notranslate" translate="no">
                di<span className="text-[#2a9d8f]">BISA</span>litas
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed max-w-sm">
              Ekosistem Aksesibilitas Cerdas Berbasis AI untuk Kesetaraan dan Kemandirian Disabilitas di Indonesia.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-2">Fitur Unggulan</div>
            <div><Link href="/fitur/bisafe" className="hover:text-slate-900 dark:hover:text-white transition-colors"><span className="notranslate" translate="no">BiSAFE</span> (Darurat SOS)</Link></div>
            <div><Link href="/fitur/bipantau" className="hover:text-slate-900 dark:hover:text-white transition-colors"><span className="notranslate" translate="no">BiPANTAU</span> (Command Center)</Link></div>
            <div><Link href="/fitur/bisapa" className="hover:text-slate-900 dark:hover:text-white transition-colors"><span className="notranslate" translate="no">BiSAPA</span> (Isyarat AI)</Link></div>
            <div><Link href="/fitur/bibaca" className="hover:text-slate-900 dark:hover:text-white transition-colors"><span className="notranslate" translate="no">BiBACA</span> (Smart OCR)</Link></div>
            <div><Link href="/fitur/bipintar" className="hover:text-slate-900 dark:hover:text-white transition-colors"><span className="notranslate" translate="no">BiPINTAR</span> (E-Learning)</Link></div>
            <div><Link href="/fitur/bijalan" className="hover:text-slate-900 dark:hover:text-white transition-colors"><span className="notranslate" translate="no">BiJALAN</span> (Navigasi Spasial)</Link></div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-2">Akses Cepat</div>
            <div><Link href="/demo" className="hover:text-slate-900 dark:hover:text-white transition-colors">Demo Aplikasi (Tanpa Login)</Link></div>
            <div><Link href="/admin/rintangan?demo=true" className="hover:text-slate-900 dark:hover:text-white transition-colors">Dashboard BiPANTAU</Link></div>
            <div><Link href="/fitur" className="hover:text-slate-900 dark:hover:text-white transition-colors">Pusat Fitur</Link></div>
            <div><Link href="/developer" className="hover:text-slate-900 dark:hover:text-white transition-colors">Dokumentasi API</Link></div>
            <div><Link href="/app/login" className="hover:text-slate-900 dark:hover:text-white transition-colors">Masuk / Daftar Akun</Link></div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-10 mt-10 border-t border-slate-200 dark:border-white/10 text-center text-xs text-slate-400">
          Hak Cipta &copy; {new Date().getFullYear()} <span className="notranslate" translate="no">diBISAlitas</span> Platform. Seluruh Hak Dilindungi.
        </div>
      </footer>

      {/* Interactive CTA Modal */}
      <AnimatePresence>
        {selectedPlan && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setSelectedPlan(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-[2rem] bg-white dark:bg-[#1f1f1f] border border-slate-100 dark:border-white/10 p-6 sm:p-7 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#2a9d8f] dark:text-[#4fd1c5]">
                    {selectedPlan.type === "b2c-pro"
                      ? "Aktivasi Paket Keluarga"
                      : selectedPlan.type === "b2b-trial"
                        ? "Mulai Uji Coba 30 Hari"
                        : selectedPlan.type === "hardware"
                          ? "Permintaan Perangkat Keras"
                          : "Pengajuan Proposal & Pengadaan"}
                  </span>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {selectedPlan.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    <strong className="text-slate-800 dark:text-slate-200">{selectedPlan.priceLabel}</strong>
                    {selectedPlan.subPrice ? ` · ${selectedPlan.subPrice}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPlan(null)}
                  className="h-9 w-9 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 cursor-pointer"
                  aria-label="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {submittedRef ? (
                <div className="mt-6 rounded-2xl bg-[#2a9d8f]/10 border border-[#2a9d8f]/25 p-5 text-center space-y-3">
                  <div className="mx-auto h-12 w-12 rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white flex items-center justify-center shadow-[0_8px_20px_rgba(42,157,143,0.4)]">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <h4 className="text-base font-black text-slate-900 dark:text-white">
                    Permintaan Tercatat ({submittedRef})
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Ringkasan paket <strong>{selectedPlan.name}</strong> atas nama{" "}
                    <strong>{contactName || "Pengguna"}</strong> ({contactEmail || "—"}) siap diproses. Untuk demo langsung saat ini, Anda juga bisa menguji fitur terkait lewat portal demo.
                  </p>
                  <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
                    <Link
                      href={selectedPlan.id === "city-gis" ? "/admin/rintangan?demo=true" : "/demo"}
                      className="px-5 py-2.5 rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white text-xs font-bold shadow-[0_8px_20px_rgba(42,157,143,0.35)] hover:opacity-95"
                    >
                      Buka Demo Terkait
                    </Link>
                    <button
                      type="button"
                      onClick={() => setSelectedPlan(null)}
                      className="px-5 py-2.5 rounded-full border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitInquiry} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Contoh: Budi Santoso"
                      className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141414] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#2a9d8f] focus:outline-none"
                    />
                  </div>

                  {(selectedPlan.type === "b2b-trial" || selectedPlan.type === "b2b-proposal") && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Nama Institusi / Pemda / Domain Website
                      </label>
                      <input
                        type="text"
                        required
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder="Contoh: Pemkot Bandung / portal.kampus.ac.id"
                        className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141414] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#2a9d8f] focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Email atau Nomor WhatsApp Aktif
                    </label>
                    <input
                      type="text"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="nama@domain.id atau 08xxxxxxxxxx"
                      className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141414] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#2a9d8f] focus:outline-none"
                    />
                  </div>

                  {(selectedPlan.type === "b2c-pro" || selectedPlan.type === "hardware") && (
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#161616] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Opsional Perangkat Keras (Beli Putus)
                      </div>
                      <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={includeWearable}
                            onChange={(e) => setIncludeWearable(e.target.checked)}
                            className="rounded border-slate-300 text-[#2a9d8f] focus:ring-[#2a9d8f]"
                          />
                          <span>biJALAN Wearable Kit</span>
                        </span>
                        <span className="font-bold">Rp 350.000</span>
                      </label>
                      <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={includeHeadphones}
                            onChange={(e) => setIncludeHeadphones(e.target.checked)}
                            className="rounded border-slate-300 text-[#2a9d8f] focus:ring-[#2a9d8f]"
                          />
                          <span>Open-Ear Bone-Conduction Headphones</span>
                        </span>
                        <span className="font-bold">Rp 125.000</span>
                      </label>
                    </div>
                  )}

                  {selectedPlan.id === "city-gis" && (
                    <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-2xl px-3.5 py-2.5">
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Tersedia dokumen RAB &amp; jalur pengadaan resmi LKPP e-Katalog.</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3.5 px-5 rounded-full bg-gradient-to-br from-[#2a9d8f] to-[#4fd1c5] text-white font-bold text-sm shadow-[0_8px_20px_rgba(42,157,143,0.4)] hover:opacity-95 transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BadgeCheck className="w-4 h-4" />
                    <span>{selectedPlan.ctaLabel}</span>
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
