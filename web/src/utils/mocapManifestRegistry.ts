/**
 * Dynamic Motion Capture Manifest Registry (Auto-Discovery for BISINDO & ASL)
 *
 * Fetches & caches `/motions/bisindo/manifest.json` and `/motions/asl/manifest.json`
 * at runtime so any new `.json` SLMA clip dropped into `web/public/motions/{lang}/`
 * by our converters (`glb_to_slma_json.py`, `smplx_to_slma_json.py`,
 * `pose_to_slma_json.py`, `blender_export_slma_pose.py`) is discovered and played
 * automatically by `textToSignEngine.ts`, `Rian3DCanvas.tsx`, and `RianSkeletalController`.
 */

import type { MocapClipData, RianSkeletalController } from "./rianSkeletalEngine";
import type { SignLanguageMode } from "./aslDictionary";

export interface DynamicManifestClipEntry {
  key: string;
  file: string;
  duration: number;
  twoHanded: boolean;
  type: "word" | "fingerspelling" | string;
  sourceId?: string;
  license?: string;
}

interface ManifestJsonSchema {
  version?: number;
  license?: string;
  skeleton?: string;
  clips?: Record<
    string,
    {
      file: string;
      duration?: number;
      twoHanded?: boolean;
      type?: string;
      sourceId?: string;
      license?: string;
    }
  >;
}

const MANIFEST_ENTRIES: Record<SignLanguageMode, Map<string, DynamicManifestClipEntry>> = {
  bisindo: new Map(),
  asl: new Map(),
};

const MANIFEST_LOADED: Record<SignLanguageMode, boolean> = {
  bisindo: false,
  asl: false,
};

const MANIFEST_PENDING: Partial<Record<SignLanguageMode, Promise<void>>> = {};
const CLIP_JSON_CACHE = new Map<string, MocapClipData>();
const CLIP_PENDING_FETCHES = new Map<string, Promise<MocapClipData | null>>();

export function normalizeManifestKey(rawKey: string): string {
  return (rawKey || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]+/g, "")
    .replace(/[\s-]+/g, "_");
}

function indexManifestEntry(
  map: Map<string, DynamicManifestClipEntry>,
  rawKey: string,
  entry: DynamicManifestClipEntry
): void {
  const norm = normalizeManifestKey(rawKey);
  if (norm) map.set(norm, entry);
  const spaced = norm.replace(/_/g, " ");
  if (spaced) map.set(spaced, entry);
  if (rawKey.length <= 2) {
    map.set(rawKey.toUpperCase(), entry);
  }
  map.set(rawKey, entry);
}

/**
 * Loads `/motions/${lang}/manifest.json` once in the browser and indexes all clips.
 */
export async function ensureDynamicManifestLoaded(lang: SignLanguageMode): Promise<void> {
  if (typeof window === "undefined") return;
  if (MANIFEST_LOADED[lang]) return;
  if (MANIFEST_PENDING[lang]) return MANIFEST_PENDING[lang];

  const promise = (async () => {
    try {
      const res = await fetch(`/motions/${lang}/manifest.json`);
      if (!res.ok) {
        MANIFEST_LOADED[lang] = true;
        return;
      }
      const data = (await res.json()) as ManifestJsonSchema;
      if (data && data.clips && typeof data.clips === "object") {
        const map = MANIFEST_ENTRIES[lang];
        Object.entries(data.clips).forEach(([clipKey, meta]) => {
          if (!meta || !meta.file) return;
          const item: DynamicManifestClipEntry = {
            key: clipKey,
            file: meta.file,
            duration: typeof meta.duration === "number" ? meta.duration : 0.9,
            twoHanded: Boolean(meta.twoHanded),
            type: meta.type || "word",
            sourceId: meta.sourceId,
            license: meta.license || data.license,
          };
          indexManifestEntry(map, clipKey, item);
        });
      }
    } catch {
      // Ignore offline/network failures cleanly
    } finally {
      MANIFEST_LOADED[lang] = true;
      delete MANIFEST_PENDING[lang];
    }
  })();

  MANIFEST_PENDING[lang] = promise;
  return promise;
}

