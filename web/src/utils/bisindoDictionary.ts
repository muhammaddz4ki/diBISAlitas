/**
 * KAMUS PENUH BISINDO 3D PARAMETRIK (5 PARAMETER LINGUISTIK ISYARAT)
 *
 * Mencakup:
 * - 26 Abjad BISINDO (A-Z: konfigurasi dua-tangan khas BISINDO & satu-tangan)
 * - 11 Angka (0-10)
 * - 100+ Kosakata Inti Sehari-hari & Domain diBISAlitas
 * - Indonesian-to-BISINDO NLP Tokenizer, Stemmer, Synonym Resolver & Auto-Fingerspelling OOV
 *
 * Seluruh rotasi tulang tubuh atas dan lengan ditulis langsung dalam Character Space
 * terkalibrasi untuk rig Tripo3D Mixamo rian_rigged.glb (+X kiri karakter/kanan layar,
 * +Y atas, +Z depan menuju kamera), dengan siku tertekuk 80-115 derajat di signing space.
 *
 * ATURAN BAKU: Bebas emoji Unicode di seluruh kode, komentar, dan string.
 */

export type HandshapeId =
  | "OPEN_PALM"
  | "FIST"
  | "INDEX_POINT"
  | "VICTORY_V"
  | "THUMB_UP"
  | "OK_PINCH"
  | "FLAT_O"
  | "L_SHAPE"
  | "C_CURVE"
  | "Y_HANG"
  | "THREE_FINGERS"
  | "FOUR_FINGERS"
  | "BENT_B"
  | "CLAW"
  | "PINKY_I"
  | "HORNS"
  | "R_CROSS"
  | "W_SHAPE"
  | "RELAXED";

export type LocationId =
  | "CHEST_CENTER"
  | "CHEST_HIGH"
  | "CHEST_WIDE"
  | "CHIN_MOUTH"
  | "TEMPLE_HEAD"
  | "SHOULDER_RIGHT"
  | "SHOULDER_FRONT"
  | "TWO_HAND_SYMMETRIC"
  | "TWO_HAND_PAIRED"
  | "TWO_HAND_OPPOSED"
  | "NEUTRAL_REST";

export type OrientationId =
  | "PALM_OUT"
  | "PALM_IN"
  | "PALM_UP"
  | "PALM_DOWN"
  | "PALM_SIDE";

export type MovementPatternId =
  | "STATIC_HOLD"
  | "WAVE_LATERAL"
  | "PUSH_FORWARD"
  | "PULL_INWARD"
  | "VERTICAL_PUMP"
  | "DOUBLE_TAP"
  | "SHAKE_NEGATE"
  | "CIRCLE_SWEEP"
  | "ALTERNATE_MARCH"
  | "URGENT_SPREAD"
  | "POINT_SCAN"
  | "CURVE_ARC_J"
  | "CURVE_ARC_Z";

export type NmmTypeId =
  | "neutral"
  | "affirmation"
  | "negation"
  | "question"
  | "greeting"
  | "urgent"
  | "empathy";

export interface FingerConfig {
  thumb: [number, number, number];
  indexCurl: number;
  middleCurl: number;
  ringCurl: number;
  pinkyCurl: number;
  spread?: number;
}

export interface ArmCharPose {
  shoulder?: [number, number, number];
  arm: [number, number, number];
  foreArm: [number, number, number];
  hand: [number, number, number];
}

export interface BisindoMovementSpec {
  pattern: MovementPatternId;
  amplitude: number;
  cycles?: number;
}

export interface BisindoNmmSpec {
  type: NmmTypeId;
  headPitch?: number;
  headYaw?: number;
  headRoll?: number;
  shoulderLift?: number;
  torsoPitch?: number;
  torsoYaw?: number;
}

export interface BisindoSignEntry {
  key: string;
  label: string;
  category: "alphabet" | "number" | "greeting" | "pronoun" | "verb" | "adjective_question" | "domain";
  twoHanded: boolean;
  rightHandshape: HandshapeId;
  leftHandshape: HandshapeId;
  location: LocationId;
  orientation: OrientationId;
  rightArmPose: ArmCharPose;
  leftArmPose: ArmCharPose;
  movement: BisindoMovementSpec;
  nmm: BisindoNmmSpec;
  durationSec: number;
  description: string;
}

export interface BisindoQueueToken {
  key: string;
  displayWord: string;
  label: string;
  isFingerspelling: boolean;
  sourceWord: string;
  letterIndex?: number;
  totalLetters?: number;
  durationMs: number;
  captionText: string;
}

// ---------------------------------------------------------------------------
// 1. PRESET BENTUK JARI (HANDSHAPE) ANATOMIS (19 KONFIGURASI KONTRAS)
// Konvensi sudut: nilai negatif = fleksi/tekuk penuh ke telapak (dikalibrasi di engine)
// ---------------------------------------------------------------------------

const FIST_C = -1.72;
const HALF_C = -0.88;
const SOFT_C = -0.35;
const OPEN_C = 0.06;

export const HANDSHAPE_PRESETS: Record<HandshapeId, FingerConfig> = {
  OPEN_PALM: {
    thumb: [0.22, -0.38, 0.12],
    indexCurl: OPEN_C,
    middleCurl: OPEN_C,
    ringCurl: OPEN_C,
    pinkyCurl: OPEN_C,
    spread: 0.48,
  },
  FIST: {
    thumb: [0.35, -0.75, -0.55],
    indexCurl: FIST_C,
    middleCurl: FIST_C,
    ringCurl: FIST_C,
    pinkyCurl: FIST_C,
    spread: 0,
  },
  INDEX_POINT: {
    thumb: [0.32, -0.68, -0.45],
    indexCurl: OPEN_C,
    middleCurl: FIST_C,
    ringCurl: FIST_C,
    pinkyCurl: FIST_C,
    spread: 0.05,
  },
  VICTORY_V: {
    thumb: [0.32, -0.68, -0.45],
    indexCurl: OPEN_C,
    middleCurl: OPEN_C,
    ringCurl: FIST_C,
    pinkyCurl: FIST_C,
    spread: 0.55,
  },
  THUMB_UP: {
    thumb: [0.68, -0.88, 0.38],
    indexCurl: FIST_C,
    middleCurl: FIST_C,
    ringCurl: FIST_C,
    pinkyCurl: FIST_C,
    spread: 0,
  },
  OK_PINCH: {
    thumb: [0.42, -0.52, -0.42],
    indexCurl: -1.18,
    middleCurl: OPEN_C,
    ringCurl: OPEN_C,
    pinkyCurl: OPEN_C,
    spread: 0.35,
  },
  FLAT_O: {
    thumb: [0.38, -0.48, -0.38],
    indexCurl: -0.95,
    middleCurl: -0.95,
    ringCurl: -0.95,
    pinkyCurl: -0.95,
    spread: 0.05,
  },
  L_SHAPE: {
    thumb: [0.62, -0.82, 0.32],
    indexCurl: OPEN_C,
    middleCurl: FIST_C,
    ringCurl: FIST_C,
    pinkyCurl: FIST_C,
    spread: 0.15,
  },
  C_CURVE: {
    thumb: [0.32, -0.45, -0.18],
    indexCurl: -0.68,
    middleCurl: -0.68,
    ringCurl: -0.68,
    pinkyCurl: -0.68,
    spread: 0.12,
  },
  Y_HANG: {
    thumb: [0.62, -0.82, 0.32],
    indexCurl: FIST_C,
    middleCurl: FIST_C,
    ringCurl: FIST_C,
    pinkyCurl: OPEN_C,
    spread: 0.35,
  },
  THREE_FINGERS: {
    thumb: [0.30, -0.65, -0.40],
    indexCurl: OPEN_C,
    middleCurl: OPEN_C,
    ringCurl: OPEN_C,
    pinkyCurl: FIST_C,
    spread: 0.38,
  },
  FOUR_FINGERS: {
    thumb: [0.35, -0.70, -0.48],
    indexCurl: OPEN_C,
    middleCurl: OPEN_C,
    ringCurl: OPEN_C,
    pinkyCurl: OPEN_C,
    spread: 0.30,
  },
  BENT_B: {
    thumb: [0.32, -0.68, -0.42],
    indexCurl: -0.78,
    middleCurl: -0.78,
    ringCurl: -0.78,
    pinkyCurl: -0.78,
    spread: 0.08,
  },
  CLAW: {
    thumb: [0.38, -0.45, 0.10],
    indexCurl: HALF_C,
    middleCurl: HALF_C,
    ringCurl: HALF_C,
    pinkyCurl: HALF_C,
    spread: 0.45,
  },
  PINKY_I: {
    thumb: [0.35, -0.72, -0.48],
    indexCurl: FIST_C,
    middleCurl: FIST_C,
    ringCurl: FIST_C,
    pinkyCurl: OPEN_C,
    spread: 0.12,
  },
  HORNS: {
    thumb: [0.32, -0.65, -0.42],
    indexCurl: OPEN_C,
    middleCurl: FIST_C,
    ringCurl: FIST_C,
    pinkyCurl: OPEN_C,
    spread: 0.40,
  },
  R_CROSS: {
    thumb: [0.32, -0.68, -0.45],
    indexCurl: -0.15,
    middleCurl: -0.32,
    ringCurl: FIST_C,
    pinkyCurl: FIST_C,
    spread: -0.15,
  },
  W_SHAPE: {
    thumb: [0.32, -0.65, -0.45],
    indexCurl: OPEN_C,
    middleCurl: OPEN_C,
    ringCurl: OPEN_C,
    pinkyCurl: FIST_C,
    spread: 0.48,
  },
  RELAXED: {
    thumb: [-0.15, -0.15, 0],
    indexCurl: SOFT_C,
    middleCurl: SOFT_C - 0.05,
    ringCurl: SOFT_C - 0.08,
    pinkyCurl: SOFT_C - 0.12,
    spread: 0.05,
  },
};

// ---------------------------------------------------------------------------
// 2. TEMPLATE LOKASI & ORIENTASI CHARACTER-SPACE (BEBAS CLIPPING BLAZER)
// Terverifikasi: Z_hand > 0.18, Y_hand > 0.98 untuk semua posisi signing aktif
// ---------------------------------------------------------------------------

const REST_RIGHT_ARM: ArmCharPose = {
  arm: [-0.10, 0.06, 0.58],
  foreArm: [-0.36, 0.14, 0.14],
  hand: [0.0, 0.10, 0.0],
};

