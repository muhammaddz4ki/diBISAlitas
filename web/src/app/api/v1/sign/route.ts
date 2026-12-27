import { NextRequest, NextResponse } from "next/server";
import { parseTextToSignQueue, SignToken, type SignLanguageMode } from "@/utils/textToSignEngine";

// Standar CORS Headers untuk integrasi publik
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
  "Content-Type": "application/json; charset=utf-8",
};

/**
 * OPTIONS Handler - Preflight Request
 */
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

/**
 * Format payload respon JSON untuk client API
 */
function buildSignResponse(
  rawText: string,
  tokens: SignToken[],
  signLang: SignLanguageMode = "bisindo"
) {
  const totalDurationMs = tokens.reduce((sum, token) => sum + token.durationMs, 0);

  return {
    status: "success",
    version: "v1",
    timestamp: new Date().toISOString(),
    data: {
      inputText: rawText,
      signLanguage: signLang,
      totalTokens: tokens.length,
      totalDurationMs,
      estimatedSeconds: Number((totalDurationMs / 1000).toFixed(1)),
      character: {
        id: "rian",
        name: "Rian (POLMAN)",
        institution: "Politeknik Manufaktur Negeri Bandung",
        renderEngine: "3D Mixamo Skeletal Engine (BISINDO + CC0 ASL Mocap)",
        almamaterColor: "#1E3A8A", // Royal Blue POLMAN
        neutralAssetUrl: "/avatars/rian_neutral.jpg",
      },
      tokens: tokens.map((token, index) => ({
        index,
        id: token.id,
        rawText: token.rawText,
        displayWord: token.displayWord,
        type: token.type,
        poseKey: token.poseKey,
        language: token.language || signLang,
        clipUrl: token.clipUrl || null,
        assetUrl: token.assetUrl,
        animationFrames: token.animationFrames,
        durationMs: token.durationMs,
        description: token.description || "",
      })),
    },
  };
}

/**
 * GET Handler - Query Parameter: ?text=... atau ?q=...
 * Contoh: GET /api/v1/sign?text=Halo+terima+kasih
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const text = searchParams.get("text") || searchParams.get("q") || "";

    if (!text.trim()) {
      return NextResponse.json(
        {
          status: "error",
          code: 400,
          message: "Parameter 'text' atau 'q' wajib diisi. Contoh: /api/v1/sign?text=Halo+terima+kasih",
        },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const rawLang = (searchParams.get("lang") || searchParams.get("signLang") || "bisindo").toLowerCase();
    const signLang: SignLanguageMode = rawLang === "asl" ? "asl" : "bisindo";

    const tokens = parseTextToSignQueue(text.trim(), [], signLang);
    const responsePayload = buildSignResponse(text.trim(), tokens, signLang);

    return NextResponse.json(responsePayload, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        status: "error",
        code: 500,
        message: "Gagal memproses translasi isyarat.",
        error: error?.message || "Internal server error",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

/**
 * POST Handler - Body JSON: { "text": "Halo terima kasih", "lang": "bisindo" }
 */
export async function POST(req: NextRequest) {
  try {
    let text = "";
    let rawLang = "bisindo";

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = await req.json();
      text = body?.text || body?.sentence || body?.q || "";
      rawLang = String(body?.lang || body?.signLang || "bisindo");
    } else if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      text = (formData.get("text") as string) || (formData.get("q") as string) || "";
      rawLang = String((formData.get("lang") as string) || (formData.get("signLang") as string) || "bisindo");
    }
    const signLang: SignLanguageMode = rawLang.toLowerCase() === "asl" ? "asl" : "bisindo";

    if (!text.trim()) {
      return NextResponse.json(
        {
          status: "error",
          code: 400,
          message: "Field 'text' pada body JSON wajib diisi. Format: { \"text\": \"Halo terima kasih\", \"lang\": \"bisindo\" }",
        },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const tokens = parseTextToSignQueue(text.trim(), [], signLang);
    const responsePayload = buildSignResponse(text.trim(), tokens, signLang);

    return NextResponse.json(responsePayload, {
      status: 200,
      headers: CORS_HEADERS,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        status: "error",
        code: 500,
        message: "Gagal memproses translasi isyarat.",
        error: error?.message || "Internal server error",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

