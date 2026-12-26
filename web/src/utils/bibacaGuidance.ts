import type { Block } from "tesseract.js";

export type BibacaLanguage = "id" | "en";

export type BibacaGuidanceStatus =
  | "searching"
  | "too_dark"
  | "blurry"
  | "cut_left"
  | "cut_right"
  | "cut_top"
  | "cut_bottom"
  | "too_close"
  | "too_far"
  | "ready";

export interface FrameQualityMetrics {
  avgBrightness: number; // 0..255
  sharpnessScore: number; // Peak local Laplacian variance
  isTooDark: boolean;
  isBlurry: boolean;
}

export interface BibacaGuidanceResult {
  status: BibacaGuidanceStatus;
  isAligned: boolean;
  headline: string;
  instruction: string;
  speechText: string;
  orderedText: string;
  avgConfidence: number;
  lineCount: number;
  quality: FrameQualityMetrics;
  textCoverageBox?: {
    x0Pct: number;
    y0Pct: number;
    x1Pct: number;
    y1Pct: number;
  };
}

const DARK_LUMA_THRESHOLD = 32;
const BLUR_PEAK_SHARPNESS_THRESHOLD = 28;
// Batas tepi sejati (2.5%) agar seluruh halaman yang masuk kamera tetap terbaca penuh
const EDGE_MARGIN_X = 0.025;
const EDGE_MARGIN_TOP = 0.025;
const EDGE_MARGIN_BOTTOM = 0.96;
const MIN_VALID_LINE_CONFIDENCE = 46;
const GOOD_READ_CONFIDENCE = 50;

/**
 * Mengevaluasi kecerahan dan ketajaman (blur) frame kamera.
 * Menggunakan puncak ketajaman per sel grid (4x4) agar kertas putih polos
 * dengan tulisan kecil tidak salah dianggap buram.
 */
export function evaluateFrameQuality(
  canvas: HTMLCanvasElement
): FrameQualityMetrics {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width < 16 || canvas.height < 16) {
    return {
      avgBrightness: 128,
      sharpnessScore: 120,
      isTooDark: false,
      isBlurry: false,
    };
  }

  const sampleW = 240;
  const sampleH = Math.max(135, Math.round((canvas.height / canvas.width) * sampleW));
  const probe = document.createElement("canvas");
  probe.width = sampleW;
  probe.height = sampleH;
  const pCtx = probe.getContext("2d", { willReadFrequently: true });
  if (!pCtx) {
    return {
      avgBrightness: 128,
      sharpnessScore: 120,
      isTooDark: false,
      isBlurry: false,
    };
  }

  pCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
  const { data } = pCtx.getImageData(0, 0, sampleW, sampleH);
  const totalPixels = sampleW * sampleH;
  const luma = new Float32Array(totalPixels);

  let lumaSum = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    luma[p] = y;
    lumaSum += y;
  }
  const avgBrightness = lumaSum / totalPixels;

  const gridCols = 4;
  const gridRows = 4;
  const cellW = Math.floor((sampleW - 2) / gridCols);
  const cellH = Math.floor((sampleH - 2) / gridRows);
  const cellVariances: number[] = [];

  for (let gr = 0; gr < gridRows; gr++) {
    const y0 = 1 + gr * cellH;
    const y1 = Math.min(sampleH - 1, y0 + cellH);
    for (let gc = 0; gc < gridCols; gc++) {
      const x0 = 1 + gc * cellW;
      const x1 = Math.min(sampleW - 1, x0 + cellW);
      let lapSum = 0;
      let lapSqSum = 0;
      let count = 0;

      for (let y = y0; y < y1; y++) {
        const row = y * sampleW;
        for (let x = x0; x < x1; x++) {
          const idx = row + x;
          const lap =
            luma[idx - 1] +
            luma[idx + 1] +
            luma[idx - sampleW] +
            luma[idx + sampleW] -
            4 * luma[idx];
          lapSum += lap;
          lapSqSum += lap * lap;
          count++;
        }
      }

      if (count > 0) {
        const mean = lapSum / count;
        cellVariances.push(Math.max(0, lapSqSum / count - mean * mean));
      }
    }
  }

  cellVariances.sort((a, b) => b - a);
  const topCells = cellVariances.slice(0, 3);
  const peakVariance =
    topCells.length > 0
      ? topCells.reduce((s, v) => s + v, 0) / topCells.length
      : 120;
  const sharpnessScore = Number(peakVariance.toFixed(1));

  return {
    avgBrightness: Math.round(avgBrightness),
    sharpnessScore,
    isTooDark: avgBrightness < DARK_LUMA_THRESHOLD,
    isBlurry: sharpnessScore < BLUR_PEAK_SHARPNESS_THRESHOLD,
  };
}

