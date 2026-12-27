import { BisindoItem } from "@/lib/types";
import {
  lookupBisindoEntry,
  translateTextToBisindoQueue,
} from "./bisindoDictionary";
import {
  lookupAslEntry,
  translateTextToAslQueue,
  getAslClipUrl,
  type SignLanguageMode,
} from "./aslDictionary";
import {
  ensureDynamicManifestLoaded,
  getDynamicManifestClipEntry,
  getDynamicManifestClipUrl,
  warmAllDynamicManifests,
} from "./mocapManifestRegistry";

export type { SignLanguageMode };

export type SignTokenType = "gesture" | "fingerspelling" | "pause";

export interface SignToken {
  id: string;
  rawText: string;             // Teks token asli, misal: "Aksesibilitas", "Cerdas", "Halo"
  displayWord: string;         // Kata tampilan
  type: SignTokenType;
  poseKey: string;             // Kunci pose atau nama klip mocap
  assetUrl: string;            // URL render 3D Rian POLMAN utama
  animationFrames: string[];   // Rangkaian multi-frame gerak 3D Rian POLMAN
  durationMs: number;          // Durasi tampil peraga (ms)
  description?: string;        // Deskripsi teknis peragaan
  letterIndex?: number;
  totalLetters?: number;
  language?: SignLanguageMode;
  clipUrl?: string | null;
}

/**
 * Sekuens multi-frame mikro 3D Avatar Rian POLMAN.
 * Seluruh frame bersumber murni dari render 3D resolusi tinggi berjas almamater POLMAN Bandung.
 */
export const RIAN_GESTURE_FRAMES: Record<string, string[]> = {
  terima_kasih: [
    "/avatars/rian_tk_prep.jpg",
    "/avatars/rian_terimakasih.jpg",
    "/avatars/rian_terimakasih_fwd.jpg",
    "/avatars/rian_tk_return.jpg",
  ],
  halo: [
    "/avatars/rian_halo.jpg",
    "/avatars/rian_halo_wave2.jpg",
    "/avatars/rian_halo.jpg",
  ],
  ya: [
    "/avatars/rian_ya.jpg",
    "/avatars/rian_ya_down.jpg",
    "/avatars/rian_ya.jpg",
  ],
  salam: [
    "/avatars/rian_neutral.jpg",
    "/avatars/rian_salam.jpg",
    "/avatars/rian_salam.jpg",
  ],
  bisa: [
    "/avatars/rian_neutral.jpg",
    "/avatars/rian_bisa.jpg",
    "/avatars/rian_bisa.jpg",
  ],
  tolong: [
    "/avatars/rian_neutral.jpg",
    "/avatars/rian_tolong.jpg",
    "/avatars/rian_tolong.jpg",
  ],
  neutral: [
    "/avatars/rian_neutral.jpg",
  ],
};

/**
 * Kamus Frasa Multi-Kata Lengkap untuk Landing Page dan Percakapan Umum
 */
interface PhraseMapping {
  phrase: string;
  poseKey: string;
  label: string;
  description: string;
}

