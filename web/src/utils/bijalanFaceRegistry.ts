export type FaceExpressionKey =
  | "happy"
  | "sad"
  | "angry"
  | "surprised"
  | "fearful"
  | "disgusted"
  | "neutral";

export interface FaceExpressionResult {
  key: FaceExpressionKey;
  confidence: number;
}

export interface RegisteredFaceProfile {
  id: string;
  name: string;
  descriptors: number[][];
  thumbnail?: string;
  createdAt: number;
}

export interface RecognizedFaceMatch {
  id: string;
  name: string;
  distance: number;
  confidence: number; // 0..1
  zone: "kiri" | "depan" | "kanan";
  expression?: FaceExpressionKey;
  expressionConfidence?: number;
  detectedAt: number;
}

const VALID_EXPRESSIONS: FaceExpressionKey[] = [
  "happy",
  "sad",
  "angry",
  "surprised",
  "fearful",
  "disgusted",
  "neutral",
];

// Ambang terkalibrasi per ekspresi karena faceExpressionNet cenderung memberi bias skor lebih tinggi
// pada neutral & sad dibandingkan angry/surprised/fearful/disgusted pada kamera webcam/HP.
const EXPRESSIVE_THRESHOLDS: Array<{ key: FaceExpressionKey; minScore: number }> = [
  { key: "happy", minScore: 0.24 },
  { key: "surprised", minScore: 0.15 },
  { key: "angry", minScore: 0.13 },
  { key: "fearful", minScore: 0.13 },
  { key: "disgusted", minScore: 0.13 },
  { key: "sad", minScore: 0.30 },
];

export function pickDominantExpression(
  scores?: Record<string, number> | null
): FaceExpressionResult | undefined {
  if (!scores) return undefined;

  let bestExprKey: FaceExpressionKey | null = null;
  let bestExprScore = -1;
  let bestNormalizedRatio = -1;

  for (const { key, minScore } of EXPRESSIVE_THRESHOLDS) {
    const val = scores[key];
    if (typeof val === "number" && Number.isFinite(val) && val >= minScore) {
      const ratio = val / minScore;
      if (ratio > bestNormalizedRatio) {
        bestNormalizedRatio = ratio;
        bestExprKey = key;
        bestExprScore = val;
      }
    }
  }
  if (bestExprKey) {
    return {
      key: bestExprKey,
      confidence: Number(bestExprScore.toFixed(2)),
    };
  }

  let bestKey: FaceExpressionKey = "neutral";
  let bestScore = -1;
  for (const key of VALID_EXPRESSIONS) {
    const val = scores[key];
    if (typeof val === "number" && Number.isFinite(val) && val > bestScore) {
      bestScore = val;
      bestKey = key;
    }
  }
  if (bestScore < 0) return undefined;
  return {
    key: bestKey,
    confidence: Number(bestScore.toFixed(2)),
  };
}

export function formatExpressionLabel(
  key: FaceExpressionKey | undefined,
  lang: "id" | "en" = "id"
): string {
  if (!key) return "";
  if (lang === "en") {
    switch (key) {
      case "happy":
        return "smiling";
      case "sad":
        return "sad";
      case "angry":
        return "angry";
      case "surprised":
        return "surprised";
      case "fearful":
        return "fearful";
      case "disgusted":
        return "uncomfortable";
      default:
        return "neutral";
    }
  }
  switch (key) {
    case "happy":
      return "tersenyum";
    case "sad":
      return "sedih";
    case "angry":
      return "marah";
    case "surprised":
      return "terkejut";
    case "fearful":
      return "cemas";
    case "disgusted":
      return "tidak nyaman";
    default:
      return "netral";
  }
}

const STORAGE_KEY = "bijalan_registered_faces_v1";
const MAX_SAMPLES_PER_PERSON = 8;
export const DEFAULT_FACE_MATCH_THRESHOLD = 0.46;
const MAX_SAMPLE_DISTANCE_CEILING = 0.48;
const AMBIGUITY_MARGIN_MIN = 0.04;

export function loadRegisteredFaces(): RegisteredFaceProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RegisteredFaceProfile =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        Array.isArray(item.descriptors) &&
        item.descriptors.length > 0
    );
  } catch {
    return [];
  }
}

export function saveRegisteredFaces(profiles: RegisteredFaceProfile[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // Abaikan jika localStorage penuh atau dibatasi browser
  }
}

function normalizeVector(vec: Float32Array | number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  return Array.from(vec, (v) => Number((v / norm).toFixed(6)));
}