interface ExtractedLine {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  height: number;
}

function isReadableLineText(text: string): boolean {
  const alnumMatches = text.match(/[A-Za-z0-9\u00C0-\u024F]/g);
  if (!alnumMatches || alnumMatches.length < 2) return false;
  // Tolak baris yang mayoritas simbol acak (mis. "|| _ ~ / \")
  const nonSpaceLen = text.replace(/\s+/g, "").length;
  return alnumMatches.length / Math.max(1, nonSpaceLen) >= 0.5;
}

/**
 * Mengekstrak baris valid dari struktur blocks Tesseract (menyaring baris noise/acak)
 * dan mengurutkannya dari atas ke bawah (y0), lalu kiri ke kanan (x0).
 */
export function extractOrderedLinesFromBlocks(
  blocks: Block[] | null | undefined,
  fallbackText: string = ""
): { lines: ExtractedLine[]; orderedText: string; avgConfidence: number } {
  const collected: ExtractedLine[] = [];

  if (blocks && blocks.length > 0) {
    for (const block of blocks) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          const clean = (line.text ?? "").replace(/[ \t]+/g, " ").trim();
          if (!clean) continue;
          if (!isReadableLineText(clean)) continue;
          // Saring baris berkeyakinan rendah agar noise tekstur/meja tidak ikut terbaca
          const minConf = clean.length < 6 ? MIN_VALID_LINE_CONFIDENCE + 8 : MIN_VALID_LINE_CONFIDENCE;
          if (line.confidence < minConf) continue;

          const box = line.bbox;
          collected.push({
            text: clean,
            confidence: line.confidence,
            x0: box.x0,
            y0: box.y0,
            x1: box.x1,
            y1: box.y1,
            height: Math.max(1, box.y1 - box.y0),
          });
        }
      }
    }
  }

  if (collected.length === 0) {
    const cleanedFallback = fallbackText
      .replace(/[ \t]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return {
      lines: [],
      orderedText: isReadableLineText(cleanedFallback) ? cleanedFallback : "",
      avgConfidence: 0,
    };
  }

  const heights = collected.map((l) => l.height).sort((a, b) => a - b);
  const medianH = heights[Math.floor(heights.length / 2)] || 14;
  const rowTolerance = Math.max(6, medianH * 0.55);

  const sorted = [...collected].sort((a, b) => {
    if (Math.abs(a.y0 - b.y0) <= rowTolerance) {
      return a.x0 - b.x0;
    }
    return a.y0 - b.y0;
  });

  const mergedLines: string[] = [];
  let currentLineText = sorted[0].text;
  let currentLineY = sorted[0].y0;

  for (let i = 1; i < sorted.length; i++) {
    const item = sorted[i];
    if (Math.abs(item.y0 - currentLineY) <= rowTolerance) {
      currentLineText = `${currentLineText} ${item.text}`;
    } else {
      mergedLines.push(currentLineText);
      currentLineText = item.text;
      currentLineY = item.y0;
    }
  }
  mergedLines.push(currentLineText);

  const avgConfidence = Math.round(
    sorted.reduce((sum, l) => sum + l.confidence, 0) / sorted.length
  );

  return {
    lines: sorted,
    orderedText: mergedLines.join("\n").trim(),
    avgConfidence,
  };
}

/**
 * Menggabungkan kualitas frame + bounding box baris Tesseract yang valid untuk
 * panduan arah kamera real-time (kiri, kanan, atas, bawah, mundur, dekatkan).
 */
