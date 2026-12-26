"use client";

import { useState, useEffect } from "react";
import { Activity, AlertCircle, Building2, Eye, EyeOff, Info, UserPlus, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { motion, AnimatePresence } from "framer-motion";
import { setAdminDemoRole, type BiPantauRole } from "@/lib/adminDemoData";
import { linkMemberByCodeOrEmail } from "@/lib/bipantauFamilyService";

export default function AdminLogin() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<BiPantauRole>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("role") === "family" || params.get("invite")) return "family";
    }
    return "government";
  });
  const [familyAuthMode, setFamilyAuthMode] = useState<"login" | "register">(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("invite")) return "register";
    }
    return "login";
  });

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("email") || "";
    }
    return "";
  });
  const [password, setPassword] = useState("");
  const [familyCodeInput, setFamilyCodeInput] = useState(() => {
    if (typeof window !== "undefined") {
      return new URLSearchParams(window.location.search).get("invite") || "";
    }
    return "";
  });

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("error") === "forbidden") {
        return "Halaman khusus akun Pemerintah / Keluarga terdaftar di BiPANTAU.";
      }
    }
    return "";
  });
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const isDemo = params.get("demo") === "true";
      const roleParam = params.get("role");
      if (isDemo) {
        const targetRole: BiPantauRole = roleParam === "family" ? "family" : "government";
        window.sessionStorage.setItem("dibisalitas_admin_demo_mode", "true");
        setAdminDemoRole(targetRole);
        router.replace(
          targetRole === "family"
            ? "/admin/keluarga?demo=true&role=family"
            : "/admin/dashboard?demo=true&role=government"
        );
        return;
      }

      const reason = params.get("error");
      if (reason === "forbidden") {
        window.history.replaceState({}, "", "/admin/login");
      }
    }
  }, [router]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setIsCheckingAuth(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        const data = snap.data();
        const isGov =
          user.email === "superadmin@dibisalitas.id" ||
          data?.isAdmin === true ||
          data?.role === "admin" ||
          data?.role === "government";
        const isFamily = data?.role === "family";

        if (isGov) {
          router.replace("/admin/dashboard");
          return;
        }
        if (isFamily) {
          router.replace("/admin/keluarga");
          return;
        }
      } catch {
        // Abaikan error transien saat cek awal
      }
      setIsCheckingAuth(false);
    });
    return () => unsubscribe();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setIsLoading(true);
    setError("");
    setNotice("");

    try {
      if (selectedRole === "family" && familyAuthMode === "register") {
        if (!fullName.trim()) {
          setError("Nama lengkap wajib diisi.");
          setIsLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: fullName.trim() });
        await setDoc(doc(db, "users", cred.user.uid), {
          name: fullName.trim(),
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          role: "family",
          isAdmin: false,
          linkedMemberIds: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (familyCodeInput.trim()) {
          const codes = familyCodeInput
            .split(",")
            .map((c) => c.trim())
            .filter(Boolean);
          for (const code of codes) {
            await linkMemberByCodeOrEmail(cred.user.uid, code, false);
          }
        }
        router.replace("/admin/keluarga");
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const snap = await getDoc(doc(db, "users", cred.user.uid));
      const data = snap.data();
      const isGov =
        cred.user.email === "superadmin@dibisalitas.id" ||
        data?.isAdmin === true ||
        data?.role === "admin" ||
        data?.role === "government";
      const isFamily = data?.role === "family";

      if (selectedRole === "government") {
        if (!isGov) {
          setError("Akun ini tidak memiliki akses Pemerintah / Admin.");
          setIsLoading(false);
          return;
        }
        router.replace("/admin/dashboard");
        return;
      }

      // Jalur Keluarga
      if (isFamily) {
        router.replace("/admin/keluarga");
        return;
      }
      if (isGov) {
        router.replace("/admin/dashboard");
        return;
      }

      setError(
        "Akun ini terdaftar sebagai pengguna aplikasi. Gunakan 'Daftar Akun Keluarga' untuk membuat akun pendamping."
      );
      setIsLoading(false);
    } catch (err: unknown) {
      console.error("Auth Error:", err);
      const code = (err as { code?: string })?.code;
      if (code === "auth/email-already-in-use") {
        setError("Email sudah terdaftar. Silakan masuk di tab Masuk.");
      } else if (code === "auth/weak-password") {
        setError("Kata sandi minimal 6 karakter.");
      } else {
        setError("Email atau kata sandi salah.");
      }
      setIsLoading(false);
    }
  };

  const enterDemo = (role: BiPantauRole) => {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("dibisalitas_admin_demo_mode", "true");
    }
    setAdminDemoRole(role);
    router.push(
      role === "family"
        ? "/admin/keluarga?demo=true&role=family"
        : "/admin/dashboard?demo=true&role=government"
    );
  };

  const containerVariants = {
    hidden: { opacity: 1 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.08, delayChildren: 0.05 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 1, x: isMobile ? 0 : 40, y: isMobile ? 20 : 0 },
    visible: { opacity: 1, x: 0, y: 0, transition: { type: "spring" as const, stiffness: 120, damping: 16 } },
  };

  if (isCheckingAuth) {
    return (
      <div className="w-full h-screen bg-[#E8F4F1] flex items-center justify-center">
        <Activity className="w-8 h-8 text-[#00B894] animate-spin" />
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen relative bg-white font-sans flex flex-col lg:flex-row justify-end overflow-x-hidden">
      {/* KIRI/ATAS: GAMBAR FULL BLEED */}
      <div className="absolute top-0 left-0 w-full h-[55vh] lg:h-full lg:w-[55%] z-0 overflow-hidden bg-[#E8F4F1]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/latar-belakang-login.png"
          alt="Latar Belakang Login"
          className="w-full h-full object-cover object-top lg:object-center"
          onError={(e) => {
            e.currentTarget.src = "/images/login.jpeg";
          }}
        />
        <div className="absolute inset-0 bg-black/5" />
      </div>

      {/* KANAN/BAWAH: KOTAK FORM LOGIN 2 JALUR */}
      <motion.div
        initial={{ opacity: 1, x: isMobile ? 0 : 30, y: isMobile ? 30 : 0 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="w-full lg:w-[50%] min-h-[72vh] lg:min-h-screen mt-[28vh] lg:mt-0 bg-[#E8F4F1] rounded-t-[3rem] lg:rounded-none lg:rounded-l-[4rem] shadow-[0_-20px_50px_rgba(0,0,0,0.45)] lg:shadow-[-20px_0_50px_rgba(0,0,0,0.45)] flex flex-col justify-center items-center p-6 sm:p-12 relative z-10"
      >
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="w-full max-w-md py-6"
        >
          <motion.div variants={itemVariants} className="flex justify-center mb-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo/logo.png"
              alt="diBISAlitas"
              className="w-20 h-20 sm:w-24 sm:h-24 object-contain bg-white rounded-2xl neo-flat"
            />
          </motion.div>

          <motion.div variants={itemVariants} className="text-center mb-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">
              Portal BiPANTAU
            </h2>
            <p className="text-slate-500 font-bold text-sm mt-1">
              Pilih jalur masuk sesuai peran Anda
            </p>
          </motion.div>

          {/* Pemilih 2 Jalur Login: Pemerintah vs Keluarga */}
          <motion.div
            variants={itemVariants}
            className="grid grid-cols-2 gap-2.5 p-1.5 rounded-[1.5rem] neo-pressed mb-6"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedRole("government");
                setError("");
              }}
              className={`py-3 px-3 rounded-[1.2rem] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all ${
                selectedRole === "government"
                  ? "bg-white text-[#00B894] shadow-md"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span>Pemerintah</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole("family");
                setError("");
              }}
              className={`py-3 px-3 rounded-[1.2rem] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all ${
                selectedRole === "family"
                  ? "bg-white text-[#00B894] shadow-md"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Keluarga</span>
            </button>
          </motion.div>

          {/* Sub-tab Masuk / Daftar Akun Keluarga */}
          {selectedRole === "family" && (
            <div className="flex items-center justify-center gap-3 mb-5">
              <button
                type="button"
                onClick={() => {
                  setFamilyAuthMode("login");
                  setError("");
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-extrabold transition ${
                  familyAuthMode === "login"
                    ? "bg-[#00B894] text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Masuk Keluarga
              </button>
              <button
                type="button"
                onClick={() => {
                  setFamilyAuthMode("register");
                  setError("");
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1 transition ${
                  familyAuthMode === "register"
                    ? "bg-[#00B894] text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Daftar Keluarga</span>
              </button>
            </div>
          )}

          <AnimatePresence>
            {notice && !error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-5 flex items-start gap-3 p-4 neo-pressed border-none text-slate-600 rounded-2xl text-xs font-bold overflow-hidden"
              >
                <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-[#00B894]" />
                <p>{notice}</p>
              </motion.div>
            )}
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-5 flex items-start gap-3 p-4 neo-pressed border-none text-rose-500 rounded-2xl text-xs font-bold overflow-hidden"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <p>{error}</p>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.form variants={itemVariants} onSubmit={handleSubmit} className="space-y-4">
            {selectedRole === "family" && familyAuthMode === "register" && (
              <div>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-6 py-3.5 neo-pressed-input text-sm font-bold text-slate-700 placeholder:text-slate-400 bg-[#E8F4F1] rounded-[2rem] outline-none focus:ring-2 focus:ring-[#00B894]/30"
                  placeholder="Nama Lengkap Keluarga / Pendamping"
                />
              </div>
            )}

            <div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-6 py-3.5 neo-pressed-input text-sm font-bold text-slate-700 placeholder:text-slate-400 bg-[#E8F4F1] rounded-[2rem] outline-none focus:ring-2 focus:ring-[#00B894]/30"
                placeholder={
                  selectedRole === "government" ? "Email Instansi / Admin" : "Alamat Email Keluarga"
                }
              />
            </div>

            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-6 pr-12 py-3.5 neo-pressed-input text-sm font-bold text-slate-700 placeholder:text-slate-400 bg-[#E8F4F1] rounded-[2rem] outline-none focus:ring-2 focus:ring-[#00B894]/30"
                placeholder="Kata Sandi"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-5 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            {selectedRole === "family" && familyAuthMode === "register" && (
              <div>
                <input
                  type="text"
                  value={familyCodeInput}
                  onChange={(e) => setFamilyCodeInput(e.target.value)}
                  className="w-full px-6 py-3.5 neo-pressed-input text-sm font-bold text-slate-700 placeholder:text-slate-400 bg-[#E8F4F1] rounded-[2rem] outline-none focus:ring-2 focus:ring-[#00B894]/30"
                  placeholder="Kode Keluarga (opsional, mis. BISA-4829)"
                />
              </div>
            )}

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={isLoading}
              className={`neo-flat w-full py-4 mt-2 rounded-[2rem] font-extrabold text-[#00B894] text-base transition-all flex items-center justify-center gap-2 border-none ${
                isLoading ? "opacity-60 cursor-not-allowed" : "hover:text-[#00a383]"
              }`}
            >
              {isLoading && <Activity className="w-4 h-4 animate-spin" />}
              <span>
                {selectedRole === "government"
                  ? "Masuk Portal Pemerintah"
                  : familyAuthMode === "register"
                  ? "Daftar & Masuk Keluarga"
                  : "Masuk Portal Keluarga"}
              </span>
            </motion.button>

            {/* Quick Demo Access untuk kedua jalur */}
            <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3 text-center">
              <button
                type="button"
                onClick={() => enterDemo(selectedRole)}
                className="text-xs font-extrabold text-[#00B894] hover:text-[#00a383] underline transition-colors"
              >
                {selectedRole === "government"
                  ? "Masuk Demo Pemerintah (Mode Tamu)"
                  : "Masuk Demo Keluarga (Mode Tamu)"}
              </button>
            </div>
          </motion.form>
        </motion.div>
      </motion.div>
    </div>
  );
}
