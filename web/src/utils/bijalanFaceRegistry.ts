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
  detectedAt: number;
}

const STORAGE_KEY = "bijalan_registered_faces_v1";
const MAX_SAMPLES_PER_PERSON = 8;
export const DEFAULT_FACE_MATCH_THRESHOLD = 0.60;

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
      effectiveDist = 0.6 * minSampleDist + 0.4 * centroidDist;
    }

    if (effectiveDist < bestEffectiveDist) {
      bestEffectiveDist = effectiveDist;
      bestProfile = profile;
    }
  }

  if (!bestProfile || bestEffectiveDist > maxDistance) return null;

  // Pemetaan keyakinan: jarak 0.25 -> 99%, jarak 0.45 -> 84%, jarak 0.60 -> 68%
  const rawConf = 1 - Math.max(0, bestEffectiveDist - 0.22) * 0.85;
  const confidence = Math.max(0.5, Math.min(0.99, Number(rawConf.toFixed(2))));

  return {
    id: bestProfile.id,
    name: bestProfile.name,
    distance: Number(bestEffectiveDist.toFixed(3)),
    confidence,
    zone,
    detectedAt: Date.now(),
  };
}