const REST_LEFT_ARM: ArmCharPose = {
  arm: [-0.10, -0.06, -0.58],
  foreArm: [-0.36, -0.14, -0.14],
  hand: [0.0, -0.10, 0.0],
};

function getOrientationHandDelta(orientation: OrientationId, side: "Right" | "Left"): [number, number, number] {
  const s = side === "Right" ? 1 : -1;
  switch (orientation) {
    case "PALM_OUT":
      return [-0.18, 0.35 * s, -0.25 * s];
    case "PALM_IN":
      return [-0.12, -0.45 * s, 0.25 * s];
    case "PALM_UP":
      return [0.22, 0.55 * s, -0.55 * s];
    case "PALM_DOWN":
      return [-0.35, -0.15 * s, 0.48 * s];
    case "PALM_SIDE":
      return [0.05, 0.15 * s, 0.05 * s];
  }
}

function getLocationArmPose(
  location: LocationId,
  orientation: OrientationId,
  side: "Right" | "Left"
): ArmCharPose {
  const handOrient = getOrientationHandDelta(orientation, side);
  const s = side === "Right" ? 1 : -1;

  if (location === "NEUTRAL_REST") {
    return side === "Right" ? REST_RIGHT_ARM : REST_LEFT_ARM;
  }

  switch (location) {
    case "CHEST_CENTER":
      return side === "Right"
        ? {
            arm: [-0.66, 0.28, 0.52],
            foreArm: [-1.28, 0.48, 0.18],
            hand: handOrient,
          }
        : REST_LEFT_ARM;

    case "CHEST_HIGH":
      return side === "Right"
        ? {
            arm: [-0.82, 0.24, 0.48],
            foreArm: [-1.42, 0.42, 0.16],
            hand: handOrient,
          }
        : REST_LEFT_ARM;

    case "CHEST_WIDE":
      return side === "Right"
        ? {
            arm: [-0.72, -0.05, 0.36],
            foreArm: [-1.25, 0.15, 0.18],
            hand: handOrient,
          }
        : REST_LEFT_ARM;

    case "CHIN_MOUTH":
      return side === "Right"
        ? {
            arm: [-0.94, 0.26, 0.45],
            foreArm: [-1.58, 0.42, 0.12],
            hand: handOrient,
          }
        : REST_LEFT_ARM;

    case "TEMPLE_HEAD":
      return side === "Right"
        ? {
            arm: [-1.04, 0.06, 0.24],
            foreArm: [-1.52, 0.24, 0.18],
            hand: handOrient,
          }
        : REST_LEFT_ARM;

    case "SHOULDER_RIGHT":
      return side === "Right"
        ? {
            arm: [-0.86, -0.12, 0.25],
            foreArm: [-1.48, 0.15, 0.22],
            hand: handOrient,
          }
        : REST_LEFT_ARM;

    case "SHOULDER_FRONT":
      return side === "Right"
        ? {
            arm: [-0.78, 0.08, 0.42],
            foreArm: [-1.38, 0.22, 0.18],
            hand: handOrient,
          }
        : REST_LEFT_ARM;

    case "TWO_HAND_SYMMETRIC":
      return {
        arm: [-0.74, 0.22 * s, 0.50 * s],
        foreArm: [-1.32, 0.36 * s, 0.18 * s],
        hand: handOrient,
      };

    case "TWO_HAND_PAIRED":
      return side === "Right"
        ? {
            arm: [-0.76, 0.34, 0.54],
            foreArm: [-1.36, 0.56, 0.16],
            hand: handOrient,
          }
        : {
            arm: [-0.70, -0.30, -0.52],
            foreArm: [-1.28, -0.48, -0.16],
            hand: getOrientationHandDelta("PALM_UP", "Left"),
          };

    case "TWO_HAND_OPPOSED":
      return {
        arm: [-0.78, 0.10 * s, 0.42 * s],
        foreArm: [-1.34, 0.26 * s, 0.20 * s],
        hand: handOrient,
      };
  }
}

function makeEntry(
  partial: Omit<BisindoSignEntry, "rightArmPose" | "leftArmPose"> & {
    rightArmOverride?: Partial<ArmCharPose>;
    leftArmOverride?: Partial<ArmCharPose>;
  }
): BisindoSignEntry {
  const baseRight = getLocationArmPose(partial.location, partial.orientation, "Right");
  const baseLeft = partial.twoHanded
    ? getLocationArmPose(partial.location, partial.orientation, "Left")
    : REST_LEFT_ARM;

  return {
    ...partial,
    rightArmPose: {
      arm: partial.rightArmOverride?.arm || baseRight.arm,
      foreArm: partial.rightArmOverride?.foreArm || baseRight.foreArm,
      hand: partial.rightArmOverride?.hand || baseRight.hand,
      shoulder: partial.rightArmOverride?.shoulder,
    },
    leftArmPose: {
      arm: partial.leftArmOverride?.arm || baseLeft.arm,
      foreArm: partial.leftArmOverride?.foreArm || baseLeft.foreArm,
      hand: partial.leftArmOverride?.hand || baseLeft.hand,
      shoulder: partial.leftArmOverride?.shoulder,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. KAMUS LENGKAP: ABJAD BISINDO A-Z (26), ANGKA 0-10 (11), DAN 100+ KOSAKATA
// ---------------------------------------------------------------------------

const ALPHABET_ENTRIES: BisindoSignEntry[] = [
  makeEntry({
    key: "A",
    label: "A",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "THUMB_UP",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_SIDE",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO A: dua tangan bertemu di depan dada membentuk puncak A",
  }),
  makeEntry({
    key: "B",
    label: "B",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "OK_PINCH",
    leftHandshape: "OK_PINCH",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_IN",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO B: dua bulatan jari saling bersentuhan vertikal",
  }),
  makeEntry({
    key: "C",
    label: "C",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "C_CURVE",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_SIDE",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO C: jari melengkung membentuk huruf C di depan bahu kanan",
  }),
  makeEntry({
    key: "D",
    label: "D",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "C_CURVE",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_SIDE",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO D: telunjuk kiri tegak disentuh lengkung C tangan kanan",
  }),
  makeEntry({
    key: "E",
    label: "E",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_IN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.06, cycles: 1 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO E: telunjuk kanan menyentuh ujung jari tengah kiri",
  }),
  makeEntry({
    key: "F",
    label: "F",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "VICTORY_V",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO F: telunjuk dan jari tengah kanan menyilang telunjuk kiri",
  }),
  makeEntry({
    key: "G",
    label: "G",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "FIST",
    leftHandshape: "FIST",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    rightArmOverride: { arm: [-0.82, 0.30, 0.50], foreArm: [-1.38, 0.48, 0.14] },
    leftArmOverride: { arm: [-0.66, -0.26, -0.50], foreArm: [-1.24, -0.46, -0.14] },
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO G: kedua kepalan bertumpuk vertikal di depan dada",
  }),
  makeEntry({
    key: "H",
    label: "H",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.10 },
    nmm: { type: "neutral" },
    durationSec: 0.44,
    description: "Abjad BISINDO H: telapak kanan menyapu di atas telapak kiri",
  }),
  makeEntry({
    key: "I",
    label: "I",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "PINKY_I",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO I: jari kelingking kanan tegak menghadap depan",
  }),
  makeEntry({
    key: "J",
    label: "J",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "PINKY_I",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "CURVE_ARC_J", amplitude: 0.22 },
    nmm: { type: "neutral" },
    durationSec: 0.48,
    description: "Abjad BISINDO J: kelingking kanan menggambar lengkungan huruf J",
  }),
  makeEntry({
    key: "K",
    label: "K",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_SIDE",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO K: jari kanan ditekuk menyentuh telunjuk kiri tegak",
  }),
  makeEntry({
    key: "L",
    label: "L",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "L_SHAPE",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO L: ibu jari dan telunjuk kanan membentuk sudut siku L",
  }),
  makeEntry({
    key: "M",
    label: "M",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "THREE_FINGERS",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.07, cycles: 1 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO M: tiga jari kanan diletakkan di atas telapak kiri",
  }),
  makeEntry({
    key: "N",
    label: "N",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "VICTORY_V",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.07, cycles: 1 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO N: dua jari kanan diletakkan di atas telapak kiri",
  }),
  makeEntry({
    key: "O",
    label: "O",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "FLAT_O",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_SIDE",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO O: seluruh ujung jari bertemu ibu jari membentuk huruf O",
  }),
  makeEntry({
    key: "P",
    label: "P",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "OK_PINCH",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_SIDE",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO P: lengkung jari kanan menempel di ujung atas telunjuk kiri",
  }),
  makeEntry({
    key: "Q",
    label: "Q",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "FLAT_O",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_IN",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO Q: telunjuk kanan mengait sisi bawah bulatan O kiri",
  }),
  makeEntry({
    key: "R",
    label: "R",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "R_CROSS",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO R: jari telunjuk dan jari tengah kanan menyilang",
  }),
  makeEntry({
    key: "S",
    label: "S",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "FIST",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO S: kepalan penuh menghadap depan di depan bahu kanan",
  }),
  makeEntry({
    key: "T",
    label: "T",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO T: telunjuk kanan melintang di atas ujung telunjuk kiri",
  }),
  makeEntry({
    key: "U",
    label: "U",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "VICTORY_V",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO U: telunjuk dan jari tengah tegak rapat menghadap depan",
  }),
  makeEntry({
    key: "V",
    label: "V",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "VICTORY_V",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO V: telunjuk dan jari tengah terbuka lebar membentuk V",
  }),
  makeEntry({
    key: "W",
    label: "W",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "W_SHAPE",
    leftHandshape: "W_SHAPE",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO W: kedua tangan saling mengait membentuk huruf W",
  }),
  makeEntry({
    key: "X",
    label: "X",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_OUT",
    rightArmOverride: { arm: [-0.74, 0.34, 0.54], foreArm: [-1.34, 0.58, 0.28] },
    leftArmOverride: { arm: [-0.74, -0.34, -0.54], foreArm: [-1.34, -0.58, -0.28] },
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO X: kedua jari telunjuk saling bersilang di depan dada",
  }),
  makeEntry({
    key: "Y",
    label: "Y",
    category: "alphabet",
    twoHanded: true,
    rightHandshape: "Y_HANG",
    leftHandshape: "L_SHAPE",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.42,
    description: "Abjad BISINDO Y: bentuk garpu Y dengan pangkal telunjuk kiri terbuka",
  }),
  makeEntry({
    key: "Z",
    label: "Z",
    category: "alphabet",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "CURVE_ARC_Z", amplitude: 0.22 },
    nmm: { type: "neutral" },
    durationSec: 0.48,
    description: "Abjad BISINDO Z: telunjuk kanan menggambar lintasan zigzag Z di udara",
  }),
];

