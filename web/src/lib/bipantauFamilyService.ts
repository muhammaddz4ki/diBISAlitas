import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  INITIAL_DEMO_FAMILY_COMPANIONS,
  INITIAL_DEMO_FAMILY_MEMBERS,
  type DemoFamilyMember,
  type FamilyCompanionDashboard,
} from "@/lib/adminDemoData";

const LOCAL_FAMILY_LINKS_KEY = "dibisalitas_demo_family_members_v1";
const LOCAL_FAMILY_COMPANIONS_KEY = "dibisalitas_demo_family_companions_v1";
const LOCAL_USER_FAMILY_CODE_PREFIX = "dibisalitas_user_family_code_";

export function generateFamilyCode(seed?: string): string {
  if (seed) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    const num = 1000 + (hash % 9000);
    return `BISA-${num}`;
  }
  const randomNum = 1000 + Math.floor(Math.random() * 9000);
  return `BISA-${randomNum}`;
}

export function normalizeFamilyCode(input: string): string {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  if (/^\d{4}$/.test(cleaned)) return `BISA-${cleaned}`;
  return cleaned;
}

/**
 * Memastikan akun penyandang disabilitas memiliki `familyCode` unik di Firestore & localStorage.
 */
export async function ensureUserFamilyCode(
  uid: string,
  fallbackSeed?: string
): Promise<string> {
  const cacheKey = `${LOCAL_USER_FAMILY_CODE_PREFIX}${uid}`;
  if (typeof window !== "undefined") {
    const cached = window.localStorage.getItem(cacheKey);
    if (cached && cached.startsWith("BISA-")) {
      return cached;
    }
  }

  try {
    const userRef = doc(db, "users", uid);
    const snap = await getDoc(userRef);
    const existing = snap.data()?.familyCode;
    if (typeof existing === "string" && existing.trim()) {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(cacheKey, existing);
      }
      return existing;
    }
    const generated = generateFamilyCode(fallbackSeed || uid);
    await setDoc(userRef, { familyCode: generated }, { merge: true });
    if (typeof window !== "undefined") {
      window.localStorage.setItem(cacheKey, generated);
    }
    return generated;
  } catch {
    const fallback = generateFamilyCode(fallbackSeed || uid);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(cacheKey, fallback);
    }
    return fallback;
  }
}

export function loadDemoFamilyMembers(): DemoFamilyMember[] {
  if (typeof window === "undefined") return INITIAL_DEMO_FAMILY_MEMBERS;
  try {
    const raw = window.localStorage.getItem(LOCAL_FAMILY_LINKS_KEY);
    if (!raw) return INITIAL_DEMO_FAMILY_MEMBERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as DemoFamilyMember[])
      : INITIAL_DEMO_FAMILY_MEMBERS;
  } catch {
    return INITIAL_DEMO_FAMILY_MEMBERS;
  }
}

export function saveDemoFamilyMembers(members: DemoFamilyMember[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_FAMILY_LINKS_KEY, JSON.stringify(members));
  } catch {
    // Abaikan jika localStorage penuh/dibatasi
  }
}

export async function fetchLinkedFamilyMembers(
  familyUid: string,
  isDemo: boolean
): Promise<DemoFamilyMember[]> {
  if (isDemo) {
    return loadDemoFamilyMembers();
  }

  const famSnap = await getDoc(doc(db, "users", familyUid));
  const linkedIds: string[] = Array.isArray(famSnap.data()?.linkedMemberIds)
    ? famSnap.data()?.linkedMemberIds
    : [];

  if (linkedIds.length === 0) return [];

  const members: DemoFamilyMember[] = [];
  for (const memberUid of linkedIds) {
    try {
      const mSnap = await getDoc(doc(db, "users", memberUid));
      if (!mSnap.exists()) continue;
      const d = mSnap.data();
      members.push({
        uid: mSnap.id,
        name: d.name || d.fullName || d.email || "Anggota Keluarga",
        email: d.email || "",
        phone: d.phone || "",
        disabilityType: d.disabilityType || "Penyandang Disabilitas",
        familyCode: d.familyCode || generateFamilyCode(mSnap.id),
        lastLocationLabel: d.lastLocationLabel || "Lokasi terakhir dari aplikasi pengguna",
        latitude: typeof d.lastLatitude === "number" ? d.lastLatitude : -6.1932,
        longitude: typeof d.lastLongitude === "number" ? d.lastLongitude : 106.8228,
        deviceStatus: d.deviceStatus || "Terhubung ke diBISAlitas",
        lastActiveAt: d.updatedAt || { seconds: Math.floor(Date.now() / 1000) },
      });
    } catch {
      // Lewati jika dokumen tidak dapat dibaca
    }
  }
  return members;
}

