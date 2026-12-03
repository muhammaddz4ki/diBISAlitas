import { DINO_INPUT_SIZE } from "./bijalanDinoProcessing";
import { ADE20K_LABELS_ID, ADE20K_PASSABLE_IDS, IMAGENET_LABELS_ID } from "../lib/dinoLabels";

export type DinoRecommendedAction = "maju" | "geser_kiri" | "geser_kanan" | "berhenti";

export interface DinoZoneDistancesCm {
  leftCm: number;
  centerCm: number;
  rightCm: number;
  floorCm: number;
}

export interface DinoDetectedObject {
  label: string;
  zone: "kiri" | "depan" | "kanan";
  distanceCm: number;
  confidence: number; // 0..1
  source: "seg" | "cls";
}

export interface DinoNavigationResult {
  hazardLevel: 0 | 1 | 2;
  recommendedAction: DinoRecommendedAction;
  blockedZone: "aman" | "kiri" | "tengah" | "kanan" | "semua";
  floorAlert: "aman" | "rintangan_bawah" | "turunan";
  isTooDark: boolean;
  zones: DinoZoneDistancesCm;
  detectedObject: DinoDetectedObject | null;
  headline: string;
  subtitle: string;
  speechText: string;
}

const MIN_DISTANCE_CM = 18;
const MAX_DISTANCE_CM = 1200;

const DANGER_CM = 90;  // < 90 cm: sangat dekat (merah)
const WARN_CM = 175;   // < 175 cm: waspada (kuning)
const CLEAR_MARGIN_CM = 30;

const SEG_GRID = 14; // 196 / 14 = 14 patch per sisi
// Indeks kelas ADE20K di dinoLabels.ts: tangga (53, 59), eskalator (96), undakan (121)
const ADE20K_STAIR_IDS = new Set<number>([53, 59, 96, 121]);

/**
 * Kalibrasi pasca-inferensi ringan di sisi aplikasi (model DINOv2 tidak diubah/beku).
 * Menjaga skala 1:1 dari model MobileDepthHead untuk jarak >= 1,00 m dan menghaluskan
 * pembacaan jarak sangat dekat (< 0,88 m) agar sesuai jarak kamera HP/laptop.
 */
export function calibrateDinoMeters(
  rawMeters: number,
  calibrationScale: number = 1.0
): number {
  if (!Number.isFinite(rawMeters) || rawMeters <= 0) return 4.0;
  let calMeters: number;
  if (rawMeters < 0.88) {
    calMeters = Math.max(0.22, 0.22 + Math.max(0, rawMeters - 0.45) * 1.1);
  } else if (rawMeters < 1.05) {
    const t = (rawMeters - 0.88) / 0.17;
    calMeters = 0.693 * (1 - t) + rawMeters * t;
  } else {
    calMeters = rawMeters;
  }
  const safeScale = Math.max(0.35, Math.min(2.5, calibrationScale));
  return Math.max(0.20, calMeters * safeScale);
}

function regionPercentile(
  data: Float32Array,
  width: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  percentile: number,
  stride: number = 2
): number {
  const samples: number[] = [];
  const safeX0 = Math.max(0, Math.min(width - 1, x0));
  const safeX1 = Math.max(safeX0 + 1, Math.min(width, x1));
  const safeY0 = Math.max(0, Math.min(width - 1, y0));
  const safeY1 = Math.max(safeY0 + 1, Math.min(width, y1));

  for (let y = safeY0; y < safeY1; y += stride) {
    const rowOffset = y * width;
    for (let x = safeX0; x < safeX1; x += stride) {
      const val = data[rowOffset + x];
      if (Number.isFinite(val) && val > 0) {
        samples.push(val);
      }
    }
  }
  if (samples.length === 0) return 5.0;
  samples.sort((a, b) => a - b);
  const idx = Math.min(samples.length - 1, Math.max(0, Math.floor(samples.length * percentile)));
  return samples[idx];
}