const MULTI_WORD_PHRASES: PhraseMapping[] = [
  // 1. Headline & Hero Section
  {
    phrase: "aksesibilitas cerdas kemandirian tanpa batas",
    poseKey: "bisa",
    label: "Aksesibilitas Cerdas, Kemandirian Tanpa Batas",
    description: "Visi kemandirian penuh penyandang disabilitas di Indonesia",
  },
  {
    phrase: "aksesibilitas cerdas",
    poseKey: "bisa",
    label: "Aksesibilitas Cerdas",
    description: "Peragaan kapabilitas teknologi cerdas dan kemandirian",
  },
  {
    phrase: "kemandirian tanpa batas",
    poseKey: "salam",
    label: "Kemandirian Tanpa Batas",
    description: "Peragaan kesetaraan akses dan penghormatan persaudaraan",
  },
  {
    phrase: "satu ekosistem berbasis kecerdasan buatan",
    poseKey: "bisa",
    label: "Ekosistem AI Cerdas",
    description: "Satu ekosistem berbasis kecerdasan buatan on-device dan cloud",
  },
  {
    phrase: "kecerdasan buatan",
    poseKey: "bisa",
    label: "Kecerdasan Buatan",
    description: "Teknologi kecerdasan buatan on-device untuk disabilitas",
  },
  {
    phrase: "tunanetra tunarungu dan tunadaksa",
    poseKey: "tolong",
    label: "Tunanetra, Tunarungu, Tunadaksa",
    description: "Tiga pilar solusi inklusif untuk seluruh ragam disabilitas",
  },
  {
    phrase: "penyandang disabilitas",
    poseKey: "tolong",
    label: "Penyandang Disabilitas",
    description: "Komunitas dan sahabat disabilitas Indonesia",
  },
  {
    phrase: "coba demo gratis",
    poseKey: "ya",
    label: "Coba Demo Gratis",
    description: "Akses simulasi interaktif seluruh modul secara gratis",
  },
  {
    phrase: "jelajahi fitur",
    poseKey: "halo",
    label: "Jelajahi Fitur",
    description: "Menjelajahi seluruh fitur cerdas diBISAlitas",
  },

  // 2. About & Almamater POLMAN Bandung
  {
    phrase: "tentang proyek",
    poseKey: "ya",
    label: "Tentang Proyek",
    description: "Informasi dan latar belakang platform diBISAlitas",
  },
  {
    phrase: "dibisalitas adalah platform ai",
    poseKey: "bisa",
    label: "Platform AI diBISAlitas",
    description: "Platform kecerdasan buatan untuk kemandirian disabilitas",
  },
  {
    phrase: "platform ai inklusivitas",
    poseKey: "bisa",
    label: "Platform AI Inklusivitas",
    description: "Platform inklusif yang dirancang ramah bagi semua pengguna",
  },
  {
    phrase: "kolaborasi mahasiswa polman bandung",
    poseKey: "salam",
    label: "Mahasiswa POLMAN Bandung",
    description: "Karya inovatif kolaborasi mahasiswa Politeknik Manufaktur Negeri Bandung",
  },
  {
    phrase: "polman bandung",
    poseKey: "salam",
    label: "POLMAN Bandung",
    description: "Politeknik Manufaktur Negeri Bandung",
  },
  {
    phrase: "indonesia inklusif",
    poseKey: "salam",
    label: "Indonesia Inklusif",
    description: "Mewujudkan masa depan Indonesia yang setara dan ramah disabilitas",
  },

  // 3. Modul & Fitur diBISAlitas
  {
    phrase: "kamus bisindo 3d",
    poseKey: "halo",
    label: "Kamus BISINDO 3D",
    description: "Kamus visual BISINDO interaktif dengan avatar 3D Rian POLMAN",
  },
  {
    phrase: "deteksi rintangan",
    poseKey: "ya",
    label: "Deteksi Rintangan",
    description: "Pendeteksian objek dan rintangan real-time untuk tunanetra",
  },
  {
    phrase: "speech to text",
    poseKey: "halo",
    label: "Speech to Text",
    description: "Pengenalan suara menjadi teks real-time",
  },
  {
    phrase: "text to speech",
    poseKey: "halo",
    label: "Text to Speech",
    description: "Pengucapan teks otomatis menggunakan kecerdasan buatan",
  },
  {
    phrase: "dampak nyata",
    poseKey: "bisa",
    label: "Dampak Nyata",
    description: "Kontribusi nyata untuk kemandirian dan kesetaraan disabilitas",
  },
  {
    phrase: "aplikasi mobile",
    poseKey: "ya",
    label: "Aplikasi Mobile",
    description: "Aplikasi mobile ramah pengguna dan ringan di berbagai perangkat",
  },

  // 4. Percakapan Umum & Ungkapan Sehari-hari
  {
    phrase: "terima kasih",
    poseKey: "terima_kasih",
    label: "Terima Kasih",
    description: "Ujung jemari menyentuh dagu lalu diayunkan maju terbuka",
  },
  {
    phrase: "terima kasih banyak",
    poseKey: "terima_kasih",
    label: "Terima Kasih Banyak",
    description: "Ujung jemari menyentuh dagu lalu diayunkan maju terbuka",
  },
  {
    phrase: "sama sama",
    poseKey: "salam",
    label: "Sama-Sama",
    description: "Telapak tangan kanan di dada kiri dengan rasa hormat",
  },
  {
    phrase: "selamat pagi",
    poseKey: "halo",
    label: "Selamat Pagi",
    description: "Telapak tangan terbuka setinggi pelipis dilambaikan ramah",
  },
  {
    phrase: "selamat siang",
    poseKey: "halo",
    label: "Selamat Siang",
    description: "Telapak tangan terbuka setinggi pelipis dilambaikan ramah",
  },
  {
    phrase: "selamat sore",
    poseKey: "halo",
    label: "Selamat Sore",
    description: "Telapak tangan terbuka setinggi pelipis dilambaikan ramah",
  },
  {
    phrase: "selamat malam",
    poseKey: "halo",
    label: "Selamat Malam",
    description: "Telapak tangan terbuka setinggi pelipis dilambaikan ramah",
  },
  {
    phrase: "selamat datang",
    poseKey: "halo",
    label: "Selamat Datang",
    description: "Lambaian hangat sapaan selamat datang",
  },
  {
    phrase: "apa kabar",
    poseKey: "halo",
    label: "Apa Kabar",
    description: "Lambaian tangan di samping pelipis diikuti gestur ramah",
  },
  {
    phrase: "pasti bisa",
    poseKey: "bisa",
    label: "Pasti BISA!",
    description: "Mengacungkan jempol ke depan dengan mantap dan percaya diri",
  },
  {
    phrase: "bisa bantu",
    poseKey: "tolong",
    label: "Bisa Bantu",
    description: "Kedua telapak tangan menengadah menawarkan bantuan",
  },
  {
    phrase: "tolong bantu",
    poseKey: "tolong",
    label: "Tolong Bantu",
    description: "Kedua telapak tangan terbuka menengadah memohon bantuan",
  },
];

