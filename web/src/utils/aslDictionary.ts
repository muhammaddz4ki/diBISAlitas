/**
 * INTERNATIONAL ASL DICTIONARY, ENGLISH NLP TOKENIZER & CC0 MOCAP REGISTRY
 *
 * Mendukung bahasa isyarat internasional (American Sign Language / ASL) pada
 * Avatar 3D Rian POLMAN:
 * - 136 klip Motion Capture asli berlisensi CC0 (Studio Galt Sign Language Mocap Archive):
 *   26 huruf fingerspelling ASL (A-Z), 11 angka (0-10), dan ~99 kosakata inti internasional.
 * - Kamus parametrik 5-parameter ASL autentik untuk kata inti internasional tambahan
 *   (THANK YOU, HELP, YES, NO, SORRY, DEAF, EMERGENCY, DOCTOR, WATER, I LOVE YOU, dll.)
 * - English NLP Tokenizer, Stemmer, Synonym Resolver & Auto-Fingerspelling A-Z.
 */

import type {
  BisindoSignEntry,
  BisindoQueueToken,
  HandshapeId,
  LocationId,
  OrientationId,
  MovementPatternId,
  NmmTypeId,
  ArmCharPose,
} from "./bisindoDictionary";
import type { MocapClipData, RianSkeletalController } from "./rianSkeletalEngine";
import {
  ensureDynamicManifestLoaded,
  getDynamicManifestClipUrl,
  registerDynamicClipsOnController,
} from "./mocapManifestRegistry";

export type SignLanguageMode = "bisindo" | "asl";

const REST_RIGHT: ArmCharPose = {
  arm: [-0.10, 0.06, 0.58],
  foreArm: [-0.36, 0.14, 0.14],
  hand: [0.0, 0.10, 0.0],
};

const REST_LEFT: ArmCharPose = {
  arm: [-0.10, -0.06, -0.58],
  foreArm: [-0.36, -0.14, -0.14],
  hand: [0.0, -0.10, 0.0],
};