const NUMBER_ENTRIES: BisindoSignEntry[] = [
  makeEntry({
    key: "0",
    label: "0 (NOL)",
    category: "number",
    twoHanded: false,
    rightHandshape: "FLAT_O",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 0 BISINDO: seluruh jari melingkar O di depan bahu kanan",
  }),
  makeEntry({
    key: "1",
    label: "1 (SATU)",
    category: "number",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.08 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 0.72,
    description: "Angka 1 BISINDO: satu telunjuk tegak menghadap kamera",
  }),
  makeEntry({
    key: "2",
    label: "2 (DUA)",
    category: "number",
    twoHanded: false,
    rightHandshape: "VICTORY_V",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 2 BISINDO: telunjuk dan jari tengah terbuka membentuk V",
  }),
  makeEntry({
    key: "3",
    label: "3 (TIGA)",
    category: "number",
    twoHanded: false,
    rightHandshape: "THREE_FINGERS",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 3 BISINDO: tiga jari tegak terbuka menghadap kamera",
  }),
  makeEntry({
    key: "4",
    label: "4 (EMPAT)",
    category: "number",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 4 BISINDO: empat jari tegak dengan ibu jari terlipat",
  }),
  makeEntry({
    key: "5",
    label: "5 (LIMA)",
    category: "number",
    twoHanded: false,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 5 BISINDO: lima jari terbuka penuh menghadap kamera",
  }),
  makeEntry({
    key: "6",
    label: "6 (ENAM)",
    category: "number",
    twoHanded: false,
    rightHandshape: "THUMB_UP",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_SIDE",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.08 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 6 BISINDO: ibu jari berdiri khas hitungan 6 di depan bahu kanan",
  }),
  makeEntry({
    key: "7",
    label: "7 (TUJUH)",
    category: "number",
    twoHanded: false,
    rightHandshape: "L_SHAPE",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 7 BISINDO: ibu jari dan telunjuk terbuka membentuk sudut 7",
  }),
  makeEntry({
    key: "8",
    label: "8 (DELAPAN)",
    category: "number",
    twoHanded: false,
    rightHandshape: "THREE_FINGERS",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_SIDE",
    rightArmOverride: { arm: [-0.88, -0.06, 0.28], foreArm: [-1.48, 0.18, 0.22], hand: [0.05, 0.25, -0.15] },
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 8 BISINDO: ibu jari, telunjuk, dan jari tengah terbuka menyamping",
  }),
  makeEntry({
    key: "9",
    label: "9 (SEMBILAN)",
    category: "number",
    twoHanded: false,
    rightHandshape: "OK_PINCH",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.04 },
    nmm: { type: "neutral" },
    durationSec: 0.72,
    description: "Angka 9 BISINDO: telunjuk dan ibu jari bertemu, tiga jari lain tegak",
  }),
  makeEntry({
    key: "10",
    label: "10 (SEPULUH)",
    category: "number",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_OUT",
    movement: { pattern: "WAVE_LATERAL", amplitude: 0.14, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.06 },
    durationSec: 0.85,
    description: "Angka 10 BISINDO: dua telapak lima jari terbuka penuh di depan dada",
  }),
];

