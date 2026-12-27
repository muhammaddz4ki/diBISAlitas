import { NextRequest, NextResponse } from "next/server";
import {
  BISINDO_DICTIONARY,
  lookupBisindoEntry,
  resolveBisindoStemOrSynonym,
} from "@/utils/bisindoDictionary";

export type BisindoSentenceType = "statement" | "question" | "urgent";

interface GlossApiResponse {
  glossTokens: string[];
  sentenceType: BisindoSentenceType;
  fallback?: boolean;
  cached?: boolean;
}

const VALID_VOCAB_KEYS = Object.values(BISINDO_DICTIONARY)
  .filter((entry) => entry.category !== "alphabet" && entry.category !== "number")
  .map((entry) => entry.key);

const VALID_VOCAB_LIST_STR = VALID_VOCAB_KEYS.join(", ");

const SYSTEM_PROMPT = `Anda adalah ahli linguistik BISINDO (Bahasa Isyarat Indonesia).
Tugas Anda: ubah kalimat input (Bahasa Indonesia maupun Bahasa Inggris) menjadi urutan Gloss BISINDO alami yang padat (maksimal 6-10 token) untuk avatar 3D.

ATURAN MUTLAK CLOSED-VOCABULARY:
1. Susun ulang urutan kata mengikuti pola alami BISINDO: [Waktu] -> [Topik/Subjek] -> [Predikat/Komentar/Objek] -> [Kata Tanya di akhir].
2. Hapus kata sambung dan partikel kosong ("yang", "untuk", "dalam", "pada", "adalah", "dari", "secara", "terhadap", "itu", "ini", "the", "and", "for", "with", "of", "to", "in").
3. ATURAN MUTLAK: Setiap item di "glossTokens" WAJIB berasal persis dari daftar KUNCI KOSAKATA VALID di bawah ini. DILARANG mengeluarkan kata umum Bahasa Indonesia atau kata berstrip (seperti "sehari-hari", "memfasilitasi", "terdepan", "energi") yang tidak ada di daftar kunci -- wajib petakan maknanya ke padanan terdekat yang ADA di daftar kunci:
[${VALID_VOCAB_LIST_STR}]
4. DUKUNGAN BILINGUAL (ID & EN): Jika teks input berbahasa Inggris (misal "Smart Accessibility, Unlimited Independence"), terjemahkan maknanya langsung ke urutan kunci kamus BISINDO Bahasa Indonesia di atas (misal ["aksesibilitas", "cerdas", "tanpa", "batas", "mandiri"]). DILARANG mengeluarkan kata berbahasa Inggris.
5. PENGECUALIAN FINGERSPELLING: HANYA izinkan token di luar daftar kunci jika benar-benar NAMA DIRI, NAMA TEMPAT, atau NAMA MEREK (seperti "diBISAlitas", "Polman", "Bandung", "Dzaki", "BiSAFE"), wajib diawali huruf kapital, tanpa tanda hubung, dan maksimal 2 nama diri per kalimat.
6. Tentukan "sentenceType":
   - "question" jika kalimat bertanya (mengandung kata tanya atau tanda tanya)
   - "urgent" jika bermakna darurat, bahaya, atau permohonan pertolongan mendesak
   - "statement" untuk kalimat pernyataan atau sapaan biasa.

FORMAT OUTPUT JSON WAJIB (tanpa teks tambahan):
{"glossTokens":["..."],"sentenceType":"statement"}`;

// In-Memory LRU Cache (maksimal 200 entri)
const MAX_CACHE_SIZE = 200;
const glossLruCache = new Map<string, Omit<GlossApiResponse, "cached">>();

function getCachedGloss(key: string): Omit<GlossApiResponse, "cached"> | null {
  const hit = glossLruCache.get(key);
  if (!hit) return null;
  glossLruCache.delete(key);
  glossLruCache.set(key, hit);
  return hit;
}

function setCachedGloss(key: string, value: Omit<GlossApiResponse, "cached">): void {
  if (glossLruCache.has(key)) {
    glossLruCache.delete(key);
  } else if (glossLruCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = glossLruCache.keys().next().value;
    if (oldestKey !== undefined) {
      glossLruCache.delete(oldestKey);
    }
  }
  glossLruCache.set(key, value);
}

function fallbackResponse(): NextResponse<GlossApiResponse> {
  return NextResponse.json(
    {
      fallback: true,
      glossTokens: [],
      sentenceType: "statement",
    },
    { status: 200 }
  );
}

const PROPER_NOUN_PATTERN = /^(?:diBISA[A-Za-z0-9]*|[A-Z][A-Za-z0-9]{1,11})$/;

