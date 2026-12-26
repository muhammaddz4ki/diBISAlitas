"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, orderBy, query, updateDoc, where } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { toast } from "react-hot-toast";
import { auth, db } from "@/lib/firebase";
import {
  INITIAL_DEMO_ANNOUNCEMENTS,
  INITIAL_DEMO_EMERGENCIES,
  INITIAL_DEMO_OBSTACLES,
  isAdminDemoMode,
  type DemoAnnouncement,
  type DemoEmergencyReport,
  type DemoFamilyMember,
  type DemoObstacleReport,
  type FamilyCompanionDashboard,
} from "@/lib/adminDemoData";
import {
  fetchFamilyCompanions,
  fetchLinkedFamilyMembers,
  inviteCompanionDashboard,
  linkMemberByCodeOrEmail,
  removeCompanionAccess,
  unlinkMember,
  type InviteCompanionResult,
  type LinkMemberResult,
} from "@/lib/bipantauFamilyService";

export function useFamilyPortalData() {
  const [demoMode] = useState(() => isAdminDemoMode());
  const [familyUid, setFamilyUid] = useState<string>(() =>
    isAdminDemoMode() ? "demo-family-uid" : auth.currentUser?.uid || ""
  );
  const [members, setMembers] = useState<DemoFamilyMember[]>([]);
  const [companions, setCompanions] = useState<FamilyCompanionDashboard[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);

  const [emergencies, setEmergencies] = useState<DemoEmergencyReport[]>(() =>
    isAdminDemoMode() ? INITIAL_DEMO_EMERGENCIES : []
  );
  const [obstacles, setObstacles] = useState<DemoObstacleReport[]>(() =>
    isAdminDemoMode() ? INITIAL_DEMO_OBSTACLES : []
  );
  const [announcements, setAnnouncements] = useState<DemoAnnouncement[]>(() =>
    isAdminDemoMode() ? INITIAL_DEMO_ANNOUNCEMENTS : []
  );

  const refreshMembers = useCallback(
    async (uid: string) => {
      if (!uid && !demoMode) {
        setLoadingMembers(false);
        return;
      }
      setLoadingMembers(true);
      const list = await fetchLinkedFamilyMembers(uid || "demo-family-uid", demoMode);
      setMembers(list);
      const compList = await fetchFamilyCompanions(uid || "demo-family-uid", list, demoMode);
      setCompanions(compList);
      setLoadingMembers(false);
    },
    [demoMode]
  );

  useEffect(() => {
    if (demoMode) {
      Promise.resolve().then(() => refreshMembers("demo-family-uid"));
      return;
    }

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      const uid = user?.uid || "";
      setFamilyUid(uid);
      refreshMembers(uid);
    });
    return () => unsubAuth();
  }, [demoMode, refreshMembers]);

  useEffect(() => {
    if (demoMode) return;

    const linkedIds = members.map((m) => m.uid).filter(Boolean);
    let unsubSos: (() => void) | undefined;

    if (linkedIds.length > 0) {
      unsubSos = onSnapshot(
        query(collection(db, "emergency_reports"), where("userId", "in", linkedIds.slice(0, 10))),
        (snap) => {
          const rows = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DemoEmergencyReport, "id">),
          }));
          rows.sort((a, b) => {
            const ta = a.createdAt?.seconds ?? a.timestamp?.seconds ?? 0;
            const tb = b.createdAt?.seconds ?? b.timestamp?.seconds ?? 0;
            return tb - ta;
          });
          setEmergencies(rows);
        },
        () => setEmergencies([])
      );
    } else {
      Promise.resolve().then(() => setEmergencies([]));
    }

    const unsubObs = onSnapshot(
      query(collection(db, "obstacle_reports"), orderBy("createdAt", "desc")),
      (snap) => {
        setObstacles(
          snap.docs
            .slice(0, 12)
            .map((d) => ({ id: d.id, ...(d.data() as Omit<DemoObstacleReport, "id">) }))
        );
      },
      () => setObstacles(INITIAL_DEMO_OBSTACLES)
    );

    const unsubAnn = onSnapshot(
      query(collection(db, "announcements"), orderBy("createdAt", "desc")),
      (snap) => {
        setAnnouncements(
          snap.docs
            .slice(0, 12)
            .map((d) => ({ id: d.id, ...(d.data() as Omit<DemoAnnouncement, "id">) }))
        );
      },
      () => setAnnouncements(INITIAL_DEMO_ANNOUNCEMENTS)
    );

    return () => {
      unsubSos?.();
      unsubObs();
      unsubAnn();
    };
  }, [demoMode, members]);

  const linkedMemberSos = useMemo(() => {
    const linkedSet = new Set(members.map((m) => m.uid));
    return emergencies.filter((e) => linkedSet.has(e.userId));
  }, [emergencies, members]);

  const activeSosCount = useMemo(
    () => linkedMemberSos.filter((e) => e.status !== "resolved").length,
    [linkedMemberSos]
  );

  const linkMember = useCallback(
    async (codeOrEmail: string): Promise<LinkMemberResult> => {
      const uid = demoMode ? "demo-family-uid" : familyUid || auth.currentUser?.uid || "";
      const result = await linkMemberByCodeOrEmail(uid, codeOrEmail, demoMode);
      if (result.ok) {
        await refreshMembers(uid);
      }
      return result;
    },
    [demoMode, familyUid, refreshMembers]
  );

  const removeMember = useCallback(
    async (memberUid: string, memberName: string) => {
      const uid = demoMode ? "demo-family-uid" : familyUid || auth.currentUser?.uid || "";
      await unlinkMember(uid, memberUid, demoMode);
      setMembers((prev) => prev.filter((m) => m.uid !== memberUid));
      toast.success(`Tautan dengan ${memberName} dilepas.`);
    },
    [demoMode, familyUid]
  );

  const inviteCompanion = useCallback(
    async (
      companionEmail: string,
      relation: string,
      targetMemberUids: string[]
    ): Promise<InviteCompanionResult> => {
      const uid = demoMode ? "demo-family-uid" : familyUid || auth.currentUser?.uid || "";
      const result = await inviteCompanionDashboard(
        uid,
        companionEmail,
        relation,
        targetMemberUids,
        demoMode
      );
      if (result.ok) {
        const compList = await fetchFamilyCompanions(uid || "demo-family-uid", members, demoMode);
        setCompanions(compList);
      }
      return result;
    },
    [demoMode, familyUid, members]
  );

  const removeCompanion = useCallback(
    async (companion: FamilyCompanionDashboard) => {
      await removeCompanionAccess(companion, demoMode);
      setCompanions((prev) => prev.filter((c) => c.id !== companion.id));
      toast.success(`Akses pemantauan ${companion.name} dihapus.`);
    },
    [demoMode]
  );

  const resolveSos = useCallback(
    async (sosId: string) => {
      if (demoMode) {
        setEmergencies((prev) =>
          prev.map((item) => (item.id === sosId ? { ...item, status: "resolved" } : item))
        );
        toast.success("Status darurat keluarga ditandai sudah tertangani (Demo).");
        return;
      }
      try {
        await updateDoc(doc(db, "emergency_reports", sosId), { status: "resolved" });
        toast.success("Laporan SOS ditandai selesai ditangani keluarga.");
      } catch {
        toast.error("Gagal memperbarui status SOS.");
      }
    },
    [demoMode]
  );

  return {
    demoMode,
    members,
    companions,
    loadingMembers,
    linkedMemberSos,
    activeSosCount,
    obstacles,
    announcements,
    linkMember,
    removeMember,
    inviteCompanion,
    removeCompanion,
    resolveSos,
  };
}