const VOCABULARY_ENTRIES: BisindoSignEntry[] = [
  // --- A. SAPAAN & SOPAN SANTUN (14) ---
  makeEntry({
    key: "halo",
    label: "HALO",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_OUT",
    movement: { pattern: "WAVE_LATERAL", amplitude: 0.26, cycles: 2 },
    nmm: { type: "greeting", headPitch: 0.04, headRoll: 0.06, shoulderLift: 0.04 },
    durationSec: 1.15,
    description: "Tangan kanan terangkat di samping pelipis melambai ramah ke depan",
  }),
  makeEntry({
    key: "salam",
    label: "SALAM HORMAT",
    category: "greeting",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.10, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.10 },
    durationSec: 1.15,
    description: "Kedua telapak tangan terbuka terangkat hormat di depan dada",
  }),
  makeEntry({
    key: "selamat",
    label: "SELAMAT",
    category: "greeting",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_OUT",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.16, cycles: 1 },
    nmm: { type: "greeting", headPitch: -0.08, shoulderLift: 0.04 },
    durationSec: 1.10,
    description: "Kedua tangan terangkat cerah ke atas di depan bahu dengan ekspresi ramah",
  }),
  makeEntry({
    key: "pagi",
    label: "PAGI",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_UP",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.18, cycles: 1 },
    nmm: { type: "greeting", headPitch: 0.05 },
    durationSec: 1.05,
    description: "Telapak kanan naik dari dada atas melambangkan matahari terbit",
  }),
  makeEntry({
    key: "siang",
    label: "SIANG",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "FLAT_O",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_OUT",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.14, cycles: 1 },
    nmm: { type: "greeting", headPitch: 0.04 },
    durationSec: 1.05,
    description: "Tangan kanan tinggi di depan pelipis menunjukkan posisi matahari tengah hari",
  }),
  makeEntry({
    key: "sore",
    label: "SORE",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "BENT_B",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_DOWN",
    movement: { pattern: "VERTICAL_PUMP", amplitude: -0.16, cycles: 1 },
    nmm: { type: "greeting", headPitch: -0.04 },
    durationSec: 1.05,
    description: "Telapak kanan turun perlahan dari bahu ke dada menandakan sore hari",
  }),
  makeEntry({
    key: "malam",
    label: "MALAM",
    category: "greeting",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "BENT_B",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_DOWN",
    movement: { pattern: "PULL_INWARD", amplitude: 0.16 },
    nmm: { type: "empathy", headPitch: -0.06 },
    durationSec: 1.10,
    description: "Kedua lengan menyilang menutup lembut di depan dada menandakan malam",
  }),
  makeEntry({
    key: "terima_kasih",
    label: "TERIMA KASIH",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.24 },
    nmm: { type: "affirmation", headPitch: -0.14 },
    durationSec: 1.20,
    description: "Ujung jari kanan menyentuh dagu lalu terdorong maju menuju lawan bicara",
  }),
  makeEntry({
    key: "sama_sama",
    label: "SAMA-SAMA",
    category: "greeting",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.14, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.09 },
    durationSec: 1.15,
    description: "Kedua jari telunjuk sejajar mengetuk bersamaan di depan dada",
  }),
  makeEntry({
    key: "maaf",
    label: "MAAF",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "FIST",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_IN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.14, cycles: 1 },
    nmm: { type: "empathy", headPitch: -0.12, headRoll: 0.06 },
    durationSec: 1.15,
    description: "Kepalan kanan memutar lembut di depan dada disertai anggukan empati",
  }),
  makeEntry({
    key: "tolong",
    label: "TOLONG",
    category: "greeting",
    twoHanded: true,
    rightHandshape: "THUMB_UP",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_UP",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.18, cycles: 1 },
    nmm: { type: "urgent", headPitch: 0.06, shoulderLift: 0.05 },
    durationSec: 1.15,
    description: "Jempol kanan bertumpu pada telapak kiri terangkat memohon bantuan",
  }),
  makeEntry({
    key: "permisi",
    label: "PERMISI",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_SIDE",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.18 },
    nmm: { type: "empathy", headPitch: -0.08, headRoll: 0.04 },
    durationSec: 1.05,
    description: "Tangan kanan menyamping bergerak maju sopan di depan dada",
  }),
  makeEntry({
    key: "apa_kabar",
    label: "APA KABAR",
    category: "greeting",
    twoHanded: true,
    rightHandshape: "CLAW",
    leftHandshape: "CLAW",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_UP",
    movement: { pattern: "WAVE_LATERAL", amplitude: 0.16, cycles: 2 },
    nmm: { type: "question", headPitch: 0.08, headRoll: 0.07, shoulderLift: 0.06 },
    durationSec: 1.25,
    description: "Kedua tangan terbuka menengadah bertanya dengan dorongan dagu",
  }),
  makeEntry({
    key: "sampai_jumpa",
    label: "SAMPAI JUMPA",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "WAVE_LATERAL", amplitude: 0.24, cycles: 2 },
    nmm: { type: "greeting", headPitch: -0.06, headRoll: 0.05 },
    durationSec: 1.15,
    description: "Lambaian tangan perpisahan di depan bahu kanan dengan senyum anggukan",
  }),

  // --- B. PRONOMINA & ORANG (14) ---
  makeEntry({
    key: "saya",
    label: "SAYA",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_IN",
    movement: { pattern: "PULL_INWARD", amplitude: 0.14 },
    nmm: { type: "affirmation", headPitch: -0.04 },
    durationSec: 0.90,
    description: "Telunjuk kanan menunjuk tegas ke tengah dada sendiri",
  }),
  makeEntry({
    key: "kamu",
    label: "KAMU",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_DOWN",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.18 },
    nmm: { type: "neutral", headPitch: 0.03 },
    durationSec: 0.90,
    description: "Telunjuk kanan mengarah langsung lurus ke depan menuju lawan bicara",
  }),
  makeEntry({
    key: "anda",
    label: "ANDA",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_UP",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.18 },
    nmm: { type: "affirmation", headPitch: -0.06 },
    durationSec: 0.95,
    description: "Telapak kanan terbuka mengarah sopan ke depan untuk sapaan formal Anda",
  }),
  makeEntry({
    key: "kita",
    label: "KITA",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_DOWN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.22, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.05,
    description: "Telunjuk kanan melingkar mencakup diri sendiri dan lawan bicara",
  }),
  makeEntry({
    key: "kami",
    label: "KAMI",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "CHEST_WIDE",
    orientation: "PALM_IN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.16, cycles: 1 },
    nmm: { type: "neutral", torsoYaw: -0.05 },
    durationSec: 1.05,
    description: "Jari tangan kanan menyapu dada kanan ke kiri merangkul kelompok kami",
  }),
  makeEntry({
    key: "mereka",
    label: "MEREKA",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_WIDE",
    orientation: "PALM_DOWN",
    movement: { pattern: "POINT_SCAN", amplitude: 0.24 },
    nmm: { type: "neutral", headYaw: -0.08 },
    durationSec: 1.05,
    description: "Telunjuk kanan menyapu ke samping-depan menunjuk kelompok di kejauhan",
  }),
  makeEntry({
    key: "dia",
    label: "DIA",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_SIDE",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.14 },
    nmm: { type: "neutral", headYaw: -0.10 },
    durationSec: 0.90,
    description: "Telunjuk kanan menunjuk ke arah samping kanan merujuk orang ketiga",
  }),
  makeEntry({
    key: "teman",
    label: "TEMAN",
    category: "pronoun",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_IN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.12, cycles: 2 },
    nmm: { type: "greeting", headPitch: -0.05 },
    durationSec: 1.10,
    description: "Kedua telunjuk saling mengait erat di depan dada melambangkan persahabatan",
  }),
  makeEntry({
    key: "keluarga",
    label: "KELUARGA",
    category: "pronoun",
    twoHanded: true,
    rightHandshape: "OK_PINCH",
    leftHandshape: "OK_PINCH",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_OUT",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.20, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.15,
    description: "Kedua tangan bentuk F/OK berputar melingkar menyatu di depan dada",
  }),
  makeEntry({
    key: "dokter",
    label: "DOKTER",
    category: "pronoun",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "RELAXED",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.08, cycles: 2 },
    nmm: { type: "neutral", headPitch: -0.04 },
    durationSec: 1.10,
    description: "Ujung jari kanan mengetuk pergelangan tangan kiri memeriksa denyut nadi",
  }),
  makeEntry({
    key: "polisi",
    label: "POLISI",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "C_CURVE",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_IN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.08, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.04 },
    durationSec: 1.05,
    description: "Tangan kanan bentuk C menempel di dada kiri atas melambangkan lencana",
  }),
  makeEntry({
    key: "tuli",
    label: "TULI",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: { pattern: "PULL_INWARD", amplitude: 0.14 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.05,
    description: "Telunjuk kanan menyentuh telinga kanan lalu ke dagu sebagai identitas Tuli",
  }),
  makeEntry({
    key: "tunarungu",
    label: "TUNARUNGU",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "C_CURVE",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_SIDE",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.10, cycles: 1 },
    nmm: { type: "neutral", headRoll: 0.04 },
    durationSec: 1.05,
    description: "Tangan kanan menangkup lembut di dekat telinga kanan",
  }),
  makeEntry({
    key: "orang",
    label: "ORANG",
    category: "pronoun",
    twoHanded: true,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "FOUR_FINGERS",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_IN",
    movement: { pattern: "VERTICAL_PUMP", amplitude: -0.16, cycles: 1 },
    nmm: { type: "neutral" },
    durationSec: 1.00,
    description: "Kedua telapak sejajar berhadapan bergerak turun menyusuri siluet tubuh",
  }),

  // --- C. AKSI & KATA KERJA (24) ---
  makeEntry({
    key: "bisa",
    label: "BISA",
    category: "verb",
    twoHanded: false,
    rightHandshape: "THUMB_UP",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_SIDE",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.18, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.14 },
    durationSec: 1.05,
    description: "Kepalan jempol tegak menghentak mantap disertai anggukan kepala tegas",
  }),
  makeEntry({
    key: "mau",
    label: "MAU",
    category: "verb",
    twoHanded: true,
    rightHandshape: "CLAW",
    leftHandshape: "CLAW",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "PULL_INWARD", amplitude: 0.18 },
    nmm: { type: "affirmation", headPitch: -0.07 },
    durationSec: 1.05,
    description: "Kedua tangan melengkung menarik ke arah dada menyatakan keinginan",
  }),
  makeEntry({
    key: "butuh",
    label: "BUTUH",
    category: "verb",
    twoHanded: false,
    rightHandshape: "BENT_B",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_DOWN",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.16, cycles: 2 },
    nmm: { type: "urgent", headPitch: -0.10, shoulderLift: 0.04 },
    durationSec: 1.05,
    description: "Telapak membungkuk menekan turun tegas di depan dada menyatakan kebutuhan",
  }),
  makeEntry({
    key: "bantu",
    label: "BANTU",
    category: "verb",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "FIST",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_UP",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.18, cycles: 1 },
    nmm: { type: "empathy", headPitch: -0.08 },
    durationSec: 1.10,
    description: "Telapak tangan kanan menyangga kepalan kiri lalu terangkat maju bersama",
  }),
  makeEntry({
    key: "pergi",
    label: "PERGI",
    category: "verb",
    twoHanded: false,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "RELAXED",
    location: "CHEST_WIDE",
    orientation: "PALM_DOWN",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.24 },
    nmm: { type: "neutral", torsoPitch: -0.05 },
    durationSec: 1.00,
    description: "Tangan kanan menyapu jauh ke depan-samping menunjukkan arah pergi",
  }),
  makeEntry({
    key: "datang",
    label: "DATANG",
    category: "verb",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_IN",
    movement: { pattern: "PULL_INWARD", amplitude: 0.24 },
    nmm: { type: "greeting", headPitch: -0.06 },
    durationSec: 1.00,
    description: "Telunjuk kanan mengayun dari depan menuju dada mengajak datang",
  }),
  makeEntry({
    key: "lihat",
    label: "LIHAT",
    category: "verb",
    twoHanded: false,
    rightHandshape: "VICTORY_V",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_OUT",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.18 },
    nmm: { type: "question", headPitch: 0.05 },
    durationSec: 1.05,
    description: "Dua jari V dari dekat mata mengarah lurus ke depan sasaran pandang",
  }),
  makeEntry({
    key: "dengar",
    label: "DENGAR",
    category: "verb",
    twoHanded: false,
    rightHandshape: "C_CURVE",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_OUT",
    movement: { pattern: "PULL_INWARD", amplitude: 0.10 },
    nmm: { type: "question", headRoll: -0.08 },
    durationSec: 1.05,
    description: "Tangan kanan menangkup di samping telinga kanan dengan kepala miring",
  }),
  makeEntry({
    key: "bicara",
    label: "BICARA",
    category: "verb",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_SIDE",
    movement: { pattern: "WAVE_LATERAL", amplitude: 0.14, cycles: 2 },
    nmm: { type: "neutral", headPitch: 0.04 },
    durationSec: 1.05,
    description: "Empat jari bergerak ritmis di depan mulut melambangkan tuturan",
  }),
  makeEntry({
    key: "baca",
    label: "BACA",
    category: "verb",
    twoHanded: true,
    rightHandshape: "VICTORY_V",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "POINT_SCAN", amplitude: 0.16 },
    nmm: { type: "neutral", headPitch: -0.10 },
    durationSec: 1.15,
    description: "Dua jari V kanan memindai ke kiri-kanan di atas telapak kiri terbuka",
  }),
  makeEntry({
    key: "tulis",
    label: "TULIS",
    category: "verb",
    twoHanded: true,
    rightHandshape: "OK_PINCH",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "WAVE_LATERAL", amplitude: 0.14, cycles: 2 },
    nmm: { type: "neutral", headPitch: -0.09 },
    durationSec: 1.15,
    description: "Jari kanan seperti memegang pena menulis di atas telapak kiri",
  }),
  makeEntry({
    key: "belajar",
    label: "BELAJAR",
    category: "verb",
    twoHanded: true,
    rightHandshape: "FLAT_O",
    leftHandshape: "OPEN_PALM",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: { pattern: "PULL_INWARD", amplitude: 0.16 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 1.15,
    description: "Tangan kanan mengambil ilmu dari telapak kiri menuju dahi",
  }),
  makeEntry({
    key: "kerja",
    label: "KERJA",
    category: "verb",
    twoHanded: true,
    rightHandshape: "FIST",
    leftHandshape: "FIST",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.14, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.07 },
    durationSec: 1.10,
    description: "Kedua kepalan mengetuk berirama di depan dada melambangkan bekerja",
  }),
  makeEntry({
    key: "tunggu",
    label: "TUNGGU",
    category: "verb",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.05 },
    nmm: { type: "neutral", headPitch: -0.03 },
    durationSec: 1.05,
    description: "Kedua telapak terbuka menengadah diam tenang di depan perut atas",
  }),
  makeEntry({
    key: "cari",
    label: "CARI",
    category: "verb",
    twoHanded: false,
    rightHandshape: "C_CURVE",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.18, cycles: 1 },
    nmm: { type: "question", headPitch: 0.06, headYaw: -0.08 },
    durationSec: 1.15,
    description: "Tangan bentuk C memutar di depan wajah/mata seperti mencari objek",
  }),
  makeEntry({
    key: "tekan",
    label: "TEKAN",
    category: "verb",
    twoHanded: true,
    rightHandshape: "THUMB_UP",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.12, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 1.00,
    description: "Ibu jari kanan menekan mantap ke tengah telapak kiri",
  }),
  makeEntry({
    key: "klik",
    label: "KLIK",
    category: "verb",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.14, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 0.90,
    description: "Telunjuk kanan mengetuk cepat ke depan seperti menekan tombol layar",
  }),
  makeEntry({
    key: "kirim",
    label: "KIRIM",
    category: "verb",
    twoHanded: true,
    rightHandshape: "FLAT_O",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_OUT",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.24 },
    nmm: { type: "affirmation", headPitch: -0.06, torsoPitch: -0.05 },
    durationSec: 1.10,
    description: "Tangan kanan terbuka melepaskan paket dari telapak kiri ke depan",
  }),
  makeEntry({
    key: "buka",
    label: "BUKA",
    category: "verb",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_OUT",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.22 },
    nmm: { type: "greeting", shoulderLift: 0.04 },
    durationSec: 1.05,
    description: "Kedua telapak membuka lebar ke samping dari tengah dada",
  }),
  makeEntry({
    key: "tutup",
    label: "TUTUP",
    category: "verb",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "PULL_INWARD", amplitude: 0.20 },
    nmm: { type: "affirmation", headPitch: -0.06 },
    durationSec: 1.05,
    description: "Kedua telapak merapat menutup saling bertemu di tengah dada",
  }),
  makeEntry({
    key: "jalan",
    label: "JALAN",
    category: "verb",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_DOWN",
    movement: { pattern: "ALTERNATE_MARCH", amplitude: 0.18, cycles: 2 },
    nmm: { type: "neutral", torsoPitch: -0.04 },
    durationSec: 1.15,
    description: "Kedua telapak bergerak bergantian maju seperti langkah kaki berjalan",
  }),
  makeEntry({
    key: "berhenti",
    label: "BERHENTI",
    category: "verb",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_OUT",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.14, cycles: 1 },
    nmm: { type: "negation", headPitch: 0.05 },
    durationSec: 1.00,
    description: "Kedua telapak menghadap depan tegak menghentikan laju dengan tegas",
  }),
  makeEntry({
    key: "lapor",
    label: "LAPOR",
    category: "verb",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_SIDE",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.20 },
    nmm: { type: "urgent", headPitch: -0.06, torsoPitch: -0.04 },
    durationSec: 1.05,
    description: "Tangan kanan dari samping pelipis terdorong maju menyampaikan laporan",
  }),
  makeEntry({
    key: "hubungi",
    label: "HUBUNGI",
    category: "verb",
    twoHanded: false,
    rightHandshape: "Y_HANG",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.10, cycles: 1 },
    nmm: { type: "question", headRoll: 0.06 },
    durationSec: 1.05,
    description: "Bentuk Y (telepon) di dekat telinga dan mulut untuk menghubungi",
  }),

  // --- D. AFIRMASI, SIFAT & KATA TANYA (23) ---
  makeEntry({
    key: "ya",
    label: "YA",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "FIST",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.20, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.15 },
    durationSec: 0.95,
    description: "Kepalan mengangguk tegas ke depan-bawah sinkron dengan anggukan kepala",
  }),
  makeEntry({
    key: "tidak",
    label: "TIDAK",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_OUT",
    movement: { pattern: "SHAKE_NEGATE", amplitude: 0.26, cycles: 2 },
    nmm: { type: "negation", headYaw: 0.16 },
    durationSec: 1.10,
    description: "Telunjuk dan tangan kanan mengibas ke kiri-kanan disertai gelengan kepala",
  }),
  makeEntry({
    key: "benar",
    label: "BENAR",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.12, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.12 },
    durationSec: 1.00,
    description: "Kedua jari telunjuk sejajar mengetuk tegas menyatakan kebenaran",
  }),
  makeEntry({
    key: "salah",
    label: "SALAH",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "Y_HANG",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: { pattern: "SHAKE_NEGATE", amplitude: 0.18, cycles: 1 },
    nmm: { type: "negation", headYaw: 0.14 },
    durationSec: 1.05,
    description: "Bentuk Y di dekat dagu bergoyang menyangkal disertai gelengan kepala",
  }),
  makeEntry({
    key: "baik",
    label: "BAIK",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.18 },
    nmm: { type: "affirmation", headPitch: -0.10 },
    durationSec: 1.00,
    description: "Telapak kanan dari dagu mengayun maju halus menyatakan keadaan baik",
  }),
  makeEntry({
    key: "aman",
    label: "AMAN",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "FIST",
    leftHandshape: "FIST",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.18 },
    nmm: { type: "affirmation", headPitch: -0.10 },
    durationSec: 1.10,
    description: "Kedua lengan menyilang di dada lalu membuka mantap menandakan kondisi aman",
  }),
  makeEntry({
    key: "bahaya",
    label: "BAHAYA",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "CLAW",
    leftHandshape: "CLAW",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_OUT",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.24 },
    nmm: { type: "urgent", headPitch: 0.08, torsoPitch: -0.07, shoulderLift: 0.06 },
    durationSec: 1.10,
    description: "Kedua tangan mencakar terbuka lebar di depan dada sebagai peringatan bahaya",
  }),
  makeEntry({
    key: "darurat",
    label: "DARURAT",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_OUT",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.28 },
    nmm: { type: "urgent", headPitch: 0.09, torsoPitch: -0.09, shoulderLift: 0.07 },
    durationSec: 1.15,
    description: "Kedua tangan terbuka berlawanan menyilang-buka cepat menandakan darurat",
  }),
  makeEntry({
    key: "cepat",
    label: "CEPAT",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "BENT_B",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "ALTERNATE_MARCH", amplitude: 0.22, cycles: 2 },
    nmm: { type: "urgent", torsoPitch: -0.06 },
    durationSec: 0.90,
    description: "Kedua tangan bergerak cepat berirama di depan dada",
  }),
  makeEntry({
    key: "pelan",
    label: "PELAN",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_DOWN",
    movement: { pattern: "VERTICAL_PUMP", amplitude: -0.10, cycles: 1 },
    nmm: { type: "empathy", headPitch: -0.05 },
    durationSec: 1.25,
    description: "Kedua telapak menghadap bawah bergerak turun lembut dan tenang",
  }),
  makeEntry({
    key: "penting",
    label: "PENTING",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_OUT",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.20, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.12, shoulderLift: 0.04 },
    durationSec: 1.05,
    description: "Telunjuk kanan naik tinggi menegaskan hal yang penting",
  }),
  makeEntry({
    key: "gratis",
    label: "GRATIS",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.16 },
    nmm: { type: "greeting", headPitch: -0.06 },
    durationSec: 1.05,
    description: "Kedua telapak menengadah terbuka ke depan menandakan bebas biaya",
  }),
  makeEntry({
    key: "mudah",
    label: "MUDAH",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "BENT_B",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.14, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.06 },
    durationSec: 1.05,
    description: "Ujung jari kedua tangan mengayun ringan ke atas dengan ekspresi santai",
  }),
  makeEntry({
    key: "besar",
    label: "BESAR",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "CLAW",
    leftHandshape: "CLAW",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_IN",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.26 },
    nmm: { type: "greeting", shoulderLift: 0.04 },
    durationSec: 1.10,
    description: "Kedua tangan melebar luas ke samping menggambarkan ukuran besar",
  }),
  makeEntry({
    key: "kecil",
    label: "KECIL",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "OK_PINCH",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_SIDE",
    movement: { pattern: "STATIC_HOLD", amplitude: 0.06 },
    nmm: { type: "neutral", headPitch: -0.05 },
    durationSec: 1.00,
    description: "Ibu jari dan telunjuk kanan berdekatan menunjukkan ukuran kecil",
  }),
  makeEntry({
    key: "baru",
    label: "BARU",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_UP",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.18 },
    nmm: { type: "greeting", headPitch: -0.05 },
    durationSec: 1.05,
    description: "Punggung tangan kanan menyapu segar melintasi telapak kiri terbuka",
  }),
  makeEntry({
    key: "apa",
    label: "APA",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "WAVE_LATERAL", amplitude: 0.18, cycles: 2 },
    nmm: { type: "question", headPitch: 0.08, headRoll: 0.08, shoulderLift: 0.06 },
    durationSec: 1.10,
    description: "Kedua telapak menengadah menggoyang kecil dengan mimik bertanya",
  }),
  makeEntry({
    key: "siapa",
    label: "SIAPA",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.12, cycles: 1 },
    nmm: { type: "question", headPitch: 0.07, headRoll: 0.06, shoulderLift: 0.05 },
    durationSec: 1.05,
    description: "Telunjuk kanan berputar di dekat dagu dengan ekspresi menanyakan orang",
  }),
  makeEntry({
    key: "dimana",
    label: "DIMANA",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_OUT",
    movement: { pattern: "SHAKE_NEGATE", amplitude: 0.22, cycles: 2 },
    nmm: { type: "question", headPitch: 0.08, headRoll: 0.07, shoulderLift: 0.06 },
    durationSec: 1.10,
    description: "Telunjuk kanan tegak menggoyang kiri-kanan menanyakan lokasi",
  }),
  makeEntry({
    key: "kapan",
    label: "KAPAN",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_OUT",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.14, cycles: 1 },
    nmm: { type: "question", headPitch: 0.08, shoulderLift: 0.05 },
    durationSec: 1.10,
    description: "Telunjuk kanan memutari ujung telunjuk kiri menanyakan waktu",
  }),
  makeEntry({
    key: "kenapa",
    label: "KENAPA",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.16 },
    nmm: { type: "question", headPitch: 0.09, headRoll: 0.08, shoulderLift: 0.06 },
    durationSec: 1.10,
    description: "Jari kanan dari pelipis bergerak maju menekuk menjadi Y/tanya",
  }),
  makeEntry({
    key: "bagaimana",
    label: "BAGAIMANA",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "BENT_B",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "WAVE_LATERAL", amplitude: 0.20, cycles: 2 },
    nmm: { type: "question", headPitch: 0.08, headRoll: 0.08, shoulderLift: 0.06 },
    durationSec: 1.15,
    description: "Kedua punggung tangan bertemu lalu memutar menengadah bertanya cara",
  }),
  makeEntry({
    key: "berapa",
    label: "BERAPA",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "CLAW",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_UP",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.14, cycles: 2 },
    nmm: { type: "question", headPitch: 0.07, shoulderLift: 0.05 },
    durationSec: 1.05,
    description: "Jari tangan kanan membuka berulang dari kepalan menanyakan jumlah",
  }),

  // --- E. KONTEKS diBISAlitas, LOKASI & TEKNOLOGI (25) ---
  makeEntry({
    key: "aplikasi",
    label: "APLIKASI",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FLAT_O",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.12, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.10,
    description: "Ujung jari kanan mengetuk dua kali di atas telapak kiri sebagai layar aplikasi",
  }),
  makeEntry({
    key: "platform",
    label: "PLATFORM",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_DOWN",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.18 },
    nmm: { type: "affirmation", headPitch: -0.04 },
    durationSec: 1.10,
    description: "Kedua telapak rata membentang horizontal membentuk landasan platform",
  }),
  makeEntry({
    key: "tombol",
    label: "TOMBOL",
    category: "domain",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.12, cycles: 1 },
    nmm: { type: "neutral", headPitch: -0.06 },
    durationSec: 1.00,
    description: "Telunjuk kanan menekan tombol pada permukaan telapak kiri",
  }),
  makeEntry({
    key: "lokasi",
    label: "LOKASI",
    category: "domain",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_DOWN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.16, cycles: 1 },
    nmm: { type: "neutral", headPitch: -0.04 },
    durationSec: 1.05,
    description: "Telunjuk kanan berputar lalu menunjuk titik lokasi di ruang depan",
  }),
  makeEntry({
    key: "titik",
    label: "TITIK",
    category: "domain",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.10, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 0.95,
    description: "Ujung telunjuk kanan menotok tepat satu titik pada telapak kiri",
  }),
  makeEntry({
    key: "koordinat",
    label: "KOORDINAT",
    category: "domain",
    twoHanded: true,
    rightHandshape: "L_SHAPE",
    leftHandshape: "L_SHAPE",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_OUT",
    movement: { pattern: "POINT_SCAN", amplitude: 0.18 },
    nmm: { type: "neutral", headPitch: -0.04 },
    durationSec: 1.15,
    description: "Kedua tangan membentuk sumbu L memetakan garis lintang dan bujur",
  }),
  makeEntry({
    key: "peta",
    label: "PETA",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_DOWN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.22, cycles: 1 },
    nmm: { type: "neutral", headPitch: -0.06 },
    durationSec: 1.15,
    description: "Kedua tangan menyapu membentangkan lembaran peta di depan dada",
  }),
  makeEntry({
    key: "suara",
    label: "SUARA",
    category: "domain",
    twoHanded: false,
    rightHandshape: "CLAW",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_OUT",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.22 },
    nmm: { type: "neutral", headPitch: 0.03 },
    durationSec: 1.05,
    description: "Jari tangan kanan mengembang ke depan dari mulut melambangkan gelombang suara",
  }),
  makeEntry({
    key: "teks",
    label: "TEKS",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "POINT_SCAN", amplitude: 0.16 },
    nmm: { type: "neutral", headPitch: -0.06 },
    durationSec: 1.10,
    description: "Ujung jari kanan menelusuri baris tulisan melintang di atas telapak kiri",
  }),
  makeEntry({
    key: "bahasa",
    label: "BAHASA",
    category: "domain",
    twoHanded: true,
    rightHandshape: "L_SHAPE",
    leftHandshape: "L_SHAPE",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_IN",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.18 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.10,
    description: "Kedua bentuk L bergerak membuka menyamping dari tengah dada",
  }),
  makeEntry({
    key: "isyarat",
    label: "ISYARAT",
    category: "domain",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "ALTERNATE_MARCH", amplitude: 0.20, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.04 },
    durationSec: 1.15,
    description: "Kedua telunjuk memutar bergantian dinamis di depan dada",
  }),
  makeEntry({
    key: "bisindo",
    label: "BISINDO",
    category: "domain",
    twoHanded: true,
    rightHandshape: "VICTORY_V",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_OUT",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.18, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 1.20,
    description: "Isyarat resmi Bahasa Isyarat Indonesia di depan dada penuh kebanggaan",
  }),
  makeEntry({
    key: "indonesia",
    label: "INDONESIA",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_OUT",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.22, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 1.15,
    description: "Kedua telapak melingkar luas di depan dada melambangkan Nusantara",
  }),
  makeEntry({
    key: "informasi",
    label: "INFORMASI",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FLAT_O",
    leftHandshape: "FLAT_O",
    location: "TEMPLE_HEAD",
    orientation: "PALM_OUT",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.20 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.15,
    description: "Kedua tangan membuka dari dahi ke depan menyebarkan informasi",
  }),
  makeEntry({
    key: "berita",
    label: "BERITA",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "FOUR_FINGERS",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_OUT",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.20 },
    nmm: { type: "greeting", headPitch: 0.04 },
    durationSec: 1.10,
    description: "Kedua tangan membuka lebar dari tengah ke samping seperti lembaran berita",
  }),
  makeEntry({
    key: "komunitas",
    label: "KOMUNITAS",
    category: "domain",
    twoHanded: true,
    rightHandshape: "C_CURVE",
    leftHandshape: "C_CURVE",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.22, cycles: 1 },
    nmm: { type: "greeting", headPitch: -0.05 },
    durationSec: 1.15,
    description: "Kedua tangan bentuk C membentuk lingkaran kebersamaan di depan dada",
  }),
  makeEntry({
    key: "akses",
    label: "AKSES",
    category: "domain",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_OUT",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.18 },
    nmm: { type: "affirmation", headPitch: -0.06 },
    durationSec: 1.05,
    description: "Tangan kanan menembus celah buka bersama telapak kiri melambangkan akses terbuka",
  }),
  makeEntry({
    key: "bantuan",
    label: "BANTUAN",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.16, cycles: 1 },
    nmm: { type: "empathy", headPitch: -0.07, shoulderLift: 0.03 },
    durationSec: 1.15,
    description: "Kedua telapak menengadah terangkat tulus menawarkan bantuan",
  }),
  makeEntry({
    key: "kamera",
    label: "KAMERA",
    category: "domain",
    twoHanded: true,
    rightHandshape: "C_CURVE",
    leftHandshape: "C_CURVE",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.08, cycles: 1 },
    nmm: { type: "neutral", headPitch: -0.03 },
    durationSec: 1.05,
    description: "Kedua tangan membingkai lensa di depan mata dengan klik telunjuk kanan",
  }),
  makeEntry({
    key: "layar",
    label: "LAYAR",
    category: "domain",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_OUT",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.20 },
    nmm: { type: "neutral" },
    durationSec: 1.05,
    description: "Kedua telunjuk menggambar bingkai persegi panjang layar di udara",
  }),
  makeEntry({
    key: "presisi",
    label: "PRESISI",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OK_PINCH",
    leftHandshape: "OK_PINCH",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_SIDE",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.08, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 1.05,
    description: "Kedua ujung jempol-telunjuk bertemu akurat di satu titik tengah",
  }),
  makeEntry({
    key: "satu",
    label: "SATU",
    category: "domain",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_OUT",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.14, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 0.95,
    description: "Telunjuk kanan tegak di depan dada atas menegaskan kesatuan",
  }),
  makeEntry({
    key: "semua",
    label: "SEMUA",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_IN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.24, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.15,
    description: "Kedua telapak menyapu melingkar merangkul seluruh elemen menjadi satu",
  }),
  makeEntry({
    key: "sekarang",
    label: "SEKARANG",
    category: "domain",
    twoHanded: true,
    rightHandshape: "Y_HANG",
    leftHandshape: "Y_HANG",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "VERTICAL_PUMP", amplitude: -0.14, cycles: 1 },
    nmm: { type: "urgent", headPitch: -0.08 },
    durationSec: 0.95,
    description: "Kedua tangan bentuk Y mengetuk turun bersamaan menandakan waktu sekarang",
  }),
  makeEntry({
    key: "di",
    label: "DI",
    category: "domain",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.08, cycles: 1 },
    nmm: { type: "neutral", headPitch: -0.04 },
    durationSec: 0.72,
    description: "Telunjuk kanan menunjuk tegas ke satu titik ruang di depan",
  }),

  // --- F. KOSAKATA LANDING PAGE & DISABILITAS (15) ---
  makeEntry({
    key: "cerdas",
    label: "CERDAS",
    category: "domain",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_OUT",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.22 },
    nmm: { type: "affirmation", headPitch: -0.08, headRoll: 0.04 },
    durationSec: 1.05,
    description: "Telunjuk kanan menyentuh pelipis kanan lalu bergerak maju menegaskan kecerdasan",
  }),
  makeEntry({
    key: "tanpa",
    label: "TANPA",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_OUT",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.24 },
    nmm: { type: "negation", headYaw: 0.10 },
    durationSec: 1.00,
    description: "Kedua telapak membuka menyamping keluar bahu menandakan ketiadaan hambatan",
  }),
  makeEntry({
    key: "batas",
    label: "BATAS",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "BENT_B",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_SIDE",
    movement: { pattern: "URGENT_SPREAD", amplitude: 0.20 },
    nmm: { type: "affirmation", headPitch: -0.06 },
    durationSec: 1.05,
    description: "Kedua tangan tegak sejajar bahu membelah ruang menunjukkan garis batas",
  }),
  makeEntry({
    key: "mandiri",
    label: "MANDIRI",
    category: "domain",
    twoHanded: false,
    rightHandshape: "THUMB_UP",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_OUT",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.20, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.10 },
    durationSec: 1.05,
    description: "Kepalan jempol berdiri tegak di depan dada tengah melambangkan kemandirian",
  }),
  makeEntry({
    key: "fitur",
    label: "FITUR",
    category: "domain",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.14, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.05,
    description: "Telunjuk kanan mengetuk berurutan pada telapak kiri menunjukkan daftar fitur",
  }),
  makeEntry({
    key: "ekosistem",
    label: "EKOSISTEM",
    category: "domain",
    twoHanded: true,
    rightHandshape: "C_CURVE",
    leftHandshape: "C_CURVE",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.24, cycles: 1 },
    nmm: { type: "greeting", headPitch: -0.05 },
    durationSec: 1.15,
    description: "Kedua tangan melingkar lebar setinggi bahu membentuk kesatuan ekosistem",
  }),
  makeEntry({
    key: "integrasi",
    label: "INTEGRASI",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "FOUR_FINGERS",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_IN",
    movement: { pattern: "PULL_INWARD", amplitude: 0.20 },
    nmm: { type: "affirmation", headPitch: -0.07 },
    durationSec: 1.10,
    description: "Jari kedua tangan menyatu rapat di depan dada tengah melambangkan integrasi",
  }),
  makeEntry({
    key: "tunanetra",
    label: "TUNANETRA",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "BENT_B",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.10, cycles: 1 },
    nmm: { type: "empathy", headPitch: -0.08 },
    durationSec: 1.10,
    description: "Jari kanan membungkuk lembut di depan pelipis/mata merujuk teman Tunanetra",
  }),
  makeEntry({
    key: "tunadaksa",
    label: "TUNADAKSA",
    category: "pronoun",
    twoHanded: true,
    rightHandshape: "C_CURVE",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_SIDE",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.16, cycles: 1 },
    nmm: { type: "empathy", headPitch: -0.06 },
    durationSec: 1.10,
    description: "Tangan kanan bertumpu mantap di atas lengan/telapak kiri untuk teman Tunadaksa",
  }),
  makeEntry({
    key: "otomatis",
    label: "OTOMATIS",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FIST",
    leftHandshape: "FIST",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.18, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.04 },
    durationSec: 1.05,
    description: "Kedua kepalan berputar beriringan seperti roda gigi sistem otomatis",
  }),
  makeEntry({
    key: "respon",
    label: "RESPON",
    category: "verb",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_OUT",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.22 },
    nmm: { type: "urgent", headPitch: -0.06 },
    durationSec: 1.00,
    description: "Telunjuk kanan bergerak cepat dari dagu ke depan sebagai respon sigap",
  }),
  makeEntry({
    key: "peringatan",
    label: "PERINGATAN",
    category: "domain",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_OUT",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.18, cycles: 2 },
    nmm: { type: "urgent", headPitch: 0.06, shoulderLift: 0.05 },
    durationSec: 1.05,
    description: "Telunjuk kanan terangkat tinggi di samping kepala bergetar memberi peringatan",
  }),
  makeEntry({
    key: "kesehatan",
    label: "KESEHATAN",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "FOUR_FINGERS",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.14, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 1.10,
    description: "Kedua tangan menyentuh dada lalu menguat ke depan melambangkan kesehatan",
  }),
  makeEntry({
    key: "pendidikan",
    label: "PENDIDIKAN",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FLAT_O",
    leftHandshape: "FLAT_O",
    location: "TEMPLE_HEAD",
    orientation: "PALM_OUT",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.20 },
    nmm: { type: "affirmation", headPitch: -0.06 },
    durationSec: 1.15,
    description: "Kedua tangan dari pelipis/dahi membuka maju menyebarkan ilmu pendidikan",
  }),
  makeEntry({
    key: "aksesibilitas",
    label: "AKSESIBILITAS",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_UP",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.20 },
    nmm: { type: "affirmation", headPitch: -0.07 },
    durationSec: 1.15,
    description: "Kedua telapak terbuka mengarah ke depan membuka jalan aksesibilitas inklusif",
  }),

  // --- G. KOSAKATA INTI FREKUENSI TINGGI (10) ---
  makeEntry({
    key: "teknologi",
    label: "TEKNOLOGI",
    category: "domain",
    twoHanded: true,
    rightHandshape: "VICTORY_V",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.12, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.05 },
    durationSec: 1.05,
    description: "Jari tengah dan telunjuk kanan mengetuk telapak kiri melambangkan teknologi",
  }),
  makeEntry({
    key: "disabilitas",
    label: "DISABILITAS",
    category: "pronoun",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.18, cycles: 1 },
    nmm: { type: "empathy", headPitch: -0.07 },
    durationSec: 1.10,
    description: "Kedua telapak terbuka merangkul setara di depan dada untuk ragam disabilitas",
  }),
  makeEntry({
    key: "hari",
    label: "HARI",
    category: "domain",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "OPEN_PALM",
    location: "SHOULDER_FRONT",
    orientation: "PALM_SIDE",
    movement: { pattern: "CIRCLE_SWEEP", amplitude: 0.16, cycles: 1 },
    nmm: { type: "neutral", headPitch: -0.04 },
    durationSec: 0.95,
    description: "Telunjuk kanan melengkung turun ke lengan kiri menandakan perputaran hari",
  }),
  makeEntry({
    key: "hidup",
    label: "HIDUP",
    category: "verb",
    twoHanded: true,
    rightHandshape: "THUMB_UP",
    leftHandshape: "THUMB_UP",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.20, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 1.05,
    description: "Kedua tangan terangkat tegas dari perut ke dada atas melambangkan kehidupan",
  }),
  makeEntry({
    key: "buat",
    label: "BUAT",
    category: "verb",
    twoHanded: true,
    rightHandshape: "FIST",
    leftHandshape: "FIST",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: { pattern: "DOUBLE_TAP", amplitude: 0.14, cycles: 2 },
    nmm: { type: "affirmation", headPitch: -0.06 },
    durationSec: 1.00,
    description: "Kedua kepalan bertumpuk memutar dan mengetuk mantap melambangkan merancang/buat",
  }),
  makeEntry({
    key: "kuat",
    label: "KUAT",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "FIST",
    leftHandshape: "FIST",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_IN",
    movement: { pattern: "VERTICAL_PUMP", amplitude: 0.18, cycles: 1 },
    nmm: { type: "affirmation", headPitch: -0.10, shoulderLift: 0.04 },
    durationSec: 1.00,
    description: "Kedua kepalan mengepal erat di depan bahu menegaskan kekuatan",
  }),
  makeEntry({
    key: "nyata",
    label: "NYATA",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_SIDE",
    movement: { pattern: "PUSH_FORWARD", amplitude: 0.20 },
    nmm: { type: "affirmation", headPitch: -0.08 },
    durationSec: 0.95,
    description: "Telunjuk kanan bergerak lurus dari dagu ke depan menegaskan kenyataan",
  }),
  makeEntry({
    key: "sistem",
    label: "SISTEM",
    category: "domain",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "BENT_B",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_DOWN",
    movement: { pattern: "ALTERNATE_MARCH", amplitude: 0.16, cycles: 2 },
    nmm: { type: "neutral", headPitch: -0.04 },
    durationSec: 1.05,
    description: "Kedua tangan sejajar bergerak teratur menunjukkan alur sistem terstruktur",
  }),
  makeEntry({
    key: "komunikasi",
    label: "KOMUNIKASI",
    category: "domain",
    twoHanded: true,
    rightHandshape: "C_CURVE",
    leftHandshape: "C_CURVE",
    location: "CHIN_MOUTH",
    orientation: "PALM_SIDE",
    movement: { pattern: "ALTERNATE_MARCH", amplitude: 0.18, cycles: 2 },
    nmm: { type: "greeting", headPitch: 0.04 },
    durationSec: 1.10,
    description: "Kedua tangan bentuk C bergantian maju-mundur dari dagu melambangkan komunikasi",
  }),
  makeEntry({
    key: "layanan",
    label: "LAYANAN",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: { pattern: "ALTERNATE_MARCH", amplitude: 0.16, cycles: 2 },
    nmm: { type: "empathy", headPitch: -0.06 },
    durationSec: 1.05,
    description: "Kedua telapak menengadah bergantian ke depan menawarkan layanan inklusif",
  }),
];

