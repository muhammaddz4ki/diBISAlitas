/**
 * RIAN POLMAN 3D SKELETAL MOTION ENGINE
 * 
 * Modul kinematika tulang Mixamo 65-sendi untuk Avatar 3D Rian POLMAN.
 * Mengatur mapping sendi, interpolasi quaternion slerp halus dengan peredaman
 * dinamis (damping rate 7.0 - 9.0 * delta), secondary motion (follow-through)
 * pada pergelangan tangan, pernapasan idle organik (breathing wave),
 * responsivitas parallax lerp lembut (0.05), serta pustaka gestur BISINDO
 * dan ejaan alfabet (fingerspelling).
 * 
 * ATURAN BAKU: Bebas emotikon Unicode di seluruh kode, komentar, dan string.
 */

import * as THREE from "three";
import {
  BISINDO_DICTIONARY,
  BISINDO_DICTIONARY_STATS,
  HANDSHAPE_PRESETS,
  lookupBisindoEntry,
  translateTextToBisindoQueue,
  type BisindoSignEntry,
  type BisindoQueueToken,
} from "./bisindoDictionary";
import {
  ASL_DICTIONARY,
  ASL_MOCAP_FILES,
  lookupAslEntry,
  translateTextToAslQueue,
  fetchAslMocapClip,
  getAslClipUrl,
  type SignLanguageMode,
} from "./aslDictionary";
import {
  fetchDynamicMocapClip,
  getDynamicManifestClipUrl,
  warmAllDynamicManifests,
} from "./mocapManifestRegistry";

export {
  BISINDO_DICTIONARY,
  BISINDO_DICTIONARY_STATS,
  ASL_DICTIONARY,
  ASL_MOCAP_FILES,
  lookupBisindoEntry,
  lookupAslEntry,
  translateTextToBisindoQueue,
  translateTextToAslQueue,
  fetchAslMocapClip,
  getAslClipUrl,
};
export type { BisindoSignEntry, BisindoQueueToken, SignLanguageMode };

// 1. Peta Nama Tulang Mixamo Humanoid Model rian_rigged.glb
export const RIAN_BONES = {
  // Batang Tubuh & Kepala
  HIPS: "Hips",
  SPINE: "Spine",
  SPINE1: "Spine1",
  SPINE2: "Spine2",
  NECK: "Neck",
  HEAD: "Head",
  HEAD_TOP: "HeadTop_End",

  // Lengan Kanan (Utama Peraga Isyarat)
  RIGHT_SHOULDER: "RightShoulder",
  RIGHT_ARM: "RightArm",
  RIGHT_FOREARM: "RightForeArm",
  RIGHT_HAND: "RightHand",

  // Jari Kanan
  RIGHT_THUMB_1: "RightHandThumb1",
  RIGHT_THUMB_2: "RightHandThumb2",
  RIGHT_THUMB_3: "RightHandThumb3",
  RIGHT_THUMB_4: "RightHandThumb4",

  RIGHT_INDEX_1: "RightHandIndex1",
  RIGHT_INDEX_2: "RightHandIndex2",
  RIGHT_INDEX_3: "RightHandIndex3",
  RIGHT_INDEX_4: "RightHandIndex4",

  RIGHT_MIDDLE_1: "RightHandMiddle1",
  RIGHT_MIDDLE_2: "RightHandMiddle2",
  RIGHT_MIDDLE_3: "RightHandMiddle3",
  RIGHT_MIDDLE_4: "RightHandMiddle4",

  RIGHT_RING_1: "RightHandRing1",
  RIGHT_RING_2: "RightHandRing2",
  RIGHT_RING_3: "RightHandRing3",
  RIGHT_RING_4: "RightHandRing4",

  RIGHT_PINKY_1: "RightHandPinky1",
  RIGHT_PINKY_2: "RightHandPinky2",
  RIGHT_PINKY_3: "RightHandPinky3",
  RIGHT_PINKY_4: "RightHandPinky4",

  // Lengan Kiri (Peraga Sekunder & Dua Tangan)
  LEFT_SHOULDER: "LeftShoulder",
  LEFT_ARM: "LeftArm",
  LEFT_FOREARM: "LeftForeArm",
  LEFT_HAND: "LeftHand",

  // Jari Kiri
  LEFT_THUMB_1: "LeftHandThumb1",
  LEFT_THUMB_2: "LeftHandThumb2",
  LEFT_THUMB_3: "LeftHandThumb3",
  LEFT_THUMB_4: "LeftHandThumb4",

  LEFT_INDEX_1: "LeftHandIndex1",
  LEFT_INDEX_2: "LeftHandIndex2",
  LEFT_INDEX_3: "LeftHandIndex3",
  LEFT_INDEX_4: "LeftHandIndex4",

  LEFT_MIDDLE_1: "LeftHandMiddle1",
  LEFT_MIDDLE_2: "LeftHandMiddle2",
  LEFT_MIDDLE_3: "LeftHandMiddle3",
  LEFT_MIDDLE_4: "LeftHandMiddle4",

  LEFT_RING_1: "LeftHandRing1",
  LEFT_RING_2: "LeftHandRing2",
  LEFT_RING_3: "LeftHandRing3",
  LEFT_RING_4: "LeftHandRing4",

  LEFT_PINKY_1: "LeftHandPinky1",
  LEFT_PINKY_2: "LeftHandPinky2",
  LEFT_PINKY_3: "LeftHandPinky3",
  LEFT_PINKY_4: "LeftHandPinky4",

  // Kaki
  LEFT_UP_LEG: "LeftUpLeg",
  LEFT_LEG: "LeftLeg",
  LEFT_FOOT: "LeftFoot",
  RIGHT_UP_LEG: "RightUpLeg",
  RIGHT_LEG: "RightLeg",
  RIGHT_FOOT: "RightFoot",
} as const;

// 2. Bone Map Dictionary ke Standar MediaPipe Holistic Landmarks
export const MEDIAPIPE_TO_RIAN_BONE_MAP: Record<string, string> = {
  NOSE: RIAN_BONES.HEAD,
  LEFT_SHOULDER: RIAN_BONES.LEFT_ARM,
  RIGHT_SHOULDER: RIAN_BONES.RIGHT_ARM,
  LEFT_ELBOW: RIAN_BONES.LEFT_FOREARM,
  RIGHT_ELBOW: RIAN_BONES.RIGHT_FOREARM,
  LEFT_WRIST: RIAN_BONES.LEFT_HAND,
  RIGHT_WRIST: RIAN_BONES.RIGHT_HAND,
  LEFT_HIP: RIAN_BONES.LEFT_UP_LEG,
  RIGHT_HIP: RIAN_BONES.RIGHT_UP_LEG,
  LEFT_KNEE: RIAN_BONES.LEFT_LEG,
  RIGHT_KNEE: RIAN_BONES.RIGHT_LEG,
  LEFT_ANKLE: RIAN_BONES.LEFT_FOOT,
  RIGHT_ANKLE: RIAN_BONES.RIGHT_FOOT,
};

// 3. Kamus Alias Tulang untuk Fuzzy Bone Resolver (Case-Insensitive & Alias-Aware)
export const BONE_ALIASES: Record<string, string[]> = {
  [RIAN_BONES.HIPS]: ["hips", "pelvis", "mixamorig_hips", "mixamorighips"],
  [RIAN_BONES.SPINE]: ["spine", "spine0", "mixamorig_spine", "mixamorigspine"],
  [RIAN_BONES.SPINE1]: ["spine1", "chest", "mixamorig_spine1", "mixamorigspine1"],
  [RIAN_BONES.SPINE2]: ["spine2", "upperchest", "mixamorig_spine2", "mixamorigspine2"],
  [RIAN_BONES.NECK]: ["neck", "mixamorig_neck", "mixamorigneck"],
  [RIAN_BONES.HEAD]: ["head", "mixamorig_head", "mixamorighead"],

  // Lengan Kanan
  [RIAN_BONES.RIGHT_SHOULDER]: [
    "rightshoulder",
    "shoulder_r",
    "clavicle_r",
    "r_shoulder",
    "mixamorigrightshoulder",
  ],
  [RIAN_BONES.RIGHT_ARM]: [
    "rightarm",
    "arm_r",
    "rightupperarm",
    "upperarm_r",
    "mixamorigrightarm",
    "r_arm",
    "r_upperarm",
  ],
  [RIAN_BONES.RIGHT_FOREARM]: [
    "rightforearm",
    "forearm_r",
    "elbow_r",
    "lowerarm_r",
    "mixamorigrightforearm",
    "r_forearm",
    "r_elbow",
  ],
  [RIAN_BONES.RIGHT_HAND]: [
    "righthand",
    "hand_r",
    "wrist_r",
    "mixamorigrighthand",
    "r_hand",
    "r_wrist",
  ],

  // Lengan Kiri
  [RIAN_BONES.LEFT_SHOULDER]: [
    "leftshoulder",
    "shoulder_l",
    "clavicle_l",
    "l_shoulder",
    "mixamorigleftshoulder",
  ],
  [RIAN_BONES.LEFT_ARM]: [
    "leftarm",
    "arm_l",
    "leftupperarm",
    "upperarm_l",
    "mixamorigleftarm",
    "l_arm",
    "l_upperarm",
  ],
  [RIAN_BONES.LEFT_FOREARM]: [
    "leftforearm",
    "forearm_l",
    "elbow_l",
    "lowerarm_l",
    "mixamorigleftforearm",
    "l_forearm",
    "l_elbow",
  ],
  [RIAN_BONES.LEFT_HAND]: [
    "lefthand",
    "hand_l",
    "wrist_l",
    "mixamoriglefthand",
    "l_hand",
    "l_wrist",
  ],
};

// Daftarkan alias sendi 5 ruas jari tangan kanan dan kiri (Thumb, Index, Middle, Ring, Pinky dari 1 s/d 3)
(["Right", "Left"] as const).forEach((side) => {
  const pfx = side === "Right" ? "RightHand" : "LeftHand";
  const sShort = side === "Right" ? "r" : "l";
  (["Thumb", "Index", "Middle", "Ring", "Pinky"] as const).forEach((finger) => {
    [1, 2, 3].forEach((ruas) => {
      const canonicalKey = `${pfx}${finger}${ruas}`;
      BONE_ALIASES[canonicalKey] = [
        canonicalKey.toLowerCase(),
        `${side.toLowerCase()}${finger.toLowerCase()}${ruas}`,
        `${finger.toLowerCase()}_${sShort}_${ruas}`,
        `${finger.toLowerCase()}${ruas}_${sShort}`,
        `${side.toLowerCase()}_${finger.toLowerCase()}_${ruas}`,
        `mixamorig${canonicalKey.toLowerCase()}`,
      ];
    });
  });
});

/**
 * Fungsi Penemu Tulang Fleksibel (Case-Insensitive & Alias-Aware)
 * Mencari tulang dari daftar objek THREE.Bone berdasarkan kunci kanonikal standar.
 */
export function resolveBoneByAlias(
  canonicalKey: string,
  availableBones: THREE.Bone[]
): THREE.Bone | null {
  const aliases = BONE_ALIASES[canonicalKey] || [canonicalKey.toLowerCase()];
  const cleanKey = canonicalKey.toLowerCase().replace(/[^a-z0-9]/g, "");

  // 1. Cek kecocokan nama persis
  for (const bone of availableBones) {
    if (bone.name === canonicalKey) return bone;
  }

  // 2. Cek kecocokan bersih case-insensitive
  for (const bone of availableBones) {
    const cleanName = bone.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (cleanName === cleanKey) return bone;
  }

  // 3. Cek daftar alias
  for (const bone of availableBones) {
    const cleanName = bone.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const alias of aliases) {
      const cleanAlias = alias.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (cleanName === cleanAlias || cleanName.endsWith(cleanAlias)) {
        return bone;
      }
    }
  }

  return null;
}

// Tipe rotasi per tulang: [rotX, rotY, rotZ] dalam radian
export type BoneEulerAngles = Record<string, [number, number, number]>;

/**
 * Generator konfigurasi jari untuk tangan kanan atau kiri.
 * Dilengkapi parameter curl utama (sumbu X) dan spread pemekaran (sumbu Z).
 */
function createFingerRotations(
  side: "Right" | "Left",
  config: {
    thumb?: [number, number, number];
    indexCurl?: number;
    middleCurl?: number;
    ringCurl?: number;
    pinkyCurl?: number;
    spread?: number;
  }
): BoneEulerAngles {
  const pfx = side === "Right" ? "RightHand" : "LeftHand";
  const result: BoneEulerAngles = {};

  const iCurl = config.indexCurl ?? 0;
  const mCurl = config.middleCurl ?? 0;
  const rCurl = config.ringCurl ?? 0;
  const pCurl = config.pinkyCurl ?? 0;
  const spread = config.spread ?? 0;
  const sign = side === "Right" ? 1 : -1;

  // Telunjuk (Index): curl pada sumbu X, pemekaran outward pada sumbu Z
  result[`${pfx}Index1`] = [iCurl * 0.45, 0, spread * 0.12 * sign];
  result[`${pfx}Index2`] = [iCurl * 0.35, 0, 0];
  result[`${pfx}Index3`] = [iCurl * 0.20, 0, 0];

  // Jari Tengah (Middle): poros tengah telapak
  result[`${pfx}Middle1`] = [mCurl * 0.45, 0, 0];
  result[`${pfx}Middle2`] = [mCurl * 0.35, 0, 0];
  result[`${pfx}Middle3`] = [mCurl * 0.20, 0, 0];

  // Jari Manis (Ring): curl dan pemekaran ke arah kelingking
  result[`${pfx}Ring1`] = [rCurl * 0.45, 0, -spread * 0.08 * sign];
  result[`${pfx}Ring2`] = [rCurl * 0.35, 0, 0];
  result[`${pfx}Ring3`] = [rCurl * 0.20, 0, 0];

  // Kelingking (Pinky): curl dan pemekaran outward terluar
  result[`${pfx}Pinky1`] = [pCurl * 0.45, 0, -spread * 0.16 * sign];
  result[`${pfx}Pinky2`] = [pCurl * 0.35, 0, 0];
  result[`${pfx}Pinky3`] = [pCurl * 0.20, 0, 0];

  // Jempol (Thumb) 3 ruas penuh
  if (config.thumb) {
    result[`${pfx}Thumb1`] = [config.thumb[0], config.thumb[1], config.thumb[2]];
    result[`${pfx}Thumb2`] = [config.thumb[0] * 0.5, 0, 0];
    result[`${pfx}Thumb3`] = [config.thumb[0] * 0.35, 0, 0];
  }

  return result;
}

// Konfigurasi Bentuk Tangan Anatomis Rileks & Kontras Tegas
const FIST_CURL = -1.68;
const OPEN_CURL = 0.08;

/**
 * Pustaka Preset Pose Kinematika Tubuh Bagian Atas BISINDO Rian POLMAN
 * Dirancang dalam Signing Space ergonomis (area dada tengah hingga dagu/wajah, y ~ 1.42 - 1.62).
 */