/**
 * Kamus Kata Tunggal Semantik 3D Rian POLMAN
 */
interface WordSemanticMapping {
  keywords: string[];
  poseKey: string;
  label: string;
  description: string;
}

const SEMANTIC_MAPPINGS: WordSemanticMapping[] = [
  // 1. Terima Kasih & Apresiasi
  {
    keywords: ["terima", "kasih", "makasih", "thanks", "nuhun", "syukur", "alhamdulillah", "apresiasi"],
    poseKey: "terima_kasih",
    label: "Terima Kasih",
    description: "Ujung jemari menyentuh dagu lalu diayunkan maju terbuka",
  },
  // 2. Halo, Sapaan & Selamat Datang
  {
    keywords: ["halo", "hai", "sapa", "bye", "pagi", "siang", "sore", "malam", "lambai", "datang", "kenal", "sapaan", "b1suara", "bicara", "dengar", "suara", "jelajahi"],
    poseKey: "halo",
    label: "Halo",
    description: "Telapak tangan kanan terbuka setinggi pelipis dilambaikan ke samping",
  },
  // 3. Salam, Identitas, Platform, Hati & Kesetaraan
  {
    keywords: ["dibisalitas", "salam", "hormat", "jantung", "persaudaraan", "hati", "ekosistem", "wadah", "komunitas", "indonesia", "kita", "kamu", "saya", "polman", "bandung", "mahasiswa", "kampus", "akademik", "pendidikan"],
    poseKey: "salam",
    label: "Salam Hormat",
    description: "Telapak tangan kanan terbuka diletakkan di dada kiri",
  },
  // 4. Aksesibilitas, Cerdas, Teknologi, AI, Bisa, Mampu, Kemandirian, Solusi
  {
    keywords: ["bisa", "pasti", "mampu", "sukses", "mantap", "jempol", "aksesibilitas", "cerdas", "kemandirian", "teknologi", "ai", "inovasi", "pintar", "unggul", "juara", "solusi", "modern", "mutakhir", "b1pintar", "masa", "depan", "kamera", "visi"],
    poseKey: "bisa",
    label: "Pasti BISA!",
    description: "Mengacungkan jempol ke depan dengan mantap dan penuh keyakinan",
  },
  // 5. Bantuan, Tolong, Disabilitas, Inklusif, Teman Tuli, Netra, Daksa
  {
    keywords: ["tolong", "bantu", "bantuan", "mohon", "harap", "tolonglah", "disabilitas", "inklusif", "inklusivitas", "tunanetra", "tunarungu", "tunadaksa", "difabel", "ramah", "peduli", "layanan", "fasilitas", "akses"],
    poseKey: "tolong",
    label: "Tolong & Bantuan",
    description: "Membuka kedua telapak tangan menghadap ke atas di depan dada",
  },
  // 6. Konfirmasi, Ya, Siap, Proyek, Mulai, Sistem, Coba, Daftar
  {
    keywords: ["ya", "setuju", "oke", "siap", "betul", "benar", "angguk", "fist", "proyek", "sistem", "coba", "demo", "daftar", "masuk", "fitur", "mulai", "aktif", "b1jalan", "b1ketik", "jalan", "rintangan", "navigasi", "sensor", "tentang"],
    poseKey: "ya",
    label: "Ya (Setuju)",
    description: "Mengepalkan tangan di depan dada lalu mengangguk ke bawah dengan mantap",
  },
];

/**
 * Membersihkan tanda baca di sekeliling kata
 */
function cleanWord(str: string): string {
  return str.replace(/^[^\w\s]+|[^\w\s]+$/g, "").trim();
}

/**
 * TEXT-TO-SIGN TOKENIZER ENGINE
 * Mengubah kalimat menjadi rangkaian gerakan Kamus Penuh BISINDO 3D Rian POLMAN
 * dan Auto-Fingerspelling A-Z untuk kata OOV (tanpa fallback pose generik).
 */