// ---------------------------------------------------------------------------
// 4. INDEKS KAMUS TERPADU & KAMUS SINONIM / STEMMER BAHASA INDONESIA
// ---------------------------------------------------------------------------

export const BISINDO_DICTIONARY: Record<string, BisindoSignEntry> = {};

[...ALPHABET_ENTRIES, ...NUMBER_ENTRIES, ...VOCABULARY_ENTRIES].forEach((entry) => {
  BISINDO_DICTIONARY[entry.key] = entry;
});

export const BISINDO_DICTIONARY_STATS = {
  alphabetCount: ALPHABET_ENTRIES.length,
  numberCount: NUMBER_ENTRIES.length,
  vocabularyCount: VOCABULARY_ENTRIES.length,
  totalEntries: ALPHABET_ENTRIES.length + NUMBER_ENTRIES.length + VOCABULARY_ENTRIES.length,
};

const MULTI_WORD_BISINDO_PHRASES: Array<{ phrase: string; keys: string[]; label?: string }> = [
  { phrase: "terima kasih", keys: ["terima_kasih"], label: "TERIMA KASIH" },
  { phrase: "apa kabar", keys: ["apa_kabar"], label: "APA KABAR" },
  { phrase: "sama sama", keys: ["sama_sama"], label: "SAMA-SAMA" },
  { phrase: "sampai jumpa", keys: ["sampai_jumpa"], label: "SAMPAI JUMPA" },
  { phrase: "tidak bisa", keys: ["tidak", "bisa"] },
  { phrase: "bahasa isyarat", keys: ["bahasa", "isyarat"] },
  { phrase: "salam hormat", keys: ["salam"], label: "SALAM HORMAT" },
  { phrase: "posisi siap", keys: ["neutral"] },
  { phrase: "sehari hari", keys: ["hari"] },
];