export interface LinkMemberResult {
  ok: boolean;
  message: string;
  member?: DemoFamilyMember;
}

/**
 * Menautkan akun anggota keluarga berdasarkan Kode Keluarga (mis. BISA-4829) atau email akun.
 */
export async function linkMemberByCodeOrEmail(
  familyUid: string,
  codeOrEmail: string,
  isDemo: boolean
): Promise<LinkMemberResult> {
  const raw = codeOrEmail.trim();
  if (!raw) {
    return { ok: false, message: "Masukkan Kode Keluarga atau email anggota terlebih dahulu." };
  }

  const normalizedCode = normalizeFamilyCode(raw);
  const isEmail = raw.includes("@");

  if (isDemo) {
    const current = loadDemoFamilyMembers();
    const already = current.find(
      (m) =>
        m.familyCode.toUpperCase() === normalizedCode ||
        m.email.toLowerCase() === raw.toLowerCase()
    );
    if (already) {
      return { ok: false, message: `${already.name} sudah tertaut dalam daftar keluarga Anda.` };
    }

    const demoPool: DemoFamilyMember[] = [
      ...INITIAL_DEMO_FAMILY_MEMBERS,
      {
        uid: "usr-demo-02",
        name: "Dewi Lestari",
        email: "dewi.lestari@demo.dibisalitas.id",
        phone: "085612349876",
        disabilityType: "Tunadaksa (Kursi Roda)",
        familyCode: "BISA-2045",
        lastLocationLabel: "Trotoar Gedung WTC Sudirman, Jakarta Selatan",
        latitude: -6.2115,
        longitude: 106.8153,
        deviceStatus: "BiSAFE Aktif · Baterai 91%",
        lastActiveAt: { seconds: Math.floor(Date.now() / 1000) },
      },
    ];

    const matchedDemo = demoPool.find(
      (m) =>
        m.familyCode.toUpperCase() === normalizedCode ||
        m.email.toLowerCase() === raw.toLowerCase()
    );

    const added: DemoFamilyMember = matchedDemo ?? {
      uid: `usr-demo-${Date.now().toString(36)}`,
      name: isEmail ? raw.split("@")[0] : `Anggota (${normalizedCode})`,
      email: isEmail ? raw : `${normalizedCode.toLowerCase()}@demo.dibisalitas.id`,
      phone: "081200000000",
      disabilityType: "Tunanetra",
      familyCode: isEmail ? generateFamilyCode(raw) : normalizedCode,
      lastLocationLabel: "Area Simulasi Sekitar Jl. Jenderal Sudirman",
      latitude: -6.2005,
      longitude: 106.823,
      deviceStatus: "Simulasi Terhubung",
      lastActiveAt: { seconds: Math.floor(Date.now() / 1000) },
    };

    saveDemoFamilyMembers([added, ...current]);
    return {
      ok: true,
      message: `${added.name} berhasil ditautkan ke pemantauan keluarga.`,
      member: added,
    };
  }

  try {
    const usersCol = collection(db, "users");
    const q = isEmail
      ? query(usersCol, where("email", "==", raw.toLowerCase()))
      : query(usersCol, where("familyCode", "==", normalizedCode));

    const snap = await getDocs(q);
    if (snap.empty) {
      return {
        ok: false,
        message: isEmail
          ? "Akun dengan email tersebut tidak ditemukan."
          : `Kode Keluarga ${normalizedCode} tidak ditemukan. Pastikan kode dari menu Profil pengguna benar.`,
      };
    }

    const targetDoc = snap.docs[0];
    if (targetDoc.id === familyUid) {
      return { ok: false, message: "Tidak dapat menautkan akun Anda sendiri." };
    }

    const d = targetDoc.data();
    await setDoc(
      doc(db, "users", familyUid),
      { linkedMemberIds: arrayUnion(targetDoc.id) },
      { merge: true }
    );
    await setDoc(
      doc(db, "users", targetDoc.id),
      { linkedFamilyIds: arrayUnion(familyUid) },
      { merge: true }
    );

    const member: DemoFamilyMember = {
      uid: targetDoc.id,
      name: d.name || d.fullName || d.email || "Anggota Keluarga",
      email: d.email || "",
      phone: d.phone || "",
      disabilityType: d.disabilityType || "Penyandang Disabilitas",
      familyCode: d.familyCode || normalizedCode,
      lastLocationLabel: d.lastLocationLabel || "Lokasi terakhir dari aplikasi pengguna",
      latitude: typeof d.lastLatitude === "number" ? d.lastLatitude : -6.1932,
      longitude: typeof d.lastLongitude === "number" ? d.lastLongitude : 106.8228,
      deviceStatus: d.deviceStatus || "Terhubung ke diBISAlitas",
      lastActiveAt: { seconds: Math.floor(Date.now() / 1000) },
    };

    return {
      ok: true,
      message: `${member.name} berhasil ditautkan ke akun keluarga Anda.`,
      member,
    };
  } catch (err) {
    console.error("Gagal menautkan anggota keluarga:", err);
    return {
      ok: false,
      message: "Gagal menautkan anggota. Periksa koneksi internet dan izin Firestore.",
    };
  }
}

