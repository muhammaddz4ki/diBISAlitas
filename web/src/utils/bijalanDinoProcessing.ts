import { Tensor } from "onnxruntime-web";

/**
 * Ukuran input Unified Mobile DINOv2 (wajib kelipatan 14 karena patch size 14x14).
 * 196 = 14 * 14 -> ~2.6x lebih ringan di HP dibanding 252x252 & ~7x lebih ringan dibanding 518x518.
 */
export const DINO_INPUT_SIZE = 196;

const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
const IMAGENET_STD = [0.229, 0.224, 0.225] as const;

export interface DinoPreprocessResult {
  tensor: Tensor;
  avgBrightness: number; // 0..255 untuk deteksi kondisi terlalu gelap
  lumaData: Uint8Array; // 196x196 luminansi untuk deteksi lubang gelap & pola anak tangga
}

/**
 * Mengekstrak tensor NCHW [1, 3, 196, 196] ter-normalisasi standar ImageNet
 * untuk model Unified DINOv2 (backbone beku) sekaligus menghitung kecerahan rata-rata.
 */
export function extractDinoNchwTensor(
  canvas: HTMLCanvasElement,
  targetSize: number = DINO_INPUT_SIZE
): DinoPreprocessResult {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas context not found");
  }

  const imageData = ctx.getImageData(0, 0, targetSize, targetSize).data;
  const area = targetSize * targetSize;
  const float32Data = new Float32Array(3 * area);
  const lumaData = new Uint8Array(area);

  let brightnessSum = 0;

  for (let i = 0; i < area; i++) {
    const p = i * 4;
    const r = imageData[p];
    const g = imageData[p + 1];
    const b = imageData[p + 2];

    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    lumaData[i] = Math.round(luma);
    brightnessSum += luma;

    float32Data[i] = (r / 255.0 - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
    float32Data[i + area] = (g / 255.0 - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
    float32Data[i + 2 * area] = (b / 255.0 - IMAGENET_STD[2]) / IMAGENET_STD[2];
  }

  return {
    tensor: new Tensor("float32", float32Data, [1, 3, targetSize, targetSize]),
    avgBrightness: brightnessSum / area,
    lumaData,
  };
}