const NUMBER_WORD_ALIASES: Record<string, string> = {
  nol: "0",
  kosong: "0",
  satu: "satu",
  dua: "2",
  tiga: "3",
  empat: "4",
  lima: "5",
  enam: "6",
  tujuh: "7",
  delapan: "8",
  sembilan: "9",
  sepuluh: "10",
};

const SYNONYM_MAP: Record<string, string> = {
  // Sapaan & Sopan Santun
  hai: "halo",
  helo: "halo",
  hello: "halo",
  makasih: "terima_kasih",
  terimakasih: "terima_kasih",
  hormat: "salam",
  dada: "salam",
  jantung: "salam",
  permintaan: "tolong",
  minta: "tolong",
  ampun: "maaf",
  mohon: "tolong",
  dadah: "sampai_jumpa",

  // Pronomina & Orang
  aku: "saya",
  ku: "saya",
  gue: "saya",
  engkau: "kamu",
  kau: "kamu",
  kalian: "kamu",
  beliau: "dia",
  ia: "dia",
  sahabat: "teman",
  kawan: "teman",
  sobat: "teman",
  rekan: "teman",
  ortu: "keluarga",
  ayah: "keluarga",
  ibu: "keluarga",
  medis: "dokter",
  perawat: "dokter",
  keamanan: "polisi",
  aparat: "polisi",
  deaf: "tuli",
  rungu: "tunarungu",
  manusia: "orang",
  pengguna: "orang",
  penyandang: "orang",
  difabel: "disabilitas",

  // Aksi & Kata Kerja
  dapat: "bisa",
  mampu: "bisa",
  sanggup: "bisa",
  ingin: "mau",
  hendak: "mau",
  perlu: "butuh",
  butuhkan: "butuh",
  membutuhkan: "butuh",
  membantu: "bantu",
  dibantu: "bantu",
  tolongin: "tolong",
  berangkat: "pergi",
  menuju: "pergi",
  hadir: "datang",
  tiba: "datang",
  tampak: "lihat",
  pandang: "lihat",
  simak: "dengar",
  ucap: "bicara",
  ngomong: "bicara",
  katakan: "bicara",
  suarakan: "suara",
  membunyikan: "suara",
  bunyi: "suara",
  ketik: "tulis",
  catat: "tulis",
  pelajari: "belajar",
  bekerja: "kerja",
  pekerjaan: "kerja",
  nanti: "tunggu",
  temukan: "cari",
  pencet: "tekan",
  sentuh: "klik",
  menyertakan: "kirim",
  mengirimkan: "kirim",
  berjalan: "jalan",
  melangkah: "jalan",
  stop: "berhenti",
  diam: "berhenti",
  laporkan: "lapor",
  melaporkan: "lapor",
  kontak: "hubungi",
  telepon: "hubungi",
  panggil: "hubungi",

  // Afirmasi, Sifat & Tanya
  iya: "ya",
  setuju: "ya",
  oke: "ya",
  ok: "ya",
  enggak: "tidak",
  gak: "tidak",
  nggak: "tidak",
  bukan: "tidak",
  jangan: "tidak",
  tepat: "benar",
  betul: "benar",
  keliru: "salah",
  bagus: "baik",
  sehat: "baik",
  selamatnya: "aman",
  terlindungi: "aman",
  waspada: "bahaya",
  awas: "bahaya",
  krisis: "darurat",
  genting: "darurat",
  sos: "darurat",
  segera: "cepat",
  lekas: "cepat",
  lambat: "pelan",
  utama: "penting",
  wajib: "penting",
  cuma: "gratis",
  gampang: "mudah",
  luas: "besar",
  mini: "kecil",
  terkini: "baru",
  gimana: "bagaimana",
  mengapa: "kenapa",
  mana: "dimana",

  // Domain diBISAlitas & Landing Page
  app: "aplikasi",
  wadah: "aplikasi",
  web: "platform",
  situs: "platform",
  fiturnya: "fitur",
  tempat: "lokasi",
  posisi: "lokasi",
  alamat: "lokasi",
  gps: "koordinat",
  pemetaan: "peta",
  wilayah: "peta",
  audio: "suara",
  tulisan: "teks",
  kata: "teks",
  kalimat: "teks",
  sibindo: "bisindo",
  info: "informasi",
  kabar: "berita",
  warga: "komunitas",
  inklusif: "aksesibilitas",
  kamera3d: "kamera",
  monitor: "layar",
  tampilan: "layar",
  akurat: "presisi",
  akurasinya: "presisi",
  tunggal: "satu",
  seluruh: "semua",
  kini: "sekarang",
  saat: "sekarang",
  kemandirian: "mandiri",
  cerdaskan: "cerdas",
  pintar: "cerdas",
  berbatas: "batas",
  batasan: "batas",
  terintegrasi: "integrasi",
  mengintegrasikan: "integrasi",
  otomatisasi: "cepat",
  kilat: "cepat",
  respons: "respon",
  merespon: "respon",
  tanggapan: "respon",
  memperingatkan: "peringatan",
  sehatnya: "kesehatan",
  edukasi: "pendidikan",
  belajarnya: "pendidikan",
  netra: "tunanetra",
  daksa: "tunadaksa",
  seharihari: "hari",
  harian: "hari",
  kehidupan: "hidup",
  buatan: "buat",
  dirancang: "buat",
  rancang: "buat",
  membangun: "buat",
  memfasilitasi: "bantu",
  mendukung: "bantu",
  dukungan: "bantu",
  terdepan: "baru",
  modern: "baru",
  kekuatan: "kuat",
  tangguh: "kuat",
  sistematis: "sistem",
  berkomunikasi: "komunikasi",
  melayani: "layanan",
};