export async function unlinkMember(
  familyUid: string,
  memberUid: string,
  isDemo: boolean
): Promise<void> {
  if (isDemo) {
    const next = loadDemoFamilyMembers().filter((m) => m.uid !== memberUid);
    saveDemoFamilyMembers(next);
    return;
  }

  await setDoc(
    doc(db, "users", familyUid),
    { linkedMemberIds: arrayRemove(memberUid) },
    { merge: true }
  );
  await setDoc(
    doc(db, "users", memberUid),
    { linkedFamilyIds: arrayRemove(familyUid) },
    { merge: true }
  );
}

export function loadDemoFamilyCompanions(): FamilyCompanionDashboard[] {
  if (typeof window === "undefined") return INITIAL_DEMO_FAMILY_COMPANIONS;
  try {
    const raw = window.localStorage.getItem(LOCAL_FAMILY_COMPANIONS_KEY);
    if (!raw) return INITIAL_DEMO_FAMILY_COMPANIONS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as FamilyCompanionDashboard[])
      : INITIAL_DEMO_FAMILY_COMPANIONS;
  } catch {
    return INITIAL_DEMO_FAMILY_COMPANIONS;
  }
}

export function saveDemoFamilyCompanions(list: FamilyCompanionDashboard[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_FAMILY_COMPANIONS_KEY, JSON.stringify(list));
  } catch {
    // Abaikan jika localStorage penuh/dibatasi
  }
}

/**
 * Mengambil seluruh akun dashboard keluarga lain yang ikut memantau anggota disabilitas yang sama.
 */