export const SKELETAL_POSE_LIBRARY: Record<string, BoneEulerAngles> = {
  // 1. Pose Netral / Signing Rest Pose (Posisi Siap Standar Juru Bahasa Isyarat)
  // Siku menekuk nyaman (~0.4 - 0.6 rad), tangan berada di depan perut bawah, jemari melengkung rileks.
  neutral: {
    [RIAN_BONES.SPINE]: [0, 0, 0],
    [RIAN_BONES.SPINE1]: [0.02, 0, 0],
    [RIAN_BONES.SPINE2]: [0.03, 0, 0],
    [RIAN_BONES.NECK]: [0.01, 0, 0],
    [RIAN_BONES.HEAD]: [0.02, 0, 0],
    [RIAN_BONES.RIGHT_ARM]: [-0.42, -0.15, 0.22],
    [RIAN_BONES.RIGHT_FOREARM]: [-0.95, 0.12, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.18, 0.25, -0.15],
    [RIAN_BONES.LEFT_ARM]: [-0.42, 0.15, -0.22],
    [RIAN_BONES.LEFT_FOREARM]: [-0.95, -0.12, -0.28],
    [RIAN_BONES.LEFT_HAND]: [0.18, -0.25, 0.15],
    ...createFingerRotations("Right", {
      thumb: [-0.2, -0.15, 0],
      indexCurl: -0.35,
      middleCurl: -0.38,
      ringCurl: -0.42,
      pinkyCurl: -0.45,
    }),
    ...createFingerRotations("Left", {
      thumb: [-0.2, 0.15, 0],
      indexCurl: -0.35,
      middleCurl: -0.38,
      ringCurl: -0.42,
      pinkyCurl: -0.45,
    }),
  },

  // 2. Pose Salam diBISAlitas & Bantuan (Kedua tangan terangkat ke depan dada tengah, telapak menghadap ke atas/depan dengan jari terbuka anggun)
  salam: {
    [RIAN_BONES.SPINE1]: [0.04, 0, 0],
    [RIAN_BONES.NECK]: [0.04, 0, 0],
    [RIAN_BONES.HEAD]: [0.05, 0, 0], // sedikit menunduk hormat
    [RIAN_BONES.RIGHT_SHOULDER]: [-0.08, 0.04, -0.08],
    [RIAN_BONES.RIGHT_ARM]: [-0.96, -0.18, 0.38],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.68, 0.12, 0.32],
    [RIAN_BONES.RIGHT_HAND]: [0.36, 0.42, -0.22],
    [RIAN_BONES.LEFT_SHOULDER]: [0.08, -0.04, 0.08],
    [RIAN_BONES.LEFT_ARM]: [-0.96, 0.18, -0.38],
    [RIAN_BONES.LEFT_FOREARM]: [-1.68, -0.12, -0.32],
    [RIAN_BONES.LEFT_HAND]: [0.36, -0.42, 0.22],
    ...createFingerRotations("Right", {
      thumb: [0.3, -0.4, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.45,
    }),
    ...createFingerRotations("Left", {
      thumb: [0.3, 0.4, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.45,
    }),
  },

  // 3. Pose Kata "Halo" / "Sapa" (Tangan kanan terangkat tinggi setinggi pelipis/kepala, siap melambai)
  halo: {
    [RIAN_BONES.SPINE1]: [0.02, -0.03, 0],
    [RIAN_BONES.HEAD]: [-0.02, -0.06, 0],
    [RIAN_BONES.RIGHT_SHOULDER]: [-0.08, 0.06, -0.12],
    [RIAN_BONES.RIGHT_ARM]: [-0.96, 0.22, -0.88],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.86, -0.32, 0.22],
    [RIAN_BONES.RIGHT_HAND]: [0.36, 0.50, -0.22],
    [RIAN_BONES.LEFT_ARM]: [-0.48, 0.15, -0.20],
    [RIAN_BONES.LEFT_FOREARM]: [-1.05, -0.10, -0.20],
    [RIAN_BONES.LEFT_HAND]: [0.15, -0.20, 0.10],
    ...createFingerRotations("Right", {
      thumb: [0.35, -0.45, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.55,
    }),
    ...createFingerRotations("Left", {
      thumb: [-0.18, 0.12, 0],
      indexCurl: -0.35,
      middleCurl: -0.4,
      ringCurl: -0.42,
      pinkyCurl: -0.45,
    }),
  },

  // 4. Pose Kata "Terima Kasih" (Tangan kanan menyentuh dagu/mulut lalu bergerak maju terbuka)
  terima_kasih: {
    [RIAN_BONES.SPINE1]: [0.04, 0, 0],
    [RIAN_BONES.HEAD]: [0.07, 0, 0], // anggukan terima kasih
    [RIAN_BONES.RIGHT_SHOULDER]: [-0.08, 0.04, -0.08],
    [RIAN_BONES.RIGHT_ARM]: [-1.08, -0.26, 0.38],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.68, -0.12, 0.25],
    [RIAN_BONES.RIGHT_HAND]: [0.52, 0.28, -0.32],
    [RIAN_BONES.LEFT_ARM]: [-0.48, 0.15, -0.20],
    [RIAN_BONES.LEFT_FOREARM]: [-1.05, -0.10, -0.20],
    [RIAN_BONES.LEFT_HAND]: [0.15, -0.20, 0.10],
    ...createFingerRotations("Right", {
      thumb: [0.25, -0.35, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.05, // Jari rapat lurus di dagu
    }),
    ...createFingerRotations("Left", {
      thumb: [-0.18, 0.12, 0],
      indexCurl: -0.35,
      middleCurl: -0.4,
      ringCurl: -0.42,
      pinkyCurl: -0.45,
    }),
  },

  // 5. Pose Kata "Bisa" (Tangan kanan terangkat mantap di dada dengan kepalan rapat dan acungan jempol tegas)
  bisa: {
    [RIAN_BONES.SPINE1]: [0.03, -0.02, 0],
    [RIAN_BONES.HEAD]: [0.06, 0, 0],
    [RIAN_BONES.RIGHT_SHOULDER]: [-0.08, 0.04, -0.08],
    [RIAN_BONES.RIGHT_ARM]: [-0.94, -0.20, 0.35],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.68, 0.10, 0.32],
    [RIAN_BONES.RIGHT_HAND]: [0.32, 0.38, -0.22],
    [RIAN_BONES.LEFT_ARM]: [-0.48, 0.15, -0.20],
    [RIAN_BONES.LEFT_FOREARM]: [-1.05, -0.10, -0.20],
    [RIAN_BONES.LEFT_HAND]: [0.15, -0.20, 0.10],
    ...createFingerRotations("Right", {
      thumb: [0.65, -0.85, 0.30], // Jempol tegak lurus mengacung kuat ke atas
      indexCurl: FIST_CURL,
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
    }),
    ...createFingerRotations("Left", {
      thumb: [-0.18, 0.12, 0],
      indexCurl: -0.35,
      middleCurl: -0.4,
      ringCurl: -0.42,
      pinkyCurl: -0.45,
    }),
  },

  // 6. Pose Kata "Tolong" / "Bantuan" (Kedua tangan terangkat di depan dada tengah menengadah)
  tolong: {
    [RIAN_BONES.SPINE1]: [0.04, 0, 0],
    [RIAN_BONES.HEAD]: [0.04, 0, 0],
    [RIAN_BONES.RIGHT_SHOULDER]: [-0.08, 0.04, -0.08],
    [RIAN_BONES.RIGHT_ARM]: [-0.92, -0.20, 0.34],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.14, 0.32],
    [RIAN_BONES.RIGHT_HAND]: [0.40, 0.48, -0.24],
    [RIAN_BONES.LEFT_SHOULDER]: [0.08, -0.04, 0.08],
    [RIAN_BONES.LEFT_ARM]: [-0.92, 0.20, -0.34],
    [RIAN_BONES.LEFT_FOREARM]: [-1.62, -0.14, -0.32],
    [RIAN_BONES.LEFT_HAND]: [0.40, -0.48, 0.24],
    ...createFingerRotations("Right", {
      thumb: [0.3, -0.4, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.35,
    }),
    ...createFingerRotations("Left", {
      thumb: [0.3, 0.4, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.35,
    }),
  },

  // 7. Pose Kata "Pemetaan" / "Komunitas" (Kedua tangan menyapu secara dinamis di depan dada tengah)
  pemetaan: {
    [RIAN_BONES.SPINE1]: [0.03, 0, 0],
    [RIAN_BONES.HEAD]: [0.03, 0, 0],
    [RIAN_BONES.RIGHT_ARM]: [-0.90, -0.24, 0.35],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.60, 0.12, 0.30],
    [RIAN_BONES.RIGHT_HAND]: [0.32, 0.45, -0.24],
    [RIAN_BONES.LEFT_ARM]: [-0.90, 0.24, -0.35],
    [RIAN_BONES.LEFT_FOREARM]: [-1.60, -0.12, -0.30],
    [RIAN_BONES.LEFT_HAND]: [0.32, -0.45, 0.24],
    ...createFingerRotations("Right", {
      thumb: [0.25, -0.35, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.40,
    }),
    ...createFingerRotations("Left", {
      thumb: [0.25, 0.35, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.40,
    }),
  },

  // 8. Pose Default Signing (Conversational Explaining: kedua tangan terangkat di depan dada tengah, siku menekuk ekspresif)
  default_signing: {
    [RIAN_BONES.SPINE1]: [0.04, 0, 0],
    [RIAN_BONES.HEAD]: [0.03, 0, 0],
    [RIAN_BONES.RIGHT_SHOULDER]: [-0.06, 0.03, -0.06],
    [RIAN_BONES.RIGHT_ARM]: [-0.90, -0.20, 0.36],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.12, 0.30],
    [RIAN_BONES.RIGHT_HAND]: [0.32, 0.34, -0.20],
    [RIAN_BONES.LEFT_SHOULDER]: [0.06, -0.03, 0.06],
    [RIAN_BONES.LEFT_ARM]: [-0.82, 0.18, -0.32],
    [RIAN_BONES.LEFT_FOREARM]: [-1.50, -0.12, -0.28],
    [RIAN_BONES.LEFT_HAND]: [0.30, -0.34, 0.20],
    ...createFingerRotations("Right", {
      thumb: [0.3, -0.35, 0],
      indexCurl: -0.18,
      middleCurl: -0.22,
      ringCurl: -0.40,
      pinkyCurl: -0.40,
      spread: 0.25,
    }),
    ...createFingerRotations("Left", {
      thumb: [0.3, 0.35, 0],
      indexCurl: -0.22,
      middleCurl: -0.25,
      ringCurl: -0.40,
      pinkyCurl: -0.40,
      spread: 0.25,
    }),
  },

  // 9. Pose Kata "Satu" / "Paham" / "Isyarat" (Telunjuk tegak mengarah ke atas di depan dada tengah)
  satu: {
    [RIAN_BONES.SPINE1]: [0.03, 0, 0],
    [RIAN_BONES.HEAD]: [0.03, 0, 0],
    [RIAN_BONES.RIGHT_ARM]: [-0.92, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.65, 0.10, 0.30],
    [RIAN_BONES.RIGHT_HAND]: [0.28, 0.30, -0.18],
    [RIAN_BONES.LEFT_ARM]: [-0.48, 0.15, -0.20],
    [RIAN_BONES.LEFT_FOREARM]: [-1.05, -0.10, -0.20],
    [RIAN_BONES.LEFT_HAND]: [0.15, -0.20, 0.10],
    ...createFingerRotations("Right", {
      thumb: [0.45, -0.55, 0],
      indexCurl: OPEN_CURL,
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
    }),
    ...createFingerRotations("Left", {
      thumb: [-0.2, 0.15, 0],
      indexCurl: -0.35,
      middleCurl: -0.38,
      ringCurl: -0.42,
      pinkyCurl: -0.45,
    }),
  },

  // 7. Pose Kata "Ya" (Kepalan tangan di dada tengah mengangguk tegas ke bawah)
  ya: {
    [RIAN_BONES.SPINE1]: [0.05, 0, 0],
    [RIAN_BONES.HEAD]: [0.12, 0, 0], // anggukan tegas
    [RIAN_BONES.RIGHT_ARM]: [-0.92, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.65, 0.05, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.45, 0.20, -0.25],
    ...createFingerRotations("Right", {
      thumb: [0.3, -0.45, 0],
      indexCurl: FIST_CURL,
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
    }),
  },

  // 8. Pose Kata "Tidak" (Telunjuk kanan tegak di depan dada tengah menggeleng)
  tidak: {
    [RIAN_BONES.SPINE1]: [0.03, 0, 0],
    [RIAN_BONES.HEAD]: [0, -0.08, 0],
    [RIAN_BONES.RIGHT_ARM]: [-0.90, -0.16, 0.30],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.68, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.18, 0.28, -0.14],
    ...createFingerRotations("Right", {
      thumb: [0.45, -0.55, 0],
      indexCurl: OPEN_CURL, // Telunjuk tegak
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
    }),
  },

  // ===== GESTUR ALFABET BISINDO (Fingerspelling di Dada Tengah) =====

  // Huruf A: Kepalan dengan jempol menempel di samping telunjuk
  A: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.26, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.2, -0.35, 0],
      indexCurl: FIST_CURL,
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
    }),
  },

  // Huruf B: 4 jari tegak rapat, jempol ditekuk di depan telapak
  B: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.55, -0.65, 0.2], // jempol melipat ke telapak
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.05,
    }),
  },

  // Huruf C: Jari-jari dan jempol melengkung membentuk busur "C"
  C: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.60, 0.12, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.20, 0.36, -0.22],
    ...createFingerRotations("Right", {
      thumb: [0.45, -0.45, 0],
      indexCurl: -0.75,
      middleCurl: -0.75,
      ringCurl: -0.75,
      pinkyCurl: -0.75,
    }),
  },

  // Huruf D: Telunjuk tegak, jari tengah dan jempol bertemu melingkar
  D: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.45, -0.50, 0],
      indexCurl: OPEN_CURL,
      middleCurl: -1.3,
      ringCurl: -1.3,
      pinkyCurl: -1.3,
    }),
  },

  // Huruf E: Ujung seluruh jari menekuk menyentuh jempol
  E: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.60, 0.12, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.26, -0.16],
    ...createFingerRotations("Right", {
      thumb: [0.45, -0.40, 0],
      indexCurl: -1.25,
      middleCurl: -1.25,
      ringCurl: -1.25,
      pinkyCurl: -1.25,
    }),
  },

  // Huruf I: Kelingking tegak lurus, jari lain mengepal
  I: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.30, -0.40, 0],
      indexCurl: FIST_CURL,
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: OPEN_CURL, // Kelingking tegak
    }),
  },

  // Huruf L: Jempol dan telunjuk membentuk sudut 90 derajat siku "L"
  L: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.65, -0.85, 0.30], // Jempol keluar horizontal
      indexCurl: OPEN_CURL,       // Telunjuk ke atas
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
    }),
  },

  // Huruf O: Ujung seluruh jari melengkung bertemu jempol membentuk lingkaran "O"
  O: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.60, 0.12, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.20, 0.34, -0.20],
    ...createFingerRotations("Right", {
      thumb: [0.55, -0.60, 0],
      indexCurl: -1.05,
      middleCurl: -1.05,
      ringCurl: -1.05,
      pinkyCurl: -1.05,
    }),
  },

  // Huruf U: Telunjuk dan jari tengah tegak rapat sejajar
  U: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.40, -0.50, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
      spread: 0.05,
    }),
  },

  // Huruf V: Telunjuk dan jari tengah terbuka membentuk huruf "V" (peace)
  V: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.40, -0.50, 0],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
      spread: 0.45,
    }),
  },

  // Huruf W: 3 jari tegak (telunjuk, tengah, manis) membentuk huruf "W"
  W: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.55, -0.65, 0.2],
      indexCurl: OPEN_CURL,
      middleCurl: OPEN_CURL,
      ringCurl: OPEN_CURL,
      pinkyCurl: FIST_CURL,
      spread: 0.35,
    }),
  },

  // Huruf X: Telunjuk ditekuk mengait (hook), jari lainnya mengepal
  X: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.35, -0.45, 0],
      indexCurl: -0.90,
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
    }),
  },

  // Huruf Y: Jempol dan kelingking terentang (gestur shaka), jari tengah tertekuk
  Y: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.26, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.65, -0.75, 0.25],
      indexCurl: FIST_CURL,
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: OPEN_CURL,
      spread: 0.50,
    }),
  },

  // Huruf Z: Telunjuk teracung ke depan membentuk garis imajiner "Z"
  Z: {
    [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
    [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
    [RIAN_BONES.RIGHT_HAND]: [0.24, 0.28, -0.18],
    ...createFingerRotations("Right", {
      thumb: [0.45, -0.55, 0],
      indexCurl: OPEN_CURL,
      middleCurl: FIST_CURL,
      ringCurl: FIST_CURL,
      pinkyCurl: FIST_CURL,
    }),
  },
};

// Aliaskan variasi nama isyarat ke preset kunci utama
SKELETAL_POSE_LIBRARY.bantuan = SKELETAL_POSE_LIBRARY.tolong;
SKELETAL_POSE_LIBRARY.terimakasih = SKELETAL_POSE_LIBRARY.terima_kasih;
SKELETAL_POSE_LIBRARY.dagu = SKELETAL_POSE_LIBRARY.terima_kasih;
SKELETAL_POSE_LIBRARY.bibir = SKELETAL_POSE_LIBRARY.terima_kasih;
SKELETAL_POSE_LIBRARY.jempol = SKELETAL_POSE_LIBRARY.bisa;
SKELETAL_POSE_LIBRARY.fist = SKELETAL_POSE_LIBRARY.ya;
SKELETAL_POSE_LIBRARY.kepalan = SKELETAL_POSE_LIBRARY.ya;
SKELETAL_POSE_LIBRARY.sama_sama = SKELETAL_POSE_LIBRARY.tolong;
SKELETAL_POSE_LIBRARY.dada = SKELETAL_POSE_LIBRARY.salam;
SKELETAL_POSE_LIBRARY.hormat = SKELETAL_POSE_LIBRARY.salam;
SKELETAL_POSE_LIBRARY.jantung = SKELETAL_POSE_LIBRARY.salam;
SKELETAL_POSE_LIBRARY.komunitas = SKELETAL_POSE_LIBRARY.pemetaan;
SKELETAL_POSE_LIBRARY.peta = SKELETAL_POSE_LIBRARY.pemetaan;
SKELETAL_POSE_LIBRARY.paham = SKELETAL_POSE_LIBRARY.satu;
SKELETAL_POSE_LIBRARY.isyarat = SKELETAL_POSE_LIBRARY.satu;
SKELETAL_POSE_LIBRARY.poin = SKELETAL_POSE_LIBRARY.satu;
SKELETAL_POSE_LIBRARY.telunjuk = SKELETAL_POSE_LIBRARY.satu;
SKELETAL_POSE_LIBRARY.idle = SKELETAL_POSE_LIBRARY.neutral;

/**
 * Mengambil pose target berdasarkan kata, frase, atau huruf.
 * Seluruh kata aktif DIWAJIBKAN mengangkat lengan ke signing space (dada ke wajah).
 * Hanya kata netral/idle/pause/istirahat yang mengembalikan pose netral rileks.
 * Jika kata tidak ada di pustaka khusus, default_signing yang digunakan (BUKAN netral).
 */
export function resolveSkeletalPose(signKey: string): BoneEulerAngles {
  if (!signKey || typeof signKey !== "string") {
    return SKELETAL_POSE_LIBRARY.neutral;
  }

  const raw = signKey.trim();
  const lower = raw.toLowerCase().replace(/[-_ ]/g, "_");

  // Jika kata secara eksplisit adalah netral / idle / pause / istirahat / string kosong
  if (
    lower === "neutral" ||
    lower === "idle" ||
    lower === "pause" ||
    lower === "istirahat" ||
    lower === "siap" ||
    lower === ""
  ) {
    return SKELETAL_POSE_LIBRARY.neutral;
  }

  // 1. Cek kunci persis di SKELETAL_POSE_LIBRARY
  if (SKELETAL_POSE_LIBRARY[lower]) {
    return SKELETAL_POSE_LIBRARY[lower];
  }

  // 2. Cek fingerspelling huruf alfabet tunggal (A-Z)
  if (raw.length === 1 && /[a-zA-Z]/.test(raw)) {
    const char = raw.toUpperCase();
    if (SKELETAL_POSE_LIBRARY[char]) {
      return SKELETAL_POSE_LIBRARY[char];
    }
    // Fallback alfabet umum: tangan terangkat di dada tengah memperagakan bentuk huruf
    return {
      ...SKELETAL_POSE_LIBRARY.default_signing,
      [RIAN_BONES.RIGHT_ARM]: [-0.88, -0.18, 0.32],
      [RIAN_BONES.RIGHT_FOREARM]: [-1.62, 0.10, 0.28],
      [RIAN_BONES.RIGHT_HAND]: [0.26, 0.28, -0.18],
      ...createFingerRotations("Right", {
        thumb: [0.35, -0.4, 0],
        indexCurl: OPEN_CURL,
        middleCurl: -0.6,
        ringCurl: -1.0,
        pinkyCurl: -1.0,
      }),
    };
  }

  // 3. Pencocokan Semantik Berdasarkan Kata Kunci (Keyword Semantic Matching)
  // Salam & Penghormatan
  if (
    lower.includes("salam") ||
    lower.includes("hormat") ||
    lower.includes("jantung") ||
    lower.includes("dada") ||
    lower.includes("sama_sama")
  ) {
    return SKELETAL_POSE_LIBRARY.salam;
  }

  // Bantuan & Tolong
  if (
    lower.includes("tolong") ||
    lower.includes("bantu") ||
    lower.includes("bantuan")
  ) {
    return SKELETAL_POSE_LIBRARY.tolong;
  }

  // Sapaan / Halo
  if (
    lower.includes("halo") ||
    lower.includes("hai") ||
    lower.includes("sapa") ||
    lower.includes("pagi") ||
    lower.includes("siang") ||
    lower.includes("sore") ||
    lower.includes("malam") ||
    lower.includes("datang") ||
    lower.includes("kabar")
  ) {
    return SKELETAL_POSE_LIBRARY.halo;
  }

  // Terima Kasih
  if (
    lower.includes("terima") ||
    lower.includes("kasih") ||
    lower.includes("makasih") ||
    lower.includes("dagu") ||
    lower.includes("bibir")
  ) {
    return SKELETAL_POSE_LIBRARY.terima_kasih;
  }

  // Bisa / Optimisme / Kemandirian
  if (
    lower.includes("bisa") ||
    lower.includes("mampu") ||
    lower.includes("sukses") ||
    lower.includes("jempol") ||
    lower.includes("cerdas") ||
    lower.includes("unggul") ||
    lower.includes("pasti")
  ) {
    return SKELETAL_POSE_LIBRARY.bisa;
  }

  // Penunjuk Satu / Paham / Isyarat
  if (
    lower.includes("satu") ||
    lower.includes("paham") ||
    lower.includes("isyarat") ||
    lower.includes("poin") ||
    lower.includes("telunjuk")
  ) {
    return SKELETAL_POSE_LIBRARY.satu;
  }

  // Pemetaan / Komunitas / Navigasi / Fitur
  if (
    lower.includes("peta") ||
    lower.includes("pemetaan") ||
    lower.includes("komunitas") ||
    lower.includes("wilayah") ||
    lower.includes("ekosistem") ||
    lower.includes("lingkungan")
  ) {
    return SKELETAL_POSE_LIBRARY.pemetaan;
  }

  // Persetujuan / Ya
  if (
    lower.includes("ya") ||
    lower.includes("setuju") ||
    lower.includes("oke") ||
    lower.includes("benar") ||
    lower.includes("fist")
  ) {
    return SKELETAL_POSE_LIBRARY.ya;
  }

  // Penolakan / Tidak
  if (
    lower.includes("tidak") ||
    lower.includes("bukan") ||
    lower.includes("jangan") ||
    lower.includes("tolak")
  ) {
    return SKELETAL_POSE_LIBRARY.tidak;
  }

  // 4. Default Fallback untuk seluruh kata aktif lainnya:
  // JANGAN PERNAH biarkan tangan menggantung di samping! Wajib selalu terangkat di signing space!
  return SKELETAL_POSE_LIBRARY.default_signing;
}

/**
 * Tipe data klip rekaman Motion Capture (kompatibel dengan LiveMocapRecorder & motionCaptureEngine).
 * Mendukung baik track rotasi tulang langsung (quaternion/euler per sendi)
 * maupun landmark 2D/3D MediaPipe Holistic untuk retargeting otomatis ke 44+ sendi Rian.
 */
export interface MocapLandmarkPoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface MocapHandLandmarks {
  wrist: MocapLandmarkPoint;
  thumb: MocapLandmarkPoint[];
  index: MocapLandmarkPoint[];
  middle: MocapLandmarkPoint[];
  ring: MocapLandmarkPoint[];
  pinky: MocapLandmarkPoint[];
}

export interface MocapFrameLandmarks {
  face?: {
    noseTip?: MocapLandmarkPoint;
    chin?: MocapLandmarkPoint;
  };
  pose?: {
    nose: MocapLandmarkPoint;
    neck: MocapLandmarkPoint;
    leftShoulder: MocapLandmarkPoint;
    rightShoulder: MocapLandmarkPoint;
    leftElbow: MocapLandmarkPoint;
    rightElbow: MocapLandmarkPoint;
    leftWrist: MocapLandmarkPoint;
    rightWrist: MocapLandmarkPoint;
  };
  rightHand?: MocapHandLandmarks;
  leftHand?: MocapHandLandmarks;
}

export interface MocapClipKeyframe {
  time: number;
  bones?: Record<string, [number, number, number, number] | [number, number, number]>;
  charBones?: Record<string, [number, number, number]>;
  fingerBones?: Record<string, [number, number, number]>;
  landmarks?: MocapFrameLandmarks;
}

export interface MocapClipData {
  signKey: string;
  language?: SignLanguageMode;
  fps?: number;
  frameCount?: number;
  duration?: number;
  loop?: boolean;
  twoHanded?: boolean;
  sourceId?: string;
  license?: string;
  quats?: Record<string, number[]>;
  frames?: MocapClipKeyframe[];
}

export type BisindoPhrasePhase = "prep" | "stroke" | "hold" | "coarticulation" | "idle";

export interface SentenceTimelineItem {
  poseKey: string;
  durationSec: number;
  isFingerspelling?: boolean;
  displayWord?: string;
  rawText?: string;
}

interface InternalTimelineSlot extends SentenceTimelineItem {
  index: number;
  startSec: number;
  endSec: number;
  crossFadeSec: number;
}

function smoothstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function cubicEaseOut(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function bellCurve(u: number, start: number, end: number): number {
  if (u <= start || u >= end) return 0;
  const norm = (u - start) / (end - start);
  return Math.sin(norm * Math.PI);
}

/**
 * Kelas Interpolator Kinematika Multi-Phase BISINDO untuk Karakter Rian 3D.
 * Mengimplementasikan ritme penutur Tuli asli (Preparation -> Stroke -> Hold -> Co-articulation),
 * rotasi relatif terhadap restQuaternion Tripo3D, Non-Manual Markers (NMM) pada
 * Spine2/Neck/Head/Shoulders, serta Hybrid Bridge untuk playback rekaman mocap JSON.
 */
export class RianSkeletalController {
  private bonesMap: Map<string, THREE.Bone> = new Map();
  private primaryKeyByBone: Map<THREE.Bone, string> = new Map();
  private restQuaternions: Map<string, THREE.Quaternion> = new Map();
  private restWorldQuaternions: Map<string, THREE.Quaternion> = new Map();
  private restPositions: Map<string, THREE.Vector3> = new Map();
  private currentQuaternions: Map<string, THREE.Quaternion> = new Map();
  private targetQuaternions: Map<string, THREE.Quaternion> = new Map();

  // Keyframe snapshots untuk Multi-Phase Phrase Engine
  private fromQuaternions: Map<string, THREE.Quaternion> = new Map();
  private prepQuaternions: Map<string, THREE.Quaternion> = new Map();
  private strokeQuaternions: Map<string, THREE.Quaternion> = new Map();
  private coartQuaternions: Map<string, THREE.Quaternion> = new Map();

  private activeSignKey: string = "neutral";
  private activeDictEntry: BisindoSignEntry | null = null;
  private signLanguage: SignLanguageMode = "bisindo";
  private lookaheadNextSign: string | null = null;
  private autoLoop: boolean = false;
  private sentenceType: "statement" | "question" | "urgent" = "statement";
  private signQueue: string[] = [];
  private phraseProgress: number = 0;
  private phraseDuration: number = 1.25;
  private currentPhase: BisindoPhrasePhase = "idle";
  public readonly mappedJointsCount: number = 0;

  // Koordinat parallax kursor internal dengan peredaman lerp lembut
  private currentParallax: { x: number; y: number } = { x: 0, y: 0 };

  // Buffer secondary motion (follow-through lag) untuk pergelangan tangan
  private rightHandLagQ: THREE.Quaternion = new THREE.Quaternion();
  private leftHandLagQ: THREE.Quaternion = new THREE.Quaternion();

  // Akumulator & peredam eksponensial untuk NMM & artikulasi stroke agar bebas snap antar kata
  private frameOverlayAccum: Map<string, { x: number; y: number; z: number }> = new Map();
  private smoothedOverlayEuler: Map<string, { x: number; y: number; z: number }> = new Map();

  // Ekspresi Wajah 3D (Morph Targets: eyeBlink, eyeWide, browUp, browFurrow, smile, mouthOpen, mouthRound, frown)
  private morphMeshes: THREE.Mesh[] = [];
  private morphValues: Record<string, number> = {
    eyeBlink: 0,
    eyeWide: 0,
    browUp: 0,
    browFurrow: 0,
    smile: 0.24,
    mouthOpen: 0,
    mouthRound: 0,
    frown: 0,
  };
  private nextBlinkClock: number = 2.2;
  private blinkPhase: number = -1;

  // Timeline Per-Kalimat Kontinu (Overlapping SLERP antar kata tanpa jeda antar token)
  private sentenceTimeline: InternalTimelineSlot[] = [];
  private sentenceElapsedSec: number = 0;
  private sentenceTotalDurationSec: number = 0;
  private sentenceLastReportedIdx: number = -1;
  private sentenceFinishedTriggered: boolean = false;
  private onTimelineStep?: (index: number) => void;
  private onTimelineComplete?: () => void;
  private readonly scratchQuatMapA: Map<string, THREE.Quaternion> = new Map();
  private readonly scratchQuatMapB: Map<string, THREE.Quaternion> = new Map();

  // Hybrid Bridge: Rekaman Mocap JSON + cross-fade snapshot
  private registeredMocapClips: Map<string, MocapClipData> = new Map();
  private activeMocapClip: MocapClipData | null = null;
  private mocapElapsed: number = 0;
  private crossFadeFromQuats: Map<string, THREE.Quaternion> = new Map();
  private crossFadeElapsed: number = 0;
  private crossFadeDuration: number = 0.16;
  private asyncFetchNonce: number = 0;

  // Reusable math objects (zero-allocation di render loop)
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, "XYZ");
  private readonly tmpQuatA = new THREE.Quaternion();
  private readonly tmpQuatB = new THREE.Quaternion();
  private readonly tmpQuatC = new THREE.Quaternion();

  public constructor(bones: THREE.Bone[]) {
    // Pastikan matrixAutoUpdate aktif & world matrix up-to-date sebelum membaca restWorldQuaternion
    bones.forEach((bone) => {
      bone.matrixAutoUpdate = true;
      bone.updateWorldMatrix(true, false);
    });

    // 1. Petakan setiap kunci kanonikal dari BONE_ALIASES TERLEBIH DAHULU
    // sehingga key kanonikal ("RightArm", "RightForeArm", dst.) selalu menjadi primary key
    // sebelum nama mentah GLB ("mixamorig:RightArm") -- mencegah shadowing di loop slerp.
    let mappedCount = 0;
    Object.keys(BONE_ALIASES).forEach((canonicalKey) => {
      const resolvedBone =
        bones.find((b) => b.name === canonicalKey) ||
        resolveBoneByAlias(canonicalKey, bones);

      if (resolvedBone) {
        mappedCount++;
        const restQ = resolvedBone.quaternion.clone();
        const restWorldQ = new THREE.Quaternion();
        resolvedBone.getWorldQuaternion(restWorldQ);

        this.bonesMap.set(canonicalKey, resolvedBone);
        if (!this.primaryKeyByBone.has(resolvedBone)) {
          this.primaryKeyByBone.set(resolvedBone, canonicalKey);
        }
        this.restQuaternions.set(canonicalKey, restQ);
        this.restWorldQuaternions.set(canonicalKey, restWorldQ);
        this.restPositions.set(canonicalKey, resolvedBone.position.clone());
        this.currentQuaternions.set(canonicalKey, restQ.clone());
        this.targetQuaternions.set(canonicalKey, restQ.clone());
      }
    });

    // 2. Daftarkan sisa tulang mentah GLB yang belum terpetakan ke kunci kanonikal (misal kaki/ujung jari)
    bones.forEach((bone) => {
      if (!this.primaryKeyByBone.has(bone)) {
        const restQ = bone.quaternion.clone();
        const restWorldQ = new THREE.Quaternion();
        bone.getWorldQuaternion(restWorldQ);

        this.bonesMap.set(bone.name, bone);
        this.primaryKeyByBone.set(bone, bone.name);
        this.restQuaternions.set(bone.name, restQ);
        this.restWorldQuaternions.set(bone.name, restWorldQ);
        this.restPositions.set(bone.name, bone.position.clone());
        this.currentQuaternions.set(bone.name, restQ.clone());
        this.targetQuaternions.set(bone.name, restQ.clone());
      } else if (!this.bonesMap.has(bone.name)) {
        // Alias lookup opsional ke bone yang sama tanpa menimpa primary key
        const primaryKey = this.primaryKeyByBone.get(bone)!;
        this.bonesMap.set(bone.name, bone);
        this.restQuaternions.set(bone.name, this.restQuaternions.get(primaryKey)!.clone());
        this.restWorldQuaternions.set(bone.name, this.restWorldQuaternions.get(primaryKey)!.clone());
        this.restPositions.set(bone.name, this.restPositions.get(primaryKey)!.clone());
        this.currentQuaternions.set(bone.name, this.currentQuaternions.get(primaryKey)!.clone());
        this.targetQuaternions.set(bone.name, this.targetQuaternions.get(primaryKey)!.clone());
      }
    });

    this.mappedJointsCount = mappedCount;
    console.log(`[Rian3D] Bones mapped: ${mappedCount} joints (Tripo3D rest-pose calibrated)`);

    const initRightHand = this.restQuaternions.get(RIAN_BONES.RIGHT_HAND);
    if (initRightHand) this.rightHandLagQ.copy(initRightHand);

    const initLeftHand = this.restQuaternions.get(RIAN_BONES.LEFT_HAND);
    if (initLeftHand) this.leftHandLagQ.copy(initLeftHand);

    this.setTargetSign("neutral");
  }

  /**
   * Validasi anti-NaN & panjang non-nol untuk quaternion sebelum ditulis ke tulang.
   */
  private isValidQuat(q: THREE.Quaternion | null | undefined): q is THREE.Quaternion {
    if (!q) return false;
    return (
      Number.isFinite(q.x) &&
      Number.isFinite(q.y) &&
      Number.isFinite(q.z) &&
      Number.isFinite(q.w) &&
      q.lengthSq() > 1e-8
    );
  }

  /**
   * Mengonversi rotasi character-space (X=pitch, Y=yaw, Z=roll dengan karakter menghadap +Z)
   * menjadi rotasi lokal relatif terhadap restQuaternion tulang Tripo3D.
   */
  private computeCharacterDeltaLocal(boneKey: string, charEuler: THREE.Euler): THREE.Quaternion {
    const restWorldQ = this.restWorldQuaternions.get(boneKey);
    const deltaCharQ = this.tmpQuatA.setFromEuler(charEuler);
    if (!restWorldQ || !this.isValidQuat(restWorldQ)) return deltaCharQ.clone();

    const invRestWorldQ = this.tmpQuatB.copy(restWorldQ).invert();
    // Q_local_delta = R_w^-1 * Q_char * R_w
    const result = invRestWorldQ.multiply(deltaCharQ).multiply(restWorldQ).clone();
    return this.isValidQuat(result) ? result : new THREE.Quaternion();
  }

  /**
   * Menerapkan overlay rotasi character-space secara langsung ke tulang saat ini.
   */
  private applyCharacterOverlay(boneKey: string, pitchX: number, yawY: number, rollZ: number): void {
    if (!Number.isFinite(pitchX) || !Number.isFinite(yawY) || !Number.isFinite(rollZ)) return;
    const bone = this.bonesMap.get(boneKey);
    if (!bone) return;
    this.tmpEuler.set(pitchX, yawY, rollZ, "YXZ");
    const localDelta = this.computeCharacterDeltaLocal(boneKey, this.tmpEuler);
    if (this.isValidQuat(localDelta)) {
      bone.quaternion.multiply(localDelta);
      bone.quaternion.normalize();
    }
  }

  /**
   * Mengonversi sudut pustaka SKELETAL_POSE_LIBRARY ke ruang karakter Tripo3D (YXZ),
   * mengompensasi A-pose 45 derajat agar posisi siap turun rileks dan gestur terangkat ke dada.
   */
  private mapLibraryAnglesToCharacterSpace(
    boneKey: string,
    angles: [number, number, number],
    isNeutralPose: boolean
  ): [number, number, number] {
    const ax = Number.isFinite(angles[0]) ? angles[0] : 0;
    const ay = Number.isFinite(angles[1]) ? angles[1] : 0;
    const az = Number.isFinite(angles[2]) ? angles[2] : 0;

    if (isNeutralPose) {
      if (boneKey === RIAN_BONES.RIGHT_ARM) return [-0.10, 0.06, 0.58];
      if (boneKey === RIAN_BONES.RIGHT_FOREARM) return [-0.36, 0.14, 0.14];
      if (boneKey === RIAN_BONES.RIGHT_HAND) return [0.0, 0.10, 0.0];
      if (boneKey === RIAN_BONES.LEFT_ARM) return [-0.10, -0.06, -0.58];
      if (boneKey === RIAN_BONES.LEFT_FOREARM) return [-0.36, -0.14, -0.14];
      if (boneKey === RIAN_BONES.LEFT_HAND) return [0.0, -0.10, 0.0];
    }

    if (boneKey === RIAN_BONES.RIGHT_ARM) {
      // Abduksi tinggi seperti "halo" (az < -0.4) diangkat keluar, selain itu adduksi ke dada
      const rz = az < -0.4 ? 0.12 + az * 0.40 : 0.45 + az * 0.30;
      return [ax * 0.80, -ay * 0.90, rz];
    }
    if (boneKey === RIAN_BONES.LEFT_ARM) {
      // Jika lengan kiri dalam pose istirahat (tidak diangkat aktif), turunkan rileks di samping pinggul
      if (ax > -0.55 && az > -0.25) {
        return [-0.12, -0.06, -0.56];
      }
      const rz = az > 0.4 ? -0.12 + az * 0.40 : -0.45 + az * 0.30;
      return [ax * 0.80, -ay * 0.90, rz];
    }
    if (boneKey === RIAN_BONES.RIGHT_FOREARM) {
      return [ax * 0.82, ay * 1.35 + 0.14, az * 0.45];
    }
    if (boneKey === RIAN_BONES.LEFT_FOREARM) {
      if (ax > -1.15) {
        return [-0.38, -0.12, -0.14];
      }
      return [ax * 0.82, ay * 1.35 - 0.14, az * 0.45];
    }
    if (boneKey === RIAN_BONES.RIGHT_HAND || boneKey === RIAN_BONES.LEFT_HAND) {
      return [-ax * 0.40, ay * 0.50, az * 0.50];
    }
    if (
      boneKey === RIAN_BONES.HEAD ||
      boneKey === RIAN_BONES.NECK ||
      boneKey === RIAN_BONES.SPINE ||
      boneKey === RIAN_BONES.SPINE1 ||
      boneKey === RIAN_BONES.SPINE2
    ) {
      return [-ax, ay, az];
    }
    return [ax, ay, az];
  }

  /**
   * Membangun map target quaternion dari BoneEulerAngles relatif terhadap restQuaternion.
   * Mengkalibrasi sumbu fleksi jari dan konversi character-space untuk seluruh sendi Tripo3D.
   */
  private buildPoseQuaternions(
    pose: BoneEulerAngles,
    scaleFactor: number = 1.0,
    isNeutralPose: boolean = false
  ): Map<string, THREE.Quaternion> {
    const result = new Map<string, THREE.Quaternion>();
    this.restQuaternions.forEach((restQ, boneKey) => {
      result.set(boneKey, restQ.clone());
    });

    const safeScale = Number.isFinite(scaleFactor) ? scaleFactor : 1.0;
    const tempEuler = new THREE.Euler(0, 0, 0, "XYZ");
    const deltaQ = new THREE.Quaternion();

    Object.entries(pose).forEach(([boneKey, angles]) => {
      const restQ = this.restQuaternions.get(boneKey);
      if (!restQ || !this.isValidQuat(restQ)) return;

      const isLeftFinger =
        boneKey.startsWith("LeftHand") && boneKey !== RIAN_BONES.LEFT_HAND;
      const isRightFinger =
        boneKey.startsWith("RightHand") && boneKey !== RIAN_BONES.RIGHT_HAND;

      if (isLeftFinger || isRightFinger) {
        // Kalibrasi sumbu fleksi jari pada rig Tripo3D:
        // Kanan menekuk ke telapak pada +X, Kiri pada -X
        const ax = Number.isFinite(angles[0]) ? angles[0] : 0;
        const ay = Number.isFinite(angles[1]) ? angles[1] : 0;
        const az = Number.isFinite(angles[2]) ? angles[2] : 0;
        const curlX = isRightFinger ? -ax : ax;
        tempEuler.set(curlX * safeScale, ay * safeScale, az * safeScale, "XYZ");
        deltaQ.setFromEuler(tempEuler);
        const finalQ = restQ.clone().multiply(deltaQ);
        if (this.isValidQuat(finalQ)) {
          result.set(boneKey, finalQ);
        }
      } else {
        const [rx, ry, rz] = this.mapLibraryAnglesToCharacterSpace(
          boneKey,
          angles,
          isNeutralPose
        );
        const charEuler = new THREE.Euler(
          rx * safeScale,
          ry * safeScale,
          rz * safeScale,
          "YXZ"
        );
        const localDelta = this.computeCharacterDeltaLocal(boneKey, charEuler);
        const finalQ = restQ.clone().multiply(localDelta);
        if (this.isValidQuat(finalQ)) {
          result.set(boneKey, finalQ);
        }
      }
    });

    return result;
  }

  /**
   * Membangun target quaternion langsung dari entri Kamus Parametrik BISINDO
   * dalam Character Space 1:1 terkalibrasi (tanpa faktor legacy), dengan parameter
   * armScale (posisi lengan) dan fingerScale (pra-bentuk jari pada prep vs stroke).
   */
  private buildDictionaryPoseQuaternions(
    entry: BisindoSignEntry,
    armScale: number = 1.0,
    fingerScale: number = 1.0
  ): Map<string, THREE.Quaternion> {
    const result = new Map<string, THREE.Quaternion>();
    this.restQuaternions.forEach((restQ, boneKey) => {
      result.set(boneKey, restQ.clone());
    });

    const safeArm = Number.isFinite(armScale) ? armScale : 1.0;
    const safeFinger = Number.isFinite(fingerScale) ? fingerScale : 1.0;

    const applyCharBone = (boneKey: string, angles: [number, number, number] | undefined, scale: number) => {
      if (!angles) return;
      const restQ = this.restQuaternions.get(boneKey);
      if (!restQ || !this.isValidQuat(restQ)) return;
      const ax = Number.isFinite(angles[0]) ? angles[0] : 0;
      const ay = Number.isFinite(angles[1]) ? angles[1] : 0;
      const az = Number.isFinite(angles[2]) ? angles[2] : 0;
      const charEuler = new THREE.Euler(ax * scale, ay * scale, az * scale, "YXZ");
      const localDelta = this.computeCharacterDeltaLocal(boneKey, charEuler);
      const finalQ = restQ.clone().multiply(localDelta);
      if (this.isValidQuat(finalQ)) {
        result.set(boneKey, finalQ);
      }
    };

    // 1. Lengan Kanan & Kiri (jika satu-tangan, lengan kiri tetap di posisi istirahat rileks)
    applyCharBone(RIAN_BONES.RIGHT_SHOULDER, entry.rightArmPose.shoulder, safeArm);
    applyCharBone(RIAN_BONES.RIGHT_ARM, entry.rightArmPose.arm, safeArm);
    applyCharBone(RIAN_BONES.RIGHT_FOREARM, entry.rightArmPose.foreArm, safeArm);
    applyCharBone(RIAN_BONES.RIGHT_HAND, entry.rightArmPose.hand, safeArm);

    applyCharBone(RIAN_BONES.LEFT_SHOULDER, entry.leftArmPose.shoulder, entry.twoHanded ? safeArm : 1.0);
    applyCharBone(RIAN_BONES.LEFT_ARM, entry.leftArmPose.arm, entry.twoHanded ? safeArm : 1.0);
    applyCharBone(RIAN_BONES.LEFT_FOREARM, entry.leftArmPose.foreArm, entry.twoHanded ? safeArm : 1.0);
    applyCharBone(RIAN_BONES.LEFT_HAND, entry.leftArmPose.hand, entry.twoHanded ? safeArm : 1.0);

    // 2. Bentuk 5 Jari Kanan & Kiri (Handshape Preset terkalibrasi ke sumbu telapak Tripo3D)
    const rightPreset = HANDSHAPE_PRESETS[entry.rightHandshape] || HANDSHAPE_PRESETS.RELAXED;
    const leftPreset = HANDSHAPE_PRESETS[entry.leftHandshape] || HANDSHAPE_PRESETS.RELAXED;
    const rightFingers = createFingerRotations("Right", rightPreset);
    const leftFingers = createFingerRotations("Left", leftPreset);
    const tempEuler = new THREE.Euler(0, 0, 0, "XYZ");
    const deltaQ = new THREE.Quaternion();

    const applyFingers = (fingers: BoneEulerAngles, isRight: boolean, scale: number) => {
      Object.entries(fingers).forEach(([boneKey, angles]) => {
        const restQ = this.restQuaternions.get(boneKey);
        if (!restQ || !this.isValidQuat(restQ)) return;
        const ax = Number.isFinite(angles[0]) ? angles[0] : 0;
        const ay = Number.isFinite(angles[1]) ? angles[1] : 0;
        const az = Number.isFinite(angles[2]) ? angles[2] : 0;
        const curlX = isRight ? -ax : ax;
        tempEuler.set(curlX * scale, ay * scale, az * scale, "XYZ");
        deltaQ.setFromEuler(tempEuler);
        const finalQ = restQ.clone().multiply(deltaQ);
        if (this.isValidQuat(finalQ)) {
          result.set(boneKey, finalQ);
        }
      });
    };

    applyFingers(rightFingers, true, safeFinger);
    applyFingers(leftFingers, false, entry.twoHanded ? safeFinger : 1.0);

    return result;
  }

  /**
   * Mendaftarkan SkinnedMesh yang memiliki morphTargetDictionary untuk ekspresi wajah 3D.
   */
  public registerMorphMeshes(meshes: THREE.Mesh[]): void {
    this.morphMeshes = meshes.filter(
      (m) => Boolean(m && m.morphTargetDictionary && Array.isArray(m.morphTargetInfluences))
    );
  }

  /**
   * Memutar satu kalimat penuh dalam satu timeline kontinu (overlap SLERP antar kata 0.22-0.28s)
   * sehingga tidak terasa patah/berhenti per-kata.
   */
  public playSentenceTimeline(
    items: SentenceTimelineItem[],
    options?: {
      language?: SignLanguageMode;
      sentenceType?: "statement" | "question" | "urgent";
      onStepChange?: (index: number) => void;
      onComplete?: () => void;
    }
  ): void {
    if (!items || items.length === 0) {
      this.stopSentenceTimeline();
      return;
    }

    if (options?.language) {
      this.signLanguage = options.language;
    }
    if (options?.sentenceType) {
      this.sentenceType = options.sentenceType;
    }

    this.activeMocapClip = null;
    this.signQueue = [];
    this.captureCurrentPoseSnapshot(this.crossFadeFromQuats);
    this.crossFadeElapsed = 0;
    this.crossFadeDuration = 0.16;

    const slots: InternalTimelineSlot[] = [];
    let cursor = 0;

    items.forEach((raw, idx) => {
      const cleanKey = (raw.poseKey || "neutral").trim() || "neutral";
      const norm = cleanKey.toLowerCase().replace(/[-_ ]/g, "_");
      const isPause = norm === "neutral" || norm === "idle" || norm === "pause";

      // Durasi pas & overlap agar antar kata menyatu seperti penutur isyarat alami
      const dur = isPause
        ? Math.max(0.35, Math.min(0.65, raw.durationSec || 0.45))
        : raw.isFingerspelling
        ? Math.max(0.28, Math.min(0.65, raw.durationSec || 0.34))
        : Math.max(0.55, Math.min(1.85, raw.durationSec || 1.0));

      const nextItem = items[idx + 1];
      const nextIsLetter = Boolean(nextItem?.isFingerspelling);
      const overlap =
        idx < items.length - 1
          ? Math.min(
              dur * 0.42,
              isPause ? 0.18 : raw.isFingerspelling || nextIsLetter ? 0.12 : 0.28
            )
          : 0;

      const startSec = cursor;
      const endSec = startSec + dur;
      slots.push({
        ...raw,
        poseKey: cleanKey,
        durationSec: dur,
        index: idx,
        startSec,
        endSec,
        crossFadeSec: overlap,
      });

      cursor = Math.max(startSec + 0.12, endSec - overlap);
    });

    this.sentenceTimeline = slots;
    this.sentenceTotalDurationSec = slots[slots.length - 1]?.endSec || 0;
    this.sentenceElapsedSec = 0;
    this.sentenceLastReportedIdx = -1;
    this.sentenceFinishedTriggered = false;
    this.onTimelineStep = options?.onStepChange;
    this.onTimelineComplete = options?.onComplete;
    this.currentPhase = "stroke";
  }

  /**
   * Melompat ke indeks token tertentu di dalam timeline kalimat yang sedang aktif.
   */
  public seekSentenceTimeline(index: number): void {
    const slot = this.sentenceTimeline[index];
    if (!slot) return;
    this.sentenceElapsedSec = slot.startSec;
    this.sentenceLastReportedIdx = index;
    this.sentenceFinishedTriggered = false;
  }

  public stopSentenceTimeline(): void {
    this.sentenceTimeline = [];
    this.sentenceElapsedSec = 0;
    this.sentenceTotalDurationSec = 0;
    this.sentenceLastReportedIdx = -1;
    this.sentenceFinishedTriggered = false;
    this.onTimelineStep = undefined;
    this.onTimelineComplete = undefined;
  }

  /**
   * Menetapkan tipe kalimat aktif ("statement" | "question" | "urgent") untuk modulasi NMM.
   */
  public setSentenceType(type: "statement" | "question" | "urgent"): void {
    this.sentenceType = type;
  }

  /**
   * Mengembalikan entri kamus BISINDO/ASL yang sedang aktif (jika ada).
   */
  public getActiveEntry(): BisindoSignEntry | null {
    return this.activeDictEntry;
  }

  /**
   * Mengatur bahasa isyarat aktif pada engine ("bisindo" atau "asl").
   */
  public setSignLanguageMode(mode: SignLanguageMode): void {
    this.signLanguage = mode;
  }

  public getSignLanguageMode(): SignLanguageMode {
    return this.signLanguage;
  }

  /**
   * Mengambil snapshot quaternion saat ini agar transisi antar kata maupun mocap clip bebas snap.
   */
  private captureCurrentPoseSnapshot(outMap: Map<string, THREE.Quaternion>): void {
    outMap.clear();
    this.bonesMap.forEach((bone, key) => {
      const curQ = this.currentQuaternions.get(key) || bone.quaternion;
      outMap.set(key, this.isValidQuat(curQ) ? curQ.clone() : new THREE.Quaternion());
    });
  }

  /**
   * Menghitung target co-artikulasi untuk kata berikutnya pada bahasa aktif.
   */
  private buildCoarticulationTarget(
    nextKey: string | null | undefined,
    fallbackEntry: BisindoSignEntry | null,
    fallbackPose?: BoneEulerAngles
  ): Map<string, THREE.Quaternion> {
    if (nextKey) {
      const nextNorm = nextKey.toLowerCase().replace(/[-_ ]/g, "_");
      if (nextNorm === "neutral" || nextNorm === "idle" || nextNorm === "pause") {
        return this.buildPoseQuaternions(SKELETAL_POSE_LIBRARY.neutral, 0.85, true);
      }
      const nextEntry =
        this.signLanguage === "asl"
          ? lookupAslEntry(nextKey) || lookupBisindoEntry(nextKey)
          : lookupBisindoEntry(nextKey);
      if (nextEntry) {
        return this.buildDictionaryPoseQuaternions(nextEntry, 0.72, 0.48);
      }
      const nextPose = resolveSkeletalPose(nextKey);
      return this.buildPoseQuaternions(nextPose, 0.68, false);
    }
    if (fallbackEntry) {
      return this.buildDictionaryPoseQuaternions(fallbackEntry, 0.90, 0.88);
    }
    return this.buildPoseQuaternions(fallbackPose || SKELETAL_POSE_LIBRARY.neutral, 0.86, false);
  }

  /**
   * Mendaftarkan klip rekaman mocap JSON untuk sebuah kata isyarat.
   * Jika terdaftar, setTargetSign akan memprioritaskan klip ini di atas pose prosedural.
   */
  public registerMocapClip(signKey: string, clipData: MocapClipData): void {
    const normalized = signKey.toLowerCase().replace(/[-_ ]/g, "_");
    const nsKey = clipData.language === "asl" ? `asl:${normalized}` : normalized;
    this.registeredMocapClips.set(nsKey, clipData);
    if (clipData.language !== "asl" || this.signLanguage === "asl") {
      this.registeredMocapClips.set(normalized, clipData);
    }
  }

  /**
   * Memutar klip rekaman mocap JSON secara langsung pada sendi Rian dengan cross-fade halus.
   */
  public playMocapClip(
    clipData: MocapClipData,
    options?: { crossFadeSec?: number; nextSign?: string | null; loop?: boolean }
  ): void {
    const hasFrames = Array.isArray(clipData?.frames) && clipData.frames.length > 0;
    const hasQuats = Boolean(clipData?.quats && Object.keys(clipData.quats).length > 0);
    if (!clipData || (!hasFrames && !hasQuats)) {
      return;
    }

    this.captureCurrentPoseSnapshot(this.crossFadeFromQuats);
    this.crossFadeElapsed = 0;
    this.crossFadeDuration = options?.crossFadeSec ?? 0.16;

    this.activeMocapClip = clipData;
    this.mocapElapsed = 0;
    this.activeSignKey = clipData.signKey || this.activeSignKey;
    this.currentPhase = "stroke";
    if (options?.nextSign !== undefined) {
      this.lookaheadNextSign = options.nextSign;
    }
    if (options?.loop !== undefined) {
      this.autoLoop = options.loop;
    } else if (clipData.loop !== undefined) {
      this.autoLoop = clipData.loop;
    }

    const activeCoartKey = this.signQueue[0] || this.lookaheadNextSign;
    if (activeCoartKey) {
      this.coartQuaternions = this.buildCoarticulationTarget(activeCoartKey, null);
    }
  }

  /**
   * Menghentikan playback mocap dan kembali ke mesin prosedural Multi-Phase BISINDO/ASL.
   */
  public stopMocapClip(): void {
    this.activeMocapClip = null;
    this.mocapElapsed = 0;
  }

  /**
   * Menjadwalkan antrean kata/isyarat beruntun agar fase co-articulation langsung
   * menyambung ke fase preparation kata berikutnya tanpa menjatuhkan lengan.
   */
  public queueSigns(signs: string[]): void {
    this.signQueue = signs.filter((s) => s && s.trim().length > 0);
    if (this.signQueue.length > 0) {
      const next = this.signQueue.shift()!;
      this.setTargetSign(next, {
        nextSign: this.signQueue[0] || null,
        loop: false,
      });
    }
  }

  /**
   * Menjadwalkan kalimat utuh sesuai mode bahasa aktif ("bisindo" | "asl").
   */
  public playSentence(text: string): BisindoQueueToken[] {
    const tokens =
      this.signLanguage === "asl"
        ? translateTextToAslQueue(text)
        : translateTextToBisindoQueue(text);
    if (tokens.length > 0) {
      this.queueSigns(tokens.map((t) => t.key));
    }
    return tokens;
  }

  /**
   * Mengembalikan fase isyarat yang sedang berjalan saat ini.
   */
  public getCurrentPhase(): BisindoPhrasePhase {
    return this.currentPhase;
  }

  /**
   * Menetapkan pose isyarat target baru dan menyiapkan 4-fase Multi-Keyframe
   * (prep -> stroke -> hold -> coarticulation) atau memutar klip CC0 ASL mocap.
   */
  public setTargetSign(
    signKey: string,
    options?: {
      nextSign?: string | null;
      loop?: boolean;
      language?: SignLanguageMode;
    }
  ): void {
    this.stopSentenceTimeline();
    if (options?.language) {
      this.signLanguage = options.language;
    }
    const effectiveLang = this.signLanguage;
    if (options?.nextSign !== undefined) {
      this.lookaheadNextSign = options.nextSign;
    }
    this.autoLoop = options?.loop ?? (this.lookaheadNextSign ? false : true);

    const rawTrimmed = (signKey || "neutral").trim() || "neutral";
    const isPrefixedAsl = rawTrimmed.toLowerCase().startsWith("asl:");
    const cleanKey = isPrefixedAsl ? rawTrimmed.slice(4).trim() || "neutral" : rawTrimmed;
    const targetLang: SignLanguageMode = isPrefixedAsl ? "asl" : effectiveLang;
    const normalized = cleanKey.toLowerCase().replace(/[-_ ]/g, "_");

    const coartKey = this.signQueue[0] || this.lookaheadNextSign;
    warmAllDynamicManifests();

    // Selalu prefetch klip kata berikutnya ke cache (baik BISINDO maupun ASL) agar 0ms saat ganti kata
    if (coartKey) {
      const nextUrl =
        getDynamicManifestClipUrl(targetLang, coartKey) ||
        (targetLang === "asl" ? getAslClipUrl(coartKey) : null);
      if (nextUrl) {
        void fetchDynamicMocapClip(targetLang, coartKey, targetLang === "asl" ? getAslClipUrl : undefined);
      }
    }

    // Prioritaskan rekaman mocap jika tersedia di registry untuk bahasa aktif
    const upperKey = cleanKey.length <= 2 ? cleanKey.toUpperCase() : "";
    const registeredClip =
      this.registeredMocapClips.get(`${targetLang}:${normalized}`) ||
      (upperKey ? this.registeredMocapClips.get(`${targetLang}:${upperKey}`) : undefined) ||
      (targetLang === "bisindo" ? this.registeredMocapClips.get(normalized) : undefined) ||
      (targetLang === "asl" && this.registeredMocapClips.get(normalized)?.language === "asl"
        ? this.registeredMocapClips.get(normalized)
        : undefined);

    if (registeredClip) {
      this.activeDictEntry = null;
      if (cleanKey !== this.activeSignKey || !this.activeMocapClip) {
        this.playMocapClip(registeredClip, {
          crossFadeSec: 0.16,
          nextSign: coartKey || null,
          loop: this.autoLoop,
        });
      }
      return;
    }

    // Jika tanda yang sama sedang berjalan, perbarui lookahead co-articulation-nya saja tanpa restart
    if (cleanKey === this.activeSignKey && this.currentPhase !== "idle" && !this.activeMocapClip) {
      this.coartQuaternions = this.buildCoarticulationTarget(coartKey, this.activeDictEntry);
      return;
    }

    this.activeMocapClip = null;
    const fetchNonce = ++this.asyncFetchNonce;

    const isNeutral =
      normalized === "neutral" ||
      normalized === "idle" ||
      normalized === "pause" ||
      normalized === "istirahat" ||
      normalized === "siap" ||
      normalized === "posisi_siap";

    // Snapshot pose saat ini sebagai titik awal fase preparation & cross-fade
    this.captureCurrentPoseSnapshot(this.fromQuaternions);
    this.captureCurrentPoseSnapshot(this.crossFadeFromQuats);

    if (isNeutral) {
      this.activeSignKey = cleanKey;
      this.activeDictEntry = null;
      this.currentPhase = "idle";
      this.phraseProgress = 0;
      const idleQuats = this.buildPoseQuaternions(
        SKELETAL_POSE_LIBRARY.neutral,
        1.0,
        true
      );
      idleQuats.forEach((q, boneKey) => {
        if (this.isValidQuat(q)) {
          this.targetQuaternions.set(boneKey, q);
        }
      });
      return;
    }

    // Jika manifest BISINDO atau ASL memiliki klip mocap di /motions/{lang}/, muat di background lalu cross-fade mulus
    void fetchDynamicMocapClip(
      targetLang,
      cleanKey,
      targetLang === "asl" ? getAslClipUrl : undefined
    ).then((clip) => {
      if (!clip || this.asyncFetchNonce !== fetchNonce) return;
      this.registeredMocapClips.set(`${targetLang}:${normalized}`, clip);
      if (cleanKey.length <= 2) {
        this.registeredMocapClips.set(`${targetLang}:${cleanKey.toUpperCase()}`, clip);
      }
      if (this.activeSignKey === cleanKey || this.activeSignKey === clip.signKey) {
        this.activeDictEntry = null;
        this.playMocapClip(clip, {
          crossFadeSec: 0.18,
          nextSign: this.signQueue[0] || this.lookaheadNextSign || null,
          loop: this.autoLoop,
        });
      }
    });

    // 1. Cari entri di Kamus Penuh ASL atau BISINDO sesuai bahasa aktif
    let dictEntry =
      targetLang === "asl"
        ? lookupAslEntry(cleanKey) || lookupBisindoEntry(cleanKey)
        : lookupBisindoEntry(cleanKey);

    // 2. Jika kata OOV, pecah menjadi ejaan jari A-Z pada bahasa aktif
    if (!dictEntry && !SKELETAL_POSE_LIBRARY[normalized]) {
      const oovTokens =
        targetLang === "asl"
          ? translateTextToAslQueue(cleanKey)
          : translateTextToBisindoQueue(cleanKey);
      if (oovTokens.length > 0) {
        const firstKey = oovTokens[0].key;
        if (oovTokens.length > 1) {
          this.signQueue = [...oovTokens.slice(1).map((t) => t.key), ...this.signQueue];
        }
        dictEntry =
          targetLang === "asl"
            ? lookupAslEntry(firstKey) || lookupBisindoEntry(firstKey)
            : lookupBisindoEntry(firstKey);
        this.activeSignKey = firstKey;
      } else {
        this.activeSignKey = cleanKey;
      }
    } else {
      this.activeSignKey = cleanKey;
    }

    if (dictEntry) {
      this.activeDictEntry = dictEntry;
      this.phraseDuration = Math.max(0.35, dictEntry.durationSec);
      this.phraseProgress = 0;
      this.currentPhase = "prep";

      // Prep: angkat lengan 82% ke signing space, pra-bentuk jari 58%
      this.prepQuaternions = this.buildDictionaryPoseQuaternions(dictEntry, 0.82, 0.58);
      // Stroke: konfigurasi penuh 100%
      this.strokeQuaternions = this.buildDictionaryPoseQuaternions(dictEntry, 1.0, 1.0);
      // Co-articulation: transisi langsung ke kata/huruf berikutnya tanpa menjatuhkan lengan
      const activeCoart = this.signQueue[0] || this.lookaheadNextSign;
      this.coartQuaternions = this.buildCoarticulationTarget(activeCoart, dictEntry);
      return;
    }

    // Fallback ke pustaka legacy jika dipanggil dengan kunci khusus yang tersisa
    this.activeDictEntry = null;
    const pose = resolveSkeletalPose(cleanKey);
    const isSingleLetter = cleanKey.replace(/[^a-zA-Z0-9]/g, "").length === 1;
    this.phraseDuration = isSingleLetter ? 0.42 : 1.15;
    this.phraseProgress = 0;
    this.currentPhase = "prep";

    this.prepQuaternions = this.buildPoseQuaternions(pose, 0.78, false);
    this.strokeQuaternions = this.buildPoseQuaternions(pose, 1.0, false);
    const activeCoart = this.signQueue[0] || this.lookaheadNextSign;
    this.coartQuaternions = this.buildCoarticulationTarget(activeCoart, null, pose);
  }

  /**
   * Menambahkan offset NMM / stroke ke akumulator frame untuk diredam halus antar frame.
   */
  private queueCharacterOverlay(boneKey: string, pitchX: number, yawY: number, rollZ: number): void {
    if (!Number.isFinite(pitchX) || !Number.isFinite(yawY) || !Number.isFinite(rollZ)) return;
    const existing = this.frameOverlayAccum.get(boneKey);
    if (existing) {
      existing.x += pitchX;
      existing.y += yawY;
      existing.z += rollZ;
    } else {
      this.frameOverlayAccum.set(boneKey, { x: pitchX, y: yawY, z: rollZ });
    }
  }

  /**
   * Meredam seluruh offset NMM & stroke ke pose akhir sehingga perubahan tanda di tengah
   * kalimat tidak menimbulkan pop/snap mendadak pada kepala, bahu, maupun lengan.
   */
  private flushDampedOverlays(safeDelta: number, safeSpeed: number = 1.0): void {
    const damp = 1 - Math.exp(-14.0 * safeSpeed * Math.max(0.001, safeDelta));
    const allKeys = new Set<string>([
      ...Array.from(this.frameOverlayAccum.keys()),
      ...Array.from(this.smoothedOverlayEuler.keys()),
    ]);

    allKeys.forEach((boneKey) => {
      const target = this.frameOverlayAccum.get(boneKey) || { x: 0, y: 0, z: 0 };
      const cur = this.smoothedOverlayEuler.get(boneKey) || { x: 0, y: 0, z: 0 };
      cur.x += (target.x - cur.x) * damp;
      cur.y += (target.y - cur.y) * damp;
      cur.z += (target.z - cur.z) * damp;

      if (
        Math.abs(cur.x) + Math.abs(cur.y) + Math.abs(cur.z) < 0.0005 &&
        !this.frameOverlayAccum.has(boneKey)
      ) {
        this.smoothedOverlayEuler.delete(boneKey);
        return;
      }

      this.smoothedOverlayEuler.set(boneKey, cur);
      this.applyCharacterOverlay(boneKey, cur.x, cur.y, cur.z);
    });
  }

  /**
   * Mengevaluasi NMM (Non-Manual Markers) pada Spine2, Neck, Head, LeftShoulder, RightShoulder
   * sesuai parameter nmm entri kamus BISINDO/ASL dan fase kurva saat ini.
   */
  private applyNonManualMarkers(u: number, speed: number): void {
    const lowerSign = (this.activeSignKey || "").toLowerCase().replace(/[-_ ]/g, "_");
    if (
      lowerSign === "neutral" ||
      lowerSign === "idle" ||
      lowerSign === "pause" ||
      lowerSign === "istirahat"
    ) {
      return;
    }

    const activeEnv = smoothstep01(u / 0.25) * (1 - smoothstep01((u - 0.85) / 0.15));
    const nmm = this.activeDictEntry?.nmm;

    const torsoYaw = (nmm?.torsoYaw ?? -0.04) * activeEnv;
    const torsoPitch = (nmm?.torsoPitch ?? 0) * activeEnv;
    this.queueCharacterOverlay(RIAN_BONES.SPINE2, torsoPitch, torsoYaw, 0);
    this.queueCharacterOverlay(RIAN_BONES.NECK, torsoPitch * 0.4, torsoYaw * 0.65, 0);

    if (nmm) {
      if (nmm.type === "question" || nmm.type === "greeting" || (nmm.type === "neutral" && this.sentenceType === "question")) {
        const qEnv = smoothstep01((u - 0.12) / 0.28) * (1 - smoothstep01((u - 0.85) / 0.15));
        const hp = (nmm.headPitch ?? 0.07) * qEnv;
        const hy = (nmm.headYaw ?? -0.03) * qEnv;
        const hr = (nmm.headRoll ?? 0.06) * qEnv;
        const sl = (nmm.shoulderLift ?? 0.05) * qEnv;
        this.queueCharacterOverlay(RIAN_BONES.HEAD, hp, hy, hr);
        this.queueCharacterOverlay(RIAN_BONES.NECK, hp * 0.5, 0, hr * 0.4);
        this.queueCharacterOverlay(RIAN_BONES.LEFT_SHOULDER, 0, 0, sl);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_SHOULDER, 0, 0, -sl);
      } else if (nmm.type === "affirmation" || nmm.type === "empathy") {
        const nodPulse = bellCurve(u, 0.28, 0.68);
        const hp = (nmm.headPitch ?? -0.12) * nodPulse;
        const hr = (nmm.headRoll ?? 0) * nodPulse;
        this.queueCharacterOverlay(RIAN_BONES.HEAD, hp, 0, hr);
        this.queueCharacterOverlay(RIAN_BONES.NECK, hp * 0.45, 0, 0);
        this.queueCharacterOverlay(RIAN_BONES.SPINE2, hp * 0.2, 0, 0);
      } else if (nmm.type === "negation") {
        const shakeEnv = bellCurve(u, 0.18, 0.72);
        const amp = Math.abs(nmm.headYaw ?? 0.15);
        const shakeAngle = Math.sin(u * Math.PI * 4.0 * Math.max(0.8, speed)) * amp * shakeEnv;
        this.queueCharacterOverlay(RIAN_BONES.HEAD, 0, shakeAngle, 0);
        this.queueCharacterOverlay(RIAN_BONES.NECK, 0, shakeAngle * 0.45, 0);
      } else if (nmm.type === "urgent" || (nmm.type === "neutral" && this.sentenceType === "urgent")) {
        const urgEnv = smoothstep01((u - 0.15) / 0.25) * (1 - smoothstep01((u - 0.85) / 0.15));
        const hp = (nmm.headPitch ?? 0.07) * urgEnv;
        const sl = (nmm.shoulderLift ?? 0.06) * urgEnv;
        this.queueCharacterOverlay(RIAN_BONES.HEAD, hp, 0, 0);
        this.queueCharacterOverlay(RIAN_BONES.LEFT_SHOULDER, 0, 0, sl);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_SHOULDER, 0, 0, -sl);
      }
      return;
    }

    if (
      lowerSign.includes("halo") ||
      lowerSign.includes("hello") ||
      lowerSign.includes("apa") ||
      lowerSign === "bagaimana" ||
      lowerSign === "siapa" ||
      lowerSign === "dimana" ||
      lowerSign === "kapan" ||
      lowerSign === "kemana" ||
      lowerSign === "berapa" ||
      lowerSign === "bingung" ||
      this.sentenceType === "question"
    ) {
      const qEnv = smoothstep01((u - 0.12) / 0.28) * (1 - smoothstep01((u - 0.85) / 0.15));
      this.queueCharacterOverlay(RIAN_BONES.HEAD, 0.08 * qEnv, -0.05 * qEnv, 0.08 * qEnv);
      this.queueCharacterOverlay(RIAN_BONES.NECK, 0.04 * qEnv, 0, 0.03 * qEnv);
    } else if (
      lowerSign.includes("bisa") ||
      lowerSign.includes("terima") ||
      lowerSign === "senang" ||
      lowerSign === "baik" ||
      lowerSign === "ramah" ||
      lowerSign.includes("selamat") ||
      lowerSign === "ya" ||
      lowerSign === "yes"
    ) {
      const nodPulse = bellCurve(u, 0.26, 0.72);
      this.queueCharacterOverlay(RIAN_BONES.HEAD, -0.13 * nodPulse, 0, 0.03 * nodPulse);
    } else if (lowerSign === "marah" || this.sentenceType === "urgent") {
      const urgEnv = smoothstep01((u - 0.12) / 0.25) * (1 - smoothstep01((u - 0.85) / 0.15));
      this.queueCharacterOverlay(RIAN_BONES.HEAD, 0.09 * urgEnv, 0, 0);
    } else if (lowerSign === "sedih") {
      const sadEnv = smoothstep01((u - 0.12) / 0.28) * (1 - smoothstep01((u - 0.85) / 0.15));
      this.queueCharacterOverlay(RIAN_BONES.HEAD, -0.10 * sadEnv, 0, 0.05 * sadEnv);
    } else if (lowerSign.includes("tidak") || lowerSign === "no") {
      const shakeEnv = bellCurve(u, 0.20, 0.72);
      const shakeAngle = Math.sin(u * Math.PI * 4.0 * Math.max(0.8, speed)) * 0.15 * shakeEnv;
      this.queueCharacterOverlay(RIAN_BONES.HEAD, 0, shakeAngle, 0);
    }
  }

  /**
   * Menerapkan lintasan gerakan spesifik kata hanya pada fase stroke (0.25 - 0.65)
   * berdasarkan parameter `movement` dari Kamus Penuh BISINDO 3D.
   */
  private applyStrokeArticulation(u: number): void {
    const strokeEnv = bellCurve(u, 0.20, 0.70);
    if (strokeEnv <= 0.001) return;

    const movement = this.activeDictEntry?.movement;
    if (!movement || movement.pattern === "STATIC_HOLD") return;

    const amp = movement.amplitude || 0.16;
    const cycles = movement.cycles || 1;
    const strokePhase = Math.max(0, Math.min(1, (u - 0.25) / 0.40));
    const eased = cubicEaseOut(strokePhase);
    const twoHanded = this.activeDictEntry?.twoHanded ?? false;

    switch (movement.pattern) {
      case "WAVE_LATERAL": {
        const wave = Math.sin(strokePhase * Math.PI * 2 * cycles) * amp * strokeEnv;
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_HAND, 0, 0, wave);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, 0, wave * 0.28, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_HAND, 0, 0, -wave);
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, 0, -wave * 0.28, 0);
        }
        break;
      }
      case "PUSH_FORWARD": {
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_ARM, -amp * 0.55 * eased, 0, 0);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, amp * 0.85 * eased, 0, 0);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_HAND, amp * 0.45 * eased, 0, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_ARM, -amp * 0.55 * eased, 0, 0);
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, amp * 0.85 * eased, 0, 0);
        }
        break;
      }
      case "PULL_INWARD": {
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, -amp * 0.75 * eased, amp * 0.35 * eased, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, -amp * 0.75 * eased, -amp * 0.35 * eased, 0);
        }
        break;
      }
      case "VERTICAL_PUMP": {
        const pump = Math.sin(strokePhase * Math.PI * cycles) * amp * strokeEnv;
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, pump, 0, 0);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_HAND, pump * 0.4, 0, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, pump, 0, 0);
        }
        break;
      }
      case "DOUBLE_TAP": {
        const tap = Math.abs(Math.sin(strokePhase * Math.PI * cycles)) * amp * strokeEnv;
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, tap, tap * 0.35, 0);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_HAND, tap * 0.5, 0, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, tap * 0.4, -tap * 0.25, 0);
        }
        break;
      }
      case "SHAKE_NEGATE": {
        const wag = Math.sin(strokePhase * Math.PI * 2 * cycles) * amp * strokeEnv;
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, 0, wag * 0.6, 0);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_HAND, 0, 0, wag);
        break;
      }
      case "CIRCLE_SWEEP": {
        const angle = strokePhase * Math.PI * 2 * cycles;
        const sx = Math.cos(angle) * amp * strokeEnv;
        const sy = Math.sin(angle) * amp * strokeEnv;
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, sy * 0.65, sx * 0.75, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, sy * 0.65, -sx * 0.75, 0);
        }
        break;
      }
      case "ALTERNATE_MARCH": {
        const alt = Math.sin(strokePhase * Math.PI * 2 * cycles) * amp * strokeEnv;
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, alt, 0, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, -alt, 0, 0);
        }
        break;
      }
      case "URGENT_SPREAD": {
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_ARM, 0, -amp * 0.75 * eased, -amp * 0.45 * eased);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, amp * 0.4 * eased, -amp * 0.45 * eased, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_ARM, 0, amp * 0.75 * eased, amp * 0.45 * eased);
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, amp * 0.4 * eased, amp * 0.45 * eased, 0);
        }
        break;
      }
      case "POINT_SCAN": {
        const scan = (eased - 0.5) * 2 * amp;
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, 0, scan, 0);
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_HAND, 0, scan * 0.35, 0);
        if (twoHanded) {
          this.queueCharacterOverlay(RIAN_BONES.LEFT_FOREARM, 0, -scan * 0.4, 0);
        }
        break;
      }
      case "CURVE_ARC_J": {
        const down = Math.sin(strokePhase * Math.PI) * amp;
        const hook = eased * amp * 0.8;
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, down, hook, 0);
        break;
      }
      case "CURVE_ARC_Z": {
        let zx = 0;
        let zy = 0;
        if (strokePhase < 0.33) {
          zx = (strokePhase / 0.33 - 0.5) * amp;
          zy = -amp * 0.35;
        } else if (strokePhase < 0.66) {
          const p = (strokePhase - 0.33) / 0.33;
          zx = (0.5 - p) * amp;
          zy = (-0.35 + p * 0.7) * amp;
        } else {
          const p = (strokePhase - 0.66) / 0.34;
          zx = (-0.5 + p) * amp;
          zy = amp * 0.35;
        }
        this.queueCharacterOverlay(RIAN_BONES.RIGHT_FOREARM, zy, zx, 0);
        break;
      }
    }
  }

  /**
   * Mengestimasi curl 21 titik jari MediaPipe Hands (struktur MocapHandLandmarks maupun array datar)
   * untuk fallback rekaman landmark mentah.
   */
  private applyHandLandmarksCurl(
    handData: MocapHandLandmarks | MocapLandmarkPoint[] | undefined,
    side: "Right" | "Left"
  ): void {
    if (!handData) return;
    const isRight = side === "Right";
    const pfx = isRight ? "RightHand" : "LeftHand";

    const wrist = Array.isArray(handData) ? handData[0] : handData.wrist;
    if (!wrist) return;

    const extractChain = (
      name: "Index" | "Middle" | "Ring" | "Pinky",
      indices: [number, number, number],
      propKey: "index" | "middle" | "ring" | "pinky"
    ): { mcp: MocapLandmarkPoint; pip: MocapLandmarkPoint; tip: MocapLandmarkPoint } | null => {
      if (Array.isArray(handData)) {
        if (handData.length < 21) return null;
        return { mcp: handData[indices[0]], pip: handData[indices[1]], tip: handData[indices[2]] };
      }
      const arr = handData[propKey];
      if (!arr || arr.length === 0) return null;
      const mcp = arr[0];
      const pip = arr[Math.min(1, arr.length - 1)];
      const tip = arr[arr.length - 1];
      return { mcp, pip, tip };
    };

    const specs: Array<{
      name: "Index" | "Middle" | "Ring" | "Pinky";
      indices: [number, number, number];
      propKey: "index" | "middle" | "ring" | "pinky";
    }> = [
      { name: "Index", indices: [5, 6, 8], propKey: "index" },
      { name: "Middle", indices: [9, 10, 12], propKey: "middle" },
      { name: "Ring", indices: [13, 14, 16], propKey: "ring" },
      { name: "Pinky", indices: [17, 18, 20], propKey: "pinky" },
    ];

    specs.forEach(({ name, indices, propKey }) => {
      const chain = extractChain(name, indices, propKey);
      if (!chain) return;

      const palmLen = Math.hypot(chain.mcp.x - wrist.x, chain.mcp.y - wrist.y) + 1e-4;
      const tipDist = Math.hypot(chain.tip.x - wrist.x, chain.tip.y - wrist.y);
      const pipDist = Math.hypot(chain.pip.x - wrist.x, chain.pip.y - wrist.y);
      const ratio = tipDist / palmLen;
      const curlAmt = Math.max(0, Math.min(1, (1.92 - ratio) / 1.05));
      const midAmt = Math.max(0, Math.min(1, (1.58 - pipDist / palmLen) / 0.72));
      const ax1 = -curlAmt * 1.48;
      const ax2 = -Math.max(curlAmt, midAmt) * 1.42;
      const ax3 = -curlAmt * 1.05;

      const setFinger = (boneKey: string, ax: number) => {
        const restQ = this.restQuaternions.get(boneKey);
        if (!restQ) return;
        const curlX = isRight ? -ax : ax;
        this.tmpEuler.set(curlX, 0, 0, "XYZ");
        this.tmpQuatA.setFromEuler(this.tmpEuler);
        this.targetQuaternions.set(boneKey, restQ.clone().multiply(this.tmpQuatA));
      };
      setFinger(`${pfx}${name}1`, ax1);
      setFinger(`${pfx}${name}2`, ax2);
      setFinger(`${pfx}${name}3`, ax3);
    });
  }

  /**
   * Memutar satu frame dari klip rekaman mocap JSON (format compact CC0 `quats`,
   * Kalidokit `charBones`/`fingerBones`, atau landmark) ke targetQuaternions
   * dengan shortest-arc SLERP + cross-fade halus + co-articulation lookahead.
   */
  private evaluateMocapClipFrame(clampedDelta: number, speed: number): void {
    const clip = this.activeMocapClip;
    if (!clip) return;

    this.mocapElapsed += clampedDelta * speed;
    this.crossFadeElapsed = Math.min(this.crossFadeDuration, this.crossFadeElapsed + clampedDelta);

    const isLooping = this.autoLoop || Boolean(clip.loop);
    const hasQuatTracks = Boolean(clip.quats && Object.keys(clip.quats).length > 0);
    const coartKey = this.signQueue[0] || this.lookaheadNextSign;

    // A. Jalur Fast Compact CC0 Quaternions (StudioGalt Retargeted Clips)
    if (hasQuatTracks && clip.quats) {
      const entries = Object.entries(clip.quats);
      const trackLen = clip.frameCount || Math.floor((entries[0]?.[1]?.length || 0) / 4);
      if (trackLen <= 0) return;

      const fps = clip.fps || 24;
      const totalDuration = clip.duration ?? Math.max(0.25, (trackLen - 1) / fps);

      let finishedOnce = false;
      if (totalDuration > 0) {
        if (isLooping && this.signQueue.length === 0) {
          this.mocapElapsed = this.mocapElapsed % totalDuration;
        } else if (this.mocapElapsed >= totalDuration) {
          this.mocapElapsed = totalDuration;
          finishedOnce = true;
        }
      }

      const normTime = totalDuration > 0 ? Math.max(0, Math.min(1, this.mocapElapsed / totalDuration)) : 0;
      const fFloat = normTime * Math.max(0, trackLen - 1);
      const i0 = Math.min(trackLen - 1, Math.floor(fFloat));
      const i1 = Math.min(trackLen - 1, i0 + 1);
      const rawAlpha = fFloat - i0;
      const alpha = smoothstep01(rawAlpha);

      // Kembalikan tulang di luar daftar track mocap (mis. Hips/kaki) ke pose istirahat stabil
      this.restQuaternions.forEach((restQ, k) => {
        if (!clip.quats![k] && this.isValidQuat(restQ)) {
          this.targetQuaternions.set(k, restQ.clone());
        }
      });

      entries.forEach(([rawName, arr]) => {
        if (!arr || arr.length < (i0 + 1) * 4) return;
        const targetKey = this.bonesMap.has(rawName)
          ? rawName
          : (() => {
              const b = resolveBoneByAlias(rawName, Array.from(this.bonesMap.values()));
              return b ? this.primaryKeyByBone.get(b) || b.name : rawName;
            })();
        if (!this.bonesMap.has(targetKey)) return;

        const o0 = i0 * 4;
        const o1 = Math.min(Math.max(0, Math.floor(arr.length / 4) - 1), i1) * 4;
        this.tmpQuatA.set(arr[o0], arr[o0 + 1], arr[o0 + 2], arr[o0 + 3]).normalize();
        this.tmpQuatB.set(arr[o1], arr[o1 + 1], arr[o1 + 2], arr[o1 + 3]).normalize();

        if (this.tmpQuatA.dot(this.tmpQuatB) < 0) {
          this.tmpQuatB.set(-this.tmpQuatB.x, -this.tmpQuatB.y, -this.tmpQuatB.z, -this.tmpQuatB.w);
        }
        const outQ = this.tmpQuatA.clone().slerp(this.tmpQuatB, alpha);
        if (this.isValidQuat(outQ)) {
          this.targetQuaternions.set(targetKey, outQ);
        }
      });

      // Transisi antrean internal & co-articulation lembut di 15% akhir klip menuju kata berikutnya
      if (coartKey && normTime >= 0.85) {
        this.currentPhase = "coarticulation";
        const coartMix = smoothstep01((normTime - 0.85) / 0.15) * 0.35;
        this.coartQuaternions.forEach((cq, key) => {
          const curTarget = this.targetQuaternions.get(key);
          if (curTarget && this.isValidQuat(cq)) {
            if (curTarget.dot(cq) < 0) {
              this.tmpQuatB.set(-cq.x, -cq.y, -cq.z, -cq.w);
              curTarget.slerp(this.tmpQuatB, coartMix);
            } else {
              curTarget.slerp(cq, coartMix);
            }
          }
        });
      } else {
        this.currentPhase = "stroke";
      }

      // Cross-fade mulus di awal masuk mocap clip sehingga tidak ada snap sama sekali
      if (this.crossFadeDuration > 0.001 && this.crossFadeElapsed < this.crossFadeDuration) {
        const cfAlpha = smoothstep01(this.crossFadeElapsed / this.crossFadeDuration);
        this.crossFadeFromQuats.forEach((fromQ, key) => {
          const destQ = this.targetQuaternions.get(key);
          if (destQ && this.isValidQuat(fromQ) && this.isValidQuat(destQ)) {
            this.tmpQuatC.copy(fromQ);
            if (this.tmpQuatC.dot(destQ) < 0) {
              this.tmpQuatC.set(-fromQ.x, -fromQ.y, -fromQ.z, -fromQ.w);
            }
            this.targetQuaternions.set(key, this.tmpQuatC.slerp(destQ, cfAlpha).clone());
          }
        });
      }

      if (finishedOnce && this.signQueue.length > 0) {
        const nextSign = this.signQueue.shift()!;
        this.setTargetSign(nextSign, { nextSign: this.signQueue[0] || this.lookaheadNextSign || null, loop: false });
      }
      return;
    }

    // B. Jalur Multi-Keyframe (LiveMocapRecorder Kalidokit / Custom Bone Frames)
    const frames = clip.frames;
    if (!frames || frames.length === 0) return;

    const totalDuration =
      clip.duration ??
      (frames[frames.length - 1].time > 0
        ? frames[frames.length - 1].time
        : frames.length / (clip.fps || 30));

    let finishedOnce = false;
    if (totalDuration > 0) {
      if (isLooping && this.signQueue.length === 0) {
        this.mocapElapsed = this.mocapElapsed % totalDuration;
      } else if (this.mocapElapsed >= totalDuration) {
        this.mocapElapsed = totalDuration;
        finishedOnce = true;
      }
    }

    let frameA = frames[0];
    let frameB = frames[frames.length - 1];
    for (let i = 0; i < frames.length - 1; i++) {
      if (this.mocapElapsed >= frames[i].time && this.mocapElapsed <= frames[i + 1].time) {
        frameA = frames[i];
        frameB = frames[i + 1];
        break;
      }
    }

    const span = Math.max(0.0001, frameB.time - frameA.time);
    const alpha =
      frameA === frameB
        ? 0
        : smoothstep01(Math.max(0, Math.min(1, (this.mocapElapsed - frameA.time) / span)));

    // 1. Rotasi tulang langsung (quaternion 4-tuple atau euler 3-tuple)
    if (frameA.bones) {
      Object.entries(frameA.bones).forEach(([rawName, valA]) => {
        const bone = this.bonesMap.get(rawName) || resolveBoneByAlias(rawName, Array.from(this.bonesMap.values()));
        if (!bone) return;
        const targetKey = this.primaryKeyByBone.get(bone) || (this.bonesMap.has(rawName) ? rawName : bone.name);
        const restQ = this.restQuaternions.get(targetKey) || bone.quaternion;

        const qA = new THREE.Quaternion();
        if (valA.length === 4) {
          qA.set(valA[0], valA[1], valA[2], valA[3]);
        } else {
          qA.copy(restQ).multiply(
            new THREE.Quaternion().setFromEuler(new THREE.Euler(valA[0], valA[1], valA[2], "XYZ"))
          );
        }

        const valB = frameB.bones?.[rawName];
        if (valB) {
          const qB = new THREE.Quaternion();
          if (valB.length === 4) {
            qB.set(valB[0], valB[1], valB[2], valB[3]);
          } else {
            qB.copy(restQ).multiply(
              new THREE.Quaternion().setFromEuler(new THREE.Euler(valB[0], valB[1], valB[2], "XYZ"))
            );
          }
          if (qA.dot(qB) < 0) qB.set(-qB.x, -qB.y, -qB.z, -qB.w);
          qA.slerp(qB, alpha);
        }

        this.targetQuaternions.set(targetKey, qA);
      });
    }

    // 2. Output solver Kalidokit Character-Space (charBones & fingerBones)
    if (frameA.charBones) {
      Object.entries(frameA.charBones).forEach(([boneKey, anglesA]) => {
        const restQ = this.restQuaternions.get(boneKey);
        if (!restQ || !this.isValidQuat(restQ)) return;
        const anglesB = frameB.charBones?.[boneKey] || anglesA;
        const ax = anglesA[0] + (anglesB[0] - anglesA[0]) * alpha;
        const ay = anglesA[1] + (anglesB[1] - anglesA[1]) * alpha;
        const az = anglesA[2] + (anglesB[2] - anglesA[2]) * alpha;
        this.tmpEuler.set(ax, ay, az, "YXZ");
        const localDelta = this.computeCharacterDeltaLocal(boneKey, this.tmpEuler);
        const outQ = restQ.clone().multiply(localDelta);
        if (this.isValidQuat(outQ)) {
          this.targetQuaternions.set(boneKey, outQ);
        }
      });
    }

    if (frameA.fingerBones) {
      Object.entries(frameA.fingerBones).forEach(([boneKey, anglesA]) => {
        const restQ = this.restQuaternions.get(boneKey);
        if (!restQ || !this.isValidQuat(restQ)) return;
        const anglesB = frameB.fingerBones?.[boneKey] || anglesA;
        const isRight = boneKey.startsWith("RightHand");
        const ax = anglesA[0] + (anglesB[0] - anglesA[0]) * alpha;
        const ay = anglesA[1] + (anglesB[1] - anglesA[1]) * alpha;
        const az = anglesA[2] + (anglesB[2] - anglesA[2]) * alpha;
        const curlX = isRight ? -ax : ax;
        this.tmpEuler.set(curlX, ay, az, "XYZ");
        this.tmpQuatA.setFromEuler(this.tmpEuler);
        this.targetQuaternions.set(boneKey, restQ.clone().multiply(this.tmpQuatA));
      });
    }

    // 3. Fallback Landmark MediaPipe Holistic (bila charBones/fingerBones belum direkam)
    if (!frameA.charBones && frameA.landmarks?.pose) {
      const p = frameA.landmarks.pose;
      const rDx = p.rightElbow.x - p.rightShoulder.x;
      const rDy = p.rightElbow.y - p.rightShoulder.y;
      const lDx = p.leftElbow.x - p.leftShoulder.x;
      const lDy = p.leftElbow.y - p.leftShoulder.y;

      const rPitch = Math.max(-1.6, Math.min(0.4, (rDy - 0.18) * 3.2));
      const rYaw = Math.max(-0.8, Math.min(0.8, rDx * 2.5));
      const lPitch = Math.max(-1.6, Math.min(0.4, (lDy - 0.18) * 3.2));
      const lYaw = Math.max(-0.8, Math.min(0.8, lDx * 2.5));

      const rArmRest = this.restQuaternions.get(RIAN_BONES.RIGHT_ARM);
      const lArmRest = this.restQuaternions.get(RIAN_BONES.LEFT_ARM);
      if (rArmRest) {
        const dQ = this.computeCharacterDeltaLocal(RIAN_BONES.RIGHT_ARM, new THREE.Euler(rPitch, rYaw, 0, "YXZ"));
        this.targetQuaternions.set(RIAN_BONES.RIGHT_ARM, rArmRest.clone().multiply(dQ));
      }
      if (lArmRest) {
        const dQ = this.computeCharacterDeltaLocal(RIAN_BONES.LEFT_ARM, new THREE.Euler(lPitch, lYaw, 0, "YXZ"));
        this.targetQuaternions.set(RIAN_BONES.LEFT_ARM, lArmRest.clone().multiply(dQ));
      }

      const rwDy = p.rightWrist.y - p.rightElbow.y;
      const lwDy = p.leftWrist.y - p.leftElbow.y;
      const rForeRest = this.restQuaternions.get(RIAN_BONES.RIGHT_FOREARM);
      const lForeRest = this.restQuaternions.get(RIAN_BONES.LEFT_FOREARM);
      if (rForeRest) {
        const dQ = this.computeCharacterDeltaLocal(RIAN_BONES.RIGHT_FOREARM, new THREE.Euler(Math.max(-1.8, Math.min(0.2, (rwDy - 0.05) * 3.5)), 0, 0, "YXZ"));
        this.targetQuaternions.set(RIAN_BONES.RIGHT_FOREARM, rForeRest.clone().multiply(dQ));
      }
      if (lForeRest) {
        const dQ = this.computeCharacterDeltaLocal(RIAN_BONES.LEFT_FOREARM, new THREE.Euler(Math.max(-1.8, Math.min(0.2, (lwDy - 0.05) * 3.5)), 0, 0, "YXZ"));
        this.targetQuaternions.set(RIAN_BONES.LEFT_FOREARM, lForeRest.clone().multiply(dQ));
      }
    }

    if (!frameA.fingerBones && frameA.landmarks) {
      this.applyHandLandmarksCurl(frameA.landmarks.rightHand, "Right");
      this.applyHandLandmarksCurl(frameA.landmarks.leftHand, "Left");
    }

    // Cross-fade mulus di awal masuk klip
    if (this.crossFadeDuration > 0.001 && this.crossFadeElapsed < this.crossFadeDuration) {
      const cfAlpha = smoothstep01(this.crossFadeElapsed / this.crossFadeDuration);
      this.crossFadeFromQuats.forEach((fromQ, key) => {
        const destQ = this.targetQuaternions.get(key);
        if (destQ && this.isValidQuat(fromQ) && this.isValidQuat(destQ)) {
          this.tmpQuatC.copy(fromQ);
          if (this.tmpQuatC.dot(destQ) < 0) {
            this.tmpQuatC.set(-fromQ.x, -fromQ.y, -fromQ.z, -fromQ.w);
          }
          this.targetQuaternions.set(key, this.tmpQuatC.slerp(destQ, cfAlpha).clone());
        }
      });
    }

    if (finishedOnce && this.signQueue.length > 0) {
      const nextSign = this.signQueue.shift()!;
      this.setTargetSign(nextSign, { nextSign: this.signQueue[0] || this.lookaheadNextSign || null, loop: false });
    }
  }

  /**
   * Mengevaluasi satu slot timeline kalimat (klip mocap CC0, kamus parametrik, atau pose legacy)
   * ke `outMap` tanpa mutasi state global sehingga dapat dicampur langsung antar kata.
   */
  private sampleTimelineSlotPose(
    slot: InternalTimelineSlot,
    localU: number,
    outMap: Map<string, THREE.Quaternion>
  ): BisindoSignEntry | null {
    outMap.clear();
    const cleanKey = slot.poseKey || "neutral";
    const normalized = cleanKey.toLowerCase().replace(/[-_ ]/g, "_");
    const isNeutral =
      normalized === "neutral" ||
      normalized === "idle" ||
      normalized === "pause" ||
      normalized === "istirahat";

    if (isNeutral) {
      const neutralQ = this.buildPoseQuaternions(SKELETAL_POSE_LIBRARY.neutral, 1.0, true);
      neutralQ.forEach((q, k) => outMap.set(k, q));
      return null;
    }

    // 1. Cek klip mocap BISINDO / ASL yang terdaftar di memori
    const upperKey = cleanKey.length <= 2 ? cleanKey.toUpperCase() : "";
    const clip =
      this.registeredMocapClips.get(`${this.signLanguage}:${normalized}`) ||
      (upperKey ? this.registeredMocapClips.get(`${this.signLanguage}:${upperKey}`) : undefined) ||
      (this.signLanguage === "bisindo" ? this.registeredMocapClips.get(normalized) : undefined) ||
      (this.signLanguage === "asl" && this.registeredMocapClips.get(normalized)?.language === "asl"
        ? this.registeredMocapClips.get(normalized)
        : undefined);

    if (clip && clip.quats && Object.keys(clip.quats).length > 0) {
      const entries = Object.entries(clip.quats);
      const trackLen = clip.frameCount || Math.floor((entries[0]?.[1]?.length || 0) / 4);
      if (trackLen > 0) {
        const fFloat = Math.max(0, Math.min(1, localU)) * Math.max(0, trackLen - 1);
        const i0 = Math.min(trackLen - 1, Math.floor(fFloat));
        const i1 = Math.min(trackLen - 1, i0 + 1);
        const alpha = smoothstep01(fFloat - i0);

        this.restQuaternions.forEach((restQ, k) => {
          if (!clip.quats![k] && this.isValidQuat(restQ)) {
            outMap.set(k, restQ.clone());
          }
        });

        entries.forEach(([rawName, arr]) => {
          if (!arr || arr.length < (i0 + 1) * 4) return;
          const targetKey = this.bonesMap.has(rawName)
            ? rawName
            : (() => {
                const b = resolveBoneByAlias(rawName, Array.from(this.bonesMap.values()));
                return b ? this.primaryKeyByBone.get(b) || b.name : rawName;
              })();
          if (!this.bonesMap.has(targetKey)) return;

          const o0 = i0 * 4;
          const o1 = Math.min(Math.max(0, Math.floor(arr.length / 4) - 1), i1) * 4;
          this.tmpQuatA.set(arr[o0], arr[o0 + 1], arr[o0 + 2], arr[o0 + 3]).normalize();
          this.tmpQuatB.set(arr[o1], arr[o1 + 1], arr[o1 + 2], arr[o1 + 3]).normalize();
          if (this.tmpQuatA.dot(this.tmpQuatB) < 0) {
            this.tmpQuatB.set(-this.tmpQuatB.x, -this.tmpQuatB.y, -this.tmpQuatB.z, -this.tmpQuatB.w);
          }
          outMap.set(targetKey, this.tmpQuatA.clone().slerp(this.tmpQuatB, alpha));
        });
        return this.signLanguage === "asl" ? lookupAslEntry(cleanKey) : lookupBisindoEntry(cleanKey);
      }
    }

    // 2. Fallback parametrik kamus ASL / BISINDO dengan fase prep -> stroke -> hold mulus
    const dictEntry =
      this.signLanguage === "asl"
        ? lookupAslEntry(cleanKey) || lookupBisindoEntry(cleanKey)
        : lookupBisindoEntry(cleanKey);

    if (dictEntry) {
      const armEase = localU < 0.22 ? 0.84 + 0.16 * smoothstep01(localU / 0.22) : 1.0;
      const fingerEase = localU < 0.22 ? 0.62 + 0.38 * smoothstep01(localU / 0.22) : 1.0;
      const qMap = this.buildDictionaryPoseQuaternions(dictEntry, armEase, fingerEase);
      qMap.forEach((q, k) => outMap.set(k, q));
      return dictEntry;
    }

    // 3. Fallback legacy
    const pose = resolveSkeletalPose(cleanKey);
    const legacyQ = this.buildPoseQuaternions(pose, 1.0, false);
    legacyQ.forEach((q, k) => outMap.set(k, q));
    return null;
  }

  /**
   * Mengevaluasi kalimat lengkap dalam satu timeline berkelanjutan di 60 FPS WebGL.
   */
  private evaluateSentenceTimeline(safeDelta: number, safeSpeed: number): number {
    if (this.sentenceTimeline.length === 0) return 0;

    this.sentenceElapsedSec += safeDelta * safeSpeed;
    this.crossFadeElapsed = Math.min(this.crossFadeDuration, this.crossFadeElapsed + safeDelta * safeSpeed);

    const t = Math.min(this.sentenceElapsedSec, this.sentenceTotalDurationSec);

    // Cari slot utama saat ini
    let curIdx = 0;
    for (let i = 0; i < this.sentenceTimeline.length; i++) {
      if (t >= this.sentenceTimeline[i].startSec) {
        curIdx = i;
      } else {
        break;
      }
    }

    const curSlot = this.sentenceTimeline[curIdx];
    const nextSlot = curIdx + 1 < this.sentenceTimeline.length ? this.sentenceTimeline[curIdx + 1] : null;

    if (curIdx !== this.sentenceLastReportedIdx) {
      this.sentenceLastReportedIdx = curIdx;
      this.onTimelineStep?.(curIdx);
    }

    const curSpan = Math.max(0.05, curSlot.endSec - curSlot.startSec);
    const uCur = Math.max(0, Math.min(1, (t - curSlot.startSec) / curSpan));

    const curEntry = this.sampleTimelineSlotPose(curSlot, uCur, this.scratchQuatMapA);
    this.activeSignKey = curSlot.poseKey;
    this.activeDictEntry = curEntry;

    // Jika memasuki jendela overlap ke slot berikutnya, blend kedua pose dengan quintic SLERP
    if (nextSlot && t >= nextSlot.startSec && curSlot.crossFadeSec > 0.005) {
      const blendT = smoothstep01(Math.max(0, Math.min(1, (t - nextSlot.startSec) / curSlot.crossFadeSec)));
      const nextSpan = Math.max(0.05, nextSlot.endSec - nextSlot.startSec);
      const uNext = Math.max(0, Math.min(1, (t - nextSlot.startSec) / nextSpan));
      this.sampleTimelineSlotPose(nextSlot, uNext, this.scratchQuatMapB);

      this.bonesMap.forEach((_b, key) => {
        const qA = this.scratchQuatMapA.get(key) || this.restQuaternions.get(key);
        const qB = this.scratchQuatMapB.get(key) || this.restQuaternions.get(key);
        if (this.isValidQuat(qA) && this.isValidQuat(qB)) {
          this.tmpQuatC.copy(qB);
          if (qA.dot(this.tmpQuatC) < 0) {
            this.tmpQuatC.set(-qB.x, -qB.y, -qB.z, -qB.w);
          }
          this.targetQuaternions.set(key, qA.clone().slerp(this.tmpQuatC, blendT));
        }
      });
      this.currentPhase = "coarticulation";
    } else {
      this.scratchQuatMapA.forEach((q, key) => {
        if (this.isValidQuat(q)) this.targetQuaternions.set(key, q);
      });
      this.currentPhase = curSlot.poseKey === "neutral" ? "idle" : "stroke";
    }

    // Cross-fade mulus di awal masuk kalimat dari pose sebelumnya
    if (this.crossFadeDuration > 0.001 && this.crossFadeElapsed < this.crossFadeDuration) {
      const cfAlpha = smoothstep01(this.crossFadeElapsed / this.crossFadeDuration);
      this.crossFadeFromQuats.forEach((fromQ, key) => {
        const destQ = this.targetQuaternions.get(key);
        if (destQ && this.isValidQuat(fromQ) && this.isValidQuat(destQ)) {
          this.tmpQuatC.copy(fromQ);
          if (this.tmpQuatC.dot(destQ) < 0) {
            this.tmpQuatC.set(-fromQ.x, -fromQ.y, -fromQ.z, -fromQ.w);
          }
          this.targetQuaternions.set(key, this.tmpQuatC.slerp(destQ, cfAlpha).clone());
        }
      });
    }

    if (this.sentenceElapsedSec >= this.sentenceTotalDurationSec && !this.sentenceFinishedTriggered) {
      this.sentenceFinishedTriggered = true;
      this.sentenceTimeline = [];
      this.activeSignKey = "neutral";
      this.activeDictEntry = null;
      this.currentPhase = "idle";
      this.onTimelineComplete?.();
    }

    return uCur;
  }

  /**
   * Memperbarui seluruh 8 ekspresi wajah 3D (kedipan alami, alis, senyum, artikulasi mulut)
   * sesuai tipe kalimat, emosi kosakata, dan sinkronisasi fase gerak isyarat.
   */
  private updateFacialExpressions(
    safeDelta: number,
    safeClock: number,
    isAnimating: boolean,
    activeU: number
  ): void {
    if (this.morphMeshes.length === 0) return;

    // 1. Auto Eye-Blink alami (~setiap 2.2 - 3.6 detik, durasi 160ms, menutup kelopak penuh)
    if (this.blinkPhase < 0 && safeClock >= this.nextBlinkClock) {
      this.blinkPhase = 0;
    }
    let blinkTarget = 0;
    if (this.blinkPhase >= 0) {
      this.blinkPhase += safeDelta / 0.16;
      if (this.blinkPhase >= 1.0) {
        this.blinkPhase = -1;
        this.nextBlinkClock = safeClock + 2.2 + ((safeClock * 1.73) % 1.4);
      } else {
        const w = Math.sin(this.blinkPhase * Math.PI);
        blinkTarget = w * w;
      }
    }

    // 2. Ekspresi emosional & gramatikal Non-Manual Markers (NMM) kontras tinggi
    const lowerSign = (this.activeSignKey || "neutral").toLowerCase().replace(/[-_ ]/g, "_");
    const isNeutral =
      lowerSign === "neutral" ||
      lowerSign === "idle" ||
      lowerSign === "pause" ||
      lowerSign === "istirahat";

    // Pose idle tenang agar transisi ke ekspresi emosi saat berisyarat terlihat jelas kontrasnya
    let smileTarget = 0.04;
    let browUpTarget = 0.0;
    let browFurrowTarget = 0.0;
    let eyeWideTarget = 0.0;
    let mouthOpenTarget = 0.0;
    let mouthRoundTarget = 0.0;
    let frownTarget = 0.0;

    if (!isNeutral) {
      const nmmType = this.activeDictEntry?.nmm?.type || "neutral";
      const intensity = isAnimating ? 1.0 : 0.7;

      const isQuestion =
        nmmType === "question" ||
        this.sentenceType === "question" ||
        lowerSign === "where" ||
        lowerSign === "which" ||
        lowerSign === "ask" ||
        lowerSign === "ask_you" ||
        lowerSign === "apa" ||
        lowerSign === "apa_kabar" ||
        lowerSign === "bagaimana" ||
        lowerSign === "siapa" ||
        lowerSign === "dimana" ||
        lowerSign === "kapan" ||
        lowerSign === "kemana" ||
        lowerSign === "berapa" ||
        lowerSign === "bingung";

      const isUrgentOrAnger =
        nmmType === "urgent" ||
        this.sentenceType === "urgent" ||
        lowerSign === "emergency" ||
        lowerSign === "alert" ||
        lowerSign === "stop" ||
        lowerSign === "darurat" ||
        lowerSign === "marah" ||
        lowerSign === "bahaya";

      const isNegation =
        nmmType === "negation" ||
        lowerSign === "no" ||
        lowerSign === "tidak" ||
        lowerSign === "bukan" ||
        lowerSign === "bad";

      const isSadOrEmpathy =
        nmmType === "empathy" ||
        lowerSign === "sedih" ||
        lowerSign === "maaf" ||
        lowerSign === "sorry" ||
        lowerSign === "help" ||
        lowerSign === "tolong" ||
        lowerSign === "assist" ||
        lowerSign === "caregiver" ||
        lowerSign === "disability";

      const isHappyGreeting =
        nmmType === "greeting" ||
        nmmType === "affirmation" ||
        lowerSign === "hello" ||
        lowerSign === "halo" ||
        lowerSign === "thank_you" ||
        lowerSign === "terima_kasih" ||
        lowerSign === "selamat_pagi" ||
        lowerSign === "selamat_siang" ||
        lowerSign === "selamat_sore" ||
        lowerSign === "selamat_malam" ||
        lowerSign === "senang" ||
        lowerSign === "ramah" ||
        lowerSign === "baik" ||
        lowerSign === "sabar" ||
        lowerSign === "beloved" ||
        lowerSign === "i_love_you" ||
        lowerSign === "smart" ||
        lowerSign === "good" ||
        lowerSign === "best" ||
        lowerSign === "yes" ||
        lowerSign === "bisa" ||
        lowerSign === "applause";

      const isLetterSpelling = /^[a-z0-9]$/i.test(lowerSign);

      if (isUrgentOrAnger) {
        browFurrowTarget = 0.92 * intensity;
        eyeWideTarget = (lowerSign === "marah" ? 0.35 : 0.72) * intensity;
        frownTarget = 0.75 * intensity;
        smileTarget = 0.0;
        mouthOpenTarget = 0.32 * intensity;
      } else if (isNegation) {
        browFurrowTarget = 0.85 * intensity;
        frownTarget = 0.78 * intensity;
        smileTarget = 0.0;
      } else if (isQuestion) {
        browUpTarget = 0.95 * intensity;
        eyeWideTarget = 0.55 * intensity;
        smileTarget = 0.16 * intensity;
        mouthRoundTarget = 0.45 * intensity;
      } else if (isSadOrEmpathy) {
        browFurrowTarget = 0.58 * intensity;
        frownTarget = (lowerSign === "sedih" || lowerSign === "maaf" || lowerSign === "sorry" ? 0.80 : 0.42) * intensity;
        smileTarget = 0.0;
      } else if (isHappyGreeting) {
        smileTarget = 0.76 * intensity;
        browUpTarget = 0.56 * intensity;
        eyeWideTarget = 0.18 * intensity;
      } else if (isLetterSpelling) {
        // Saat mengeja alfabet (EJA/SPELL): senyum tipis natural + fokus ramah
        smileTarget = 0.48 * intensity;
        browUpTarget = 0.32 * intensity;
      } else {
        smileTarget = 0.55 * intensity;
        browUpTarget = 0.32 * intensity;
      }

      if (isAnimating) {
        // Artikulasi bibir lembut & lucu (gerakan mungil, tidak terlalu menganga)
        const speechEnv = bellCurve(Math.max(0.05, Math.min(0.95, activeU)), 0.02, 0.98);
        const talkOsc = 0.5 + 0.5 * Math.sin(safeClock * 8.0);
        const roundOsc = 0.5 + 0.5 * Math.cos(safeClock * 5.4);
        const mouthScale = isLetterSpelling ? 0.28 : 0.52;
        mouthOpenTarget = Math.max(
          mouthOpenTarget,
          (0.08 + 0.36 * talkOsc) * (0.45 + 0.55 * speechEnv) * mouthScale
        );
        mouthRoundTarget = Math.max(
          mouthRoundTarget,
          0.32 * roundOsc * (0.45 + 0.55 * speechEnv) * (isLetterSpelling ? 0.45 : 0.78)
        );
      }
    }

    const targets: Record<string, number> = {
      eyeBlink: blinkTarget,
      eyeWide: eyeWideTarget,
      browUp: browUpTarget,
      browFurrow: browFurrowTarget,
      smile: smileTarget,
      mouthOpen: mouthOpenTarget,
      mouthRound: mouthRoundTarget,
      frown: frownTarget,
    };

    const smoothDamp = 1 - Math.exp(-11.0 * safeDelta);
    const blinkDamp = 1 - Math.exp(-32.0 * safeDelta);

    Object.keys(targets).forEach((k) => {
      const rate = k === "eyeBlink" ? blinkDamp : smoothDamp;
      const cur = this.morphValues[k] ?? 0;
      this.morphValues[k] = cur + (targets[k] - cur) * rate;
    });

    for (let m = 0; m < this.morphMeshes.length; m++) {
      const mesh = this.morphMeshes[m];
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      if (!dict || !infl) continue;

      for (const name in this.morphValues) {
        const idx = dict[name];
        if (idx !== undefined && idx >= 0 && idx < infl.length) {
          infl[idx] = Math.max(0, Math.min(1, this.morphValues[name]));
        }
      }
    }
  }

  /**
   * Pembaruan per-frame menggunakan Multi-Keyframe Phrase Engine (Prep -> Stroke -> Hold -> Co-articulation),
   * Quaternion Slerp teredam, Non-Manual Markers (NMM), micro-breathing, dan parallax.
   */
  public update(options: {
    deltaTime: number;
    speed: number;
    mouseParallax?: { x: number; y: number };
    enableBreathing?: boolean;
    clockTime?: number;
    isAnimating?: boolean;
  }): void {
    const {
      deltaTime,
      speed = 1.0,
      mouseParallax = { x: 0, y: 0 },
      enableBreathing = true,
      clockTime = 0,
      isAnimating = true,
    } = options;

    const safeDelta = Number.isFinite(deltaTime) ? Math.max(0, Math.min(deltaTime, 0.1)) : 0.016;
    const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1.0;
    const safeClock = Number.isFinite(clockTime) ? clockTime : 0;
    const safeDuration = Math.max(0.1, Number.isFinite(this.phraseDuration) ? this.phraseDuration : 1.25);

    // 1. Evaluasi Target Pose: Timeline Per-Kalimat Kontinu -> Mocap Clip -> Multi-Phase Kata
    let activeMotionU = this.phraseProgress;
    const timelineActive = this.sentenceTimeline.length > 0;
    if (timelineActive) {
      if (isAnimating) {
        activeMotionU = this.evaluateSentenceTimeline(safeDelta, safeSpeed);
      }
    } else if (this.activeMocapClip) {
      if (isAnimating) {
        this.evaluateMocapClipFrame(safeDelta, safeSpeed);
        activeMotionU = 0.5;
      }
    } else if (this.currentPhase !== "idle") {
      if (isAnimating) {
        this.phraseProgress += (safeDelta * safeSpeed) / safeDuration;
        if (!Number.isFinite(this.phraseProgress)) {
          this.phraseProgress = 0;
        }
        if (this.phraseProgress >= 1.0) {
          if (this.signQueue.length > 0) {
            const nextSign = this.signQueue.shift()!;
            this.setTargetSign(nextSign, {
              nextSign: this.signQueue[0] || this.lookaheadNextSign || null,
              loop: false,
            });
          } else if (this.autoLoop) {
            // Mode preview kata tunggal: ulangi siklus mulus lewat prep
            this.phraseProgress = 0;
            this.captureCurrentPoseSnapshot(this.fromQuaternions);
          } else {
            // Mode kalimat beruntun: tahan pose co-articulation dengan sabar hingga React/hook mengganti kata
            this.phraseProgress = 1.0;
          }
        }
      } else {
        // Jika jeda/statis pada isyarat aktif, tampilkan puncak stroke agar bentuk tangan terbaca
        this.phraseProgress = 0.7;
      }

      const u = Math.max(0, Math.min(1, Number.isFinite(this.phraseProgress) ? this.phraseProgress : 0));
      if (u < 0.25) {
        this.currentPhase = "prep";
        const t = smoothstep01(u / 0.25);
        this.bonesMap.forEach((_b, key) => {
          const a = this.fromQuaternions.get(key) || this.restQuaternions.get(key);
          const b = this.prepQuaternions.get(key) || this.restQuaternions.get(key);
          if (this.isValidQuat(a) && this.isValidQuat(b)) {
            const q = this.tmpQuatC.copy(a).slerp(b, t).clone();
            if (this.isValidQuat(q)) this.targetQuaternions.set(key, q);
          }
        });
      } else if (u < 0.65) {
        this.currentPhase = "stroke";
        const t = cubicEaseOut((u - 0.25) / 0.40);
        this.bonesMap.forEach((_b, key) => {
          const a = this.prepQuaternions.get(key) || this.restQuaternions.get(key);
          const b = this.strokeQuaternions.get(key) || this.restQuaternions.get(key);
          if (this.isValidQuat(a) && this.isValidQuat(b)) {
            const q = this.tmpQuatC.copy(a).slerp(b, t).clone();
            if (this.isValidQuat(q)) this.targetQuaternions.set(key, q);
          }
        });
      } else if (u < 0.85) {
        this.currentPhase = "hold";
        // Intentional hold di puncak stroke agar bentuk jari terbaca jelas
        this.bonesMap.forEach((_b, key) => {
          const b = this.strokeQuaternions.get(key) || this.restQuaternions.get(key);
          if (this.isValidQuat(b)) {
            this.targetQuaternions.set(key, b.clone());
          }
        });
      } else {
        this.currentPhase = "coarticulation";
        const t = smoothstep01((u - 0.85) / 0.15);
        this.bonesMap.forEach((_b, key) => {
          const a = this.strokeQuaternions.get(key) || this.restQuaternions.get(key);
          const b = this.coartQuaternions.get(key) || this.restQuaternions.get(key);
          if (this.isValidQuat(a) && this.isValidQuat(b)) {
            const q = this.tmpQuatC.copy(a).slerp(b, t).clone();
            if (this.isValidQuat(q)) this.targetQuaternions.set(key, q);
          }
        });
      }
    }

    // 2. Damping slerp halus untuk seluruh sendi (iterasi via primaryKeyByBone agar bebas shadowing alias)
    const dampingBody = 1 - Math.exp(-11.0 * safeSpeed * safeDelta);
    const dampingHand = 1 - Math.exp(-8.5 * safeSpeed * safeDelta);

    this.primaryKeyByBone.forEach((key, bone) => {
      const currentQ = this.currentQuaternions.get(key);
      const targetQ = this.targetQuaternions.get(key);
      if (!this.isValidQuat(currentQ) || !this.isValidQuat(targetQ)) return;

      if (key === RIAN_BONES.RIGHT_HAND) {
        if (this.isValidQuat(this.rightHandLagQ)) {
          this.rightHandLagQ.slerp(targetQ, dampingHand);
          currentQ.slerp(this.rightHandLagQ, dampingBody);
        } else {
          currentQ.slerp(targetQ, dampingBody);
        }
      } else if (key === RIAN_BONES.LEFT_HAND) {
        if (this.isValidQuat(this.leftHandLagQ)) {
          this.leftHandLagQ.slerp(targetQ, dampingHand);
          currentQ.slerp(this.leftHandLagQ, dampingBody);
        } else {
          currentQ.slerp(targetQ, dampingBody);
        }
      } else {
        currentQ.slerp(targetQ, dampingBody);
      }

      if (this.isValidQuat(currentQ)) {
        bone.quaternion.copy(currentQ);
      }
    });

    // 3. Responsivitas Mouse / Touch Parallax Halus (Character-Space, terkalibrasi Tripo3D)
    const px = Number.isFinite(mouseParallax.x) ? mouseParallax.x : 0;
    const py = Number.isFinite(mouseParallax.y) ? mouseParallax.y : 0;
    const lerpFactor = Math.min(1.0, 0.05 * 60 * safeDelta);
    this.currentParallax.x += (px - this.currentParallax.x) * lerpFactor;
    this.currentParallax.y += (py - this.currentParallax.y) * lerpFactor;

    this.applyCharacterOverlay(
      RIAN_BONES.HEAD,
      -this.currentParallax.y * 0.16,
      this.currentParallax.x * 0.24,
      0
    );
    this.applyCharacterOverlay(
      RIAN_BONES.NECK,
      -this.currentParallax.y * 0.07,
      this.currentParallax.x * 0.11,
      0
    );
    this.applyCharacterOverlay(RIAN_BONES.SPINE2, 0, this.currentParallax.x * 0.04, 0);

    // 4. Micro-Breathing Organik (relatif terhadap restPose, tidak menggeser Hips dari lantai)
    if (enableBreathing) {
      const breathWave = Math.sin(safeClock * 1.8);
      this.applyCharacterOverlay(RIAN_BONES.SPINE1, breathWave * 0.016, 0, 0);
      this.applyCharacterOverlay(RIAN_BONES.SPINE2, breathWave * 0.010, 0, 0);

      const shoulderLift = Math.max(0, breathWave) * 0.008;
      this.applyCharacterOverlay(RIAN_BONES.RIGHT_SHOULDER, 0, 0, -shoulderLift);
      this.applyCharacterOverlay(RIAN_BONES.LEFT_SHOULDER, 0, 0, shoulderLift);
    }

    // 5. Non-Manual Markers (NMM) & Artikulasi Stroke teredam halus (bebas pop/snap saat pindah kata)
    this.frameOverlayAccum.clear();
    if (isAnimating && this.currentPhase !== "idle") {
      this.applyNonManualMarkers(timelineActive ? activeMotionU : this.phraseProgress, safeSpeed);
      if (!this.activeMocapClip) {
        if (!timelineActive) {
          this.applyStrokeArticulation(this.phraseProgress);
        } else if (this.activeDictEntry?.movement?.pattern !== "STATIC_HOLD") {
          this.applyStrokeArticulation(activeMotionU);
        }
      }
    }
    this.flushDampedOverlays(safeDelta, safeSpeed);

    // 6. Update Ekspresi Wajah 3D (kedipan alami, alis gramatikal, senyum, artikulasi bibir)
    this.updateFacialExpressions(
      safeDelta,
      safeClock,
      isAnimating,
      timelineActive ? activeMotionU : this.phraseProgress
    );
  }

  public getActiveSign(): string {
    return this.activeSignKey;
  }

  public getMorphValues(): Readonly<Record<string, number>> {
    return this.morphValues;
  }
}