function metersToCm(meters: number): number {
  if (!Number.isFinite(meters)) return MAX_DISTANCE_CM;
  const cm = Math.round(meters * 100);
  return Math.max(MIN_DISTANCE_CM, Math.min(MAX_DISTANCE_CM, cm));
}

export function formatVoiceDistance(cm: number): string {
  if (cm < 100) {
    return `${cm} sentimeter`;
  }
  const meters = (cm / 100).toFixed(1).replace(".", ",");
  return `${meters} meter`;
}

function detectStairPatchesInLowerView(segLogits: Float32Array | null): boolean {
  if (!segLogits || segLogits.length < 150 * SEG_GRID * SEG_GRID) return false;
  const patchArea = SEG_GRID * SEG_GRID;
  let stairPatchCount = 0;

  for (let gy = 9; gy <= 12; gy++) {
    for (let gx = 3; gx <= 10; gx++) {
      const pIdx = gy * SEG_GRID + gx;
      let topCls = 0;
      let topLogit = -Infinity;
      for (let c = 0; c < 150; c++) {
        const v = segLogits[c * patchArea + pIdx];
        if (v > topLogit) {
          topLogit = v;
          topCls = c;
        }
      }
      if (ADE20K_STAIR_IDS.has(topCls)) {
        stairPatchCount += 1;
        if (stairPatchCount >= 2) return true;
      }
    }
  }
  return false;
}

/**
 * Mengidentifikasi objek utama di depan dari gabungan DINOv2 ADE20K Semantic Segmentation [1, 150, 14, 14]
 * dan DINOv2 ImageNet Linear Classifier [1, 1000] serta mengukur jaraknya langsung dari Metric Depth Map.
 */