export async function fetchFamilyCompanions(
  familyUid: string,
  members: DemoFamilyMember[],
  isDemo: boolean
): Promise<FamilyCompanionDashboard[]> {
  if (isDemo) {
    return loadDemoFamilyCompanions();
  }

  if (members.length === 0) return [];

  const byCompanionId = new Map<string, FamilyCompanionDashboard>();

  for (const member of members) {
    try {
      const mSnap = await getDoc(doc(db, "users", member.uid));
      if (!mSnap.exists()) continue;
      const mData = mSnap.data();

      // 1. Akun keluarga aktif yang sudah terhubung
      const linkedFamilies: string[] = Array.isArray(mData.linkedFamilyIds)
        ? mData.linkedFamilyIds
        : [];

      for (const compUid of linkedFamilies) {
        if (!compUid || compUid === familyUid) continue;
        const existing = byCompanionId.get(compUid);
        if (existing) {
          if (!existing.sharedMemberIds.includes(member.uid)) {
            existing.sharedMemberIds.push(member.uid);
          }
          continue;
        }
        try {
          const cSnap = await getDoc(doc(db, "users", compUid));
          const cData = cSnap.data();
          byCompanionId.set(compUid, {
            id: compUid,
            name: cData?.name || cData?.fullName || cData?.email || "Pendamping Keluarga",
            email: cData?.email || "-",
            relation: cData?.relation || "Keluarga Pendamping",
            status: "active",
            sharedMemberIds: [member.uid],
          });
        } catch {
          // Abaikan jika profil pendamping tidak dapat dibaca
        }
      }

      // 2. Undangan tertunda (jika kerabat belum selesai daftar)
      const pendingList: Array<{ email?: string; relation?: string }> = Array.isArray(
        mData.pendingCompanionInvites
      )
        ? mData.pendingCompanionInvites
        : [];
      for (const inv of pendingList) {
        const email = (inv.email || "").trim().toLowerCase();
        if (!email) continue;
        const pendingKey = `pending:${email}`;
        const existing = byCompanionId.get(pendingKey);
        if (existing) {
          if (!existing.sharedMemberIds.includes(member.uid)) {
            existing.sharedMemberIds.push(member.uid);
          }
        } else {
          byCompanionId.set(pendingKey, {
            id: pendingKey,
            name: email.split("@")[0],
            email,
            relation: inv.relation || "Keluarga Diundang",
            status: "pending",
            sharedMemberIds: [member.uid],
          });
        }
      }
    } catch {
      // Lewati jika gagal membaca dokumen anggota
    }
  }

  return Array.from(byCompanionId.values());
}

export interface InviteCompanionResult {
  ok: boolean;
  message: string;
  companion?: FamilyCompanionDashboard;
}

/**
 * Mengundang dashboard keluarga lain (berdasarkan email) untuk ikut memantau anggota disabilitas terpilih.
 */
