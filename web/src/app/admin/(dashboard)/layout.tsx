"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, AlertTriangle, BarChart3, GraduationCap, HeartHandshake, LogOut, ShieldAlert, Bell, Clock, History, Map, Megaphone, Settings, Menu, X, Sparkles, Users } from "lucide-react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, query, orderBy, limit, onSnapshot, doc, getDoc } from "firebase/firestore";
import { Toaster, toast } from "react-hot-toast";
import { motion } from "framer-motion";

import { getAdminDemoRole, isAdminDemoMode, setAdminDemoRole, type BiPantauRole } from "@/lib/adminDemoData";
import LanguageSwitcher from "@/components/LanguageSwitcher";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isChecking, setIsChecking] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [portalRole, setPortalRole] = useState<BiPantauRole>("government");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  // Notification State
  const [notifications, setNotifications] = useState<{id:string, type:string, message:string, time:Date}[]>([]);
  const [showNotif, setShowNotif] = useState(false);
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    // 1. Cek apakah pengguna berada dalam mode demo (via query param ?demo=true atau sessionStorage)
    if (isAdminDemoMode()) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem("dibisalitas_admin_demo_mode", "true");
        }
        const resolvedRole: BiPantauRole =
          pathnameRef.current.startsWith("/admin/keluarga") || getAdminDemoRole() === "family"
            ? "family"
            : "government";
        setAdminDemoRole(resolvedRole);
        setPortalRole(resolvedRole);
        setIsDemo(true);
        setUserEmail(
          resolvedRole === "family"
            ? "keluarga.demo@dibisalitas.id"
            : "pemerintah.demo@dibisalitas.id"
        );
        setIsChecking(false);
        setNotifications(
          resolvedRole === "family"
            ? [
                {
                  id: "demo-fam-notif-1",
                  type: "emergency",
                  message: "Simulasi Keluarga: Hendra Wijaya berada di Simpang Dukuh Atas",
                  time: new Date(Date.now() - 1000 * 60 * 10),
                },
              ]
            : [
                {
                  id: "demo-notif-1",
                  type: "emergency",
                  message: "Simulasi: Laporan Darurat SOS Masuk dari Kawasan Sudirman",
                  time: new Date(Date.now() - 1000 * 60 * 15),
                },
                {
                  id: "demo-notif-2",
                  type: "obstacle",
                  message: "Simulasi: Rintangan Baru (Guiding Block Rusak) Ditambahkan",
                  time: new Date(Date.now() - 1000 * 60 * 45),
                },
              ]
        );
      });
      return () => {
        cancelled = true;
      };
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/admin/login");
        return;
      }
      // Verifikasi OTORISASI: izinkan role "admin"/"government" atau role "family"
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (cancelled) return;
        const data = snap.data();
        const isAdminUser =
          user.email === "superadmin@dibisalitas.id" ||
          data?.isAdmin === true ||
          data?.role === "admin" ||
          data?.role === "government";
        const isFamilyUser = data?.role === "family";

        if (isAdminUser) {
          setPortalRole("government");
          setUserEmail(user.email);
          setIsChecking(false);
        } else if (isFamilyUser) {
          setPortalRole("family");
          setUserEmail(user.email);
          setIsChecking(false);
          if (!pathnameRef.current.startsWith("/admin/keluarga") && pathnameRef.current !== "/admin/profile") {
            router.replace("/admin/keluarga");
          }
        } else {
          await signOut(auth);
          router.replace("/admin/login?error=forbidden");
        }
      } catch (e) {
        // Error transien (mis. jaringan / rules) — JANGAN paksa logout; beri opsi muat ulang.
        console.error("Gagal memverifikasi akses admin:", e);
        setAuthError("Gagal memverifikasi akses admin. Periksa koneksi internet lalu muat ulang halaman.");
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [router]);

  // Voice Announcer
  const speakNotif = (type: 'emergency' | 'obstacle') => {
    try {
      if ('speechSynthesis' in window) {
        const msg = new SpeechSynthesisUtterance();
        msg.lang = 'id-ID';
        msg.rate = 0.95;
        msg.pitch = 1.1;
        msg.text = type === 'emergency' 
          ? 'Perhatian, ada laporan darurat baru masuk.' 
          : 'Informasi, data rintangan baru telah ditambahkan.';
        
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(msg);
      }
    } catch(e) {}
  };

  // Global Notification Listener
  useEffect(() => {
    if (isChecking || isDemo || portalRole === "family") return; // Keluarga memantau di /admin/keluarga tanpa listener admin se-kota

    let initialLoadEmergency = true;
    let initialLoadObstacle = true;

    // Listen to Emergency Reports
    const qEmergency = query(
      collection(db, "emergency_reports"),
      orderBy("createdAt", "desc"),
      limit(20)
    );
    const unsubEmergency = onSnapshot(qEmergency, (snapshot) => {
      if (initialLoadEmergency) {
        initialLoadEmergency = false;
        return;
      }
      snapshot.docChanges().forEach((change) => {
        if (change.type === "added") {
          speakNotif('emergency');
          
          setNotifications(prev => [{
            id: change.doc.id,
            type: 'emergency',
            message: 'Laporan Darurat Baru Masuk!',
            time: new Date()
          }, ...prev]);

          toast("Laporan Darurat Baru Masuk!", {
            duration: 6000,
            icon: '🚨',
            style: {
              background: '#fff',
              color: '#ef4444',
              fontWeight: '600',
              borderRadius: '16px',
              boxShadow: '0 4px 24px rgba(0,0,0,0.06)'
            },
          });
        }
      });
    }, (err) => console.warn("Emergency listener error:", err.message));

    // Listen to Obstacle Reports
    const qObstacle = query(
      collection(db, "obstacle_reports"),
      orderBy("createdAt", "desc"),
      limit(20)
    );
    const unsubObstacle = onSnapshot(qObstacle, (snapshot) => {
      if (initialLoadObstacle) {
        initialLoadObstacle = false;
        return;
      }
      snapshot.docChanges().forEach((change) => {
        if (change.type === "added") {
          speakNotif('obstacle');
          
          setNotifications(prev => [{
            id: change.doc.id,
            type: 'obstacle',
            message: 'Data Rintangan Baru Ditambahkan',
            time: new Date()
          }, ...prev]);

          toast("Data Rintangan Baru Ditambahkan!", {
            duration: 5000,
            icon: '🚧',
            style: {
              background: '#fff',
              color: '#f59e0b',
              fontWeight: '600',
              borderRadius: '16px',
              boxShadow: '0 4px 24px rgba(0,0,0,0.06)'
            },
          });
        }
      });
    }, (err) => console.warn("Obstacle listener error:", err.message));

    return () => {
      unsubEmergency();
      unsubObstacle();
    };
  }, [isChecking, isDemo, portalRole]);

  const handleLogout = async () => {
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("dibisalitas_admin_demo_mode");
        window.sessionStorage.removeItem("dibisalitas_bipantau_demo_role");
      }
      await signOut(auth);
      router.push("/admin/login");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const handleSwitchDemoRole = (targetRole: BiPantauRole) => {
    setAdminDemoRole(targetRole);
    setPortalRole(targetRole);
    setUserEmail(
      targetRole === "family"
        ? "keluarga.demo@dibisalitas.id"
        : "pemerintah.demo@dibisalitas.id"
    );
    router.push(
      targetRole === "family"
        ? "/admin/keluarga?demo=true&role=family"
        : "/admin/dashboard?demo=true&role=government"
    );
  };

  if (isChecking) {
    return (
      <div className="min-h-screen neo-page flex flex-col items-center justify-center gap-4 px-6 text-center">
        {authError ? (
          <>
            <p className="text-slate-600 font-medium max-w-sm">{authError}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#00B894] text-white rounded-xl font-semibold text-sm hover:bg-[#00a383] transition-colors"
            >
              Muat Ulang
            </button>
          </>
        ) : (
          <Activity className="w-8 h-8 text-[#00B894] animate-spin" />
        )}
      </div>
    );
  }

  const governmentMenuItems = [
    {
      title: "BiPANTAU",
      href: "/admin/dashboard",
      icon: <Activity className="w-5 h-5" />,
    },
    {
      title: "Statistik Data",
      href: "/admin/statistik",
      icon: <BarChart3 className="w-5 h-5" />,
    },
    {
      title: "Laporan Rintangan",
      href: "/admin/rintangan",
      icon: <AlertTriangle className="w-5 h-5" />,
    },
    {
      title: "Riwayat Darurat",
      href: "/admin/history",
      icon: <History className="w-5 h-5" />,
    },
    {
      title: "Peta Hotspot",
      href: "/admin/maps",
      icon: <Map className="w-5 h-5" />,
    },
    {
      title: "Pengumuman",
      href: "/admin/pengumuman",
      icon: <Megaphone className="w-5 h-5" />,
    },
    {
      title: "BiKELOLA",
      href: "/admin/bikelola",
      icon: <GraduationCap className="w-5 h-5" />,
    },
    {
      title: "Studio 3D Isyarat",
      href: "/admin/studio-isyarat",
      icon: <Sparkles className="w-5 h-5 text-amber-500" />,
    },
    {
      title: "Pengaturan Profil",
      href: "/admin/profile",
      icon: <Settings className="w-5 h-5" />,
    },
  ];

  const familyMenuItems = [
    {
      title: "Pantau Keluarga",
      href: "/admin/keluarga",
      icon: <HeartHandshake className="w-5 h-5" />,
    },
    {
      title: "SOS Keluarga",
      href: "/admin/keluarga/sos",
      icon: <ShieldAlert className="w-5 h-5" />,
    },
    {
      title: "Wajah BiJALAN",
      href: "/admin/keluarga/wajah",
      icon: <Users className="w-5 h-5" />,
    },
    {
      title: "Rintangan & Info",
      href: "/admin/keluarga/info",
      icon: <Megaphone className="w-5 h-5" />,
    },
    {
      title: "Pengaturan Profil",
      href: "/admin/profile",
      icon: <Settings className="w-5 h-5" />,
    },
  ];

  const menuItems = portalRole === "family" ? familyMenuItems : governmentMenuItems;

  return (
    <div className="h-[100dvh] w-full neo-page flex font-sans text-slate-800 selection:bg-[#00B894]/20 selection:text-[#00B894] overflow-hidden">
      <Toaster position="top-right" />
      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden" 
          onClick={() => setIsMobileMenuOpen(false)} 
        />
      )}

      {/* ── Sidebar ── */}
      <aside className={`peer group bg-[#F4FBF9] border-r-2 border-white/60 flex flex-col fixed inset-y-0 left-0 z-50 transition-[width,transform] duration-300 lg:translate-x-0 shadow-[8px_0_24px_rgba(163,177,198,0.15)] overflow-y-auto overflow-x-hidden h-full overscroll-contain ${
        isMobileMenuOpen ? "translate-x-0 w-72" : "-translate-x-full w-72 lg:w-[5.5rem] lg:hover:w-72"
      }`}>
        <div className="p-5 flex items-center gap-4 relative whitespace-nowrap">
          <button 
            onClick={() => setIsMobileMenuOpen(false)}
            className="absolute top-5 right-5 w-8 h-8 flex items-center justify-center neo-flat text-slate-400 rounded-full hover:-translate-y-[2px] hover:text-slate-600 lg:hidden border-none"
          >
            <X className="w-4 h-4" />
          </button>
          <img src="/logo/logo.png" alt="Logo" className="w-12 h-12 object-cover rounded-xl shadow-[4px_4px_10px_#cedcd8,-4px_-4px_10px_#ffffff] shrink-0" />
          <div className="transition-opacity duration-300 lg:opacity-0 lg:group-hover:opacity-100">
            <h1 className="font-extrabold text-xl text-slate-900 tracking-tight">diBISAlitas</h1>
            <p className="text-[10px] text-[#00B894] font-extrabold uppercase tracking-widest mt-0.5">
              {portalRole === "family" ? "Portal Keluarga" : "Portal Pemerintah"}
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-1 mt-4 relative">
          {menuItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-4 px-4 py-3.5 rounded-2xl transition-all duration-300 whitespace-nowrap border-none ${
                  isActive 
                    ? "text-white font-extrabold" 
                    : "text-slate-500 hover:neo-flat hover:-translate-y-[2px] hover:text-[#00B894] font-extrabold"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeAdminNavTab"
                    className="!absolute inset-0 neo-flat-primary rounded-2xl"
                    transition={{ type: "spring", stiffness: 60, damping: 12 }}
                  />
                )}
                <div className="shrink-0 relative z-10">{item.icon}</div>
                <span className="text-sm transition-opacity duration-300 lg:opacity-0 lg:group-hover:opacity-100 relative z-10">{item.title}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t-2 border-white/50 space-y-3 whitespace-nowrap">
          {/* Language Switcher */}
          <div className="flex items-center justify-center lg:justify-between px-1 py-1">
            <span className="hidden lg:group-hover:inline text-xs font-extrabold text-slate-500">Bahasa / Language</span>
            <LanguageSwitcher variant="compact" />
          </div>

          {/* Notifikasi Button */}
          <button
            onClick={() => {
              setShowNotif(true);
              if (window.innerWidth < 1024) {
                setIsMobileMenuOpen(false);
              }
            }}
            className="w-full flex items-center gap-4 px-4 py-3.5 rounded-2xl text-slate-500 font-extrabold hover:neo-flat hover:-translate-y-[2px] hover:text-[#00B894] transition-all border-none"
          >
            <div className="relative shrink-0">
              <Bell className="w-5 h-5" />
              {notifications.length > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-[#F4FBF9] animate-pulse"></span>
              )}
            </div>
            <div className="flex flex-1 items-center justify-between transition-opacity duration-300 lg:opacity-0 lg:group-hover:opacity-100">
              <span className="text-sm">Notifikasi</span>
              {notifications.length > 0 && (
                <span className="text-[10px] font-extrabold neo-pressed text-[#00B894] px-2 py-0.5 rounded-lg border-none">
                  {notifications.length} Baru
                </span>
              )}
            </div>
          </button>

          {/* Kartu identitas admin */}
          <Link
            href="/admin/profile"
            className="flex items-center gap-3 px-3 py-3 rounded-2xl neo-pressed hover:-translate-y-[1px] transition-all group/profile border-none"
          >
            <div className="w-10 h-10 rounded-xl neo-flat flex items-center justify-center text-[#00B894] font-extrabold text-lg shrink-0 mx-auto lg:mx-0 border-none">
              {(userEmail?.[0] || "A").toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 transition-opacity duration-300 lg:opacity-0 lg:group-hover:opacity-100">
              <p className="text-sm font-extrabold text-slate-800 truncate">
                {portalRole === "family"
                  ? isDemo
                    ? "Keluarga (Demo)"
                    : "Pendamping Keluarga"
                  : isDemo
                  ? "Pemerintah (Demo)"
                  : "Admin Pemerintah"}
              </p>
              <p className="text-xs text-slate-500 font-bold truncate mt-0.5">{userEmail || "admin"}</p>
            </div>
            <Settings className="w-4 h-4 text-slate-400 group-hover/profile:text-[#00B894] transition-colors shrink-0 lg:opacity-0 lg:group-hover:opacity-100" />
          </Link>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-4 px-4 py-3.5 rounded-2xl text-slate-500 font-extrabold hover:neo-flat hover:-translate-y-[2px] hover:text-rose-500 transition-all border-none"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span className="text-sm transition-opacity duration-300 lg:opacity-0 lg:group-hover:opacity-100">
              {isDemo ? "Keluar Demo" : "Keluar Sistem"}
            </span>
          </button>
        </div>
      </aside>

      {/* ── Main Content Area ── */}
      <main className="flex-1 h-full overflow-y-auto overflow-x-hidden relative min-w-0 lg:ml-[5.5rem] peer-hover:lg:ml-72 transition-all duration-300">
        {/* Mobile Hamburger Button & Language Switcher */}
        <div className="lg:hidden p-4 sticky top-0 z-20 neo-page/80 backdrop-blur-sm flex items-center justify-between">
          <button 
            onClick={() => setIsMobileMenuOpen(true)}
            className="p-3 w-12 h-12 flex items-center justify-center neo-flat text-slate-500 border-none"
          >
            <Menu className="w-6 h-6" />
          </button>
          <LanguageSwitcher variant="compact" />
        </div>

        {/* Demo Mode Notice Banner */}
        {isDemo && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 lg:gap-6 text-amber-900">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 flex-1">
              <span className="px-3 py-1.5 rounded-xl bg-amber-500 text-white font-extrabold text-xs sm:text-sm shrink-0 tracking-wider">
                MODE DEMO (PANTAU ONLY)
              </span>
              <div>
                <p className="text-sm sm:text-base font-extrabold leading-tight">
                  Simulasi Eksplorasi Command Center BiPANTAU
                </p>
                <p className="text-xs sm:text-sm text-amber-700 mt-1 leading-relaxed max-w-3xl">
                  Anda dapat memantau seluruh peta GIS, riwayat hotspot, dan laporan masuk. Operasi modifikasi data (CRUD) dinonaktifkan untuk menjaga keamanan data simulasi.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full lg:w-auto">
              <button
                type="button"
                onClick={() =>
                  handleSwitchDemoRole(portalRole === "family" ? "government" : "family")
                }
                className="px-4 py-2.5 rounded-xl bg-white/80 hover:bg-white text-amber-900 border border-amber-500/40 font-extrabold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                {portalRole === "family"
                  ? "Beralih ke Demo Pemerintah"
                  : "Beralih ke Demo Keluarga"}
              </button>
              <Link
                href="/demo"
                className="w-full sm:w-auto text-center px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-sm transition-colors shrink-0 shadow-sm"
              >
                Kembali ke Pusat Demo
              </Link>
            </div>
          </div>
        )}

        <div className="min-h-full w-full p-4 sm:p-6 lg:p-8 lg:pt-8">
          {children}
        </div>
      </main>

      {/* Backdrop for Notification Popup */}
      {showNotif && (
        <div 
          className="fixed inset-0 z-[90] bg-slate-900/40 backdrop-blur-sm sm:bg-transparent sm:backdrop-blur-none transition-all cursor-default" 
          onClick={() => setShowNotif(false)} 
        />
      )}

      {/* Notification Popout (Outside Sidebar to avoid clipping) */}
      {showNotif && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 sm:top-auto sm:bottom-6 sm:left-[6.5rem] sm:translate-x-0 sm:translate-y-0 z-[100] w-[calc(100vw-2rem)] sm:w-96 neo-flat border-none overflow-hidden animate-in fade-in zoom-in-95 sm:slide-in-from-bottom-6 duration-300">
          <div className="px-5 py-5 flex items-center justify-between">
            <h3 className="font-extrabold text-slate-800">Notifikasi</h3>
            <button onClick={() => setShowNotif(false)} className="sm:hidden w-8 h-8 flex items-center justify-center rounded-full neo-flat hover:-translate-y-[2px] transition-all border-none">
              <X className="w-4 h-4 text-slate-500" />
            </button>
            <span className="hidden sm:inline-flex items-center text-[10px] font-extrabold neo-pressed text-[#00B894] px-3 py-1.5 rounded-lg border-none uppercase tracking-wider">
              {notifications.length} Baru
            </span>
          </div>
          <div className="max-h-[60vh] overflow-y-auto px-4 pb-4 flex flex-col gap-3">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-slate-500 text-sm font-bold neo-pressed rounded-2xl border-none">Belum ada notifikasi baru</div>
            ) : (
              notifications.map((n, idx) => (
                <div key={`${n.id}-${idx}`} className="p-4 neo-pressed rounded-2xl border-none flex gap-3.5 whitespace-normal transition-all">
                  <div className={`mt-0.5 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 neo-flat border-none ${
                    n.type === 'emergency' ? 'text-rose-500' : 'text-amber-500'
                  }`}>
                    {n.type === 'emergency' ? <ShieldAlert className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-slate-800 leading-snug">{n.message}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 text-xs text-slate-400 font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      {n.time.toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'})}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