export function parseTextToSignQueue(
  text: string,
  customItems: BisindoItem[] = [],
  signLanguage: SignLanguageMode = "bisindo"
): SignToken[] {
  if (!text || !text.trim()) return [];
  warmAllDynamicManifests();

  if (signLanguage === "asl") {
    const aslTokens = translateTextToAslQueue(text);
    const aslQueue: SignToken[] = [];
    let ti = 0;
    while (ti < aslTokens.length) {
      const at = aslTokens[ti];
      // Jika kata OOV ternyata sudah ada di /motions/asl/manifest.json, pakai klip kata penuh!
      if (at.isFingerspelling && at.sourceWord) {
        const dynWord = getDynamicManifestClipEntry("asl", at.sourceWord);
        if (dynWord) {
          const wordUp = at.sourceWord.toUpperCase();
          aslQueue.push({
            id: `asl-dyn-${aslQueue.length}`,
            rawText: at.sourceWord,
            displayWord: wordUp,
            type: "gesture",
            poseKey: dynWord.key,
            assetUrl: "/avatars/rian_neutral.jpg",
            animationFrames: ["/avatars/rian_neutral.jpg"],
            durationMs: Math.max(680, Math.round(dynWord.duration * 1000)),
            language: "asl",
            clipUrl: dynWord.file,
            description: `ASL Motion Capture: ${wordUp}`,
          });
          while (
            ti < aslTokens.length &&
            aslTokens[ti].isFingerspelling &&
            aslTokens[ti].sourceWord === at.sourceWord
          ) {
            ti++;
          }
          continue;
        }
      }
      const entry = lookupAslEntry(at.key);
      const frames = RIAN_GESTURE_FRAMES[at.key] || ["/avatars/rian_neutral.jpg"];
      aslQueue.push({
        id: `asl-token-${aslQueue.length}`,
        rawText: at.displayWord || at.sourceWord || at.label,
        displayWord: at.isFingerspelling ? at.sourceWord : (at.displayWord || at.label),
        type: at.isFingerspelling ? "fingerspelling" : "gesture",
        poseKey: at.key,
        assetUrl: frames[0],
        animationFrames: frames,
        durationMs: at.durationMs,
        letterIndex: at.letterIndex,
        totalLetters: at.totalLetters,
        language: "asl",
        clipUrl: getAslClipUrl(at.key),
        description:
          entry?.description ||
          (at.isFingerspelling
            ? `ASL Fingerspelling: ${at.captionText}`
            : `ASL Sign: ${at.label}`),
      });
      ti++;
    }

    if (aslQueue.length > 0) {
      aslQueue.push({
        id: `asl-token-neutral-${aslQueue.length}`,
        rawText: "Ready Position",
        displayWord: "",
        type: "pause",
        poseKey: "neutral",
        assetUrl: "/avatars/rian_neutral.jpg",
        animationFrames: ["/avatars/rian_neutral.jpg"],
        durationMs: 550,
        language: "asl",
        description: "Neutral resting position",
      });
    }
    return aslQueue;
  }

  const queue: SignToken[] = [];
  let tokenCounter = 0;

  // Split kata berdasarkan spasi
  const rawWords = text.trim().split(/\s+/);
  let i = 0;

  const BISINDO_STOPWORDS = new Set([
    "dan", "yang", "di", "ke", "dari", "pada", "secara", "para", "serta",
    "bagi", "ialah", "adalah", "tersebut", "and", "the", "of", "in", "on", "to", "for", "with", "a", "an"
  ]);

  while (i < rawWords.length) {
    const rawWord = rawWords[i];
    const cleaned = cleanWord(rawWord).toLowerCase();

    if (!cleaned) {
      i++;
      continue;
    }

    if (rawWords.length > 2 && BISINDO_STOPWORDS.has(cleaned) && !lookupBisindoEntry(cleaned)) {
      i++;
      continue;
    }

    // 0. Mode Abjad Tunggal / Live Fingerspelling (A-Z)
    if (cleaned.length === 1 && /^[a-z]$/i.test(cleaned)) {
      const letterUpper = cleaned.toUpperCase();
      const entry = lookupBisindoEntry(letterUpper);
      queue.push({
        id: `token-${tokenCounter++}`,
        rawText: letterUpper,
        displayWord: letterUpper,
        type: "fingerspelling",
        poseKey: letterUpper,
        assetUrl: "/avatars/rian_neutral.jpg",
        animationFrames: ["/avatars/rian_neutral.jpg"],
        durationMs: 420,
        letterIndex: 0,
        totalLetters: 1,
        description: entry?.description || `Peragaan abjad jari BISINDO untuk huruf ${letterUpper}`,
      });
      i++;
      continue;
    }

    // 1. Greedy Multi-Word Matching: cek manifest mocap dinamis dahulu lalu MULTI_WORD_PHRASES
    let matchedDynPhrase: { key: string; file: string; duration: number; combo: string } | null = null;
    let matchedPhrase: PhraseMapping | undefined;
    let matchedWordCount = 0;

    for (let len = Math.min(5, rawWords.length - i); len >= 2; len--) {
      const sliceWords = rawWords.slice(i, i + len).map((w) => cleanWord(w).toLowerCase()).filter(Boolean);
      const combo = sliceWords.join(" ");
      const dynHit = getDynamicManifestClipEntry("bisindo", combo);
      if (dynHit) {
        matchedDynPhrase = { key: dynHit.key, file: dynHit.file, duration: dynHit.duration, combo: combo.toUpperCase() };
        matchedWordCount = len;
        break;
      }
      const found = MULTI_WORD_PHRASES.find((p) => p.phrase === combo);
      if (found) {
        matchedPhrase = found;
        matchedWordCount = len;
        break;
      }
    }

    if (matchedDynPhrase) {
      const frames = RIAN_GESTURE_FRAMES[matchedDynPhrase.key] || RIAN_GESTURE_FRAMES.salam;
      queue.push({
        id: `token-${tokenCounter++}`,
        rawText: matchedDynPhrase.combo,
        displayWord: matchedDynPhrase.combo,
        type: "gesture",
        poseKey: matchedDynPhrase.key,
        assetUrl: frames[0],
        animationFrames: frames,
        durationMs: Math.max(700, Math.round(matchedDynPhrase.duration * 1000)),
        language: "bisindo",
        clipUrl: matchedDynPhrase.file,
        description: `Peragaan Motion Capture BISINDO: ${matchedDynPhrase.combo}`,
      });
      i += matchedWordCount;
      continue;
    }

    if (matchedPhrase) {
      const bisindoTokens = translateTextToBisindoQueue(matchedPhrase.phrase);
      if (bisindoTokens.length > 0 && !bisindoTokens.some((t) => t.isFingerspelling)) {
        bisindoTokens.forEach((bt) => {
          const frames = RIAN_GESTURE_FRAMES[bt.key] || RIAN_GESTURE_FRAMES.salam;
          queue.push({
            id: `token-${tokenCounter++}`,
            rawText: bt.sourceWord,
            displayWord: bt.label,
            type: "gesture",
            poseKey: bt.key,
            assetUrl: frames[0],
            animationFrames: frames,
            durationMs: bt.durationMs,
            language: "bisindo",
            description: matchedPhrase?.description || bt.label,
          });
        });
      } else {
        const frames = RIAN_GESTURE_FRAMES[matchedPhrase.poseKey] || RIAN_GESTURE_FRAMES.salam;
        queue.push({
          id: `token-${tokenCounter++}`,
          rawText: matchedPhrase.label,
          displayWord: matchedPhrase.label,
          type: "gesture",
          poseKey: matchedPhrase.poseKey,
          assetUrl: frames[0],
          animationFrames: frames,
          durationMs: 1100,
          language: "bisindo",
          description: matchedPhrase.description,
        });
      }
      i += matchedWordCount;
      continue;
    }

    // Pemetaan cepat kata-kata domain website/sosial/EN->BISINDO agar tidak tersendat EJA huruf
    const EXTRA_DOMAIN_MAP: Record<string, { poseKey: string; label: string }> = {
      sosial: { poseKey: "bersama", label: "SOSIAL / BERSAMA" },
      social: { poseKey: "bersama", label: "SOSIAL / BERSAMA" },
      dampak: { poseKey: "nyata", label: "DAMPAK NYATA" },
      impact: { poseKey: "nyata", label: "DAMPAK" },
      inklusivitas: { poseKey: "setara", label: "INKLUSIVITAS" },
      inclusivity: { poseKey: "setara", label: "INKLUSIVITAS" },
      inklusif: { poseKey: "setara", label: "INKLUSIF" },
      inclusive: { poseKey: "setara", label: "INKLUSIF" },
      smart: { poseKey: "bisa", label: "CERDAS" },
      cerdas: { poseKey: "bisa", label: "CERDAS" },
      ai: { poseKey: "sistem", label: "AI PINTAR" },
      platform: { poseKey: "sistem", label: "PLATFORM" },
      fitur: { poseKey: "bantu", label: "FITUR" },
      accessibility: { poseKey: "akses", label: "AKSESIBILITAS" },
    };
    const domainHit = EXTRA_DOMAIN_MAP[cleaned];
    if (domainHit) {
      const frames = RIAN_GESTURE_FRAMES[domainHit.poseKey] || RIAN_GESTURE_FRAMES.bisa;
      queue.push({
        id: `token-${tokenCounter++}`,
        rawText: rawWord,
        displayWord: domainHit.label,
        type: "gesture",
        poseKey: domainHit.poseKey,
        assetUrl: frames[0],
        animationFrames: frames,
        durationMs: 950,
        language: "bisindo",
        description: `Peragaan BISINDO untuk ${domainHit.label}`,
      });
      i++;
      continue;
    }

    // 2. Cek di kosakata dinamis Firestore bisindo_dictionary
    const matchedCustom = customItems.find(
      (item) => item.word.toLowerCase() === cleaned || item.id.toLowerCase() === cleaned
    );

    if (matchedCustom) {
      const poseKey = matchedCustom.poseKey || "salam";
      const frames = RIAN_GESTURE_FRAMES[poseKey] || RIAN_GESTURE_FRAMES.salam;
      queue.push({
        id: `token-${tokenCounter++}`,
        rawText: matchedCustom.word,
        displayWord: matchedCustom.word.toUpperCase(),
        type: "gesture",
        poseKey,
        assetUrl: frames[0],
        animationFrames: frames,
        durationMs: 1200,
        description: matchedCustom.description || `Peragaan 3D untuk ${matchedCustom.word}`,
      });
      i++;
      continue;
    }

    // 2b. Cek klip mocap BISINDO dinamis dari /motions/bisindo/manifest.json
    const dynWordMatch = getDynamicManifestClipEntry("bisindo", cleaned);
    if (dynWordMatch) {
      const frames = RIAN_GESTURE_FRAMES[dynWordMatch.key] || RIAN_GESTURE_FRAMES.salam;
      queue.push({
        id: `token-${tokenCounter++}`,
        rawText: rawWord,
        displayWord: rawWord.toUpperCase(),
        type: "gesture",
        poseKey: dynWordMatch.key,
        assetUrl: frames[0],
        animationFrames: frames,
        durationMs: Math.max(700, Math.round(dynWordMatch.duration * 1000)),
        language: "bisindo",
        clipUrl: dynWordMatch.file,
        description: `Peragaan Motion Capture BISINDO untuk ${rawWord.toUpperCase()}`,
      });
      i++;
      continue;
    }

    // 3. Resolusi via Kamus Penuh BISINDO + Indonesian Stemmer + Synonym + Auto-Fingerspelling OOV
    const bisindoTokens = translateTextToBisindoQueue(rawWord);
    bisindoTokens.forEach((bt) => {
      const dynUrl = getDynamicManifestClipUrl("bisindo", bt.key);
      if (bt.isFingerspelling) {
        queue.push({
          id: `token-${tokenCounter++}`,
          rawText: bt.key,
          displayWord: bt.sourceWord,
          type: "fingerspelling",
          poseKey: bt.key,
          assetUrl: "/avatars/rian_neutral.jpg",
          animationFrames: ["/avatars/rian_neutral.jpg"],
          durationMs: bt.durationMs,
          letterIndex: bt.letterIndex,
          totalLetters: bt.totalLetters,
          language: "bisindo",
          clipUrl: dynUrl,
          description: `Ejaan jari BISINDO: ${bt.captionText}`,
        });
      } else {
        const entry = lookupBisindoEntry(bt.key);
        const frames = RIAN_GESTURE_FRAMES[bt.key] || RIAN_GESTURE_FRAMES.salam;
        queue.push({
          id: `token-${tokenCounter++}`,
          rawText: rawWord,
          displayWord: bt.label,
          type: "gesture",
          poseKey: bt.key,
          assetUrl: frames[0],
          animationFrames: frames,
          durationMs: bt.durationMs,
          language: "bisindo",
          clipUrl: dynUrl,
          description: entry?.description || `Peragaan BISINDO untuk ${bt.label}`,
        });
      }
    });

    i++;
  }

  // Jeda akhir kembali ke pose netral
  if (queue.length > 0) {
    queue.push({
      id: `token-neutral-${tokenCounter++}`,
      rawText: "Posisi Siap",
      displayWord: "",
      type: "pause",
      poseKey: "neutral",
      assetUrl: "/avatars/rian_neutral.jpg",
      animationFrames: ["/avatars/rian_neutral.jpg"],
      durationMs: 650,
      description: "Posisi istirahat netral",
    });
  }

  return queue;
}