export function upsertRegisteredFaceBatch(
  name: string,
  descriptors: Array<Float32Array | number[]>,
  thumbnail?: string
): RegisteredFaceProfile[] {
  const cleanName = name.trim();
  if (!cleanName || descriptors.length === 0) return loadRegisteredFaces();

  const vectors = descriptors.map((d) => normalizeVector(d));
  const current = loadRegisteredFaces();
  const existingIdx = current.findIndex(
    (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
  );

  let next: RegisteredFaceProfile[];
  if (existingIdx >= 0) {
    const existing = current[existingIdx];
    const updatedDescriptors = [...existing.descriptors, ...vectors].slice(-MAX_SAMPLES_PER_PERSON);
    const updated: RegisteredFaceProfile = {
      ...existing,
      name: cleanName,
      descriptors: updatedDescriptors,
      thumbnail: thumbnail ?? existing.thumbnail,
    };
    next = [...current];
    next[existingIdx] = updated;
  } else {
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `face_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    next = [
      {
        id,
        name: cleanName,
        descriptors: vectors.slice(-MAX_SAMPLES_PER_PERSON),
        thumbnail,
        createdAt: Date.now(),
      },
      ...current,
    ];
  }

  saveRegisteredFaces(next);
  return next;
}

export function upsertRegisteredFace(
  name: string,
  descriptor: Float32Array | number[],
  thumbnail?: string
): RegisteredFaceProfile[] {
  return upsertRegisteredFaceBatch(name, [descriptor], thumbnail);
}

export function deleteRegisteredFace(id: string): RegisteredFaceProfile[] {
  const next = loadRegisteredFaces().filter((p) => p.id !== id);
  saveRegisteredFaces(next);
  return next;
}

export function clearRegisteredFaces(): RegisteredFaceProfile[] {
  saveRegisteredFaces([]);
  return [];
}

export function euclideanFaceDistance(
  a: Float32Array | number[],
  b: Float32Array | number[]
): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function computeProfileCentroid(descriptors: number[][]): number[] {
  if (descriptors.length === 0) return [];
  const dim = descriptors[0].length;
  const mean = new Array<number>(dim).fill(0);
  for (const vec of descriptors) {
    for (let i = 0; i < dim; i++) {
      mean[i] += vec[i] ?? 0;
    }
  }
  for (let i = 0; i < dim; i++) {
    mean[i] /= descriptors.length;
  }
  return normalizeVector(mean);
}

/**
 * Mencocokkan vektor embedding wajah 128-dim menggunakan kombinasi
 * jarak sampel terdekat (nearest-neighbor) dan rata-rata profil (centroid).
 */
export function matchFaceDescriptor(
  query: Float32Array | number[],
  profiles: RegisteredFaceProfile[],
  zone: "kiri" | "depan" | "kanan" = "depan",
  maxDistance: number = DEFAULT_FACE_MATCH_THRESHOLD
): RecognizedFaceMatch | null {
  if (profiles.length === 0) return null;

  const normQuery = normalizeVector(query);
  let bestProfile: RegisteredFaceProfile | null = null;
  let bestEffectiveDist = Infinity;
  let bestMinSampleDist = Infinity;
  let secondBestEffectiveDist = Infinity;

  for (const profile of profiles) {
    let minSampleDist = Infinity;
    for (const sample of profile.descriptors) {
      const dist = euclideanFaceDistance(normQuery, sample);
      if (dist < minSampleDist) {
        minSampleDist = dist;
      }
    }

    let effectiveDist = minSampleDist;
    if (profile.descriptors.length >= 2) {
      const centroid = computeProfileCentroid(profile.descriptors);
      const centroidDist = euclideanFaceDistance(normQuery, centroid);
      effectiveDist = 0.7 * minSampleDist + 0.3 * centroidDist;
    }

    if (effectiveDist < bestEffectiveDist) {
      secondBestEffectiveDist = bestEffectiveDist;
      bestEffectiveDist = effectiveDist;
      bestMinSampleDist = minSampleDist;
      bestProfile = profile;
    } else if (effectiveDist < secondBestEffectiveDist) {
      secondBestEffectiveDist = effectiveDist;
    }
  }

  if (
    !bestProfile ||
    bestEffectiveDist > maxDistance ||
    bestMinSampleDist > MAX_SAMPLE_DISTANCE_CEILING
  ) {
    return null;
  }

  // Jika ada >= 2 profil dan jaraknya hampir sama (ambigu antara 2 orang), tolak agar tidak salah tebak
  if (
    profiles.length >= 2 &&
    bestEffectiveDist > 0.35 &&
    secondBestEffectiveDist - bestEffectiveDist < AMBIGUITY_MARGIN_MIN
  ) {
    return null;
  }

  // Pemetaan keyakinan: jarak 0.22 -> 99%, jarak 0.35 -> 88%, jarak 0.46 -> 74%
  const rawConf = 1 - Math.max(0, bestEffectiveDist - 0.22) * 1.05;
  const confidence = Math.max(0.55, Math.min(0.99, Number(rawConf.toFixed(2))));

  return {
    id: bestProfile.id,
    name: bestProfile.name,
    distance: Number(bestEffectiveDist.toFixed(3)),
    confidence,
    zone,
    detectedAt: Date.now(),
  };
}
