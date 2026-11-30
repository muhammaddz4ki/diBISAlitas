import { NextRequest, NextResponse } from "next/server";
import { BISINDO_DICTIONARY } from "@/utils/bisindoDictionary";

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
Tugas Anda: ubah kalimat Bahasa Indonesia formal (SPOK) menjadi urutan Gloss BISINDO alami yang padat dan siap diperagakan oleh avatar 3D.

ATURAN LINGUISTIK BISINDO:
1. Susun ulang urutan kata mengikuti pola alami BISINDO: [Waktu] -> [Topik/Subjek] -> [Predikat/Komentar/Objek] -> [Kata Tanya di akhir].
2. Hapus kata sambung dan partikel kosong yang tidak memiliki isyarat leksikal (seperti: "yang", "untuk", "dalam", "pada", "adalah", "dari", "secara", "terhadap", "itu", "ini", "tersebut", "sebagai").
3. WAJIB petakan makna kata ke KUNCI KOSAKATA VALID di bawah ini. Jika ada sinonim atau kata berimbuhan, pilih kunci valid yang paling dekat maknanya:
[${VALID_VOCAB_LIST_STR}]
4. HANYA keluarkan token di luar daftar kunci di atas jika kata tersebut benar-benar nama orang, merek, atau nama kota/tempat khusus (misal: "Dzaki", "Bandung", "Polman", "diBISAlitas") agar dieja jari (fingerspelling). JANGAN pernah mengeluarkan kata umum Bahasa Indonesia di luar kamus jika maknanya bisa diwakili kunci kamus yang tersedia.
5. Tentukan "sentenceType":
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

function parseGlossContent(contentStr: string): Omit<GlossApiResponse, "cached"> | null {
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

  const sanitizedTokens = parsed.glossTokens
    .map((t: unknown) => (typeof t === "string" ? t.trim() : ""))
    .filter((t: string) => t.length > 0 && t.length <= 40);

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
  rawText: string
): Promise<{ status: number; result: Omit<GlossApiResponse, "cached"> | null }> {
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
          parts: [{ text: SYSTEM_PROMPT }],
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

  return { status: upstreamRes.status, result: parseGlossContent(contentStr) };
}

async function callGeminiGloss(
  rawText: string,
  apiKey: string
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
      rawText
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
    const secondary = await callGeminiEndpoint("vertex-ai-express", vertexUrl, {}, rawText);
    if (secondary.result) {
      return secondary.result;
    }
  }

  return null;
}

async function callOllamaGloss(rawText: string): Promise<Omit<GlossApiResponse, "cached"> | null> {
  const apiKey = process.env.OLLAMA_API_KEY;
  if (!apiKey) {
    return null;
  }

  const baseUrl = (process.env.OLLAMA_BASE_URL || "https://ollama.com").replace(/\/+$/, "");
  const model = process.env.OLLAMA_MODEL || "gpt-oss:20b";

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
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: rawText },
      ],
    }),
    signal: AbortSignal.timeout(3500),
  });

  if (!upstreamRes.ok) {
    return null;
  }

  const upstreamData = await upstreamRes.json().catch(() => null);
  return parseGlossContent(upstreamData?.message?.content);
}

export async function POST(req: NextRequest): Promise<NextResponse<GlossApiResponse>> {
  try {
    const body = await req.json().catch(() => null);
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";

    if (!rawText || rawText.length > 600) {
      return fallbackResponse();
    }

    const cacheKey = rawText.toLowerCase().replace(/\s+/g, " ");
    const cached = getCachedGloss(cacheKey);
    if (cached) {
      return NextResponse.json({ ...cached, cached: true }, { status: 200 });
    }

    let result: Omit<GlossApiResponse, "cached"> | null = null;

    // 1. Provider utama: GEMINI_API_KEY (mendukung Vertex AI Express AQ. & AI Studio AIza)
    const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiApiKey) {
      try {
        result = await callGeminiGloss(rawText, geminiApiKey);
      } catch {
        result = null;
      }
    }

    // 2. Provider cadangan: Ollama Cloud (jika GEMINI_API_KEY kosong atau gagal)
    if (!result) {
      try {
        result = await callOllamaGloss(rawText);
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