export function extractDinoObjectFromVision(
  segLogits: Float32Array | null,
  clsLogits: Float32Array | null,
  depthData: Float32Array,
  zones: DinoZoneDistancesCm,
  depthSize: number = DINO_INPUT_SIZE,
  calibrationScale: number = 1.0
): DinoDetectedObject | null {
  let bestSegObj: DinoDetectedObject | null = null;

  if (segLogits && segLogits.length >= 150 * SEG_GRID * SEG_GRID) {
    const patchArea = SEG_GRID * SEG_GRID;
    // Skor agregat per kelas rintangan (diprioritaskan kelas non-latar yang berada dekat di tengah)
    const classScores = new Float32Array(150);
    const classMinCm = new Float32Array(150).fill(MAX_DISTANCE_CM);
    const classXSum = new Float32Array(150);
    const classCount = new Float32Array(150);

    for (let gy = 2; gy <= 11; gy++) {
      for (let gx = 1; gx <= 12; gx++) {
        const pIdx = gy * SEG_GRID + gx;

        // Argmax kelas ADE20K di patch ini
        let topCls = 0;
        let topLogit = -Infinity;
        let secondLogit = -Infinity;
        for (let c = 0; c < 150; c++) {
          const v = segLogits[c * patchArea + pIdx];
          if (v > topLogit) {
            secondLogit = topLogit;
            topLogit = v;
            topCls = c;
          } else if (v > secondLogit) {
            secondLogit = v;
          }
        }

        if (ADE20K_PASSABLE_IDS.has(topCls)) continue;

        // Sampling kedalaman di pusat patch (14x14 px) dengan kalibrasi kamera
        const px = Math.min(depthSize - 1, gx * 14 + 7);
        const py = Math.min(depthSize - 1, gy * 14 + 7);
        const rawMeters = depthData[py * depthSize + px];
        const distCm = metersToCm(calibrateDinoMeters(rawMeters, calibrationScale));

        // Bobot kedekatan + bobot posisi tengah + margin keyakinan logit
        const centerWeight = gx >= 4 && gx <= 9 ? 1.5 : 0.7;
        const distWeight = 250 / Math.max(30, distCm);
        const confMargin = Math.max(0.2, Math.min(3.0, topLogit - secondLogit));
        // Abaikan dinding jauh (> 190 cm) agar objek nyata (kursi/orang/botol/pintu) lebih menonjol
        if (topCls === 0 && distCm > 190) continue;

        classScores[topCls] += distWeight * centerWeight * confMargin;
        classXSum[topCls] += gx;
        classCount[topCls] += 1;
        if (distCm < classMinCm[topCls]) {
          classMinCm[topCls] = distCm;
        }
      }
    }

    let bestId = -1;
    let bestScore = 0;
    for (let c = 0; c < 150; c++) {
      if (classCount[c] >= 2 && classScores[c] > bestScore) {
        bestScore = classScores[c];
        bestId = c;
      }
    }

    if (bestId !== -1) {
      const avgGx = classXSum[bestId] / classCount[bestId];
      const zone: "kiri" | "depan" | "kanan" =
        avgGx < 4.5 ? "kiri" : avgGx > 8.5 ? "kanan" : "depan";
      const zoneDistCm =
        zone === "depan"
          ? Math.min(zones.centerCm, Math.round(classMinCm[bestId]))
          : Math.round(classMinCm[bestId]);
      bestSegObj = {
        label: ADE20K_LABELS_ID[bestId] || "objek",
        zone,
        distanceCm: zoneDistCm,
        confidence: Math.min(0.99, Number((bestScore / 15).toFixed(2))),
        source: "seg",
      };
    }
  }

  // Cek juga ImageNet Linear Classifier [1, 1000] untuk benda genggam/spesifik (botol, laptop, ponsel, gelas, dll.)
  let topClsObj: DinoDetectedObject | null = null;
  if (clsLogits && clsLogits.length >= 1000) {
    let maxLogit = -Infinity;
    let bestIdx = 0;
    for (let i = 0; i < 1000; i++) {
      if (clsLogits[i] > maxLogit) {
        maxLogit = clsLogits[i];
        bestIdx = i;
      }
    }
    let sumExp = 0;
    for (let i = 0; i < 1000; i++) {
      sumExp += Math.exp(clsLogits[i] - maxLogit);
    }
    const prob = 1 / sumExp;

    if (prob >= 0.25) {
      topClsObj = {
        label: IMAGENET_LABELS_ID[bestIdx] || "objek",
        zone: "depan",
        distanceCm: zones.centerCm,
        confidence: Number(prob.toFixed(2)),
        source: "cls",
      };
    }
  }

  // Prioritaskan objek spesifik dari ImageNet jika sangat yakin (>= 38%) dan segmentasi hanya melihat dinding/benda generik,
  // atau jika tidak ada hasil segmentasi.
  if (topClsObj && topClsObj.confidence >= 0.38) {
    if (
      !bestSegObj ||
      bestSegObj.label === "dinding" ||
      bestSegObj.label === "alas tiang" ||
      bestSegObj.label === "papan tanda"
    ) {
      return topClsObj;
    }
  }

  return bestSegObj ?? topClsObj;
}

/**
 * Menganalisis Metric Depth Map + DINOv2 Vision (ADE20K & ImageNet) secara Full DINOv2 (tanpa YOLO).
 */
