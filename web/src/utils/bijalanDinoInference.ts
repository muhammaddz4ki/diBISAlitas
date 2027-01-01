import { DINO_INPUT_SIZE } from "./bijalanDinoProcessing";
import {
  formatExpressionLabel,
  type FaceExpressionKey,
} from "./bijalanFaceRegistry";
import {
  ADE20K_LABELS_EN,
  ADE20K_LABELS_ID,
  ADE20K_PASSABLE_IDS,
  IMAGENET_LABELS_ID,
  translateImageNetLabelToEn,
} from "../lib/dinoLabels";

export type DinoLanguage = "id" | "en";

export type DinoRecommendedAction = "maju" | "geser_kiri" | "geser_kanan" | "berhenti";

export type DinoFloorAlert = "aman" | "rintangan_bawah" | "turunan" | "tangga_turun" | "lubang";

export interface DinoZoneDistancesCm {
  leftCm: number;
  centerCm: number;
  rightCm: number;
  floorCm: number;
}

export interface DinoDetectedObject {
  label: string;
  canonicalLabel?: string;
  isNamedPerson?: boolean;
  expression?: FaceExpressionKey;
  zone: "kiri" | "depan" | "kanan";
  distanceCm: number;
  confidence: number; // 0..1
  source: "seg" | "cls";
}

export interface DinoRecognizedPersonInput {
  name?: string;
  zone: "kiri" | "depan" | "kanan";
  confidence: number;
  expression?: FaceExpressionKey;
  expressionConfidence?: number;
}

export interface DinoNavigationResult {
  hazardLevel: 0 | 1 | 2;
  recommendedAction: DinoRecommendedAction;
  blockedZone: "aman" | "kiri" | "tengah" | "kanan" | "semua";
  floorAlert: DinoFloorAlert;
  isTooDark: boolean;
  zones: DinoZoneDistancesCm;
  detectedObject: DinoDetectedObject | null;
  headline: string;
  subtitle: string;
  speechText: string;
}

const MIN_DISTANCE_CM = 18;
const MAX_DISTANCE_CM = 1200;

const DANGER_CM = 70;  // < 70 cm: bahaya sangat dekat (merah)
const WARN_CM = 130;   // 70–130 cm: waspada / hati-hati (kuning); > 130 cm: aman (hijau)
const SIDE_DANGER_CM = 52; // < 52 cm di tepi kiri/kanan baru dianggap mepet
const CLEAR_MARGIN_CM = 25;

const SEG_GRID = 14; // 196 / 14 = 14 patch per sisi
// Indeks kelas ADE20K di dinoLabels.ts: tangga (53, 59), eskalator (96), undakan (121)
const ADE20K_STAIR_IDS = new Set<number>([53, 59, 96, 121]);
// Pegangan tangga (38, 95) sering membantu konfirmasi tangga saat anak tangga terbaca sebagai lantai
const ADE20K_HANDRAIL_IDS = new Set<number>([38, 95]);
const ADE20K_GROUND_CONTEXT_IDS = new Set<number>([
  3, 6, 11, 13, 28, 29, 46, 52, 53, 59, 91, 94, 96, 121,
]);
const ADE20K_WATER_PIT_IDS = new Set<number>([21, 109]);
const NON_SOLID_FLOOR_STAIR_LABELS = new Set<string>([
  "tangga",
  "undakan",
  "eskalator",
  "pegangan tangga",
  "lantai",
  "jalan",
  "trotoar",
  "tanah",
  "jalan tanah",
  "jalur setapak",
  "air",
]);

export const MIN_CALIBRATION_SCALE = 0.15;
export const MAX_CALIBRATION_SCALE = 2.5;

/**
 * Kalibrasi pasca-inferensi terukur untuk Unified Mobile DINOv2 (dinov2_unified_fp32.onnx, model tetap beku).
 * MobileDepthHead (196x196) cenderung menggeser jarak sangat dekat ke ~0,80 m (regression-to-the-mean)
 * dan memampatkan rentang jauh (> 1,6 m). Kurva piecewise-kontinu ini memetakan ulang keluaran mentah
 * ke skala metrik dunia nyata (0,80 m -> 0,31 m; 1,15 m -> 0,85 m; 1,60 m -> 1,55 m; 2,50 m -> 2,79 m).
 */
export function calibrateDinoMeters(
  rawMeters: number,
  calibrationScale: number = 1.0
): number {
  if (!Number.isFinite(rawMeters) || rawMeters <= 0) return 4.0;
  let calMeters: number;
  if (rawMeters < 0.80) {
    calMeters = Math.max(0.20, 0.20 + Math.max(0, rawMeters - 0.52) * (0.11 / 0.28));
  } else if (rawMeters < 1.60) {
    calMeters = 0.31 + (rawMeters - 0.80) * 1.55;
  } else {
    calMeters = 1.55 + (rawMeters - 1.60) * 1.38;
  }
  const safeScale = Math.max(MIN_CALIBRATION_SCALE, Math.min(MAX_CALIBRATION_SCALE, calibrationScale));
  return Math.max(0.18, calMeters * safeScale);
}

function smoothZoneDistance(currCm: number, prevCm: number): number {
  // Fast-drop saat benda mendekat cepat (0.80), smooth-rise saat menjauh (0.45)
  const alpha = currCm < prevCm ? 0.80 : 0.45;
  return Math.round(alpha * currCm + (1 - alpha) * prevCm);
}

