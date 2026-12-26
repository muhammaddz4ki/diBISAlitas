"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Check,
  Copy,
  HeartHandshake,
  Link2,
  MailPlus,
  MapPin,
  Phone,
  Plus,
  Share2,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { safeFormatDate } from "@/lib/adminDemoData";
import { useFamilyPortalData } from "@/hooks/useFamilyPortalData";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function KeluargaPantauPage() {
  const {
    demoMode,
    members,
    companions,
    loadingMembers,
    linkMember,
    removeMember,
    inviteCompanion,
    removeCompanion,
  } = useFamilyPortalData();

  // Modal Tautkan Anggota Disabilitas
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [pairInput, setPairInput] = useState("");
  const [pairingLoading, setPairingLoading] = useState(false);

  // Modal Undang Dashboard Keluarga Lain
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRelation, setInviteRelation] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [invitingLoading, setInvitingLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleOpenInviteModal = (preselectedMemberUid?: string) => {
    setSelectedMemberIds(
      preselectedMemberUid ? [preselectedMemberUid] : members.map((m) => m.uid)
    );
    setShowInviteModal(true);
  };

  const toggleMemberSelection = (uid: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCopyMemberCode = async (code: string, name: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Kode keluarga ${name} (${code}) disalin!`);
    } catch {
      toast.error("Gagal menyalin kode keluarga.");
    }
  };

  const handlePairSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pairInput.trim()) return;
    setPairingLoading(true);
    try {
      const result = await linkMember(pairInput);
      if (result.ok) {
        toast.success(result.message);
        setPairInput("");
        setShowAddMemberModal(false);
      } else {
        toast.error(result.message);
      }
    } finally {
      setPairingLoading(false);
    }
  };

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const targetIds = selectedMemberIds.length > 0 ? selectedMemberIds : members.map((m) => m.uid);
    setInvitingLoading(true);
    try {
      const res = await inviteCompanion(inviteEmail, inviteRelation, targetIds);
      if (res.ok) {
        toast.success(res.message);
        setInviteEmail("");
        setInviteRelation("");
        setShowInviteModal(false);
      } else {
        toast.error(res.message);
      }
    } finally {
      setInvitingLoading(false);
    }
  };

  const handleCopyInviteLink = async () => {
    const targetIds = selectedMemberIds.length > 0 ? selectedMemberIds : members.map((m) => m.uid);
    const sharedCodes = members
      .filter((m) => targetIds.includes(m.uid))
      .map((m) => m.familyCode)
      .filter(Boolean)
      .join(",");

    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const inviteUrl = `${origin}/admin/login?role=family&invite=${encodeURIComponent(
      sharedCodes || "BISA-4829"
    )}`;

    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      toast.success("Link undangan dashboard keluarga disalin!");
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.error("Gagal menyalin link undangan.");
    }
  };

  const getMemberName = (uid: string) =>
    members.find((m) => m.uid === uid)?.name || "Anggota";

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-10">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
        <div className="flex gap-4 sm:gap-5">
          <div className="p-3.5 sm:p-4 neo-icon-btn rounded-2xl text-[#00B894] h-fit shrink-0">
            <HeartHandshake className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.5} />
          </div>
          <div className="pt-1 sm:pt-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Pantau Keluarga
            </h1>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base font-medium leading-relaxed">
              Pantau anggota keluarga dan undang dashboard keluarga lain untuk ikut mendampingi
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPairInput("");
              setShowAddMemberModal(true);
            }}
            className="neo-flat px-5 py-3.5 rounded-2xl font-extrabold text-sm text-slate-700 hover:text-[#00B894] inline-flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#00B894]" />
            Tautkan Anggota
          </button>
          <button
            type="button"
            onClick={() => handleOpenInviteModal()}
            className="neo-flat-primary px-5 py-3.5 rounded-2xl font-extrabold text-sm text-white inline-flex items-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Undang Dashboard Keluarga
          </button>
        </div>
      </header>

      {/* Section 1: Kartu Profil Anggota Disabilitas (Mengikuti Referensi Visual) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#00B894]" />
            <h2 className="font-extrabold text-lg text-slate-800 tracking-tight">
              Anggota Keluarga Terhubung
            </h2>
          </div>
          <span className="text-xs font-extrabold neo-pressed text-[#00B894] px-4 py-2 rounded-full">
            {members.length} Anggota
          </span>
        </div>

        {loadingMembers ? (
          <div className="neo-flat py-20 flex flex-col items-center justify-center rounded-[32px]">
            <Activity className="w-8 h-8 text-[#00B894] animate-spin mb-3" />
            <p className="text-sm font-bold text-slate-400">Memuat daftar keluarga...</p>
          </div>
        ) : members.length === 0 ? (
          <div className="neo-flat py-16 text-center rounded-[32px] px-6">
            <p className="text-base font-extrabold text-slate-700">Belum ada anggota tertaut</p>
            <p className="text-sm text-slate-500 font-medium mt-1.5 max-w-md mx-auto">
              Klik <span className="font-bold text-[#00B894]">Tautkan Anggota</span> lalu masukkan Kode Keluarga (<span className="font-mono font-bold">BISA-XXXX</span>) dari Profil pengguna.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {members.map((m) => {
              const memberCompanions = companions.filter((c) =>
                c.sharedMemberIds.includes(m.uid)
              );
              const totalMonitors = 1 + memberCompanions.length;

              return (
                <article
                  key={m.uid}
                  className="relative neo-flat !rounded-[34px] p-5 sm:p-6 flex flex-col justify-between"
                >
                  {/* Top Bar: Left Code Pill & Right 2 Action Circles (Timbul) */}
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleCopyMemberCode(m.familyCode, m.name)}
                      title={`Salin kode keluarga ${m.familyCode}`}
                      className="neo-icon-btn h-10 px-3.5 !rounded-full text-slate-700 hover:text-[#00B894] inline-flex items-center gap-1.5 text-[11px] font-mono font-extrabold cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5 text-[#00B894]" />
                      {m.familyCode}
                    </button>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleOpenInviteModal(m.uid)}
                        title="Bagikan pantauan ke dashboard keluarga lain"
                        aria-label={`Bagikan pantauan ${m.name}`}
                        className="neo-icon-btn w-10 h-10 !rounded-full text-slate-700 hover:text-[#00B894] flex items-center justify-center cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeMember(m.uid, m.name)}
                        title="Lepas tautan anggota"
                        aria-label={`Lepas tautan ${m.name}`}
                        className="neo-icon-btn w-10 h-10 !rounded-full text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Centered Avatar (Timbul) + Status Dot + Name + Last Active */}
                  <div className="flex flex-col items-center text-center mt-2">
                    <div className="relative p-1.5 neo-flat !rounded-full">
                      <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#00B894] to-[#00997a] text-white font-extrabold text-2xl flex items-center justify-center shadow-inner">
                        {getInitials(m.name)}
                      </div>
                      <span
                        title="Perangkat Terhubung"
                        className="absolute bottom-1.5 right-1.5 w-4 h-4 rounded-full bg-[#00B894] ring-2 ring-[#F4FBF9] shadow-sm"
                      />
                    </div>

                    <h3 className="text-xl font-extrabold text-slate-900 tracking-tight mt-3.5">
                      {m.name}
                    </h3>
                    <p className="text-xs font-medium text-slate-500 mt-1">
                      {m.disabilityType} · Aktif {safeFormatDate(m.lastActiveAt)}
                    </p>
                  </div>

                  {/* 4 Centered Action Buttons (Timbul, Tenggelam Saat Diklik) */}
                  <div className="grid grid-cols-4 gap-2.5 mt-6">
                    <a
                      href={`https://www.google.com/maps?q=${m.latitude},${m.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col items-center group"
                    >
                      <span className="neo-icon-btn w-14 h-12 !rounded-2xl group-hover:text-[#00B894] text-slate-800 flex items-center justify-center">
                        <MapPin className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 mt-2">Peta</span>
                    </a>

                    {m.phone ? (
                      <a href={`tel:${m.phone}`} className="flex flex-col items-center group">
                        <span className="neo-icon-btn w-14 h-12 !rounded-2xl group-hover:text-[#00B894] text-slate-800 flex items-center justify-center">
                          <Phone className="w-5 h-5" />
                        </span>
                        <span className="text-[11px] font-bold text-slate-600 mt-2">
                          Telepon
                        </span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toast("Nomor telepon anggota belum diisi.")}
                        className="flex flex-col items-center group cursor-pointer"
                      >
                        <span className="neo-pressed w-14 h-12 !rounded-2xl text-slate-400 flex items-center justify-center">
                          <Phone className="w-5 h-5" />
                        </span>
                        <span className="text-[11px] font-bold text-slate-400 mt-2">
                          Telepon
                        </span>
                      </button>
                    )}

                    <Link href="/admin/keluarga/sos" className="flex flex-col items-center group">
                      <span className="neo-icon-btn w-14 h-12 !rounded-2xl group-hover:text-rose-500 text-slate-800 flex items-center justify-center">
                        <ShieldAlert className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 mt-2">SOS</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleOpenInviteModal(m.uid)}
                      className="flex flex-col items-center group cursor-pointer"
                    >
                      <span className="neo-icon-btn w-14 h-12 !rounded-2xl group-hover:text-[#00B894] text-slate-800 flex items-center justify-center">
                        <Users className="w-5 h-5" />
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 mt-2">
                        {totalMonitors} Keluarga
                      </span>
                    </button>
                  </div>

                  {/* Info Box Tenggelam (Sunken Inset) */}
                  <div className="mt-5 p-4 neo-pressed !rounded-2xl">
                    <p className="text-[11px] font-bold text-slate-400 tracking-wide">
                      lokasi & perangkat
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-slate-700 mt-1 leading-snug">
                      {m.lastLocationLabel}
                    </p>
                    <p className="text-[11px] font-bold text-[#00B894] mt-1.5">
                      {m.deviceStatus}
                    </p>
                  </div>

                  {/* Bottom Dock Tenggelam + Tombol '+' Timbul */}
                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex-1 h-12 px-4 neo-pressed !rounded-full flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center -space-x-2 shrink-0">
                        <span
                          title="Dashboard Anda"
                          className="w-7 h-7 rounded-full bg-[#00B894] text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-[#F4FBF9]"
                        >
                          ME
                        </span>
                        {memberCompanions.slice(0, 3).map((comp) => (
                          <span
                            key={comp.id}
                            title={`${comp.name} (${comp.relation})`}
                            className="w-7 h-7 rounded-full bg-slate-800 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-[#F4FBF9]"
                          >
                            {getInitials(comp.name)}
                          </span>
                        ))}
                      </div>
                      <span className="text-xs font-extrabold text-slate-600 truncate">
                        {totalMonitors} Dashboard Memantau
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenInviteModal(m.uid)}
                      title="Undang dashboard keluarga lain untuk ikut memantau"
                      aria-label={`Undang dashboard keluarga untuk ${m.name}`}
                      className="neo-icon-btn w-12 h-12 !rounded-full hover:text-[#00B894] text-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Lingkaran Dashboard Keluarga yang Ikut Memantau */}
      <section className="neo-flat p-5 sm:p-6 rounded-[30px]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/20 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <Share2 className="w-5 h-5 text-[#00B894]" />
            <div>
              <h2 className="font-extrabold text-lg text-slate-800 tracking-tight">
                Dashboard Keluarga Lainnya
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Daftar akun dashboard keluarga lain (Ayah, Ibu, Kakak, dll.) yang memantau anggota yang sama
              </p>
            </div>
          </div>
          <span className="text-xs font-extrabold neo-pressed text-[#00B894] px-4 py-2 rounded-full">
            {companions.length + 1} Dashboard
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <div className="p-4 neo-pressed !rounded-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#00B894] to-[#00997a] text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-sm">
                ME
              </div>
              <div className="min-w-0">
                <p className="font-extrabold text-slate-900 text-sm truncate">Dashboard Anda</p>
                <p className="text-xs text-slate-500 font-medium truncate">
                  Pemantau Utama · {members.length} anggota
                </p>
              </div>
            </div>
            <span className="neo-flat px-3 py-1.5 !rounded-full text-[#00B894] text-[11px] font-extrabold shrink-0">
              Aktif
            </span>
          </div>

          {companions.map((comp) => (
            <div
              key={comp.id}
              className="p-4 neo-pressed !rounded-2xl flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-11 h-11 rounded-full bg-slate-800 text-white font-extrabold text-sm flex items-center justify-center shadow-sm">
                    {getInitials(comp.name)}
                  </div>
                  <span
                    className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-[#F4FBF9] ${
                      comp.status === "active" ? "bg-[#00B894]" : "bg-amber-400"
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-extrabold text-slate-900 text-sm truncate">{comp.name}</p>
                  <p className="text-xs text-slate-500 font-medium truncate">
                    {comp.relation} · {comp.email}
                  </p>
                  <p className="text-[11px] font-bold text-[#00B894] truncate mt-0.5">
                    Memantau: {comp.sharedMemberIds.map(getMemberName).join(", ") || "-"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => removeCompanion(comp)}
                className="neo-icon-btn w-9 h-9 !rounded-full text-rose-500 flex items-center justify-center cursor-pointer shrink-0"
                title="Hapus akses dashboard ini"
                aria-label={`Hapus akses ${comp.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Modal 1: Tautkan Anggota Disabilitas */}
      {showAddMemberModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-[#E8F4F1] rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-white/60 w-full max-w-md p-6 sm:p-7">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-extrabold text-slate-900 text-lg">Tautkan Anggota Keluarga</h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Masukkan Kode Keluarga (<span className="font-mono">BISA-XXXX</span>) dari Profil pengguna
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddMemberModal(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center neo-flat border-none cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handlePairSubmit} className="space-y-4">
              <input
                type="text"
                value={pairInput}
                onChange={(e) => setPairInput(e.target.value)}
                placeholder="Contoh: BISA-2045 atau email"
                className="w-full px-4 py-3.5 rounded-2xl neo-pressed border-none text-sm font-extrabold text-slate-800 focus:outline-none placeholder:text-slate-400"
                autoFocus
              />

              {demoMode && (
                <div className="p-3.5 rounded-2xl neo-pressed text-xs text-slate-600">
                  <span className="font-extrabold text-[#00B894]">Kode Demo:</span> Klik{" "}
                  <button
                    type="button"
                    onClick={() => setPairInput("BISA-2045")}
                    className="font-mono font-extrabold text-[#00B894] underline cursor-pointer"
                  >
                    BISA-2045
                  </button>{" "}
                  untuk menambahkan Dewi Lestari.
                </div>
              )}

              <button
                type="submit"
                disabled={pairingLoading}
                className="w-full py-3.5 rounded-2xl neo-flat-primary text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                {pairingLoading ? "Menautkan..." : "Hubungkan Anggota"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Undang Dashboard Keluarga Lain */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-[#E8F4F1] rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-white/60 w-full max-w-lg p-6 sm:p-7 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-extrabold text-slate-900 text-lg">
                  Undang Dashboard Keluarga Lain
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Ajak anggota keluarga lain memantau orang yang sama dari akun mereka sendiri
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center neo-flat border-none cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {members.length === 0 ? (
              <div className="p-5 rounded-2xl neo-pressed text-center text-sm font-bold text-slate-600">
                Tautkan minimal satu anggota disabilitas terlebih dahulu sebelum mengundang dashboard keluarga lain.
              </div>
            ) : (
              <form onSubmit={handleInviteSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-extrabold text-slate-600 block mb-1.5">
                    Pilih Anggota yang Dibagikan Aksesnya
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {members.map((m) => {
                      const checked = selectedMemberIds.includes(m.uid);
                      return (
                        <button
                          key={m.uid}
                          type="button"
                          onClick={() => toggleMemberSelection(m.uid)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer border-none transition-all ${
                            checked ? "neo-pressed text-[#00B894]" : "neo-flat text-slate-500"
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                          {m.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-extrabold text-slate-600 block mb-1.5">
                    Email Akun Keluarga yang Diundang
                  </label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="mis. ibu.sari@keluarga.id"
                    className="w-full px-4 py-3 rounded-2xl neo-pressed border-none text-sm font-bold text-slate-800 focus:outline-none placeholder:text-slate-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-extrabold text-slate-600 block mb-1.5">
                    Hubungan / Peran Pendamping
                  </label>
                  <input
                    type="text"
                    value={inviteRelation}
                    onChange={(e) => setInviteRelation(e.target.value)}
                    placeholder="Mis. Ibu / Ayah / Kakak / Wali"
                    className="w-full px-4 py-3 rounded-2xl neo-pressed border-none text-sm font-bold text-slate-800 focus:outline-none placeholder:text-slate-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={invitingLoading}
                  className="w-full py-3.5 rounded-2xl neo-flat-primary text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <MailPlus className="w-4 h-4" />
                  {invitingLoading ? "Mengundang..." : "Tambahkan Dashboard Pemantau"}
                </button>

                <div className="pt-3 border-t border-white/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 font-medium">
                    Kerabat belum punya akun? Kirim link pendaftaran otomatis:
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="neo-flat px-4 py-2.5 rounded-xl text-xs font-extrabold text-[#00B894] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? "Link Disalin" : "Salin Link Undangan"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