export type BisindoSentenceType = "statement" | "question" | "urgent";
export type BisindoGlossSource = "ollama" | "local";

export interface ResolvedBisindoSequence {
  tokens: SignToken[];
  sentenceType: BisindoSentenceType;
  source: BisindoGlossSource;
}

const CLIENT_GLOSS_CACHE = new Map<string, ResolvedBisindoSequence>();

/**
 * Mengonversi array glossTokens (hasil Ollama/Gemini Cloud) menjadi SignToken[] siap putar.
 */
function buildTokensFromGloss(
  glossTokens: string[],
  customItems: BisindoItem[] = [],
  signLanguage: SignLanguageMode = "bisindo"
): SignToken[] {
  const queue: SignToken[] = [];
  let tokenCounter = 0;

  for (const rawTok of glossTokens) {
    const cleaned = cleanWord(rawTok).toLowerCase();
    if (!cleaned) continue;

    if (signLanguage === "asl") {
      const dynAsl = getDynamicManifestClipEntry("asl", rawTok);
      const aslTokens = translateTextToAslQueue(rawTok);
      if (dynAsl && aslTokens.every((t) => t.isFingerspelling)) {
        queue.push({
          id: `asl-dyn-gloss-${tokenCounter++}`,
          rawText: rawTok,
          displayWord: rawTok.toUpperCase(),
          type: "gesture",
          poseKey: dynAsl.key,
          assetUrl: "/avatars/rian_neutral.jpg",
          animationFrames: ["/avatars/rian_neutral.jpg"],
          durationMs: Math.max(680, Math.round(dynAsl.duration * 1000)),
          language: "asl",
          clipUrl: dynAsl.file,
          description: `ASL Motion Capture: ${rawTok.toUpperCase()}`,
        });
        continue;
      }
      aslTokens.forEach((at) => {
        const entry = lookupAslEntry(at.key);
        const frames = RIAN_GESTURE_FRAMES[at.key] || ["/avatars/rian_neutral.jpg"];
        queue.push({
          id: `asl-gloss-${tokenCounter++}`,
          rawText: rawTok,
          displayWord: at.isFingerspelling ? at.sourceWord : (at.displayWord || at.label),
          type: at.isFingerspelling ? "fingerspelling" : "gesture",
          poseKey: at.key,
          assetUrl: frames[0],
          animationFrames: frames,
          durationMs: at.durationMs,
          letterIndex: at.letterIndex,
          totalLetters: at.totalLetters,
          language: "asl",
          clipUrl: getAslClipUrl(at.key),
          description: entry?.description || `ASL Sign: ${at.label}`,
        });
      });
      continue;
    }

    const customHit = customItems.find(
      (item) => item.word.toLowerCase() === cleaned || item.id.toLowerCase() === cleaned
    );
    if (customHit) {
      const poseKey = customHit.poseKey || "salam";
      const frames = RIAN_GESTURE_FRAMES[poseKey] || RIAN_GESTURE_FRAMES.salam;
      queue.push({
        id: `token-${tokenCounter++}`,
        rawText: customHit.word,
        displayWord: customHit.word.toUpperCase(),
        type: "gesture",
        poseKey,
        assetUrl: frames[0],
        animationFrames: frames,
        durationMs: 1150,
        description: customHit.description || `Peragaan 3D untuk ${customHit.word}`,
      });
      continue;
    }

    const dynHit = getDynamicManifestClipEntry("bisindo", cleaned);
    if (dynHit) {
      const frames = RIAN_GESTURE_FRAMES[dynHit.key] || RIAN_GESTURE_FRAMES.salam;
      queue.push({
        id: `token-${tokenCounter++}`,
        rawText: rawTok,
        displayWord: rawTok.toUpperCase(),
        type: "gesture",
        poseKey: dynHit.key,
        assetUrl: frames[0],
        animationFrames: frames,
        durationMs: Math.max(700, Math.round(dynHit.duration * 1000)),
        language: "bisindo",
        clipUrl: dynHit.file,
        description: `Peragaan Motion Capture BISINDO untuk ${rawTok.toUpperCase()}`,
      });
      continue;
    }

    const bisindoTokens = translateTextToBisindoQueue(rawTok);
    bisindoTokens.forEach((bt) => {
      if (bt.isFingerspelling) {
        queue.push({
          id: `token-${tokenCounter++}`,
          rawText: bt.key,
          displayWord: bt.sourceWord,
          type: "fingerspelling",
          poseKey: bt.key,
          assetUrl: "/avatars/rian_neutral.jpg",
          animationFrames: ["/avatars/rian_neutral.jpg"],
          durationMs: bt.durationMs,
          letterIndex: bt.letterIndex,
          totalLetters: bt.totalLetters,
          description: `Ejaan jari BISINDO: ${bt.captionText}`,
        });
      } else {
        const entry = lookupBisindoEntry(bt.key);
        const frames = RIAN_GESTURE_FRAMES[bt.key] || RIAN_GESTURE_FRAMES.salam;
        queue.push({
          id: `token-${tokenCounter++}`,
          rawText: rawTok,
          displayWord: bt.label,
          type: "gesture",
          poseKey: bt.key,
          assetUrl: frames[0],
          animationFrames: frames,
          durationMs: bt.durationMs,
          description: entry?.description || `Peragaan BISINDO untuk ${bt.label}`,
        });
      }
    });
  }

  if (queue.length > 0) {
    queue.push({
      id: `token-neutral-${tokenCounter++}`,
      rawText: "Posisi Siap",
      displayWord: "",
      type: "pause",
      poseKey: "neutral",
      assetUrl: "/avatars/rian_neutral.jpg",
      animationFrames: ["/avatars/rian_neutral.jpg"],
      durationMs: 650,
      description: "Posisi istirahat netral",
    });
  }

  return queue;
}