export function analyzeFullDinoFrame(
  depthData: Float32Array,
  segLogits: Float32Array | null,
  clsLogits: Float32Array | null,
  size: number = DINO_INPUT_SIZE,
  avgBrightness: number = 128,
  calibrationScale: number = 1.0,
  prevZones: DinoZoneDistancesCm | null = null
): DinoNavigationResult {
  const isTooDark = avgBrightness < 22;

  const yTop = Math.floor(size * 0.24);
  const yMidBottom = Math.floor(size * 0.74);
  const yFloorTop = Math.floor(size * 0.76);
  const yFloorBottom = Math.floor(size * 0.96);

  const xThird1 = Math.floor(size * 0.34);
  const xThird2 = Math.floor(size * 0.66);
  const xFloorLeft = Math.floor(size * 0.24);
  const xFloorRight = Math.floor(size * 0.76);

  // Gunakan persentil 8% agar objek/halangan terdekat di depan tidak tertutup rata-rata dinding belakang
  const leftRawMeters = regionPercentile(depthData, size, 0, xThird1, yTop, yMidBottom, 0.08);
  const centerRawMeters = regionPercentile(depthData, size, xThird1, xThird2, yTop, yMidBottom, 0.08);
  const rightRawMeters = regionPercentile(depthData, size, xThird2, size, yTop, yMidBottom, 0.08);

  const floorCloseRawMeters = regionPercentile(depthData, size, xFloorLeft, xFloorRight, yFloorTop, yFloorBottom, 0.12);
  const floorFarRawMeters = regionPercentile(depthData, size, xFloorLeft, xFloorRight, yFloorTop, yFloorBottom, 0.85);

  const rawZones: DinoZoneDistancesCm = {
    leftCm: metersToCm(calibrateDinoMeters(leftRawMeters, calibrationScale)),
    centerCm: metersToCm(calibrateDinoMeters(centerRawMeters, calibrationScale)),
    rightCm: metersToCm(calibrateDinoMeters(rightRawMeters, calibrationScale)),
    floorCm: metersToCm(calibrateDinoMeters(floorCloseRawMeters, calibrationScale)),
  };

  const alpha = 0.55;
  const zones: DinoZoneDistancesCm = prevZones
    ? {
      leftCm: Math.round(alpha * rawZones.leftCm + (1 - alpha) * prevZones.leftCm),
      centerCm: Math.round(alpha * rawZones.centerCm + (1 - alpha) * prevZones.centerCm),
      rightCm: Math.round(alpha * rawZones.rightCm + (1 - alpha) * prevZones.rightCm),
      floorCm: Math.round(alpha * rawZones.floorCm + (1 - alpha) * prevZones.floorCm),
    }
    : rawZones;

  const detectedObject = extractDinoObjectFromVision(
    segLogits,
    clsLogits,
    depthData,
    zones,
    size,
    calibrationScale
  );

  // Deteksi turunan/tangga hanya aktif jika segmentasi DINOv2 melihat tangga/undakan,
  // atau saat segmentasi belum tersedia dan terjadi lonjakan kedalaman ekstrem bukan dinding.
  const hasStairsInView = detectStairPatchesInLowerView(segLogits);
  const floorFarCm = metersToCm(calibrateDinoMeters(floorFarRawMeters, calibrationScale));
  const isWallInFront = detectedObject?.label === "dinding";

  let floorAlert: "aman" | "rintangan_bawah" | "turunan" = "aman";
  if (
    !isWallInFront &&
    ((hasStairsInView && floorFarCm - zones.floorCm > 75 && zones.centerCm > 100) ||
      (!segLogits && floorFarCm > 320 && zones.floorCm > 110 && floorFarCm - zones.floorCm > 220 && zones.centerCm > 160))
  ) {
    floorAlert = "turunan";
  } else if (!isWallInFront && zones.floorCm <= 75 && zones.centerCm > 140) {
    floorAlert = "rintangan_bawah";
  }

  if (isTooDark) {
    return {
      hazardLevel: 1,
      recommendedAction: "berhenti",
      blockedZone: "tengah",
      floorAlert,
      isTooDark: true,
      zones,
      detectedObject: null,
      headline: "Cahaya Terlalu Gelap",
      subtitle: "Nyalakan senter atau pindah ke tempat lebih terang.",
      speechText: "Pencahayaan terlalu gelap, kamera kurang jelas. Harap hati-hati.",
    };
  }
  const objName = detectedObject
    ? detectedObject.label.charAt(0).toUpperCase() + detectedObject.label.slice(1)
    : null;

  const centerBlocked = zones.centerCm < WARN_CM;
  const centerDanger = zones.centerCm < DANGER_CM;
  const leftDanger = zones.leftCm < DANGER_CM;
  const rightDanger = zones.rightCm < DANGER_CM;
  const centerVoice = formatVoiceDistance(zones.centerCm);
  const objPhrase = objName ? `${objName} ` : "halangan ";

  // Kasus 1: Jalur tengah terhalang (< WARN_CM)
  if (centerBlocked) {
    const leftClearer = zones.leftCm > zones.rightCm + CLEAR_MARGIN_CM;
    const rightClearer = zones.rightCm > zones.leftCm + CLEAR_MARGIN_CM;

    if (leftDanger && rightDanger && centerDanger) {
      const speechText = `Berhenti, ada ${objPhrase}${centerVoice} di depan, jalan sempit.`;
      return {
        hazardLevel: 2,
        recommendedAction: "berhenti",
        blockedZone: "semua",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: `Berhenti · ${objName ?? "Jalan Tertutup"} (${zones.centerCm} cm)`,
        subtitle: speechText,
        speechText,
      };
    }

    if (rightClearer && !rightDanger) {
      const speechText = `${centerDanger ? "Awas! Ada " : "Ada "}${objPhrase}${centerVoice} di depan, geser ke kanan.`;
      return {
        hazardLevel: centerDanger ? 2 : 1,
        recommendedAction: "geser_kanan",
        blockedZone: "tengah",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: `Ada ${objName ?? "Halangan"} (${zones.centerCm} cm) · Geser Kanan`,
        subtitle: speechText,
        speechText,
      };
    }

    if (leftClearer && !leftDanger) {
      const speechText = `${centerDanger ? "Awas! Ada " : "Ada "}${objPhrase}${centerVoice} di depan, geser ke kiri.`;
      return {
        hazardLevel: centerDanger ? 2 : 1,
        recommendedAction: "geser_kiri",
        blockedZone: "tengah",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: `Ada ${objName ?? "Halangan"} (${zones.centerCm} cm) · Geser Kiri`,
        subtitle: speechText,
        speechText,
      };
    }

    if (!rightDanger && zones.rightCm >= zones.leftCm) {
      const speechText = `Ada ${objPhrase}${centerVoice} di depan, coba geser ke kanan.`;
      return {
        hazardLevel: centerDanger ? 2 : 1,
        recommendedAction: "geser_kanan",
        blockedZone: "tengah",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: `Ada ${objName ?? "Halangan"} (${zones.centerCm} cm) · Geser Kanan`,
        subtitle: speechText,
        speechText,
      };
    }

    if (!leftDanger) {
      const speechText = `Ada ${objPhrase}${centerVoice} di depan, coba geser ke kiri.`;
      return {
        hazardLevel: centerDanger ? 2 : 1,
        recommendedAction: "geser_kiri",
        blockedZone: "tengah",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: `Ada ${objName ?? "Halangan"} (${zones.centerCm} cm) · Geser Kiri`,
        subtitle: speechText,
        speechText,
      };
    }

    const speechText = `Berhenti, ada ${objPhrase}${centerVoice} di depan.`;
    return {
      hazardLevel: 2,
      recommendedAction: "berhenti",
      blockedZone: "semua",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: `Berhenti · ${objName ?? "Halangan"} (${zones.centerCm} cm)`,
      subtitle: speechText,
      speechText,
    };
  }

  // Kasus 2: Jalur tengah aman, tetapi ada anomali lantai/tangga/benda rendah
  if (floorAlert === "turunan") {
    const speechText = "Hati-hati, ada tangga atau turunan di depan.";
    return {
      hazardLevel: 1,
      recommendedAction: "maju",
      blockedZone: "aman",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: "Waspada Tangga / Turunan",
      subtitle: speechText,
      speechText,
    };
  }

  if (floorAlert === "rintangan_bawah") {
    const speechText = `Hati-hati, ada benda rendah sekitar ${formatVoiceDistance(zones.floorCm)} di lantai depan.`;
    return {
      hazardLevel: 1,
      recommendedAction: "maju",
      blockedZone: "aman",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: `Waspada Benda Rendah (${zones.floorCm} cm)`,
      subtitle: speechText,
      speechText,
    };
  }

  // Kasus 3: Jalur tengah aman, sisi kiri/kanan mepet
  if (leftDanger && !rightDanger) {
    const speechText = `Sisi kiri dekat sekitar ${formatVoiceDistance(zones.leftCm)}, sedikit geser ke kanan.`;
    return {
      hazardLevel: 1,
      recommendedAction: "geser_kanan",
      blockedZone: "kiri",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: "Sisi Kiri Dekat · Geser Kanan",
      subtitle: speechText,
      speechText,
    };
  }

  if (rightDanger && !leftDanger) {
    const speechText = `Sisi kanan dekat sekitar ${formatVoiceDistance(zones.rightCm)}, sedikit geser ke kiri.`;
    return {
      hazardLevel: 1,
      recommendedAction: "geser_kiri",
      blockedZone: "kanan",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: "Sisi Kanan Dekat · Geser Kiri",
      subtitle: speechText,
      speechText,
    };
  }

  const safeSpeech = objName
    ? detectedObject && detectedObject.zone !== "depan"
      ? `Jalur depan aman, terlihat ${objName.toLowerCase()} di ${detectedObject.zone} sekitar ${formatVoiceDistance(detectedObject.distanceCm)}.`
      : `Jalur depan aman, terlihat ${objName.toLowerCase()} sekitar ${centerVoice}.`
    : `Jalur depan aman, ${centerVoice}.`;
  return {
    hazardLevel: 0,
    recommendedAction: "maju",
    blockedZone: "aman",
    floorAlert,
    isTooDark: false,
    zones,
    detectedObject,
    headline: objName ? `Jalur Aman · ${objName}` : "Jalur Depan Aman",
    subtitle: safeSpeech,
    speechText: safeSpeech,
  };
}