/**
 * Lightweight Indonesian Stemmer untuk memetakan kata berimbuhan ke akar kamus BISINDO.
 */
export function resolveBisindoStemOrSynonym(rawWord: string): string | null {
  const cleaned = rawWord.toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (!cleaned) return null;

  // 1. Cek langsung di kamus atau angka atau sinonim
  if (BISINDO_DICTIONARY[cleaned]) return cleaned;
  if (BISINDO_DICTIONARY[cleaned.toUpperCase()]) return cleaned.toUpperCase();
  if (NUMBER_WORD_ALIASES[cleaned]) return NUMBER_WORD_ALIASES[cleaned];
  if (SYNONYM_MAP[cleaned]) return SYNONYM_MAP[cleaned];

  // 2. Strip partikel / akhiran umum Bahasa Indonesia
  const candidates = new Set<string>([cleaned]);
  const suffixes = ["nya", "lah", "kah", "pun", "ku", "mu", "kan", "an", "i"];
  for (const sfx of suffixes) {
    if (cleaned.length > sfx.length + 2 && cleaned.endsWith(sfx)) {
      const sub = cleaned.slice(0, -sfx.length);
      candidates.add(sub);
      // Coba strip akhiran lapis kedua (misal: "mengirimkannya" -> "mengirimkan" -> "mengirim")
      for (const sfx2 of suffixes) {
        if (sub.length > sfx2.length + 2 && sub.endsWith(sfx2)) {
          candidates.add(sub.slice(0, -sfx2.length));
        }
      }
    }
  }

  // 3. Strip awalan (termasuk aturan peluluhan nasal me-/pe-)
  const expanded = new Set<string>(candidates);
  candidates.forEach((word) => {
    const prefixes: Array<[string, string[]]> = [
      ["meny", ["s", ""]],
      ["meng", ["k", "g", ""]],
      ["mem", ["p", "b", ""]],
      ["men", ["t", "d", "c", "j", ""]],
      ["me", [""]],
      ["peny", ["s", ""]],
      ["peng", ["k", "g", ""]],
      ["pem", ["p", "b", ""]],
      ["pen", ["t", "d", ""]],
      ["ber", [""]],
      ["ter", [""]],
      ["per", [""]],
      ["di", [""]],
      ["ke", [""]],
      ["se", [""]],
    ];

    for (const [pfx, replacements] of prefixes) {
      if (word.length > pfx.length + 2 && word.startsWith(pfx)) {
        const tail = word.slice(pfx.length);
        for (const rep of replacements) {
          expanded.add(rep + tail);
        }
      }
    }
  });

  for (const cand of expanded) {
    if (BISINDO_DICTIONARY[cand]) return cand;
    if (SYNONYM_MAP[cand]) return SYNONYM_MAP[cand];
    if (NUMBER_WORD_ALIASES[cand]) return NUMBER_WORD_ALIASES[cand];
  }

  return null;
}