function sanitizeGlossTokens(rawTokens: unknown[]): string[] {
  const sanitized: string[] = [];
  let properNounCount = 0;

  for (const item of rawTokens) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 40) continue;

    // 1. Cek kecocokan langsung di bisindoDictionary atau stemmer/sinonim
    const directEntry = lookupBisindoEntry(trimmed);
    if (directEntry) {
      if (sanitized[sanitized.length - 1] !== directEntry.key) {
        sanitized.push(directEntry.key);
      }
      continue;
    }

    const stemmedKey = resolveBisindoStemOrSynonym(trimmed);
    if (stemmedKey && BISINDO_DICTIONARY[stemmedKey]) {
      if (sanitized[sanitized.length - 1] !== stemmedKey) {
        sanitized.push(stemmedKey);
      }
      continue;
    }

    // 2. Jika bukan kata kamus: hanya loloskan jika nama diri/merek/kota (maks 2 per kalimat)
    if (!trimmed.includes("-") && PROPER_NOUN_PATTERN.test(trimmed) && properNounCount < 2) {
      sanitized.push(trimmed);
      properNounCount++;
    }
  }

  return sanitized;
}

const ASL_SYSTEM_PROMPT = `You are a linguistics engine that translates English or Indonesian sentences into ASL (American Sign Language) gloss tokens.
Return ONLY valid JSON: {"glossTokens": ["WORD1", "WORD2"], "sentenceType": "statement" | "question" | "urgent"}.
Rules:
1. Drop articles (a, an, the) and copula verbs (am, is, are, was, were).
2. Use Topic-Comment order and place WH-questions (WHERE, WHAT, WHO, WHICH) at the end when natural.
3. Prefer core international ASL vocabulary (HELLO, BYE, PLEASE, THANK_YOU, SORRY, YES, NO, HELP, ASSIST, CAREGIVER, EMERGENCY, HOSPITAL, DOCTOR, WATER, BATHROOM, EAT, GOOD, STOP, WAIT, BLIND, DEAF, DISABILITY, UNDERSTAND, NAME, MY, YOU, WHERE, WHICH).
4. Keep at most 2 concise proper nouns if spelling names/cities.`;

function sanitizeAslGlossTokens(
  rawTokens: unknown[],
  resolveAslWordFn: (word: string) => string | null
): string[] {
  const sanitized: string[] = [];
  let properNounCount = 0;

  for (const raw of rawTokens) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim().replace(/\s+/g, "_");
    if (!trimmed) continue;

    const resolved = resolveAslWordFn(trimmed.toLowerCase());
    if (resolved) {
      sanitized.push(resolved.toUpperCase());
      continue;
    }

    if (!trimmed.includes("_") && PROPER_NOUN_PATTERN.test(trimmed) && properNounCount < 2) {
      sanitized.push(trimmed);
      properNounCount++;
    }
  }

  return sanitized;
}

function parseGlossContent(
  contentStr: string,
  signLang: "bisindo" | "asl" = "bisindo",
  resolveAslWordFn?: (word: string) => string | null
): Omit<GlossApiResponse, "cached"> | null {
  if (typeof contentStr !== "string" || !contentStr.trim()) {
    return null;
  }

  const cleanedJson = contentStr
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");

  const parsed = JSON.parse(cleanedJson);
  if (!parsed || !Array.isArray(parsed.glossTokens)) {
    return null;
  }

  const sanitizedTokens =
    signLang === "asl" && resolveAslWordFn
      ? sanitizeAslGlossTokens(parsed.glossTokens, resolveAslWordFn)
      : sanitizeGlossTokens(parsed.glossTokens);

  if (sanitizedTokens.length === 0) {
    return null;
  }

  const sentenceType: BisindoSentenceType =
    parsed.sentenceType === "question" ||
    parsed.sentenceType === "urgent" ||
    parsed.sentenceType === "statement"
      ? parsed.sentenceType
      : "statement";

  return {
    glossTokens: sanitizedTokens,
    sentenceType,
  };
}

async function callGeminiEndpoint(
  endpointLabel: "ai-studio" | "vertex-ai-express",
  url: string,
  headers: Record<string, string>,
  rawText: string,
  signLang: "bisindo" | "asl" = "bisindo",
  resolveAslWordFn?: (word: string) => string | null
): Promise<{ status: number; result: Omit<GlossApiResponse, "cached"> | null }> {
  const activePrompt = signLang === "asl" ? ASL_SYSTEM_PROMPT : SYSTEM_PROMPT;
  const sendRequest = async (includeThinkingConfig: boolean) => {
    const generationConfig: Record<string, unknown> = {
      temperature: 0.1,
      responseMimeType: "application/json",
    };
    if (includeThinkingConfig) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: activePrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: rawText }],
          },
        ],
        generationConfig,
      }),
      signal: AbortSignal.timeout(5000),
    });
  };

  let upstreamRes = await sendRequest(true);
  if (upstreamRes.status === 400) {
    upstreamRes = await sendRequest(false);
  }

  if (!upstreamRes.ok) {
    const errBody = await upstreamRes.json().catch(() => null);
    const shortMsg =
      typeof errBody?.error?.message === "string"
        ? errBody.error.message.slice(0, 140)
        : upstreamRes.statusText || "Upstream error";
    console.warn("[bisindo-gloss]", endpointLabel, upstreamRes.status, shortMsg);
    return { status: upstreamRes.status, result: null };
  }

  const upstreamData = await upstreamRes.json().catch(() => null);
  const parts = upstreamData?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    return { status: upstreamRes.status, result: null };
  }

  const contentStr = parts
    .filter((p: { thought?: boolean; text?: unknown }) => !p?.thought && typeof p?.text === "string")
    .map((p: { text: string }) => p.text)
    .join("");

  return {
    status: upstreamRes.status,
    result: parseGlossContent(contentStr, signLang, resolveAslWordFn),
  };
}