export function warmAllDynamicManifests(): void {
  if (typeof window === "undefined") return;
  void ensureDynamicManifestLoaded("bisindo");
  void ensureDynamicManifestLoaded("asl");
}

export function getDynamicManifestClipEntry(
  lang: SignLanguageMode,
  signKey: string
): DynamicManifestClipEntry | null {
  if (!signKey) return null;
  const map = MANIFEST_ENTRIES[lang];
  const direct = map.get(signKey);
  if (direct) return direct;
  const trimmed = signKey.trim();
  if (trimmed.length <= 2) {
    const up = map.get(trimmed.toUpperCase());
    if (up) return up;
  }
  const norm = normalizeManifestKey(trimmed);
  return map.get(norm) || map.get(norm.replace(/_/g, " ")) || null;
}

export function getDynamicManifestClipUrl(
  lang: SignLanguageMode,
  signKey: string
): string | null {
  return getDynamicManifestClipEntry(lang, signKey)?.file || null;
}

export async function fetchMocapClipByUrl(url: string): Promise<MocapClipData | null> {
  if (typeof window === "undefined" || !url) return null;
  const cached = CLIP_JSON_CACHE.get(url);
  if (cached) return cached;

  const inflight = CLIP_PENDING_FETCHES.get(url);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = (await res.json()) as MocapClipData;
      if (data && (Array.isArray(data.frames) || data.quats)) {
        CLIP_JSON_CACHE.set(url, data);
        return data;
      }
      return null;
    } catch {
      return null;
    } finally {
      CLIP_PENDING_FETCHES.delete(url);
    }
  })();

  CLIP_PENDING_FETCHES.set(url, promise);
  return promise;
}

export async function fetchDynamicMocapClip(
  lang: SignLanguageMode,
  signKey: string,
  fallbackUrlResolver?: (key: string) => string | null
): Promise<MocapClipData | null> {
  if (typeof window === "undefined" || !signKey) return null;
  await ensureDynamicManifestLoaded(lang);
  const url =
    getDynamicManifestClipUrl(lang, signKey) ||
    (fallbackUrlResolver ? fallbackUrlResolver(signKey) : null);
  if (!url) return null;
  return fetchMocapClipByUrl(url);
}

export async function registerDynamicClipsOnController(
  controller: RianSkeletalController,
  lang: SignLanguageMode,
  keys: string[],
  fallbackUrlResolver?: (key: string) => string | null
): Promise<void> {
  if (typeof window === "undefined" || keys.length === 0) return;
  await ensureDynamicManifestLoaded(lang);

  const uniqueUrls = new Map<string, string[]>();
  keys.forEach((rawKey) => {
    if (!rawKey) return;
    const entry = getDynamicManifestClipEntry(lang, rawKey);
    const url = entry?.file || (fallbackUrlResolver ? fallbackUrlResolver(rawKey) : null);
    if (!url) return;
    const arr = uniqueUrls.get(url) || [];
    arr.push(rawKey);
    if (entry?.key && !arr.includes(entry.key)) arr.push(entry.key);
    const norm = normalizeManifestKey(rawKey);
    if (norm && !arr.includes(norm)) arr.push(norm);
    uniqueUrls.set(url, arr);
  });

  await Promise.all(
    Array.from(uniqueUrls.entries()).map(async ([url, aliases]) => {
      const clip = await fetchMocapClipByUrl(url);
      if (!clip) return;
      const stampedClip: MocapClipData = {
        ...clip,
        language: clip.language || lang,
      };
      aliases.forEach((alias) => {
        const cleanAlias = alias.trim();
        const normAlias = normalizeManifestKey(cleanAlias);
        controller.registerMocapClip(`${lang}:${normAlias}`, stampedClip);
        if (cleanAlias.length <= 2) {
          controller.registerMocapClip(`${lang}:${cleanAlias.toUpperCase()}`, stampedClip);
        }
        controller.registerMocapClip(cleanAlias, stampedClip);
      });
      if (clip.signKey) {
        controller.registerMocapClip(`${lang}:${normalizeManifestKey(clip.signKey)}`, stampedClip);
        controller.registerMocapClip(clip.signKey, stampedClip);
      }
    })
  );
}