/**
 * Mencari entri kamus BISINDO dari kunci mentah atau kata berimbuhan.
 * Mengembalikan null jika kata benar-benar OOV (harus dieja A-Z).
 */
export function lookupBisindoEntry(signKey: string): BisindoSignEntry | null {
  if (!signKey) return null;
  const trimmed = signKey.trim();
  if (!trimmed) return null;

  if (BISINDO_DICTIONARY[trimmed]) return BISINDO_DICTIONARY[trimmed];

  const upper = trimmed.toUpperCase();
  if (upper.length === 1 && BISINDO_DICTIONARY[upper]) {
    return BISINDO_DICTIONARY[upper];
  }

  const normalizedUnderscore = trimmed.toLowerCase().replace(/[-\s]+/g, "_");
  if (BISINDO_DICTIONARY[normalizedUnderscore]) {
    return BISINDO_DICTIONARY[normalizedUnderscore];
  }

  const resolved = resolveBisindoStemOrSynonym(trimmed);
  if (resolved && BISINDO_DICTIONARY[resolved]) {
    return BISINDO_DICTIONARY[resolved];
  }

  return null;
}

/**
 * Indonesian-to-BISINDO NLP Tokenizer & Auto-Fingerspelling OOV.
 * Menghasilkan antrean token kamus nyata + ejaan jari huruf demi huruf A-Z untuk kata OOV
 * (tanpa pernah menggunakan 1 pose generik palsu).
 */
export function translateTextToBisindoQueue(text: string): BisindoQueueToken[] {
  if (!text || !text.trim()) return [];

  const normalized = text
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return [];

  const rawTokens = normalized.split(" ").filter(Boolean);
  const originalWords = text.trim().split(/\s+/);
  const queue: BisindoQueueToken[] = [];

  let i = 0;
  while (i < rawTokens.length) {
    // 1. Greedy Multi-Word Phrase Match (2-3 kata)
    let matchedPhrase = false;
    for (let len = Math.min(3, rawTokens.length - i); len >= 2; len--) {
      const slice = rawTokens.slice(i, i + len).join(" ");
      const phraseHit = MULTI_WORD_BISINDO_PHRASES.find((p) => p.phrase === slice);
      if (phraseHit) {
        phraseHit.keys.forEach((k) => {
          const entry = BISINDO_DICTIONARY[k];
          if (entry) {
            queue.push({
              key: entry.key,
              displayWord: entry.label,
              label: entry.label,
              isFingerspelling: false,
              sourceWord: slice,
              durationMs: Math.round(entry.durationSec * 1000),
              captionText: entry.label,
            });
          } else if (k === "neutral") {
            queue.push({
              key: "neutral",
              displayWord: "POSISI SIAP",
              label: "POSISI SIAP",
              isFingerspelling: false,
              sourceWord: slice,
              durationMs: 650,
              captionText: "POSISI SIAP",
            });
          }
        });
        i += len;
        matchedPhrase = true;
        break;
      }
    }
    if (matchedPhrase) continue;

    const word = rawTokens[i];
    const displayOrig = (originalWords[i] || word).replace(/[^\w]/g, "") || word;

    // 2. Cek angka numerik murni (0-10 langsung, >10 digit demi digit)
    if (/^\d+$/.test(word)) {
      if (BISINDO_DICTIONARY[word]) {
        const entry = BISINDO_DICTIONARY[word];
        queue.push({
          key: entry.key,
          displayWord: entry.label,
          label: entry.label,
          isFingerspelling: false,
          sourceWord: displayOrig,
          durationMs: Math.round(entry.durationSec * 1000),
          captionText: entry.label,
        });
      } else {
        const digits = word.split("");
        digits.forEach((d, idx) => {
          const entry = BISINDO_DICTIONARY[d];
          if (entry) {
            queue.push({
              key: entry.key,
              displayWord: displayOrig,
              label: entry.label,
              isFingerspelling: true,
              sourceWord: displayOrig,
              letterIndex: idx,
              totalLetters: digits.length,
              durationMs: 440,
              captionText: `${digits.join(" ")} [${d}]`,
            });
          }
        });
      }
      i++;
      continue;
    }

    // 3. Cek kamus + stemmer + sinonim
    const resolvedKey = resolveBisindoStemOrSynonym(word);
    if (resolvedKey && BISINDO_DICTIONARY[resolvedKey]) {
      const entry = BISINDO_DICTIONARY[resolvedKey];
      const isSingleLetter = entry.category === "alphabet";
      queue.push({
        key: entry.key,
        displayWord: entry.label,
        label: entry.label,
        isFingerspelling: isSingleLetter,
        sourceWord: displayOrig,
        letterIndex: isSingleLetter ? 0 : undefined,
        totalLetters: isSingleLetter ? 1 : undefined,
        durationMs: Math.round(entry.durationSec * 1000),
        captionText: entry.label,
      });
      i++;
      continue;
    }

    // 4. Auto-Fingerspelling OOV (Out-of-Vocabulary): pecah huruf A-Z satu per satu (~0.42s/huruf)
    const letters = word.toUpperCase().replace(/[^A-Z0-9]/g, "").split("");
    const spaced = letters.join(" ");
    letters.forEach((ch, idx) => {
      const entry = BISINDO_DICTIONARY[ch];
      if (entry) {
        queue.push({
          key: entry.key,
          displayWord: displayOrig.toUpperCase(),
          label: `${displayOrig.toUpperCase()} (${ch})`,
          isFingerspelling: true,
          sourceWord: displayOrig.toUpperCase(),
          letterIndex: idx,
          totalLetters: letters.length,
          durationMs: 420,
          captionText: `${spaced} [${ch}]`,
        });
      }
    });

    i++;
  }

  return queue;
}