export function analyzeBibacaFrame(
  imageWidth: number,
  imageHeight: number,
  quality: FrameQualityMetrics,
  blocks: Block[] | null | undefined,
  rawText: string,
  lang: BibacaLanguage = "id"
): BibacaGuidanceResult {
  const isEn = lang === "en";

  if (quality.isTooDark) {
    return {
      status: "too_dark",
      isAligned: false,
      headline: isEn ? "Too Dark" : "Terlalu Gelap",
      instruction: isEn
        ? "Move to a brighter area or turn on a light."
        : "Pencahayaan kurang, arahkan ke tempat lebih terang.",
      speechText: isEn
        ? "Lighting is too dark, please move to a brighter area."
        : "Pencahayaan kurang terang, harap arahkan ke tempat lebih terang.",
      orderedText: "",
      avgConfidence: 0,
      lineCount: 0,
      quality,
    };
  }

  if (quality.isBlurry) {
    return {
      status: "blurry",
      isAligned: false,
      headline: isEn ? "Hold Steady" : "Kamera Goyang / Buram",
      instruction: isEn
        ? "Hold the camera steady for a moment to focus."
        : "Tahan kamera sebentar agar tulisan fokus.",
      speechText: isEn
        ? "Image is blurry, hold the camera steady."
        : "Gambar buram, tahan kamera sebentar.",
      orderedText: "",
      avgConfidence: 0,
      lineCount: 0,
      quality,
    };
  }

  const { lines, orderedText, avgConfidence } = extractOrderedLinesFromBlocks(blocks, rawText);

  if (lines.length === 0) {
    return {
      status: "searching",
      isAligned: false,
      headline: isEn ? "Searching for Text..." : "Mencari Tulisan...",
      instruction: isEn
        ? "Point the camera at text, or move slightly closer if text is small."
        : "Arahkan kamera ke tulisan, atau dekatkan sedikit jika huruf kecil.",
      speechText: "",
      orderedText: "",
      avgConfidence: 0,
      lineCount: 0,
      quality,
    };
  }

  // Gunakan baris yang kuat (confidence >= 54 atau panjang >= 4) agar outlier noise pinggir tidak mengacaukan arah
  const solidLines = lines.filter((l) => l.confidence >= 54 || l.text.length >= 4);
  const boxLines = solidLines.length > 0 ? solidLines : lines;

  let minX0 = Infinity;
  let minY0 = Infinity;
  let maxX1 = -Infinity;
  let maxY1 = -Infinity;
  let maxLineHeight = 0;

  for (const l of boxLines) {
    if (l.x0 < minX0) minX0 = l.x0;
    if (l.y0 < minY0) minY0 = l.y0;
    if (l.x1 > maxX1) maxX1 = l.x1;
    if (l.y1 > maxY1) maxY1 = l.y1;
    if (l.height > maxLineHeight) maxLineHeight = l.height;
  }

  const x0Ratio = minX0 / Math.max(1, imageWidth);
  const y0Ratio = minY0 / Math.max(1, imageHeight);
  const x1Ratio = maxX1 / Math.max(1, imageWidth);
  const y1Ratio = maxY1 / Math.max(1, imageHeight);
  const maxLineRatio = maxLineHeight / Math.max(1, imageHeight);

  const textCoverageBox = {
    x0Pct: Math.round(x0Ratio * 100),
    y0Pct: Math.round(y0Ratio * 100),
    x1Pct: Math.round(x1Ratio * 100),
    y1Pct: Math.round(y1Ratio * 100),
  };

  const cutLeft = x0Ratio < EDGE_MARGIN_X;
  const cutRight = x1Ratio > 1 - EDGE_MARGIN_X;
  const cutTop = y0Ratio < EDGE_MARGIN_TOP;
  const cutBottom = y1Ratio > EDGE_MARGIN_BOTTOM;

  if ((cutLeft && cutRight) || (cutTop && cutBottom) || maxLineRatio > 0.25) {
    return {
      status: "too_close",
      isAligned: false,
      headline: isEn ? "Too Close · Move Back" : "Terlalu Dekat · Mundurkan Kamera",
      instruction: isEn
        ? "Text is cut off across edges. Move camera back slightly."
        : "Tulisan terlalu besar atau terpotong di tepi. Mundurkan kamera sedikit.",
      speechText: isEn
        ? "Too close, move the camera back slightly."
        : "Terlalu dekat, mundurkan kamera sedikit.",
      orderedText,
      avgConfidence,
      lineCount: lines.length,
      quality,
      textCoverageBox,
    };
  }

  if (cutLeft) {
    return {
      status: "cut_left",
      isAligned: false,
      headline: isEn ? "Cut on Left · Move Left" : "Terpotong Kiri · Geser ke Kiri",
      instruction: isEn
        ? "Left edge is cut off. Move camera slightly to the left."
        : "Teks terpotong di kiri. Geser kamera sedikit ke kiri.",
      speechText: isEn
        ? "Text cut off on the left, move camera left."
        : "Tulisan terpotong di kiri, geser kamera ke kiri.",
      orderedText,
      avgConfidence,
      lineCount: lines.length,
      quality,
      textCoverageBox,
    };
  }

  if (cutRight) {
    return {
      status: "cut_right",
      isAligned: false,
      headline: isEn ? "Cut on Right · Move Right" : "Terpotong Kanan · Geser ke Kanan",
      instruction: isEn
        ? "Right edge is cut off. Move camera slightly to the right."
        : "Teks terpotong di kanan. Geser kamera sedikit ke kanan.",
      speechText: isEn
        ? "Text cut off on the right, move camera right."
        : "Tulisan terpotong di kanan, geser kamera ke kanan.",
      orderedText,
      avgConfidence,
      lineCount: lines.length,
      quality,
      textCoverageBox,
    };
  }

  if (cutTop) {
    return {
      status: "cut_top",
      isAligned: false,
      headline: isEn ? "Cut at Top · Aim Higher" : "Terpotong Atas · Naikkan Kamera",
      instruction: isEn
        ? "Top lines are near the upper edge. Tilt camera slightly up."
        : "Baris atas terpotong. Naikkan kamera sedikit ke atas.",
      speechText: isEn
        ? "Text cut off at the top, move camera slightly up."
        : "Tulisan terpotong di atas, naikkan kamera sedikit.",
      orderedText,
      avgConfidence,
      lineCount: lines.length,
      quality,
      textCoverageBox,
    };
  }

  if (cutBottom) {
    return {
      status: "cut_bottom",
      isAligned: false,
      headline: isEn ? "Cut at Bottom · Aim Lower" : "Terpotong Bawah · Turunkan Kamera",
      instruction: isEn
        ? "Bottom lines are too low. Tilt camera slightly down."
        : "Baris bawah terpotong. Turunkan kamera sedikit ke bawah.",
      speechText: isEn
        ? "Text cut off at the bottom, move camera slightly down."
        : "Tulisan terpotong di bawah, turunkan kamera sedikit.",
      orderedText,
      avgConfidence,
      lineCount: lines.length,
      quality,
      textCoverageBox,
    };
  }

  if (avgConfidence < GOOD_READ_CONFIDENCE && orderedText.length < 18) {
    return {
      status: "too_far",
      isAligned: false,
      headline: isEn ? "Too Small · Move Closer" : "Tulisan Kecil · Dekatkan Kamera",
      instruction: isEn
        ? "Text is too small or faint. Move closer and hold steady."
        : "Tulisan terlalu kecil atau kurang jelas. Dekatkan kamera sedikit.",
      speechText: isEn
        ? "Text is small or unclear, move the camera closer."
        : "Tulisan kurang jelas, dekatkan kamera sedikit.",
      orderedText,
      avgConfidence,
      lineCount: lines.length,
      quality,
      textCoverageBox,
    };
  }

  return {
    status: "ready",
    isAligned: true,
    headline: isEn ? "Reading Full Page Live" : "Membaca Halaman Live",
    instruction: isEn
      ? "Scanning continuously. Keep steady or turn to the next page anytime."
      : "Memindai berulang otomatis. Tahan atau geser ke halaman lain kapan saja.",
    speechText: "",
    orderedText,
    avgConfidence,
    lineCount: lines.length,
    quality,
    textCoverageBox,
  };
}
