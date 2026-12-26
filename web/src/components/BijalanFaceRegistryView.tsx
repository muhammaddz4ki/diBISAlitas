"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import { useBijalanFaceRecognition } from "../hooks/useBijalanFaceRecognition";
import { useBijalanTTS } from "../hooks/useBijalanTTS";
import { useLanguage } from "@/lib/LanguageContext";

interface BijalanFaceRegistryViewProps {
  onStartBijalan: () => void;
}

export default function BijalanFaceRegistryView({
  onStartBijalan,
}: BijalanFaceRegistryViewProps) {
  const { language } = useLanguage();
  const isEn = language === "en";
  const { speakAnnouncement } = useBijalanTTS(language);

  const {
    registeredFaces,
    isFaceModelLoading,
    isFaceModelReady,
    faceModelError,
    ensureFaceModels,
    registerFaceFromVideo,
    registerFaceFromFile,
    removeRegisteredFace,
    clearAllFaces,
  } = useBijalanFaceRecognition(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureStepText, setCaptureStepText] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const stopStream = useCallback(() => {
    const video = videoRef.current;
    if (video && video.srcObject) {
      const stream = video.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    // Preload model pengenalan wajah langsung saat halaman dibuka agar saat tombol Foto diklik langsung responsif
    ensureFaceModels().catch(() => {});

    const startPreview = async () => {
      stopStream();
      try {
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: { ideal: 720 },
            height: { ideal: 540 },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute("playsinline", "true");
          videoRef.current.play().catch(() => {});
        }
      } catch {
        if (active) {
          setCameraError(
            isEn
              ? "Camera permission denied or unavailable. You can still upload a photo."
              : "Izin kamera ditolak atau tidak tersedia. Anda tetap bisa memakai Upload Foto."
          );
        }
      }
    };

    startPreview();
    return () => {
      active = false;
      stopStream();
    };
  }, [ensureFaceModels, facingMode, isEn, stopStream]);

  const handleCapture = async (targetName?: string) => {
    const finalName = (targetName ?? nameInput).trim();
    if (!finalName) {
      setFeedback({
        type: "err",
        text: isEn ? "Please type the person's name first." : "Ketik nama orangnya dulu.",
      });
      return;
    }
    if (!videoRef.current) {
      setFeedback({
        type: "err",
        text: isEn ? "Camera is not ready yet." : "Kamera belum siap.",
      });
      return;
    }

    setIsCapturing(true);
    setFeedback(null);
    const res = await registerFaceFromVideo(videoRef.current, finalName, isEn, (step, total) => {
      setCaptureStepText(
        isEn ? `Capturing ${step}/${total}...` : `Mengambil ${step}/${total}...`
      );
    });
    setIsCapturing(false);
    setCaptureStepText(null);

    if (res.ok) {
      const msg = isEn
        ? `Face for ${finalName} registered (${res.samplesAdded ?? 1} samples).`
        : `Wajah ${finalName} berhasil didaftarkan (${res.samplesAdded ?? 1} sampel).`;
      setFeedback({ type: "ok", text: msg });
      if (!targetName) setNameInput("");
      speakAnnouncement(msg);
    } else {
      setFeedback({
        type: "err",
        text: res.error ?? (isEn ? "Registration failed." : "Pendaftaran gagal."),
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const finalName = nameInput.trim();
    if (!finalName) {
      setFeedback({
        type: "err",
        text: isEn ? "Enter a name before selecting a photo." : "Masukkan nama dulu sebelum memilih foto.",
      });
      return;
    }

    setIsCapturing(true);
    setFeedback(null);
    const res = await registerFaceFromFile(file, finalName, isEn);
    setIsCapturing(false);

    if (res.ok) {
      const msg = isEn
        ? `Face for ${finalName} registered from photo.`
        : `Wajah ${finalName} berhasil didaftarkan dari foto.`;
      setFeedback({ type: "ok", text: msg });
      setNameInput("");
      speakAnnouncement(msg);
    } else {
      setFeedback({
        type: "err",
        text: res.error ?? (isEn ? "Could not register photo." : "Gagal mendaftarkan foto."),
      });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Card Kamera & Form Pendaftaran (3D Neumorphism) */}
      <div className="bg-[#f4f6fc] rounded-[32px] p-4 shadow-3d border border-white space-y-4">
        {/* Preview Kamera */}
        <div className="relative w-full aspect-[4/3] max-h-[300px] rounded-[24px] overflow-hidden bg-slate-900 shadow-inner border border-white">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
          />

          {/* Status AI model di pojok kiri atas */}
          <div className="absolute top-3 left-3 px-3 py-1.5 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/20 text-white text-[11px] font-bold flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isFaceModelReady
                  ? "bg-emerald-400"
                  : isFaceModelLoading
                  ? "bg-amber-400 animate-pulse"
                  : "bg-slate-400"
              }`}
            />
            <span>
              {isFaceModelReady
                ? isEn
                  ? "Face AI Ready"
                  : "AI Wajah Siap"
                : isEn
                ? "Loading Face AI..."
                : "Menyiapkan AI Wajah..."}
            </span>
          </div>

          {/* Tombol Ganti Kamera Depan/Belakang */}
          <button
            type="button"
            onClick={() => setFacingMode((m) => (m === "user" ? "environment" : "user"))}
            aria-label={isEn ? "Switch camera" : "Ganti kamera depan atau belakang"}
            className="absolute top-3 right-3 min-h-[38px] px-3 rounded-full bg-slate-950/75 hover:bg-slate-900 backdrop-blur-md border border-white/20 text-white text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {facingMode === "user"
                ? isEn
                  ? "Front"
                  : "Depan"
                : isEn
                ? "Rear"
                : "Belakang"}
            </span>
          </button>

          {/* Panduan bingkai wajah halus */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-36 h-44 rounded-[36px] border-2 border-dashed border-white/45" />
          </div>

          {cameraError && (
            <div className="absolute inset-0 bg-slate-900/90 flex items-center justify-center p-5 text-center">
              <p className="text-xs font-semibold text-rose-300">{cameraError}</p>
            </div>
          )}
        </div>

        {/* Form Nama + Tombol Aksi */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor="bijalan-face-name-page"
              className="block text-xs font-extrabold text-slate-700 mb-1.5 px-1"
            >
              {isEn ? "Person's Name" : "Nama Orang"}
            </label>
            <input
              id="bijalan-face-name-page"
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder={isEn ? "e.g. Budi, Najla, Mom" : "Contoh: Budi, Najla, Ibu"}
              maxLength={32}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-white border border-slate-200 shadow-inner text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2a9d8f]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isCapturing}
              onClick={() => handleCapture()}
              className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-br from-[#2a9d8f] to-[#1f7a70] hover:brightness-105 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>
                {isCapturing
                  ? captureStepText ?? (isEn ? "Saving..." : "Menyimpan...")
                  : isEn
                  ? "Capture & Save"
                  : "Foto & Simpan"}
              </span>
            </button>

            <button
              type="button"
              disabled={isCapturing}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[48px] px-4 rounded-2xl bg-[#f4f6fc] shadow-3d hover:bg-white disabled:opacity-60 text-slate-800 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 border border-white active:scale-95 transition"
            >
              <Upload className="w-4 h-4 shrink-0 text-[#2a9d8f]" />
              <span>{isEn ? "Upload Photo" : "Upload Foto"}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {(feedback || faceModelError) && (
            <div
              role="status"
              className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2 ${
                feedback?.type === "ok"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-rose-50 text-rose-800 border border-rose-200"
              }`}
            >
              {feedback?.type === "ok" && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />}
              <span>{feedback?.text ?? faceModelError}</span>
            </div>
          )}
        </div>
      </div>

      {/* Daftar Wajah Terdaftar */}
      <div className="bg-[#f4f6fc] rounded-[28px] p-4 shadow-3d border border-white space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-black text-slate-800">
            {isEn
              ? `Registered People (${registeredFaces.length})`
              : `Daftar Wajah Terdaftar (${registeredFaces.length})`}
          </h2>
          {registeredFaces.length > 0 && (
            <button
              type="button"
              onClick={clearAllFaces}
              className="text-xs font-bold text-rose-600 hover:text-rose-700"
            >
              {isEn ? "Clear All" : "Hapus Semua"}
            </button>
          )}
        </div>

        {registeredFaces.length === 0 ? (
          <div className="rounded-2xl bg-white/70 border border-slate-200/70 p-4 text-center">
            <p className="text-xs font-medium text-slate-500">
              {isEn
                ? "No faces registered yet. Point at a face, enter a name, and tap Capture & Save."
                : "Belum ada wajah terdaftar. Arahkan kamera ke wajah, isi nama, lalu ketuk Foto & Simpan."}
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {registeredFaces.map((person) => (
              <li
                key={person.id}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-slate-100 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {person.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={person.thumbnail}
                      alt={person.name}
                      className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                      <UserCheck className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 truncate">{person.name}</p>
                    <p className="text-[11px] font-semibold text-slate-500">
                      {person.descriptors.length}{" "}
                      {isEn ? "photo sample(s)" : "sampel foto"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isCapturing}
                    onClick={() => handleCapture(person.name)}
                    title={isEn ? "Add another angle photo" : "Tambah foto sudut lain"}
                    className="min-h-[38px] px-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 text-xs font-bold flex items-center gap-1 active:scale-95 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? "Photo" : "Foto"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRegisteredFace(person.id)}
                    aria-label={isEn ? `Delete ${person.name}` : `Hapus ${person.name}`}
                    className="w-9 h-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 flex items-center justify-center active:scale-95 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Tombol Lanjut ke BiJALAN */}
      <button
        type="button"
        onClick={onStartBijalan}
        className="w-full min-h-[54px] px-5 rounded-[22px] bg-gradient-to-r from-[#2a9d8f] to-[#38b2ac] hover:brightness-105 text-white font-black text-sm flex items-center justify-center gap-2 shadow-xl active:scale-95 transition"
      >
        <span>{isEn ? "Launch BiJALAN Camera Now" : "Mulai Kamera BiJALAN Sekarang"}</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}
