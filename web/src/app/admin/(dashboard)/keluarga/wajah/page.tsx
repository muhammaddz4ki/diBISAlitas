"use client";

import { FormEvent, useRef, useState } from "react";
import { Plus, ScanFace, Trash2, Upload, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { useBijalanFaceRecognition } from "@/hooks/useBijalanFaceRecognition";

export default function KeluargaWajahPage() {
  const {
    registeredFaces,
    isFaceModelLoading,
    isFaceModelReady,
    faceModelError,
    ensureFaceModels,
    registerFaceFromFile,
    removeRegisteredFace,
  } = useBijalanFaceRecognition(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [faceNameInput, setFaceNameInput] = useState("");
  const [facePhotoFile, setFacePhotoFile] = useState<File | null>(null);
  const [registeringFace, setRegisteringFace] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleRegisterFamilyFace = async (e: FormEvent) => {
    e.preventDefault();
    if (!faceNameInput.trim()) {
      toast.error("Masukkan nama panggilan atau hubungan keluarga.");
      return;
    }
    if (!facePhotoFile) {
      toast.error("Pilih foto wajah yang jelas terlebih dahulu.");
      return;
    }
    setRegisteringFace(true);
    try {
      await ensureFaceModels();
      const res = await registerFaceFromFile(facePhotoFile, faceNameInput.trim(), false);
      if (res.ok) {
        toast.success(
          `Wajah "${faceNameInput.trim()}" tersimpan (${res.samplesAdded} sampel) untuk BiJALAN.`
        );
        setFaceNameInput("");
        setFacePhotoFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setShowAddModal(false);
      } else {
        toast.error(res.error ?? "Gagal memproses foto wajah.");
      }
    } finally {
      setRegisteringFace(false);
    }
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <header className="mb-10 flex flex-col sm:flex-row sm:items-start justify-between gap-5">
        <div className="flex gap-4 sm:gap-5">
          <div className="p-3.5 sm:p-4 neo-icon-btn rounded-2xl text-[#00B894] h-fit shrink-0">
            <ScanFace className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.5} />
          </div>
          <div className="pt-1 sm:pt-1.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Wajah BiJALAN
            </h1>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base font-medium leading-relaxed">
              Daftarkan wajah anggota keluarga agar kamera BiJALAN menyebut namanya saat berpapasan
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="neo-flat-primary px-5 py-3.5 rounded-2xl font-extrabold text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Daftarkan Wajah
        </button>
      </header>

      {/* Main Content */}
      <div className="neo-flat p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 border-b border-white/20 pb-4 mb-6">
          <h2 className="font-extrabold text-lg text-slate-800 tracking-tight">
            Daftar Wajah Tersimpan
          </h2>
          <span className="text-xs font-extrabold neo-pressed text-[#00B894] px-4 py-2 rounded-full">
            {registeredFaces.length} Wajah
          </span>
        </div>

        {registeredFaces.length === 0 ? (
          <div className="py-16 text-center neo-pressed rounded-2xl px-6">
            <p className="text-base font-extrabold text-slate-700">Belum ada wajah terdaftar</p>
            <p className="text-sm text-slate-500 font-medium mt-1.5 max-w-md mx-auto">
              Klik <span className="font-bold text-[#00B894]">Daftarkan Wajah</span> untuk mengunggah foto wajah keluarga agar dikenali kamera BiJALAN.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {registeredFaces.map((face) => (
              <div
                key={face.id}
                className="p-4 rounded-2xl neo-pressed flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {face.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={face.thumbnail}
                      alt={face.name}
                      className="w-14 h-14 rounded-2xl object-cover shrink-0 shadow-sm"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl neo-flat text-[#00B894] flex items-center justify-center font-extrabold text-lg shrink-0">
                      {face.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-900 text-base truncate">{face.name}</p>
                    <p className="text-xs font-semibold text-slate-500 mt-0.5">
                      {face.descriptors.length} sampel fitur wajah
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    removeRegisteredFace(face.id);
                    toast.success(`Wajah ${face.name} dihapus.`);
                  }}
                  className="neo-icon-btn p-2.5 rounded-xl text-rose-500 cursor-pointer shrink-0"
                  aria-label={`Hapus ${face.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Tambah Wajah */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-[#E8F4F1] rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-white/60 w-full max-w-md p-6 sm:p-7">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-extrabold text-slate-900 text-lg">Daftarkan Wajah Baru</h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Pilih foto menghadap depan dengan pencahayaan terang
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center neo-flat border-none cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleRegisterFamilyFace} className="space-y-4">
              <div>
                <label className="text-xs font-extrabold text-slate-600 block mb-1.5">
                  Nama Panggilan / Hubungan
                </label>
                <input
                  type="text"
                  value={faceNameInput}
                  onChange={(e) => setFaceNameInput(e.target.value)}
                  placeholder="Mis. Ibu Sari atau Kakak Budi"
                  className="w-full px-4 py-3 rounded-2xl neo-pressed border-none text-sm font-bold text-slate-800 focus:outline-none placeholder:text-slate-400"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-extrabold text-slate-600 block mb-1.5">
                  Foto Wajah
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => setFacePhotoFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs font-semibold text-slate-600 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-[#00B894]/15 file:text-[#00B894] hover:file:bg-[#00B894]/25 cursor-pointer"
                />
              </div>

              {faceModelError && (
                <p className="text-xs text-rose-500 font-bold">{faceModelError}</p>
              )}

              <button
                type="submit"
                disabled={registeringFace || isFaceModelLoading}
                className="w-full py-3.5 rounded-2xl neo-flat-primary text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                {registeringFace || isFaceModelLoading
                  ? "Memproses Model Wajah..."
                  : isFaceModelReady
                  ? "Simpan Wajah ke BiJALAN"
                  : "Muat Model & Simpan Wajah"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