/**
 * Resolver Hybrid Ollama Cloud + Fallback Lokal Otomatis (Offline-First).
 * - Jika offline atau hanya 1 kata yang ada di kamus: langsung lokal (0ms).
 * - Untuk kalimat > 1 kata: panggil /api/bisindo-gloss dengan AbortSignal & cache client.
 */
export async function resolveBisindoSequenceAsync(
  text: string,
  signal?: AbortSignal,
  customItems: BisindoItem[] = [],
  signLanguage: SignLanguageMode = "bisindo"
): Promise<ResolvedBisindoSequence> {
  const trimmed = (text || "").trim();
  if (!trimmed) {
    return { tokens: [], sentenceType: "statement", source: "local" };
  }

  // Pastikan manifest klip mocap (/motions/{lang}/manifest.json) sudah terindeks sebelum tokenisasi
  await ensureDynamicManifestLoaded(signLanguage);

  const cacheKey = `${signLanguage}:${trimmed.toLowerCase().replace(/\s+/g, " ")}`;
  const cached = CLIENT_GLOSS_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;

  const hasSingleWordMatch =
    words.length === 1 &&
    (getDynamicManifestClipEntry(signLanguage, cleanWord(words[0])) !== null ||
      (signLanguage === "asl"
        ? lookupAslEntry(cleanWord(words[0])) !== null
        : lookupBisindoEntry(cleanWord(words[0])) !== null));

  // 1 kata yang ada di kamus atau saat offline -> langsung pakai tokenizer lokal
  if (isOffline || hasSingleWordMatch) {
    const localTokens = parseTextToSignQueue(trimmed, customItems, signLanguage);
    const localResult: ResolvedBisindoSequence = {
      tokens: localTokens,
      sentenceType: trimmed.includes("?") ? "question" : "statement",
      source: "local",
    };
    return localResult;
  }

  try {
    const res = await fetch("/api/bisindo-gloss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: trimmed, signLang: signLanguage }),
      signal,
    });

    if (res.ok) {
      const data = await res.json();
      if (!data?.fallback && Array.isArray(data?.glossTokens) && data.glossTokens.length > 0) {
        const glossedTokens = buildTokensFromGloss(data.glossTokens, customItems, signLanguage);
        if (glossedTokens.length > 0) {
          const sentenceType: BisindoSentenceType =
            data.sentenceType === "question" ||
            data.sentenceType === "urgent" ||
            data.sentenceType === "statement"
              ? data.sentenceType
              : "statement";
          const resolved: ResolvedBisindoSequence = {
            tokens: glossedTokens,
            sentenceType,
            source: "ollama",
          };
          CLIENT_GLOSS_CACHE.set(cacheKey, resolved);
          return resolved;
        }
      }
    }
  } catch {
    // Abaikan error jaringan atau AbortError dan lanjut ke fallback lokal
  }

  const fallbackTokens = parseTextToSignQueue(trimmed, customItems, signLanguage);
  return {
    tokens: fallbackTokens,
    sentenceType: trimmed.includes("?") ? "question" : "statement",
    source: "local",
  };
}

export interface SentenceWordGroup {
  word: string;
  firstIndex: number;
  lastIndex: number;
  isFingerspelling: boolean;
}

/**
 * Mengelompokkan antrean SignToken (termasuk huruf-huruf ejaan jari beruntun dari 1 kata)
 * menjadi daftar kata utuh agar tampilan kalimat tetap mengalir sebagai 1 kalimat penuh.
 */
export function groupTokensByWord(tokens: SignToken[]): SentenceWordGroup[] {
  const groups: SentenceWordGroup[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === "pause") continue;

    const label = (t.displayWord || t.rawText || "").trim();
    if (!label) continue;

    const prev = groups[groups.length - 1];
    if (
      t.type === "fingerspelling" &&
      prev &&
      prev.isFingerspelling &&
      prev.word.toUpperCase() === label.toUpperCase() &&
      prev.lastIndex === i - 1
    ) {
      prev.lastIndex = i;
    } else {
      groups.push({
        word: label,
        firstIndex: i,
        lastIndex: i,
        isFingerspelling: t.type === "fingerspelling",
      });
    }
  }
  return groups;
}