async function callGeminiGloss(
  rawText: string,
  apiKey: string,
  signLang: "bisindo" | "asl" = "bisindo",
  resolveAslWordFn?: (word: string) => string | null
): Promise<Omit<GlossApiResponse, "cached"> | null> {
  const configuredModel = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const candidateModels = Array.from(
    new Set([configuredModel, "gemini-3.1-flash-lite", "gemini-flash-lite-latest"])
  );

  let lastStatus = 0;

  // (a) Utama: Google AI Studio dengan header x-goog-api-key (mendukung AIza... maupun AQ....)
  for (const model of candidateModels) {
    const aiStudioUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const primary = await callGeminiEndpoint(
      "ai-studio",
      aiStudioUrl,
      { "x-goog-api-key": apiKey },
      rawText,
      signLang,
      resolveAslWordFn
    );
    if (primary.result) {
      return primary.result;
    }
    lastStatus = primary.status;
    if (primary.status !== 404) {
      break;
    }
  }

  // (b) Cadangan jika (a) mengembalikan 401/403/404: Vertex AI Express Mode
  if (lastStatus === 401 || lastStatus === 403 || lastStatus === 404) {
    const vertexUrl = `https://aiplatform.googleapis.com/v1/publishers/google/models/${configuredModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const secondary = await callGeminiEndpoint(
      "vertex-ai-express",
      vertexUrl,
      {},
      rawText,
      signLang,
      resolveAslWordFn
    );
    if (secondary.result) {
      return secondary.result;
    }
  }

  return null;
}

async function callOllamaGloss(
  rawText: string,
  signLang: "bisindo" | "asl" = "bisindo",
  resolveAslWordFn?: (word: string) => string | null
): Promise<Omit<GlossApiResponse, "cached"> | null> {
  const apiKey = process.env.OLLAMA_API_KEY;
  if (!apiKey) {
    return null;
  }

  const baseUrl = (process.env.OLLAMA_BASE_URL || "https://ollama.com").replace(/\/+$/, "");
  const model = process.env.OLLAMA_MODEL || "gpt-oss:20b";
  const activePrompt = signLang === "asl" ? ASL_SYSTEM_PROMPT : SYSTEM_PROMPT;

  const upstreamRes = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      options: {
        temperature: 0.1,
      },
      messages: [
        { role: "system", content: activePrompt },
        { role: "user", content: rawText },
      ],
    }),
    signal: AbortSignal.timeout(3500),
  });

  if (!upstreamRes.ok) {
    return null;
  }

  const upstreamData = await upstreamRes.json().catch(() => null);
  return parseGlossContent(upstreamData?.message?.content, signLang, resolveAslWordFn);
}

export async function POST(req: NextRequest): Promise<NextResponse<GlossApiResponse>> {
  try {
    const body = await req.json().catch(() => null);
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";
    const signLang: "bisindo" | "asl" = body?.signLang === "asl" ? "asl" : "bisindo";

    if (!rawText || rawText.length > 600) {
      return fallbackResponse();
    }

    const cacheKey = `${signLang}:${rawText.toLowerCase().replace(/\s+/g, " ")}`;
    const cached = getCachedGloss(cacheKey);
    if (cached) {
      return NextResponse.json({ ...cached, cached: true }, { status: 200 });
    }

    let resolveAslWordFn: ((w: string) => string | null) | undefined;
    if (signLang === "asl") {
      const aslMod = await import("@/utils/aslDictionary");
      resolveAslWordFn = aslMod.resolveAslWord;
    }

    let result: Omit<GlossApiResponse, "cached"> | null = null;

    // 1. Provider utama: GEMINI_API_KEY (mendukung Vertex AI Express AQ. & AI Studio AIza)
    const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiApiKey) {
      try {
        result = await callGeminiGloss(rawText, geminiApiKey, signLang, resolveAslWordFn);
      } catch {
        result = null;
      }
    }

    // 2. Provider cadangan: Ollama Cloud (jika GEMINI_API_KEY kosong atau gagal)
    if (!result) {
      try {
        result = await callOllamaGloss(rawText, signLang, resolveAslWordFn);
      } catch {
        result = null;
      }
    }

    if (!result) {
      return fallbackResponse();
    }

    setCachedGloss(cacheKey, result);
    return NextResponse.json({ ...result, cached: false }, { status: 200 });
  } catch {
    return fallbackResponse();
  }
}