function aslOrient(orientation: OrientationId, side: "Right" | "Left"): [number, number, number] {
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

function aslLocation(loc: LocationId, orientation: OrientationId, side: "Right" | "Left"): ArmCharPose {
  const handOrient = aslOrient(orientation, side);
  const s = side === "Right" ? 1 : -1;
  if (loc === "NEUTRAL_REST") return side === "Right" ? REST_RIGHT : REST_LEFT;
  switch (loc) {
    case "CHEST_CENTER":
      return side === "Right" ? { arm: [-0.66, 0.28, 0.52], foreArm: [-1.28, 0.48, 0.18], hand: handOrient } : REST_LEFT;
    case "CHEST_HIGH":
      return side === "Right" ? { arm: [-0.82, 0.24, 0.48], foreArm: [-1.42, 0.42, 0.16], hand: handOrient } : REST_LEFT;
    case "CHEST_WIDE":
      return side === "Right" ? { arm: [-0.72, -0.05, 0.36], foreArm: [-1.25, 0.15, 0.18], hand: handOrient } : REST_LEFT;
    case "CHIN_MOUTH":
      return side === "Right" ? { arm: [-0.94, 0.26, 0.45], foreArm: [-1.58, 0.42, 0.12], hand: handOrient } : REST_LEFT;
    case "TEMPLE_HEAD":
      return side === "Right" ? { arm: [-1.04, 0.06, 0.24], foreArm: [-1.52, 0.24, 0.18], hand: handOrient } : REST_LEFT;
    case "SHOULDER_RIGHT":
      return side === "Right" ? { arm: [-0.86, -0.12, 0.25], foreArm: [-1.48, 0.15, 0.22], hand: handOrient } : REST_LEFT;
    case "SHOULDER_FRONT":
      return side === "Right" ? { arm: [-0.78, 0.08, 0.42], foreArm: [-1.38, 0.22, 0.18], hand: handOrient } : REST_LEFT;
    case "TWO_HAND_SYMMETRIC":
      return { arm: [-0.74, 0.22 * s, 0.50 * s], foreArm: [-1.32, 0.36 * s, 0.18 * s], hand: handOrient };
    case "TWO_HAND_PAIRED":
      return side === "Right"
        ? { arm: [-0.76, 0.34, 0.54], foreArm: [-1.36, 0.56, 0.16], hand: handOrient }
        : { arm: [-0.70, -0.30, -0.52], foreArm: [-1.28, -0.48, -0.16], hand: aslOrient("PALM_UP", "Left") };
    case "TWO_HAND_OPPOSED":
      return { arm: [-0.78, 0.10 * s, 0.42 * s], foreArm: [-1.34, 0.26 * s, 0.20 * s], hand: handOrient };
  }
}

function makeAslEntry(partial: {
  key: string;
  label: string;
  category: BisindoSignEntry["category"];
  twoHanded: boolean;
  rightHandshape: HandshapeId;
  leftHandshape: HandshapeId;
  location: LocationId;
  orientation: OrientationId;
  movement: MovementPatternId;
  amplitude?: number;
  cycles?: number;
  nmm?: NmmTypeId;
  durationSec?: number;
  description: string;
}): BisindoSignEntry {
  return {
    key: partial.key,
    label: partial.label,
    category: partial.category,
    twoHanded: partial.twoHanded,
    rightHandshape: partial.rightHandshape,
    leftHandshape: partial.leftHandshape,
    location: partial.location,
    orientation: partial.orientation,
    rightArmPose: aslLocation(partial.location, partial.orientation, "Right"),
    leftArmPose: partial.twoHanded ? aslLocation(partial.location, partial.orientation, "Left") : REST_LEFT,
    movement: {
      pattern: partial.movement,
      amplitude: partial.amplitude ?? 0.15,
      cycles: partial.cycles ?? 1,
    },
    nmm: { type: partial.nmm ?? "neutral" },
    durationSec: partial.durationSec ?? 1.15,
    description: partial.description,
  };
}

/**
 * Daftar kunci yang memiliki klip Motion Capture asli (CC0 Studio Galt) di /motions/asl/.
 */
export const ASL_MOCAP_FILES: Record<string, string> = {
  // Alphabet A-Z (CC0 ASL Fingerspelling Mocap)
  A: "/motions/asl/fs_A.json",
  B: "/motions/asl/fs_B.json",
  C: "/motions/asl/fs_C.json",
  D: "/motions/asl/fs_D.json",
  E: "/motions/asl/fs_E.json",
  F: "/motions/asl/fs_F.json",
  G: "/motions/asl/fs_G.json",
  H: "/motions/asl/fs_H.json",
  I: "/motions/asl/fs_I.json",
  J: "/motions/asl/fs_J.json",
  K: "/motions/asl/fs_K.json",
  L: "/motions/asl/fs_L.json",
  M: "/motions/asl/fs_M.json",
  N: "/motions/asl/fs_N.json",
  O: "/motions/asl/fs_O.json",
  P: "/motions/asl/fs_P.json",
  Q: "/motions/asl/fs_Q.json",
  R: "/motions/asl/fs_R.json",
  S: "/motions/asl/fs_S.json",
  T: "/motions/asl/fs_T.json",
  U: "/motions/asl/fs_U.json",
  V: "/motions/asl/fs_V.json",
  W: "/motions/asl/fs_W.json",
  X: "/motions/asl/fs_X.json",
  Y: "/motions/asl/fs_Y.json",
  Z: "/motions/asl/fs_Z.json",
  // Numbers 0-10 (CC0 ASL Mocap)
  "0": "/motions/asl/fs_0.json",
  "1": "/motions/asl/fs_1.json",
  "2": "/motions/asl/fs_2.json",
  "3": "/motions/asl/fs_3.json",
  "4": "/motions/asl/fs_4.json",
  "5": "/motions/asl/fs_5.json",
  "6": "/motions/asl/fs_6.json",
  "7": "/motions/asl/fs_7.json",
  "8": "/motions/asl/fs_8.json",
  "9": "/motions/asl/fs_9.json",
  "10": "/motions/asl/fs_10.json",
  // Curated International Words (CC0 Studio Galt Mocap)
  alert: "/motions/asl/w_alert.json",
  and: "/motions/asl/w_and.json",
  answer: "/motions/asl/w_answer.json",
  any: "/motions/asl/w_any.json",
  app: "/motions/asl/w_app.json",
  applause: "/motions/asl/w_applause.json",
  appointment: "/motions/asl/w_appointment.json",
  area: "/motions/asl/w_area.json",
  arrive: "/motions/asl/w_arrive.json",
  ask: "/motions/asl/w_ask.json",
  ask_you: "/motions/asl/w_ask_you.json",
  assist: "/motions/asl/w_assist.json",
  attention: "/motions/asl/w_attention.json",
  baby: "/motions/asl/w_baby.json",
  back: "/motions/asl/w_back.json",
  bad: "/motions/asl/w_bad.json",
  balance: "/motions/asl/w_balance.json",
  bank: "/motions/asl/w_bank.json",
  bathroom: "/motions/asl/w_bathroom.json",
  because: "/motions/asl/w_because.json",
  bed: "/motions/asl/w_bed.json",
  before: "/motions/asl/w_before.json",
  begin: "/motions/asl/w_begin.json",
  behind: "/motions/asl/w_behind.json",
  beloved: "/motions/asl/w_beloved.json",
  best: "/motions/asl/w_best.json",
  better: "/motions/asl/w_better.json",
  between: "/motions/asl/w_between.json",
  blind: "/motions/asl/w_blind.json",
  body: "/motions/asl/w_body.json",
  book: "/motions/asl/w_book.json",
  both: "/motions/asl/w_both.json",
  brainstorm: "/motions/asl/w_brainstorm.json",
  brand_new: "/motions/asl/w_brand_new.json",
  breathe: "/motions/asl/w_breathe.json",
  bridge: "/motions/asl/w_bridge.json",
  bright: "/motions/asl/w_bright.json",
  bring: "/motions/asl/w_bring.json",
  browse_website: "/motions/asl/w_browse_website.json",
  bus: "/motions/asl/w_bus.json",
  busy: "/motions/asl/w_busy.json",
  but: "/motions/asl/w_but.json",
  buy: "/motions/asl/w_buy.json",
  bye: "/motions/asl/w_bye.json",
  call_phone: "/motions/asl/w_call_phone.json",
  calm: "/motions/asl/w_calm.json",
  camera: "/motions/asl/w_camera.json",
  camera_video: "/motions/asl/w_camera_video.json",
  carefully: "/motions/asl/w_carefully.json",
  caregiver: "/motions/asl/w_caregiver.json",
  change_adapt: "/motions/asl/w_change_adapt.json",
  chat: "/motions/asl/w_chat.json",
  check: "/motions/asl/w_check.json",
  child: "/motions/asl/w_child.json",
  city: "/motions/asl/w_city.json",
  class: "/motions/asl/w_class.json",
  clean: "/motions/asl/w_clean.json",
  clear: "/motions/asl/w_clear.json",
  close: "/motions/asl/w_close.json",
  close_friend: "/motions/asl/w_close_friend.json",
  cold: "/motions/asl/w_cold.json",
  color: "/motions/asl/w_color.json",
  come: "/motions/asl/w_come.json",
  come_together: "/motions/asl/w_come_together.json",
  communicate: "/motions/asl/w_communicate.json",
  community: "/motions/asl/w_community.json",
  compare: "/motions/asl/w_compare.json",
  complete: "/motions/asl/w_complete.json",
  computer: "/motions/asl/w_computer.json",
  confirm: "/motions/asl/w_confirm.json",
  connect: "/motions/asl/w_connect.json",
  contact: "/motions/asl/w_contact.json",
  continue: "/motions/asl/w_continue.json",
  control: "/motions/asl/w_control.json",
  copy: "/motions/asl/w_copy.json",
  cost: "/motions/asl/w_cost.json",
  count: "/motions/asl/w_count.json",
  country: "/motions/asl/w_country.json",
  create: "/motions/asl/w_create.json",
  critical_thinking: "/motions/asl/w_critical_thinking.json",
  cross: "/motions/asl/w_cross.json",
  crowd_people: "/motions/asl/w_crowd_people.json",
  cut: "/motions/asl/w_cut.json",
  deep: "/motions/asl/w_deep.json",
  delay: "/motions/asl/w_delay.json",
  delete: "/motions/asl/w_delete.json",
  deliver: "/motions/asl/w_deliver.json",
  depend: "/motions/asl/w_depend.json",
  describe: "/motions/asl/w_describe.json",
  design: "/motions/asl/w_design.json",
  develop: "/motions/asl/w_develop.json",
  different: "/motions/asl/w_different.json",
  difficult: "/motions/asl/w_difficult.json",
  direct: "/motions/asl/w_direct.json",
  direction: "/motions/asl/w_direction.json",
  disability: "/motions/asl/w_disability.json",
  early: "/motions/asl/w_early.json",
  easy: "/motions/asl/w_easy.json",
  eat: "/motions/asl/w_eat.json",
  equal: "/motions/asl/w_equal.json",
  equal_status: "/motions/asl/w_equal_status.json",
  everyone: "/motions/asl/w_everyone.json",
  future: "/motions/asl/w_future.json",
  hello: "/motions/asl/w_hello.json",
  my: "/motions/asl/w_my.json",
  my_name_is: "/motions/asl/w_my_name_is.json",
  open: "/motions/asl/w_open.json",
  please: "/motions/asl/w_please.json",
  smart: "/motions/asl/w_smart.json",
  this: "/motions/asl/w_this.json",
  where: "/motions/asl/w_where.json",
  which: "/motions/asl/w_which.json",
  work: "/motions/asl/w_work.json",
  you: "/motions/asl/w_you.json",
};

/**
 * Kamus Parametrik ASL Pelengkap untuk kosakata inti internasional & fallback saat offline.
 */
export const ASL_DICTIONARY: Record<string, BisindoSignEntry> = {};

const ASL_PARAMETRIC_ENTRIES: BisindoSignEntry[] = [
  makeAslEntry({
    key: "thank_you",
    label: "THANK YOU",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: "PUSH_FORWARD",
    amplitude: 0.24,
    nmm: "affirmation",
    durationSec: 1.15,
    description: "ASL Thank You: flat hand moves forward from chin toward listener",
  }),
  makeAslEntry({
    key: "help",
    label: "HELP",
    category: "verb",
    twoHanded: true,
    rightHandshape: "THUMB_UP",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_SIDE",
    movement: "VERTICAL_PUMP",
    amplitude: 0.16,
    nmm: "empathy",
    durationSec: 1.15,
    description: "ASL Help: A-thumbs-up hand resting on flat open palm lifting upward",
  }),
  makeAslEntry({
    key: "yes",
    label: "YES",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "FIST",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: "VERTICAL_PUMP",
    amplitude: 0.18,
    cycles: 2,
    nmm: "affirmation",
    durationSec: 1.0,
    description: "ASL Yes: closed S-fist nodding firmly at wrist",
  }),
  makeAslEntry({
    key: "no",
    label: "NO",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "OK_PINCH",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: "DOUBLE_TAP",
    amplitude: 0.14,
    cycles: 2,
    nmm: "negation",
    durationSec: 1.0,
    description: "ASL No: index and middle fingers snapping onto thumb with head shake",
  }),
  makeAslEntry({
    key: "sorry",
    label: "SORRY",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "FIST",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_IN",
    movement: "CIRCLE_SWEEP",
    amplitude: 0.16,
    cycles: 2,
    nmm: "empathy",
    durationSec: 1.2,
    description: "ASL Sorry: A-fist circling clockwise over chest",
  }),
  makeAslEntry({
    key: "deaf",
    label: "DEAF",
    category: "domain",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: "DOUBLE_TAP",
    amplitude: 0.12,
    nmm: "neutral",
    durationSec: 1.1,
    description: "ASL Deaf: index finger touches near ear then chin",
  }),
  makeAslEntry({
    key: "good",
    label: "GOOD",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: "PUSH_FORWARD",
    amplitude: 0.20,
    nmm: "affirmation",
    durationSec: 1.05,
    description: "ASL Good: flat palm moves down and forward from chin",
  }),
  makeAslEntry({
    key: "stop",
    label: "STOP",
    category: "verb",
    twoHanded: true,
    rightHandshape: "FOUR_FINGERS",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_SIDE",
    movement: "DOUBLE_TAP",
    amplitude: 0.14,
    nmm: "urgent",
    durationSec: 0.95,
    description: "ASL Stop: flat knife edge chops cleanly onto open supporting palm",
  }),
  makeAslEntry({
    key: "wait",
    label: "WAIT",
    category: "verb",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: "WAVE_LATERAL",
    amplitude: 0.12,
    cycles: 2,
    nmm: "neutral",
    durationSec: 1.15,
    description: "ASL Wait: open palms fluttering fingers in front of chest",
  }),
  makeAslEntry({
    key: "emergency",
    label: "EMERGENCY",
    category: "domain",
    twoHanded: false,
    rightHandshape: "C_CURVE",
    leftHandshape: "RELAXED",
    location: "CHEST_HIGH",
    orientation: "PALM_OUT",
    movement: "SHAKE_NEGATE",
    amplitude: 0.24,
    cycles: 2,
    nmm: "urgent",
    durationSec: 1.05,
    description: "ASL Emergency: E-hand shaking urgently side-to-side at shoulder height",
  }),
  makeAslEntry({
    key: "water",
    label: "WATER",
    category: "domain",
    twoHanded: false,
    rightHandshape: "W_SHAPE",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: "DOUBLE_TAP",
    amplitude: 0.10,
    cycles: 2,
    nmm: "neutral",
    durationSec: 1.05,
    description: "ASL Water: W-handshape tapping chin twice",
  }),
  makeAslEntry({
    key: "drink",
    label: "DRINK",
    category: "verb",
    twoHanded: false,
    rightHandshape: "C_CURVE",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_SIDE",
    movement: "PULL_INWARD",
    amplitude: 0.18,
    nmm: "neutral",
    durationSec: 1.05,
    description: "ASL Drink: C-hand tilting toward mouth like holding a cup",
  }),
  makeAslEntry({
    key: "doctor",
    label: "DOCTOR",
    category: "domain",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: "DOUBLE_TAP",
    amplitude: 0.10,
    cycles: 2,
    nmm: "neutral",
    durationSec: 1.15,
    description: "ASL Doctor: tapping pulse on opposite inner wrist",
  }),
  makeAslEntry({
    key: "hospital",
    label: "HOSPITAL",
    category: "domain",
    twoHanded: false,
    rightHandshape: "VICTORY_V",
    leftHandshape: "RELAXED",
    location: "SHOULDER_RIGHT",
    orientation: "PALM_IN",
    movement: "CURVE_ARC_Z",
    amplitude: 0.14,
    nmm: "neutral",
    durationSec: 1.15,
    description: "ASL Hospital: H-fingers drawing a medical cross on upper arm",
  }),
  makeAslEntry({
    key: "family",
    label: "FAMILY",
    category: "pronoun",
    twoHanded: true,
    rightHandshape: "OK_PINCH",
    leftHandshape: "OK_PINCH",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_OUT",
    movement: "CIRCLE_SWEEP",
    amplitude: 0.18,
    nmm: "affirmation",
    durationSec: 1.2,
    description: "ASL Family: two F-hands sweeping outward to form a circle",
  }),
  makeAslEntry({
    key: "understand",
    label: "UNDERSTAND",
    category: "verb",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: "VERTICAL_PUMP",
    amplitude: 0.14,
    nmm: "affirmation",
    durationSec: 1.05,
    description: "ASL Understand: index finger flicking upward near forehead",
  }),
  makeAslEntry({
    key: "want",
    label: "WANT",
    category: "verb",
    twoHanded: true,
    rightHandshape: "CLAW",
    leftHandshape: "CLAW",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: "PULL_INWARD",
    amplitude: 0.18,
    nmm: "neutral",
    durationSec: 1.05,
    description: "ASL Want: clawed hands pulling inward toward torso",
  }),
  makeAslEntry({
    key: "need",
    label: "NEED",
    category: "verb",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_OUT",
    movement: "VERTICAL_PUMP",
    amplitude: 0.16,
    nmm: "neutral",
    durationSec: 1.0,
    description: "ASL Need: bent X-index nodding downward forcefully",
  }),
  makeAslEntry({
    key: "learn",
    label: "LEARN",
    category: "verb",
    twoHanded: true,
    rightHandshape: "FLAT_O",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_IN",
    movement: "PULL_INWARD",
    amplitude: 0.18,
    nmm: "neutral",
    durationSec: 1.15,
    description: "ASL Learn: lifting knowledge from open palm up to forehead",
  }),
  makeAslEntry({
    key: "work",
    label: "WORK",
    category: "verb",
    twoHanded: true,
    rightHandshape: "FIST",
    leftHandshape: "FIST",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: "DOUBLE_TAP",
    amplitude: 0.12,
    cycles: 2,
    nmm: "neutral",
    durationSec: 1.05,
    description: "ASL Work: S-fists tapping wrist area twice",
  }),
  makeAslEntry({
    key: "i_love_you",
    label: "I LOVE YOU",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "HORNS",
    leftHandshape: "RELAXED",
    location: "SHOULDER_FRONT",
    orientation: "PALM_OUT",
    movement: "WAVE_LATERAL",
    amplitude: 0.12,
    nmm: "empathy",
    durationSec: 1.25,
    description: "ASL I Love You (ILY): thumb, index, and pinky extended facing outward",
  }),
  makeAslEntry({
    key: "welcome",
    label: "WELCOME",
    category: "greeting",
    twoHanded: false,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "RELAXED",
    location: "CHEST_WIDE",
    orientation: "PALM_UP",
    movement: "PULL_INWARD",
    amplitude: 0.22,
    nmm: "greeting",
    durationSec: 1.15,
    description: "ASL Welcome: open hand sweeping smoothly inward toward chest",
  }),
  makeAslEntry({
    key: "accessibility",
    label: "ACCESSIBILITY",
    category: "domain",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_OUT",
    movement: "URGENT_SPREAD",
    amplitude: 0.18,
    nmm: "affirmation",
    durationSec: 1.2,
    description: "ASL Accessibility / Inclusion: open welcoming gesture across signing space",
  }),
  makeAslEntry({
    key: "i",
    label: "I / ME",
    category: "pronoun",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_IN",
    movement: "STATIC_HOLD",
    amplitude: 0.05,
    nmm: "neutral",
    durationSec: 0.85,
    description: "ASL I / Me: index finger pointing gently to center chest",
  }),
  makeAslEntry({
    key: "who",
    label: "WHO",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "RELAXED",
    location: "CHIN_MOUTH",
    orientation: "PALM_IN",
    movement: "CIRCLE_SWEEP",
    amplitude: 0.10,
    nmm: "question",
    durationSec: 1.0,
    description: "ASL Who: index circling lightly around lips with brow furrow",
  }),
  makeAslEntry({
    key: "what",
    label: "WHAT",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_UP",
    movement: "SHAKE_NEGATE",
    amplitude: 0.16,
    nmm: "question",
    durationSec: 1.0,
    description: "ASL What: both open palms upturned shaking lightly with questioning expression",
  }),
  makeAslEntry({
    key: "when",
    label: "WHEN",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_IN",
    movement: "CIRCLE_SWEEP",
    amplitude: 0.12,
    nmm: "question",
    durationSec: 1.05,
    description: "ASL When: right index circling and landing onto left index tip",
  }),
  makeAslEntry({
    key: "why",
    label: "WHY",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "VICTORY_V",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: "PULL_INWARD",
    amplitude: 0.14,
    nmm: "question",
    durationSec: 1.05,
    description: "ASL Why: hand moves outward from forehead into Y-shape",
  }),
  makeAslEntry({
    key: "how",
    label: "HOW",
    category: "adjective_question",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "BENT_B",
    location: "TWO_HAND_OPPOSED",
    orientation: "PALM_IN",
    movement: "PUSH_FORWARD",
    amplitude: 0.14,
    nmm: "question",
    durationSec: 1.05,
    description: "ASL How: curved backs of hands rolling forward to palm-up",
  }),
  makeAslEntry({
    key: "morning",
    label: "MORNING",
    category: "greeting",
    twoHanded: true,
    rightHandshape: "OPEN_PALM",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_IN",
    movement: "VERTICAL_PUMP",
    amplitude: 0.18,
    nmm: "greeting",
    durationSec: 1.15,
    description: "ASL Morning: sun rising up from crooked elbow arm",
  }),
  makeAslEntry({
    key: "night",
    label: "NIGHT",
    category: "greeting",
    twoHanded: true,
    rightHandshape: "BENT_B",
    leftHandshape: "OPEN_PALM",
    location: "TWO_HAND_PAIRED",
    orientation: "PALM_DOWN",
    movement: "VERTICAL_PUMP",
    amplitude: 0.14,
    nmm: "neutral",
    durationSec: 1.1,
    description: "ASL Night: curved right hand arching down over left arm",
  }),
  makeAslEntry({
    key: "smart",
    label: "SMART",
    category: "adjective_question",
    twoHanded: false,
    rightHandshape: "BENT_B",
    leftHandshape: "RELAXED",
    location: "TEMPLE_HEAD",
    orientation: "PALM_IN",
    movement: "PUSH_FORWARD",
    amplitude: 0.16,
    nmm: "affirmation",
    durationSec: 1.0,
    description: "ASL Smart: bent finger flicking forward from forehead",
  }),
  makeAslEntry({
    key: "independent",
    label: "INDEPENDENT",
    category: "domain",
    twoHanded: false,
    rightHandshape: "PINKY_I",
    leftHandshape: "RELAXED",
    location: "CHEST_CENTER",
    orientation: "PALM_OUT",
    movement: "VERTICAL_PUMP",
    amplitude: 0.16,
    nmm: "affirmation",
    durationSec: 1.05,
    description: "ASL Independent: I-hand lifting cleanly forward with upright posture",
  }),
  makeAslEntry({
    key: "safe",
    label: "SAFE",
    category: "domain",
    twoHanded: true,
    rightHandshape: "FIST",
    leftHandshape: "FIST",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_OUT",
    movement: "URGENT_SPREAD",
    amplitude: 0.18,
    nmm: "affirmation",
    durationSec: 1.1,
    description: "ASL Safe: crossed S-fists uncrossing outward at chest",
  }),
  makeAslEntry({
    key: "sign",
    label: "SIGN LANGUAGE",
    category: "domain",
    twoHanded: true,
    rightHandshape: "INDEX_POINT",
    leftHandshape: "INDEX_POINT",
    location: "TWO_HAND_SYMMETRIC",
    orientation: "PALM_IN",
    movement: "ALTERNATE_MARCH",
    amplitude: 0.18,
    cycles: 2,
    nmm: "neutral",
    durationSec: 1.2,
    description: "ASL Sign: both index fingers cycling alternating circles toward speaker",
  }),
];

// Pastikan handshape fallback valid untuk emergency
ASL_PARAMETRIC_ENTRIES.forEach((e) => {
  if ((e.rightHandshape as string) === "E_CLAW") e.rightHandshape = "CLAW";
  ASL_DICTIONARY[e.key] = e;
});

// Daftarkan juga kunci StudioGalt CC0 mocap ke ASL_DICTIONARY sebagai fallback parametrik
Object.keys(ASL_MOCAP_FILES).forEach((k) => {
  if (!ASL_DICTIONARY[k]) {
    const isLetter = /^[A-Z0-9]+$/.test(k);
    ASL_DICTIONARY[k] = makeAslEntry({
      key: k,
      label: k.replace(/_/g, " ").toUpperCase(),
      category: isLetter ? (/^\d+$/.test(k) ? "number" : "alphabet") : "domain",
      twoHanded: false,
      rightHandshape: isLetter ? "INDEX_POINT" : "OPEN_PALM",
      leftHandshape: "RELAXED",
      location: "SHOULDER_FRONT",
      orientation: "PALM_OUT",
      movement: "STATIC_HOLD",
      amplitude: 0.08,
      durationSec: isLetter ? 0.55 : 1.35,
      description: `ASL International (Studio Galt CC0 Mocap): ${k.replace(/_/g, " ")}`,
    });
  }
});

const ASL_PHRASES: Array<{ phrase: string; keys: string[]; label?: string; wordLabels?: string[] }> = [
  { phrase: "thank you", keys: ["thank_you"], label: "THANK YOU" },
  { phrase: "thank you very much", keys: ["thank_you"], label: "THANK YOU VERY MUCH" },
  { phrase: "i love you", keys: ["i_love_you"], label: "I LOVE YOU" },
  { phrase: "my name is", keys: ["my_name_is"], label: "MY NAME IS" },
  { phrase: "close friend", keys: ["close_friend"], label: "CLOSE FRIEND" },
  { phrase: "call phone", keys: ["call_phone"], label: "CALL PHONE" },
  { phrase: "sign language", keys: ["sign"], label: "SIGN LANGUAGE" },
  { phrase: "social impact and inclusivity", keys: ["crowd_people", "change_adapt", "come_together"], wordLabels: ["SOCIAL", "IMPACT", "INCLUSIVITY"] },
  { phrase: "social impact inclusivity", keys: ["crowd_people", "change_adapt", "come_together"], wordLabels: ["SOCIAL", "IMPACT", "INCLUSIVITY"] },
  { phrase: "social impact", keys: ["crowd_people", "change_adapt"], wordLabels: ["SOCIAL", "IMPACT"] },
  { phrase: "smart accessibility", keys: ["smart", "accessibility"], wordLabels: ["SMART", "ACCESSIBILITY"] },
  { phrase: "limitless independence", keys: ["everyone", "independent"], wordLabels: ["LIMITLESS", "INDEPENDENCE"] },
  { phrase: "artificial intelligence", keys: ["computer", "critical_thinking"], wordLabels: ["ARTIFICIAL", "INTELLIGENCE"] },
  { phrase: "ai inclusivity platform", keys: ["computer", "come_together", "app"], wordLabels: ["AI", "INCLUSIVITY", "PLATFORM"] },
  { phrase: "good morning", keys: ["good", "morning"], wordLabels: ["GOOD", "MORNING"] },
  { phrase: "good night", keys: ["good", "night"], wordLabels: ["GOOD", "NIGHT"] },
  { phrase: "terima kasih", keys: ["thank_you"], label: "THANK YOU" },
  { phrase: "apa kabar", keys: ["hello", "you"], label: "HOW ARE YOU" },
  { phrase: "pasti bisa", keys: ["confirm", "yes"], wordLabels: ["DEFINITELY", "YES"] },
  { phrase: "aksesibilitas cerdas", keys: ["accessibility", "smart"], wordLabels: ["ACCESSIBILITY", "SMART"] },
  { phrase: "kemandirian tanpa batas", keys: ["independent", "future"], wordLabels: ["INDEPENDENCE", "FUTURE"] },
];

const ENGLISH_SYNONYM_MAP: Record<string, string> = {
  hi: "hello",
  hey: "hello",
  greetings: "hello",
  welcome: "hello",
  goodbye: "bye",
  thanks: "thank_you",
  thank: "thank_you",
  thankful: "thank_you",
  thx: "thank_you",
  grateful: "thank_you",
  apologize: "sorry",
  apology: "sorry",
  assist: "assist",
  assistance: "assist",
  aid: "assist",
  helping: "help",
  helped: "help",
  support: "assist",
  empower: "change_adapt",
  empowering: "change_adapt",
  empowerment: "change_adapt",
  impact: "change_adapt",
  change: "change_adapt",
  adapt: "change_adapt",
  transform: "change_adapt",
  innovation: "create",
  innovative: "create",
  disabled: "disability",
  disabilities: "disability",
  handicap: "disability",
  impairment: "disability",
  visually: "blind",
  hearing: "deaf",
  warning: "alert",
  danger: "alert",
  sos: "emergency",
  urgent: "emergency",
  critical: "emergency",
  medic: "doctor",
  nurse: "doctor",
  clinic: "hospital",
  restroom: "bathroom",
  toilet: "bathroom",
  wc: "bathroom",
  hungry: "eat",
  food: "eat",
  meal: "eat",
  thirsty: "drink",
  hydration: "water",
  social: "crowd_people",
  society: "community",
  public: "crowd_people",
  humans: "crowd_people",
  human: "crowd_people",
  people: "crowd_people",
  community: "community",
  inclusivity: "come_together",
  inclusive: "come_together",
  inclusion: "come_together",
  include: "come_together",
  together: "come_together",
  unity: "come_together",
  accessible: "accessibility",
  access: "open",
  equal: "equal_status",
  equality: "equal_status",
  fair: "equal_status",
  ecosystem: "community",
  platform: "app",
  application: "app",
  software: "app",
  website: "browse_website",
  web: "browse_website",
  portal: "browse_website",
  computer: "computer",
  technology: "computer",
  tech: "computer",
  digital: "computer",
  ai: "computer",
  intelligent: "smart",
  intelligence: "critical_thinking",
  genius: "smart",
  clever: "smart",
  think: "critical_thinking",
  thinking: "critical_thinking",
  idea: "brainstorm",
  ideas: "brainstorm",
  video: "camera_video",
  visual: "camera_video",
  new: "brand_new",
  modern: "brand_new",
  love: "beloved",
  independence: "independent",
  autonomy: "independent",
  limitless: "everyone",
  unlimited: "everyone",
  everyone: "everyone",
  all: "everyone",
  free: "everyone",
  working: "work",
  service: "work",
  services: "work",
  feature: "design",
  features: "design",
  learn: "critical_thinking",
  education: "critical_thinking",
  understand: "confirm",
  ok: "yes",
  okay: "yes",
  agree: "yes",
  correct: "confirm",
  true: "confirm",
  nope: "no",
  not: "no",
  dont: "no",
  cannot: "no",
  cant: "no",
  me: "i",
  im: "i",
  myself: "my",
  your: "you",
  yours: "you",
  friend: "close_friend",
  friends: "close_friend",
  parent: "caregiver",
  guardian: "caregiver",
  talk: "communicate",
  speak: "communicate",
  speaking: "communicate",
  conversation: "chat",
  navigation: "direction",
  navigate: "direction",
  locate: "where",
  location: "area",
  safety: "safe",
  secure: "safe",
  calmly: "calm",
  // Jembatan Indonesia -> ASL jika teks input masih berbahasa Indonesia
  halo: "hello",
  selamat: "hello",
  tolong: "help",
  bantu: "help",
  bantuan: "assist",
  maaf: "sorry",
  ya: "yes",
  tidak: "no",
  bisa: "confirm",
  disabilitas: "disability",
  tunanetra: "blind",
  tunarungu: "deaf",
  tuli: "deaf",
  aksesibilitas: "accessibility",
  cerdas: "smart",
  mandiri: "independent",
  darurat: "emergency",
  keluarga: "family",
  dokter: "doctor",
  rumah: "family",
  saya: "i",
  kamu: "you",
  terimakasih: "thank_you",
};

const STOPWORDS_EN = new Set(["the", "a", "an", "is", "are", "am", "was", "were", "to", "of", "in", "on", "for", "with", "at", "by"]);

export function resolveAslWord(rawWord: string): string | null {
  const cleaned = rawWord.toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (!cleaned) return null;

  if (ASL_MOCAP_FILES[cleaned] || ASL_DICTIONARY[cleaned]) return cleaned;
  if (ASL_MOCAP_FILES[cleaned.toUpperCase()]) return cleaned.toUpperCase();
  if (ENGLISH_SYNONYM_MAP[cleaned]) return ENGLISH_SYNONYM_MAP[cleaned];

  // Lightweight English suffix stemming
  const suffixes = ["ing", "ed", "es", "s", "ly", "er", "ment", "tion"];
  for (const sfx of suffixes) {
    if (cleaned.length > sfx.length + 2 && cleaned.endsWith(sfx)) {
      const stem = cleaned.slice(0, -sfx.length);
      if (ASL_MOCAP_FILES[stem] || ASL_DICTIONARY[stem]) return stem;
      if (ENGLISH_SYNONYM_MAP[stem]) return ENGLISH_SYNONYM_MAP[stem];
      // e.g. creating -> create
      const stemE = stem + "e";
      if (ASL_MOCAP_FILES[stemE] || ASL_DICTIONARY[stemE]) return stemE;
    }
  }
  return null;
}

export function lookupAslEntry(signKey: string): BisindoSignEntry | null {
  if (!signKey) return null;
  const trimmed = signKey.trim();
  if (!trimmed) return null;

  if (ASL_DICTIONARY[trimmed]) return ASL_DICTIONARY[trimmed];
  const upper = trimmed.toUpperCase();
  if (upper.length <= 2 && ASL_DICTIONARY[upper]) return ASL_DICTIONARY[upper];
  const norm = trimmed.toLowerCase().replace(/[-\s]+/g, "_");
  if (ASL_DICTIONARY[norm]) return ASL_DICTIONARY[norm];

  const resolved = resolveAslWord(trimmed);
  if (resolved && ASL_DICTIONARY[resolved]) return ASL_DICTIONARY[resolved];
  return null;
}

export function translateTextToAslQueue(text: string): BisindoQueueToken[] {
  if (!text || !text.trim()) return [];
  const normalized = text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\w\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const rawTokens = normalized.split(" ").filter(Boolean);
  const originalWords = rawTokens;
  const queue: BisindoQueueToken[] = [];

  let i = 0;
  while (i < rawTokens.length) {
    let matchedPhrase = false;
    for (let len = Math.min(4, rawTokens.length - i); len >= 2; len--) {
      const slice = rawTokens.slice(i, i + len).join(" ");
      const hit = ASL_PHRASES.find((p) => p.phrase === slice);
      if (hit) {
        hit.keys.forEach((k, kIdx) => {
          const entry = ASL_DICTIONARY[k];
          if (entry) {
            const shown =
              hit.wordLabels?.[kIdx] ||
              hit.label ||
              entry.label;
            queue.push({
              key: entry.key,
              displayWord: shown,
              label: entry.label,
              isFingerspelling: false,
              sourceWord: slice,
              durationMs: Math.round(entry.durationSec * 1000),
              captionText: shown,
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

    // Skip English function words inside multi-word sentences (ASL drops copulas/articles)
    if (rawTokens.length > 2 && STOPWORDS_EN.has(word)) {
      i++;
      continue;
    }

    if (/^\d+$/.test(word)) {
      if (ASL_MOCAP_FILES[word]) {
        queue.push({
          key: word,
          displayWord: word,
          label: word,
          isFingerspelling: true,
          sourceWord: displayOrig,
          durationMs: 650,
          captionText: word,
        });
      } else {
        const digits = word.split("");
        digits.forEach((d, idx) => {
          queue.push({
            key: d,
            displayWord: displayOrig,
            label: d,
            isFingerspelling: true,
            sourceWord: displayOrig,
            letterIndex: idx,
            totalLetters: digits.length,
            durationMs: 520,
            captionText: `${digits.join(" ")} [${d}]`,
          });
        });
      }
      i++;
      continue;
    }

    const resolvedKey = resolveAslWord(word);
    if (resolvedKey && ASL_DICTIONARY[resolvedKey]) {
      const entry = ASL_DICTIONARY[resolvedKey];
      const isSingle = entry.category === "alphabet";
      const displayLbl = isSingle ? entry.label : (displayOrig ? displayOrig.toUpperCase() : entry.label);
      queue.push({
        key: entry.key,
        displayWord: displayLbl,
        label: entry.label,
        isFingerspelling: isSingle,
        sourceWord: displayOrig,
        letterIndex: isSingle ? 0 : undefined,
        totalLetters: isSingle ? 1 : undefined,
        durationMs: Math.round(entry.durationSec * 1000),
        captionText: displayLbl,
      });
      i++;
      continue;
    }

    // Auto-Fingerspelling A-Z using real Studio Galt ASL mocap letters
    const letters = word.toUpperCase().replace(/[^A-Z0-9]/g, "").split("");
    const spaced = letters.join(" ");
    letters.forEach((ch, idx) => {
      if (ASL_DICTIONARY[ch]) {
        queue.push({
          key: ch,
          displayWord: displayOrig.toUpperCase(),
          label: `${displayOrig.toUpperCase()} (${ch})`,
          isFingerspelling: true,
          sourceWord: displayOrig.toUpperCase(),
          letterIndex: idx,
          totalLetters: letters.length,
          durationMs: ch === "J" || ch === "Z" ? 900 : 340,
          captionText: `${spaced} [${ch}]`,
        });
      }
    });
    i++;
  }

  return queue;
}

// ---------------------------------------------------------------------------
// ASYNC CC0 MOCAP CLIP LOADER + IN-MEMORY CACHE
// ---------------------------------------------------------------------------
const ASL_CLIP_CACHE = new Map<string, MocapClipData>();
const ASL_PENDING_FETCHES = new Map<string, Promise<MocapClipData | null>>();

export function getStaticAslClipUrl(signKey: string): string | null {
  if (!signKey) return null;
  if (ASL_MOCAP_FILES[signKey]) return ASL_MOCAP_FILES[signKey];
  const upper = signKey.toUpperCase();
  if (upper.length <= 2 && ASL_MOCAP_FILES[upper]) return ASL_MOCAP_FILES[upper];
  const norm = signKey.toLowerCase().replace(/[-\s]+/g, "_");
  if (ASL_MOCAP_FILES[norm]) return ASL_MOCAP_FILES[norm];
  const resolved = resolveAslWord(signKey);
  if (resolved && ASL_MOCAP_FILES[resolved]) return ASL_MOCAP_FILES[resolved];
  return null;
}

export function getAslClipUrl(signKey: string): string | null {
  if (!signKey) return null;
  const dynUrl = getDynamicManifestClipUrl("asl", signKey);
  if (dynUrl) return dynUrl;
  const staticUrl = getStaticAslClipUrl(signKey);
  if (staticUrl) return staticUrl;
  const resolved = resolveAslWord(signKey);
  if (resolved) {
    const dynResolved = getDynamicManifestClipUrl("asl", resolved);
    if (dynResolved) return dynResolved;
  }
  return null;
}

export async function fetchAslMocapClip(signKey: string): Promise<MocapClipData | null> {
  if (typeof window === "undefined") return null;
  await ensureDynamicManifestLoaded("asl");
  const url = getAslClipUrl(signKey);
  if (!url) return null;

  const cached = ASL_CLIP_CACHE.get(url);
  if (cached) return cached;

  const inflight = ASL_PENDING_FETCHES.get(url);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = (await res.json()) as MocapClipData;
      if (data && (Array.isArray(data.frames) || data.quats)) {
        ASL_CLIP_CACHE.set(url, data);
        return data;
      }
      return null;
    } catch {
      return null;
    } finally {
      ASL_PENDING_FETCHES.delete(url);
    }
  })();

  ASL_PENDING_FETCHES.set(url, promise);
  return promise;
}

export async function registerAslClipsOnController(
  controller: RianSkeletalController,
  keys: string[]
): Promise<void> {
  const expanded: string[] = [];
  keys.forEach((k) => {
    expanded.push(k);
    const resolved = resolveAslWord(k);
    if (resolved && resolved !== k) expanded.push(resolved);
  });
  await registerDynamicClipsOnController(controller, "asl", expanded, getAslClipUrl);
}