export async function inviteCompanionDashboard(
  familyUid: string,
  companionEmail: string,
  relation: string,
  targetMemberUids: string[],
  isDemo: boolean
): Promise<InviteCompanionResult> {
  const emailClean = companionEmail.trim().toLowerCase();
  const relationClean = relation.trim() || "Keluarga Pendamping";

  if (!emailClean || !emailClean.includes("@")) {
    return { ok: false, message: "Masukkan alamat email akun keluarga yang valid." };
  }
  if (targetMemberUids.length === 0) {
    return { ok: false, message: "Pilih minimal satu anggota yang ingin dibagikan aksesnya." };
  }

  if (isDemo) {
    const current = loadDemoFamilyCompanions();
    const existing = current.find((c) => c.email.toLowerCase() === emailClean);
    if (existing) {
      const mergedMembers = Array.from(
        new Set([...existing.sharedMemberIds, ...targetMemberUids])
      );
      const updated = current.map((c) =>
        c.id === existing.id
          ? { ...c, relation: relationClean, sharedMemberIds: mergedMembers }
          : c
      );
      saveDemoFamilyCompanions(updated);
      return {
        ok: true,
        message: `Akses pantauan untuk ${existing.name} berhasil diperbarui.`,
        companion: { ...existing, relation: relationClean, sharedMemberIds: mergedMembers },
      };
    }

    const newCompanion: FamilyCompanionDashboard = {
      id: `comp-demo-${Date.now().toString(36)}`,
      name: emailClean.split("@")[0],
      email: emailClean,
      relation: relationClean,
      status: "active",
      sharedMemberIds: targetMemberUids,
      addedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
    saveDemoFamilyCompanions([newCompanion, ...current]);
    return {
      ok: true,
      message: `${emailClean} berhasil ditambahkan sebagai dashboard pemantau keluarga.`,
      companion: newCompanion,
    };
  }

  try {
    const q = query(collection(db, "users"), where("email", "==", emailClean));
    const snap = await getDocs(q);

    if (!snap.empty) {
      const compDoc = snap.docs[0];
      if (compDoc.id === familyUid) {
        return { ok: false, message: "Anda tidak perlu mengundang akun Anda sendiri." };
      }

      const compData = compDoc.data();
      // Pastikan target akun keluarga mendapat linkedMemberIds & anggota mendapat linkedFamilyIds
      await setDoc(
        doc(db, "users", compDoc.id),
        {
          linkedMemberIds: arrayUnion(...targetMemberUids),
          relation: compData?.relation || relationClean,
        },
        { merge: true }
      );

      for (const memberUid of targetMemberUids) {
        await setDoc(
          doc(db, "users", memberUid),
          { linkedFamilyIds: arrayUnion(compDoc.id) },
          { merge: true }
        );
      }

      const companion: FamilyCompanionDashboard = {
        id: compDoc.id,
        name: compData?.name || compData?.fullName || emailClean.split("@")[0],
        email: emailClean,
        relation: compData?.relation || relationClean,
        status: "active",
        sharedMemberIds: targetMemberUids,
      };
      return {
        ok: true,
        message: `${companion.name} langsung terhubung ke pemantauan keluarga.`,
        companion,
      };
    }

    // Jika email belum terdaftar sebagai akun BiPANTAU, simpan ke pendingCompanionInvites pada dokumen anggota
    for (const memberUid of targetMemberUids) {
      await setDoc(
        doc(db, "users", memberUid),
        {
          pendingCompanionInvites: arrayUnion({
            email: emailClean,
            relation: relationClean,
          }),
        },
        { merge: true }
      );
    }

    const pendingCompanion: FamilyCompanionDashboard = {
      id: `pending:${emailClean}`,
      name: emailClean.split("@")[0],
      email: emailClean,
      relation: relationClean,
      status: "pending",
      sharedMemberIds: targetMemberUids,
    };

    return {
      ok: true,
      message: `Undangan tercatat untuk ${emailClean}. Kirimkan link undangan agar mereka dapat mendaftar & langsung terhubung.`,
      companion: pendingCompanion,
    };
  } catch (err) {
    console.error("Gagal mengundang dashboard keluarga:", err);
    return {
      ok: false,
      message: "Gagal memproses undangan dashboard keluarga.",
    };
  }
}

export async function removeCompanionAccess(
  companion: FamilyCompanionDashboard,
  isDemo: boolean
): Promise<void> {
  if (isDemo) {
    const next = loadDemoFamilyCompanions().filter((c) => c.id !== companion.id);
    saveDemoFamilyCompanions(next);
    return;
  }

  if (companion.id.startsWith("pending:")) {
    for (const memberUid of companion.sharedMemberIds) {
      await setDoc(
        doc(db, "users", memberUid),
        {
          pendingCompanionInvites: arrayRemove({
            email: companion.email,
            relation: companion.relation,
          }),
        },
        { merge: true }
      );
    }
    return;
  }

  await setDoc(
    doc(db, "users", companion.id),
    { linkedMemberIds: arrayRemove(...companion.sharedMemberIds) },
    { merge: true }
  );
  for (const memberUid of companion.sharedMemberIds) {
    await setDoc(
      doc(db, "users", memberUid),
      { linkedFamilyIds: arrayRemove(companion.id) },
      { merge: true }
    );
  }
}