function regionObstacleRawMeters(
  data: Float32Array,
  patchTopClass: Int16Array | null,
  size: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  percentile: number = 0.22,
  stride: number = 2,
  calibrationScale: number = 1.0
): number {
  const safeX0 = Math.max(0, Math.min(size - 1, x0));
  const safeX1 = Math.max(safeX0 + 1, Math.min(size, x1));
  const safeY0 = Math.max(0, Math.min(size - 1, y0));
  const safeY1 = Math.max(safeY0 + 1, Math.min(size, y1));

  const obstacleSamples: number[] = [];
  const upperSamples: number[] = [];
  const upperYCutoff = Math.floor(size * 0.54);

  for (let y = safeY0; y < safeY1; y += stride) {
    const rowOffset = y * size;
    const gy = Math.min(SEG_GRID - 1, Math.floor((y * SEG_GRID) / size));
    for (let x = safeX0; x < safeX1; x += stride) {
      const val = data[rowOffset + x];
      if (!Number.isFinite(val) || val <= 0) continue;

      if (y <= upperYCutoff) {
        upperSamples.push(val);
      }

      if (patchTopClass) {
        const gx = Math.min(SEG_GRID - 1, Math.floor((x * SEG_GRID) / size));
        const cls = patchTopClass[gy * SEG_GRID + gx];
        if (cls !== -1 && ADE20K_PASSABLE_IDS.has(cls)) {
          continue; // Abaikan lantai/jalan/trotoar datar agar tidak dikira jarak halangan depan
        }
      }
      obstacleSamples.push(val);
    }
  }

  let obstacleRaw: number;
  const chosen = obstacleSamples.length >= 12 ? obstacleSamples : upperSamples.length > 0 ? upperSamples : obstacleSamples;
  if (chosen.length === 0) {
    obstacleRaw = regionPercentile(data, size, safeX0, safeX1, safeY0, upperYCutoff, 0.25, stride);
  } else {
    chosen.sort((a, b) => a - b);
    const idx = Math.min(chosen.length - 1, Math.max(0, Math.floor(chosen.length * percentile)));
    obstacleRaw = chosen[idx];
  }

  // Pengaman benda polos sangat dekat di tengah-atas (y <= 54%) jika salah terbuang ke kelas lantai/jalan
  if (upperSamples.length >= 8) {
    upperSamples.sort((a, b) => a - b);
    const coreP20Raw = upperSamples[Math.min(upperSamples.length - 1, Math.floor(upperSamples.length * 0.20))];
    if (calibrateDinoMeters(coreP20Raw, calibrationScale) < 0.55 && coreP20Raw < obstacleRaw) {
      return coreP20Raw;
    }
  }

  return obstacleRaw;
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

export function formatVoiceDistance(cm: number, lang: DinoLanguage = "id"): string {
  if (lang === "en") {
    if (cm < 100) {
      return `${cm} centimeters`;
    }
    const meters = (cm / 100).toFixed(1);
    return `${meters} meters`;
  }
  if (cm < 100) {
    return `${cm} sentimeter`;
  }
  const meters = (cm / 100).toFixed(1).replace(".", ",");
  return `${meters} meter`;
}

interface FloorHazardAnalysis {
  alert: DinoFloorAlert;
  hazardCm: number | null;
}

interface LowerSemanticsSummary {
  stairArgmaxCount: number;
  stairSoftCount: number;
  upperStairCount: number;
  handrailCount: number;
  groundRatio: number;
  rugCount: number;
  waterCount: number;
  patchTopClass: Int16Array; // 14*14
}

function inspectLowerSemantics(segLogits: Float32Array | null): LowerSemanticsSummary {
  const patchTopClass = new Int16Array(SEG_GRID * SEG_GRID).fill(-1);
  if (!segLogits || segLogits.length < 150 * SEG_GRID * SEG_GRID) {
    return {
      stairArgmaxCount: 0,
      stairSoftCount: 0,
      upperStairCount: 0,
      handrailCount: 0,
      groundRatio: 0.5, // Netral saat segmentasi tidak tersedia
      rugCount: 0,
      waterCount: 0,
      patchTopClass,
    };
  }

  const patchArea = SEG_GRID * SEG_GRID;
  let stairArgmaxCount = 0;
  let stairSoftCount = 0;
  let upperStairCount = 0;
  let handrailCount = 0;
  let groundPatches = 0;
  let lowerTotal = 0;
  let rugCount = 0;
  let waterCount = 0;

  for (let gy = 0; gy < SEG_GRID; gy++) {
    for (let gx = 0; gx < SEG_GRID; gx++) {
      const pIdx = gy * SEG_GRID + gx;
      let topCls = 0;
      let topLogit = -Infinity;
      let bestStairLogit = -Infinity;

      for (let c = 0; c < 150; c++) {
        const v = segLogits[c * patchArea + pIdx];
        if (v > topLogit) {
          topLogit = v;
          topCls = c;
        }
        if (ADE20K_STAIR_IDS.has(c) && v > bestStairLogit) {
          bestStairLogit = v;
        }
      }

      patchTopClass[pIdx] = topCls;

      if (gy >= 4 && gy <= 12 && ADE20K_HANDRAIL_IDS.has(topCls)) {
        handrailCount += 1;
      }
      if (gy >= 3 && gy <= 6 && gx >= 3 && gx <= 10 && ADE20K_STAIR_IDS.has(topCls)) {
        upperStairCount += 1;
      }

      if (gy >= 7 && gy <= 13 && gx >= 2 && gx <= 11) {
        lowerTotal += 1;
        if (ADE20K_GROUND_CONTEXT_IDS.has(topCls)) {
          groundPatches += 1;
        }
        if (topCls === 28) rugCount += 1;
        if (ADE20K_WATER_PIT_IDS.has(topCls)) waterCount += 1;

        if (ADE20K_STAIR_IDS.has(topCls)) {
          stairArgmaxCount += 1;
          stairSoftCount += 1;
        } else if (
          (ADE20K_GROUND_CONTEXT_IDS.has(topCls) || topCls === 0 || topCls === 40) &&
          bestStairLogit >= topLogit - 2.0
        ) {
          stairSoftCount += 1;
        }
      }
    }
  }

  return {
    stairArgmaxCount,
    stairSoftCount,
    upperStairCount,
    handrailCount,
    groundRatio: lowerTotal > 0 ? groundPatches / lowerTotal : 0,
    rugCount,
    waterCount,
    patchTopClass,
  };
}

function detectHorizontalStairStripes(
  lumaData: Uint8Array | null | undefined,
  size: number
): boolean {
  if (!lumaData || lumaData.length < size * size) return false;
  const x0 = Math.floor(size * 0.26);
  const x1 = Math.floor(size * 0.74);
  const y0 = Math.floor(size * 0.54);
  const y1 = Math.floor(size * 0.90);

  let dySum = 0;
  let dxSum = 0;
  let sampleCount = 0;
  let strongRows = 0;

  for (let y = y0; y < y1; y += 2) {
    let rowDy = 0;
    let rowSamples = 0;
    const rowOff = y * size;
    const prevRowOff = Math.max(0, y - 2) * size;
    const nextRowOff = Math.min(size - 1, y + 2) * size;

    for (let x = x0; x < x1; x += 2) {
      const lx0 = Math.max(0, x - 2);
      const lx1 = Math.min(size - 1, x + 2);
      const dy = Math.abs(lumaData[nextRowOff + x] - lumaData[prevRowOff + x]);
      const dx = Math.abs(lumaData[rowOff + lx1] - lumaData[rowOff + lx0]);
      dySum += dy;
      dxSum += dx;
      rowDy += dy;
      sampleCount += 1;
      rowSamples += 1;
    }

    if (rowSamples > 0 && rowDy / rowSamples >= 13) {
      strongRows += 1;
    }
  }

  if (sampleCount === 0) return false;
  const avgDy = dySum / sampleCount;
  const avgDx = dxSum / sampleCount;
  return avgDy >= 10 && avgDy >= avgDx * 1.35 && strongRows >= 3;
}

function detectPhotometricFloorHole(
  lumaData: Uint8Array | null | undefined,
  depthData: Float32Array,
  semantics: LowerSemanticsSummary,
  size: number,
  avgBrightness: number,
  calibrationScale: number
): number | null {
  if (!lumaData || lumaData.length < size * size) return null;
  if (avgBrightness < 46 || semantics.rugCount > 0 || semantics.groundRatio < 0.45) {
    return null;
  }

  const patchLuma = new Float32Array(SEG_GRID * SEG_GRID);
  const patchCm = new Float32Array(SEG_GRID * SEG_GRID);
  const cell = Math.floor(size / SEG_GRID); // 14 px

  for (let gy = 5; gy < SEG_GRID; gy++) {
    for (let gx = 1; gx < SEG_GRID - 1; gx++) {
      let lSum = 0;
      let count = 0;
      const py0 = gy * cell;
      const py1 = Math.min(size, py0 + cell);
      const px0 = gx * cell;
      const px1 = Math.min(size, px0 + cell);

      for (let y = py0; y < py1; y += 2) {
        const off = y * size;
        for (let x = px0; x < px1; x += 2) {
          lSum += lumaData[off + x];
          count += 1;
        }
      }
      const pIdx = gy * SEG_GRID + gx;
      patchLuma[pIdx] = count > 0 ? lSum / count : 128;

      const midX = Math.min(size - 1, px0 + Math.floor(cell / 2));
      const midY = Math.min(size - 1, py0 + Math.floor(cell / 2));
      patchCm[pIdx] = metersToCm(
        calibrateDinoMeters(depthData[midY * size + midX], calibrationScale)
      );
    }
  }

  // Cari klaster gelap 1x1 s/d 3x1 di jalur tengah yang dikepung lantai terang dari kiri, kanan, bawah, dan atas
  for (let w = 1; w <= 3; w++) {
    for (let gy = 7; gy <= 11; gy++) {
      for (let gx = 3; gx <= 10 - w; gx++) {
        let holeLumaSum = 0;
        let holeCmMin = MAX_DISTANCE_CM;
        for (let dx = 0; dx < w; dx++) {
          const idx = gy * SEG_GRID + (gx + dx);
          holeLumaSum += patchLuma[idx];
          if (patchCm[idx] < holeCmMin) holeCmMin = patchCm[idx];
        }
        const holeLuma = holeLumaSum / w;
        if (holeLuma > 52) continue;

        const leftIdx1 = gy * SEG_GRID + (gx - 1);
        const leftIdx2 = gx >= 2 ? gy * SEG_GRID + (gx - 2) : leftIdx1;
        const leftIs1Lit = patchLuma[leftIdx1] >= patchLuma[leftIdx2];
        const leftLuma = leftIs1Lit ? patchLuma[leftIdx1] : patchLuma[leftIdx2];
        const litLeftCm = leftIs1Lit ? patchCm[leftIdx1] : patchCm[leftIdx2];

        const rightIdx1 = gy * SEG_GRID + (gx + w);
        const rightIdx2 = gx + w + 1 < SEG_GRID - 1 ? gy * SEG_GRID + (gx + w + 1) : rightIdx1;
        const rightIs1Lit = patchLuma[rightIdx1] >= patchLuma[rightIdx2];
        const rightLuma = rightIs1Lit ? patchLuma[rightIdx1] : patchLuma[rightIdx2];
        const litRightCm = rightIs1Lit ? patchCm[rightIdx1] : patchCm[rightIdx2];

        const botIdx1 = Math.min(SEG_GRID - 1, gy + 1) * SEG_GRID + gx;
        const botIdx2 = Math.min(SEG_GRID - 1, gy + 2) * SEG_GRID + gx;
        const botIs1Lit = patchLuma[botIdx1] >= patchLuma[botIdx2];
        const bottomLuma = botIs1Lit ? patchLuma[botIdx1] : patchLuma[botIdx2];
        const litBottomCm = botIs1Lit ? patchCm[botIdx1] : patchCm[botIdx2];

        const aboveLuma = Math.max(
          patchLuma[(gy - 1) * SEG_GRID + gx],
          patchLuma[(gy - 2) * SEG_GRID + gx]
        );

        const minRimLuma = Math.min(leftLuma, rightLuma, bottomLuma);
        if (
          minRimLuma < 72 ||
          minRimLuma - holeLuma < 46 ||
          holeLuma > minRimLuma * 0.48 ||
          aboveLuma - holeLuma < 34
        ) {
          continue;
        }

        // Pastikan kandidat bukan objek gelap menonjol (misal tas/sepatu/kursi di atas lantai)
        const sideRimMinCm = Math.min(litLeftCm, litRightCm);
        if (holeCmMin < sideRimMinCm - 12) continue;

        return Math.round(Math.min(sideRimMinCm, Math.max(40, litBottomCm)));
      }
    }
  }

  return null;
}

function analyzeFloorHazards(
  depthData: Float32Array,
  segLogits: Float32Array | null,
  semantics: LowerSemanticsSummary,
  lumaData: Uint8Array | null | undefined,
  detectedObject: DinoDetectedObject | null,
  zones: DinoZoneDistancesCm,
  size: number,
  avgBrightness: number,
  calibrationScale: number
): FloorHazardAnalysis {
  const hasStairStripes = detectHorizontalStairStripes(lumaData, size);

  // Profil 6 pita vertikal dari dekat kaki (b0: 87..96%) naik ke jalur depan (b5: 42..51%)
  const rowBounds: [number, number][] = [
    [0.87, 0.96],
    [0.78, 0.87],
    [0.69, 0.78],
    [0.60, 0.69],
    [0.51, 0.60],
    [0.42, 0.51],
  ];

  const cMed: number[] = [];
  const cDeep: number[] = [];
  const lRim: number[] = [];
  const rRim: number[] = [];

  for (const [yf0, yf1] of rowBounds) {
    const y0 = Math.floor(size * yf0);
    const y1 = Math.floor(size * yf1);

    const medM = regionPercentile(
      depthData,
      size,
      Math.floor(size * 0.32),
      Math.floor(size * 0.68),
      y0,
      y1,
      0.45,
      2
    );
    // Cek 3 sub-zona koridor tengah agar lubang yang agak ke kiri/kanan jalur tetap tertangkap
    const subLeftM = regionPercentile(
      depthData,
      size,
      Math.floor(size * 0.26),
      Math.floor(size * 0.46),
      y0,
      y1,
      0.8,
      2
    );
    const subMidM = regionPercentile(
      depthData,
      size,
      Math.floor(size * 0.40),
      Math.floor(size * 0.60),
      y0,
      y1,
      0.8,
      2
    );
    const subRightM = regionPercentile(
      depthData,
      size,
      Math.floor(size * 0.54),
      Math.floor(size * 0.74),
      y0,
      y1,
      0.8,
      2
    );
    const leftM = regionPercentile(
      depthData,
      size,
      Math.floor(size * 0.08),
      Math.floor(size * 0.26),
      y0,
      y1,
      0.45,
      2
    );
    const rightM = regionPercentile(
      depthData,
      size,
      Math.floor(size * 0.74),
      Math.floor(size * 0.92),
      y0,
      y1,
      0.45,
      2
    );

    cMed.push(metersToCm(calibrateDinoMeters(medM, calibrationScale)));
    cDeep.push(
      metersToCm(
        calibrateDinoMeters(Math.max(subLeftM, subMidM, subRightM), calibrationScale)
      )
    );
    lRim.push(metersToCm(calibrateDinoMeters(leftM, calibrationScale)));
    rRim.push(metersToCm(calibrateDinoMeters(rightM, calibrationScale)));
  }

  // Bedakan dinding solid rata di depan vs ruang tangga yang punya dinding samping/belakang
  const upperSpread =
    Math.max(cMed[1], cMed[2], cMed[3], cMed[4]) - Math.min(cMed[0], cMed[1], cMed[2]);
  const upperAvg = (cMed[3] + cMed[4] + cMed[5]) / 3;
  const detectedCanonical = detectedObject?.canonicalLabel ?? detectedObject?.label;
  const isSolidFlatWall =
    detectedCanonical === "dinding" && upperAvg < 165 && upperSpread < 32;

  if (!isSolidFlatWall && cMed[0] <= 260) {
    // 1) Deteksi Lubang dari Cekungan 2D Peta Kedalaman (tengah lebih dalam daripada bibir kiri, kanan, & bawah)
    for (let k = 1; k <= 3; k++) {
      const deep = cDeep[k];
      const sideMax = Math.max(lRim[k], rRim[k]);
      const sideMin = Math.min(lRim[k], rRim[k]);

      // Cek apakah sisi kiri/kanan di baris ini adalah tembok/benda bukan lantai (lorong/pintu terbuka)
      const gyRow = Math.max(0, Math.min(SEG_GRID - 1, Math.round(((rowBounds[k][0] + rowBounds[k][1]) * 0.5) * SEG_GRID)));
      const leftWallCls = semantics.patchTopClass[gyRow * SEG_GRID + 1];
      const rightWallCls = semantics.patchTopClass[gyRow * SEG_GRID + (SEG_GRID - 2)];
      const bothSidesNonGround =
        Boolean(segLogits) &&
        leftWallCls !== -1 &&
        rightWallCls !== -1 &&
        !ADE20K_GROUND_CONTEXT_IDS.has(leftWallCls) &&
        !ADE20K_GROUND_CONTEXT_IDS.has(rightWallCls);

      const isHallwayDoorway =
        bothSidesNonGround ||
        (sideMax < 145 &&
          cMed[Math.min(5, k + 1)] > deep + 20 &&
          cMed[5] > deep + 40 &&
          semantics.stairSoftCount === 0);

      if (
        !isHallwayDoorway &&
        semantics.groundRatio >= 0.35 &&
        semantics.rugCount === 0 &&
        deep - sideMax >= 24 &&
        deep >= sideMin * 1.24 &&
        deep - cMed[0] >= 28
      ) {
        const holeEdgeCm = Math.round((cMed[k - 1] + sideMin) * 0.5);
        return { alert: "lubang", hazardCm: holeEdgeCm };
      }
    }

    // 2) Deteksi Tangga Turun (gabungan semantik ADE20K + handrail + pola garis horizontal + kedalaman menjauh turun)
    const hasStairCue =
      semantics.stairArgmaxCount >= 2 ||
      (semantics.stairSoftCount >= 3 && semantics.groundRatio >= 0.30) ||
      (semantics.stairSoftCount >= 1 && semantics.handrailCount >= 1) ||
      (hasStairStripes && semantics.groundRatio >= 0.40);

    if (hasStairCue) {
      // Ukur jarak langsung pada bibir patch tangga (bukan lantai tepat di ujung kaki cMed[0])
      const stairSamplesCm: number[] = [];
      for (let gy = 5; gy <= 13; gy++) {
        for (let gx = 2; gx <= 11; gx++) {
          const cls = semantics.patchTopClass[gy * SEG_GRID + gx];
          if (ADE20K_STAIR_IDS.has(cls)) {
            const px = Math.min(size - 1, gx * 14 + 7);
            const py = Math.min(size - 1, gy * 14 + 7);
            stairSamplesCm.push(metersToCm(calibrateDinoMeters(depthData[py * size + px], calibrationScale)));
          }
        }
      }
      stairSamplesCm.sort((a, b) => a - b);
      const nearCm = Math.min(cMed[0], cMed[1]);
      const stairRimCm =
        stairSamplesCm.length > 0
          ? stairSamplesCm[Math.min(stairSamplesCm.length - 1, Math.floor(stairSamplesCm.length * 0.2))]
          : nearCm;

      const farLowerCm = Math.max(cMed[2], cMed[3], cDeep[2], cDeep[3]);
      const upperCm = Math.max(cMed[4], cMed[5]);
      const midRise = farLowerCm - nearCm;
      const totalRise = upperCm - nearCm;

      // Tangga naik biasanya memenuhi area tengah-atas secara rapat/mendatar (< 185 cm)
      const looksLikeUpwardStairs =
        semantics.upperStairCount >= 4 && upperCm < 185 && totalRise < 55;

      if (
        !looksLikeUpwardStairs &&
        nearCm <= 220 &&
        (midRise >= 28 || farLowerCm >= nearCm * 1.25) &&
        (totalRise >= 42 || upperCm >= nearCm * 1.36)
      ) {
        return { alert: "tangga_turun", hazardCm: stairRimCm };
      }
    }

    // 3) Deteksi Bibir Turunan / Parit / Selokan Tajam tanpa bergantung argmax kelas tangga
    for (let k = 0; k <= 2; k++) {
      const prevCm = cMed[k];
      const nextCm = cDeep[k + 1];
      const jump = nextCm - prevCm;
      const ratio = nextCm / Math.max(30, prevCm);

      // Pastikan prevCm tidak jauh lebih dekat dari lantai kaki (menghindari objek/tas di atas lantai dikira bibir turunan)
      if (
        prevCm >= cMed[0] - 10 &&
        nextCm - cMed[0] >= 48 &&
        jump >= 46 &&
        ratio >= 1.38 &&
        semantics.groundRatio >= 0.30
      ) {
        // Pastikan pita k+1 masih area lantai/tangga/air (bukan lantai normal yang bertemu tembok jauh ruangan)
        const gyCheck = Math.max(0, Math.min(SEG_GRID - 1, Math.round(rowBounds[k + 1][0] * SEG_GRID)));
        let passableInRow = 0;
        let rowChecked = 0;
        for (let gx = 4; gx <= 9; gx++) {
          const cls = semantics.patchTopClass[gyCheck * SEG_GRID + gx];
          if (cls !== -1) {
            rowChecked += 1;
            if (ADE20K_GROUND_CONTEXT_IDS.has(cls) || ADE20K_WATER_PIT_IDS.has(cls)) {
              passableInRow += 1;
            }
          }
        }
        const rowIsGroundOrNoSeg = !segLogits || rowChecked === 0 || passableInRow >= 2;
        const returnsShallowerAbove = cMed[Math.min(5, k + 2)] <= nextCm + 5;

        if (rowIsGroundOrNoSeg || returnsShallowerAbove || semantics.waterCount > 0) {
          return {
            alert: returnsShallowerAbove || semantics.waterCount > 0 ? "lubang" : "turunan",
            hazardCm: prevCm,
          };
        }
      }
    }
  }

  // 4) Deteksi Lubang Gelap pada Lantai Terang (ketika peta depth 196x196 meratakan lubang kecil/gelap)
  const photometricHoleCm = detectPhotometricFloorHole(
    lumaData,
    depthData,
    semantics,
    size,
    avgBrightness,
    calibrationScale
  );
  if (photometricHoleCm !== null) {
    return { alert: "lubang", hazardCm: photometricHoleCm };
  }

  // 5) Rintangan rendah nyata di depan kaki (pastikan bukan sekadar lantai kosong miring ke bawah)
  let bottomObstacleCount = 0;
  for (let gy = 11; gy <= 13; gy++) {
    for (let gx = 3; gx <= 10; gx++) {
      const cls = semantics.patchTopClass[gy * SEG_GRID + gx];
      if (cls !== -1 && !ADE20K_PASSABLE_IDS.has(cls) && cls !== 0) {
        bottomObstacleCount += 1;
      }
    }
  }
  const hasLowBumpInDepth = cMed[0] < Math.min(lRim[0], rRim[0]) - 22;
  if (!isSolidFlatWall && zones.floorCm <= 58 && zones.centerCm > WARN_CM && bottomObstacleCount >= 3 && semantics.rugCount === 0 && hasLowBumpInDepth) {
    return { alert: "rintangan_bawah", hazardCm: zones.floorCm };
  }

  return { alert: "aman", hazardCm: null };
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
  calibrationScale: number = 1.0,
  lang: DinoLanguage = "id"
): DinoDetectedObject | null {
  let bestSegObj: DinoDetectedObject | null = null;

  if (segLogits && segLogits.length >= 150 * SEG_GRID * SEG_GRID) {
    const patchArea = SEG_GRID * SEG_GRID;
    // Skor agregat per kelas rintangan (diprioritaskan kelas non-latar yang berada dekat di tengah)
    const classScores = new Float32Array(150);
    const classPatchDepths: number[][] = Array.from({ length: 150 }, () => []);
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

        // Sampling median lokal 5 titik di dalam patch 14x14 px agar tahan derau 1 piksel
        const px0 = gx * 14;
        const py0 = gy * 14;
        const rawMeters = regionPercentile(
          depthData,
          depthSize,
          px0 + 3,
          px0 + 12,
          py0 + 3,
          py0 + 12,
          0.35,
          3
        );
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
        classPatchDepths[topCls].push(distCm);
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
      const objDepths = classPatchDepths[bestId].sort((a, b) => a - b);
      const objP25 = objDepths[Math.min(objDepths.length - 1, Math.floor(objDepths.length * 0.25))];
      const zoneDistCm =
        zone === "depan"
          ? Math.round(0.65 * objP25 + 0.35 * zones.centerCm)
          : Math.round(objP25);
      const canonicalSegLabel = ADE20K_LABELS_ID[bestId] || "objek";
      const displaySegLabel =
        lang === "en" ? ADE20K_LABELS_EN[bestId] || "object" : canonicalSegLabel;
      bestSegObj = {
        label: displaySegLabel,
        canonicalLabel: canonicalSegLabel,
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
      const rawClsLabel = IMAGENET_LABELS_ID[bestIdx] || "objek";
      topClsObj = {
        label: lang === "en" ? translateImageNetLabelToEn(rawClsLabel) : rawClsLabel,
        canonicalLabel: rawClsLabel,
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
    const segCanonical = bestSegObj?.canonicalLabel ?? bestSegObj?.label;
    if (
      !bestSegObj ||
      segCanonical === "dinding" ||
      segCanonical === "alas tiang" ||
      segCanonical === "papan tanda"
    ) {
      return topClsObj;
    }
  }

  return bestSegObj ?? topClsObj;
}

const PERSON_ADJACENT_LABELS = new Set<string>([
  "orang",
  "person",
  "dinding",
  "wall",
  "alas tiang",
  "pakaian",
  "clothing",
  "baju",
  "kemeja",
  "kaos",
  "jaket",
  "celana",
  "topi",
  "kacamata",
  "wajah",
  "rambut",
]);

function buildPersonObjectWithExpression(
  recognizedPerson: DinoRecognizedPersonInput | null,
  currentObj: DinoDetectedObject | null,
  zones: DinoZoneDistancesCm,
  lang: DinoLanguage
): DinoDetectedObject | null {
  if (!recognizedPerson) return currentObj;

  const rawName = recognizedPerson.name?.trim() || "";
  const hasName = rawName.length > 0;
  const activeExpression =
    recognizedPerson.expression && (recognizedPerson.expressionConfidence ?? 1) >= 0.12
      ? recognizedPerson.expression
      : undefined;

  if (!hasName && !activeExpression) {
    return currentObj;
  }

  const canonical = (currentObj?.canonicalLabel ?? currentObj?.label ?? "").toLowerCase();
  const isPersonOrAdjacent = !currentObj || PERSON_ADJACENT_LABELS.has(canonical);

  // Tetap utamakan rintangan fisik nyata yang dekat (< 110 cm) seperti kursi/meja/pintu; jika lebih jauh atau orang/pakaian/dinding, tampilkan orang + ekspresinya
  const zoneDist =
    recognizedPerson.zone === "kiri"
      ? zones.leftCm
      : recognizedPerson.zone === "kanan"
        ? zones.rightCm
        : zones.centerCm;
  if (!isPersonOrAdjacent && zoneDist < 95) {
    return currentObj;
  }

  const exprWord = activeExpression ? formatExpressionLabel(activeExpression, lang) : "";
  const baseLabel = hasName
    ? rawName.charAt(0).toUpperCase() + rawName.slice(1)
    : lang === "en"
      ? "Person"
      : "Orang";
  const combinedLabel = exprWord ? `${baseLabel} (${exprWord})` : baseLabel;

  return {
    label: combinedLabel,
    canonicalLabel: "orang",
    isNamedPerson: true, // Pertahankan kapitalisasi nama/frasa saat diucapkan & ditampilkan
    expression: activeExpression,
    zone: currentObj && canonical === "orang" ? currentObj.zone : recognizedPerson.zone,
    distanceCm: currentObj && canonical === "orang" ? currentObj.distanceCm : zoneDist,
    confidence: recognizedPerson.confidence,
    source: "seg",
  };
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
  prevZones: DinoZoneDistancesCm | null = null,
  lumaData?: Uint8Array | null,
  lang: DinoLanguage = "id",
  recognizedPerson: DinoRecognizedPersonInput | null = null
): DinoNavigationResult {
  const isTooDark = avgBrightness < 22;

  const yTop = Math.floor(size * 0.20);
  const yMidBottom = Math.floor(size * 0.64);
  const yFloorTop = Math.floor(size * 0.76);
  const yFloorBottom = Math.floor(size * 0.96);

  const xThird1 = Math.floor(size * 0.34);
  const xThird2 = Math.floor(size * 0.66);
  const xFloorLeft = Math.floor(size * 0.24);
  const xFloorRight = Math.floor(size * 0.76);

  const semantics = inspectLowerSemantics(segLogits);
  const patchClasses = segLogits ? semantics.patchTopClass : null;

  // Gunakan masking semantik (abaikan lantai/jalan datar) + persentil 30% agar tepi meja/bayangan tidak membuat jarak terbaca terlalu dekat
  const leftRawMeters = regionObstacleRawMeters(depthData, patchClasses, size, 0, xThird1, yTop, yMidBottom, 0.30, 2, calibrationScale);
  const centerRawMeters = regionObstacleRawMeters(depthData, patchClasses, size, xThird1, xThird2, yTop, yMidBottom, 0.30, 2, calibrationScale);
  const rightRawMeters = regionObstacleRawMeters(depthData, patchClasses, size, xThird2, size, yTop, yMidBottom, 0.30, 2, calibrationScale);

  const floorCloseRawMeters = regionPercentile(depthData, size, xFloorLeft, xFloorRight, yFloorTop, yFloorBottom, 0.16);

  const rawZones: DinoZoneDistancesCm = {
    leftCm: metersToCm(calibrateDinoMeters(leftRawMeters, calibrationScale)),
    centerCm: metersToCm(calibrateDinoMeters(centerRawMeters, calibrationScale)),
    rightCm: metersToCm(calibrateDinoMeters(rightRawMeters, calibrationScale)),
    floorCm: metersToCm(calibrateDinoMeters(floorCloseRawMeters, calibrationScale)),
  };

  const zones: DinoZoneDistancesCm = prevZones
    ? {
      leftCm: smoothZoneDistance(rawZones.leftCm, prevZones.leftCm),
      centerCm: smoothZoneDistance(rawZones.centerCm, prevZones.centerCm),
      rightCm: smoothZoneDistance(rawZones.rightCm, prevZones.rightCm),
      floorCm: smoothZoneDistance(rawZones.floorCm, prevZones.floorCm),
    }
    : rawZones;

  const rawDetectedObject = extractDinoObjectFromVision(
    segLogits,
    clsLogits,
    depthData,
    zones,
    size,
    calibrationScale,
    lang
  );

  const detectedObject = buildPersonObjectWithExpression(
    recognizedPerson,
    rawDetectedObject,
    zones,
    lang
  );

  const { alert: floorAlert, hazardCm: floorHazardCm } = analyzeFloorHazards(
    depthData,
    segLogits,
    semantics,
    lumaData,
    detectedObject,
    zones,
    size,
    avgBrightness,
    calibrationScale
  );

  return composeDinoGuidanceResult(zones, floorAlert, floorHazardCm, isTooDark, detectedObject, lang);
}

function composeDinoGuidanceResult(
  zones: DinoZoneDistancesCm,
  floorAlert: DinoFloorAlert,
  floorHazardCm: number | null,
  isTooDark: boolean,
  detectedObject: DinoDetectedObject | null,
  lang: DinoLanguage
): DinoNavigationResult {
  const isEn = lang === "en";

  if (isTooDark) {
    return {
      hazardLevel: 1,
      recommendedAction: "berhenti",
      blockedZone: "tengah",
      floorAlert,
      isTooDark: true,
      zones,
      detectedObject: null,
      headline: isEn ? "Too Dark" : "Cahaya Terlalu Gelap",
      subtitle: isEn
        ? "Turn on a flashlight or move to a brighter area."
        : "Nyalakan senter atau pindah ke tempat lebih terang.",
      speechText: isEn
        ? "Lighting is too dark, camera cannot see clearly. Please be careful."
        : "Pencahayaan terlalu gelap, kamera kurang jelas. Harap hati-hati.",
    };
  }
  const objName = detectedObject
    ? detectedObject.label.charAt(0).toUpperCase() + detectedObject.label.slice(1)
    : null;
  const objDisplayLower = objName
    ? detectedObject?.isNamedPerson
      ? objName
      : objName.toLowerCase()
    : null;

  const centerBlocked = zones.centerCm < WARN_CM;
  const centerDanger = zones.centerCm < DANGER_CM;
  const leftDanger = zones.leftCm < SIDE_DANGER_CM;
  const rightDanger = zones.rightCm < SIDE_DANGER_CM;
  const centerVoice = formatVoiceDistance(zones.centerCm, lang);
  const objPhrase = objName ? `${objName} ` : isEn ? "obstacle " : "halangan ";
  const objPhraseLower = objDisplayLower ? `${objDisplayLower} ` : isEn ? "an obstacle " : "halangan ";

  const canonicalObj = detectedObject?.canonicalLabel ?? detectedObject?.label;
  const hasSolidNonStairObstacleInFront =
    Boolean(detectedObject) &&
    Boolean(canonicalObj) &&
    !NON_SOLID_FLOOR_STAIR_LABELS.has(canonicalObj!) &&
    !(canonicalObj === "dinding" && zones.centerCm > 85);

  const imminentSolidCollision = centerDanger && hasSolidNonStairObstacleInFront;

  // Prioritaskan bahaya jatuh di jalur lantai (lubang / tangga turun / turunan) kecuali ada tabrakan benda tepat di depan dada
  if (!imminentSolidCollision && floorAlert === "lubang") {
    const distCm = floorHazardCm ?? zones.floorCm;
    const distVoice = formatVoiceDistance(distCm, lang);
    const stopNow = distCm < 110;
    const speechText = isEn
      ? stopNow
        ? `Warning! Hole about ${distVoice} ahead, stop.`
        : `Careful! Hole about ${distVoice} ahead.`
      : stopNow
        ? `Awas! Ada lubang sekitar ${distVoice} di jalur depan, berhenti.`
        : `Hati-hati! Ada lubang sekitar ${distVoice} di jalur depan.`;
    return {
      hazardLevel: stopNow ? 2 : 1,
      recommendedAction: stopNow ? "berhenti" : "maju",
      blockedZone: stopNow ? "tengah" : "aman",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: isEn
        ? stopNow
          ? `Stop · Hole (${distCm} cm)`
          : `Hole Ahead (${distCm} cm)`
        : stopNow
          ? `Berhenti · Ada Lubang (${distCm} cm)`
          : `Waspada Lubang (${distCm} cm)`,
      subtitle: speechText,
      speechText,
    };
  }

  if (!imminentSolidCollision && floorAlert === "tangga_turun") {
    const distCm = floorHazardCm ?? zones.floorCm;
    const distVoice = formatVoiceDistance(distCm, lang);
    const stopNow = distCm < 100;
    const speechText = isEn
      ? stopNow
        ? `Warning! Stairs going down about ${distVoice} ahead, please stop.`
        : `Careful, stairs going down about ${distVoice} ahead.`
      : stopNow
        ? `Awas! Ada tangga turun sekitar ${distVoice} di depan, berhenti dulu.`
        : `Hati-hati, ada tangga turun sekitar ${distVoice} di depan.`;
    return {
      hazardLevel: stopNow ? 2 : 1,
      recommendedAction: stopNow ? "berhenti" : "maju",
      blockedZone: stopNow ? "tengah" : "aman",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: isEn
        ? stopNow
          ? `Warning! Stairs Down (${distCm} cm)`
          : `Stairs Down Ahead (${distCm} cm)`
        : stopNow
          ? `Awas! Tangga Turun (${distCm} cm)`
          : `Waspada Tangga Turun (${distCm} cm)`,
      subtitle: speechText,
      speechText,
    };
  }

  if (!imminentSolidCollision && floorAlert === "turunan") {
    const distCm = floorHazardCm ?? zones.floorCm;
    const distVoice = formatVoiceDistance(distCm, lang);
    const stopNow = distCm < 95;
    const speechText = isEn
      ? stopNow
        ? `Warning! Steep drop-off about ${distVoice} ahead, please stop.`
        : `Careful, drop-off about ${distVoice} ahead.`
      : stopNow
        ? `Awas! Ada turunan tajam sekitar ${distVoice} di depan, berhenti dulu.`
        : `Hati-hati, ada turunan sekitar ${distVoice} di depan.`;
    return {
      hazardLevel: stopNow ? 2 : 1,
      recommendedAction: stopNow ? "berhenti" : "maju",
      blockedZone: stopNow ? "tengah" : "aman",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: isEn
        ? stopNow
          ? `Warning! Drop-off (${distCm} cm)`
          : `Drop-off Ahead (${distCm} cm)`
        : stopNow
          ? `Awas! Turunan (${distCm} cm)`
          : `Waspada Turunan (${distCm} cm)`,
      subtitle: speechText,
      speechText,
    };
  }

  // Kasus 1: Jalur tengah terhalang (< WARN_CM)
  if (centerBlocked) {
    const leftClearer = zones.leftCm > zones.rightCm + CLEAR_MARGIN_CM;
    const rightClearer = zones.rightCm > zones.leftCm + CLEAR_MARGIN_CM;

    if (leftDanger && rightDanger && centerDanger) {
      const speechText = isEn
        ? `Stop, ${objPhraseLower}${centerVoice} ahead, narrow path.`
        : `Berhenti, ada ${objPhrase}${centerVoice} di depan, jalan sempit.`;
      return {
        hazardLevel: 2,
        recommendedAction: "berhenti",
        blockedZone: "semua",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: isEn
          ? `Stop · ${objName ?? "Path Blocked"} (${zones.centerCm} cm)`
          : `Berhenti · ${objName ?? "Jalan Tertutup"} (${zones.centerCm} cm)`,
        subtitle: speechText,
        speechText,
      };
    }

    if (rightClearer && !rightDanger) {
      const speechText = isEn
        ? `${centerDanger ? "Warning! " : ""}${objPhrase}${centerVoice} ahead, move right.`
        : `${centerDanger ? "Awas! Ada " : "Ada "}${objPhrase}${centerVoice} di depan, geser ke kanan.`;
      return {
        hazardLevel: centerDanger ? 2 : 1,
        recommendedAction: "geser_kanan",
        blockedZone: "tengah",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: isEn
          ? `${objName ?? "Obstacle"} (${zones.centerCm} cm) · Move Right`
          : `Ada ${objName ?? "Halangan"} (${zones.centerCm} cm) · Geser Kanan`,
        subtitle: speechText,
        speechText,
      };
    }

    if (leftClearer && !leftDanger) {
      const speechText = isEn
        ? `${centerDanger ? "Warning! " : ""}${objPhrase}${centerVoice} ahead, move left.`
        : `${centerDanger ? "Awas! Ada " : "Ada "}${objPhrase}${centerVoice} di depan, geser ke kiri.`;
      return {
        hazardLevel: centerDanger ? 2 : 1,
        recommendedAction: "geser_kiri",
        blockedZone: "tengah",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: isEn
          ? `${objName ?? "Obstacle"} (${zones.centerCm} cm) · Move Left`
          : `Ada ${objName ?? "Halangan"} (${zones.centerCm} cm) · Geser Kiri`,
        subtitle: speechText,
        speechText,
      };
    }

    if (!rightDanger && zones.rightCm >= zones.leftCm) {
      const speechText = isEn
        ? `${objPhrase}${centerVoice} ahead, try moving right.`
        : `Ada ${objPhrase}${centerVoice} di depan, coba geser ke kanan.`;
      return {
        hazardLevel: centerDanger ? 2 : 1,
        recommendedAction: "geser_kanan",
        blockedZone: "tengah",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: isEn
          ? `${objName ?? "Obstacle"} (${zones.centerCm} cm) · Move Right`
          : `Ada ${objName ?? "Halangan"} (${zones.centerCm} cm) · Geser Kanan`,
        subtitle: speechText,
        speechText,
      };
    }

    if (!leftDanger) {
      const speechText = isEn
        ? `${objPhrase}${centerVoice} ahead, try moving left.`
        : `Ada ${objPhrase}${centerVoice} di depan, coba geser ke kiri.`;
      return {
        hazardLevel: centerDanger ? 2 : 1,
        recommendedAction: "geser_kiri",
        blockedZone: "tengah",
        floorAlert,
        isTooDark: false,
        zones,
        detectedObject,
        headline: isEn
          ? `${objName ?? "Obstacle"} (${zones.centerCm} cm) · Move Left`
          : `Ada ${objName ?? "Halangan"} (${zones.centerCm} cm) · Geser Kiri`,
        subtitle: speechText,
        speechText,
      };
    }

    const speechText = isEn
      ? `Stop, ${objPhraseLower}${centerVoice} ahead.`
      : `Berhenti, ada ${objPhrase}${centerVoice} di depan.`;
    return {
      hazardLevel: 2,
      recommendedAction: "berhenti",
      blockedZone: "semua",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: isEn
        ? `Stop · ${objName ?? "Obstacle"} (${zones.centerCm} cm)`
        : `Berhenti · ${objName ?? "Halangan"} (${zones.centerCm} cm)`,
      subtitle: speechText,
      speechText,
    };
  }

  // Kasus 2: Jalur tengah aman, tetapi ada benda rendah tepat di depan kaki
  if (floorAlert === "rintangan_bawah") {
    const floorVoice = formatVoiceDistance(zones.floorCm, lang);
    const speechText = isEn
      ? `Careful, low obstacle about ${floorVoice} on the floor ahead.`
      : `Hati-hati, ada benda rendah sekitar ${floorVoice} di lantai depan.`;
    return {
      hazardLevel: 1,
      recommendedAction: "maju",
      blockedZone: "aman",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: isEn ? `Low Obstacle (${zones.floorCm} cm)` : `Waspada Benda Rendah (${zones.floorCm} cm)`,
      subtitle: speechText,
      speechText,
    };
  }

  // Kasus 3: Jalur tengah aman, sisi kiri/kanan mepet
  if (leftDanger && !rightDanger) {
    const leftVoice = formatVoiceDistance(zones.leftCm, lang);
    const speechText = isEn
      ? `Left side close about ${leftVoice}, move slightly right.`
      : `Sisi kiri dekat sekitar ${leftVoice}, sedikit geser ke kanan.`;
    return {
      hazardLevel: 1,
      recommendedAction: "geser_kanan",
      blockedZone: "kiri",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: isEn ? "Left Side Close · Move Right" : "Sisi Kiri Dekat · Geser Kanan",
      subtitle: speechText,
      speechText,
    };
  }

  if (rightDanger && !leftDanger) {
    const rightVoice = formatVoiceDistance(zones.rightCm, lang);
    const speechText = isEn
      ? `Right side close about ${rightVoice}, move slightly left.`
      : `Sisi kanan dekat sekitar ${rightVoice}, sedikit geser ke kiri.`;
    return {
      hazardLevel: 1,
      recommendedAction: "geser_kiri",
      blockedZone: "kanan",
      floorAlert,
      isTooDark: false,
      zones,
      detectedObject,
      headline: isEn ? "Right Side Close · Move Left" : "Sisi Kanan Dekat · Geser Kiri",
      subtitle: speechText,
      speechText,
    };
  }

  const zoneEn =
    detectedObject?.zone === "kiri" ? "left" : detectedObject?.zone === "kanan" ? "right" : "front";
  const safeSpeech = objDisplayLower
    ? detectedObject && detectedObject.zone !== "depan"
      ? isEn
        ? `Path ahead is clear, ${objDisplayLower} on the ${zoneEn} about ${formatVoiceDistance(detectedObject.distanceCm, lang)}.`
        : `Jalur depan aman, terlihat ${objDisplayLower} di ${detectedObject.zone} sekitar ${formatVoiceDistance(detectedObject.distanceCm, lang)}.`
      : isEn
        ? `Path ahead is clear, ${objDisplayLower} about ${centerVoice}.`
        : `Jalur depan aman, terlihat ${objDisplayLower} sekitar ${centerVoice}.`
    : isEn
      ? `Path ahead is clear, ${centerVoice}.`
      : `Jalur depan aman, ${centerVoice}.`;
  return {
    hazardLevel: 0,
    recommendedAction: "maju",
    blockedZone: "aman",
    floorAlert,
    isTooDark: false,
    zones,
    detectedObject,
    headline: objName
      ? isEn
        ? `Path Clear · ${objName}`
        : `Jalur Aman · ${objName}`
      : isEn
        ? "Path Ahead Clear"
        : "Jalur Depan Aman",
    subtitle: safeSpeech,
    speechText: safeSpeech,
  };
}

/**
 * Menyelaraskan hasil DINOv2 yang sudah ada dengan wajah terdaftar yang baru dikenali,
 * agar kartu panduan dan suara TTS langsung menyebut nama orangnya tanpa menunggu frame DINOv2 berikutnya.
 */
export function applyRecognizedPersonToDinoResult(
  result: DinoNavigationResult | null,
  recognizedPerson: DinoRecognizedPersonInput | null,
  lang: DinoLanguage = "id"
): DinoNavigationResult | null {
  if (!result || !recognizedPerson || result.isTooDark) {
    return result;
  }

  const updatedObj = buildPersonObjectWithExpression(
    recognizedPerson,
    result.detectedObject,
    result.zones,
    lang
  );
  if (!updatedObj || updatedObj === result.detectedObject) {
    return result;
  }

  const currentObj = result.detectedObject;
  if (
    currentObj &&
    currentObj.label.toLowerCase() === updatedObj.label.toLowerCase() &&
    currentObj.expression === updatedObj.expression
  ) {
    return result;
  }

  if (
    result.floorAlert === "lubang" ||
    result.floorAlert === "tangga_turun" ||
    result.floorAlert === "turunan"
  ) {
    return {
      ...result,
      detectedObject: updatedObj,
    };
  }

  return composeDinoGuidanceResult(
    result.zones,
    result.floorAlert,
    result.zones.floorCm,
    result.isTooDark,
    updatedObj,
    lang
  );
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