/**
 * Merender peta kedalaman Metric DINOv2 ke canvas kecil (merah = dekat < 1m, kuning = 1-2.5m, biru = jauh > 4m).
 */
export function renderDinoHeatmap(
  depthData: Float32Array,
  canvas: HTMLCanvasElement,
  size: number = DINO_INPUT_SIZE,
  calibrationScale: number = 1.0
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }

  const imgData = ctx.createImageData(size, size);
  const pixels = imgData.data;

  const MIN_M = 0.25;
  const MAX_M = 3.5;

  for (let i = 0; i < size * size; i++) {
    const meters = calibrateDinoMeters(depthData[i], calibrationScale);
    const t = 1 - Math.max(0, Math.min(1, (meters - MIN_M) / (MAX_M - MIN_M)));
    let r = 0;
    let g = 0;
    let b = 0;
    if (t < 0.35) {
      const k = t / 0.35;
      r = 15;
      g = Math.round(70 + 160 * k);
      b = Math.round(210 - 30 * k);
    } else if (t < 0.7) {
      const k = (t - 0.35) / 0.35;
      r = Math.round(15 + 235 * k);
      g = Math.round(230 - 30 * k);
      b = Math.round(180 * (1 - k));
    } else {
      const k = (t - 0.7) / 0.3;
      r = 250;
      g = Math.round(200 * (1 - k));
      b = Math.round(45 * (1 - k));
    }

    const p = i * 4;
    pixels[p] = r;
    pixels[p + 1] = g;
    pixels[p + 2] = b;
    pixels[p + 3] = 225;
  }

  ctx.putImageData(imgData, 0, 0);
}
