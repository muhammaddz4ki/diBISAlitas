"use client";

import { useState, useEffect, useRef } from "react";
import { Mic, Volume2, Trash2, MicOff, Type, Send } from "lucide-react";
import { useLanguage } from "@/lib/LanguageContext";

const QUICK_PHRASES = [
  "Tolong",
  "Terima kasih",
  "Saya tunarungu",
  "Di mana toilet?",
  "Bisa bantu saya?",
  "Tunggu sebentar",
  "Maaf",
  "Ya",
  "Tidak",
  "Panggil bantuan",
];

interface ChatMessage {
  id: string;
  text: string;
  source: "voice" | "typed";
  time: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function formatNowTime(): string {
  const d = new Date();
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function BiSapaPage() {
  const { language } = useLanguage();
  const isEn = language === "en";
  const themeGrad = "from-sky-500 to-sky-600";

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [interimVoice, setInterimVoice] = useState("");
  const [draftText, setDraftText] = useState("");
  const [isListening, setIsListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const interimRef = useRef("");
  const historyEndRef = useRef<HTMLDivElement>(null);

  const appendMessage = (text: string, source: "voice" | "typed") => {
    const clean = text.trim();
    if (!clean) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        text: clean,
        source,
        time: formatNowTime(),
      },
    ]);
  };

  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, interimVoice]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechRecognitionCtor) {
        const rec = new SpeechRecognitionCtor();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = isEn ? "en-US" : "id-ID";

        rec.onresult = (event) => {
          let interimTranscript = "";
          let finalTranscript = "";

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript;
            } else {
              interimTranscript += event.results[i][0].transcript;
            }
          }

          if (finalTranscript.trim()) {
            interimRef.current = "";
            setInterimVoice("");
            appendMessage(finalTranscript, "voice");
          } else {
            interimRef.current = interimTranscript;
            setInterimVoice(interimTranscript);
          }
        };

        rec.onerror = (event) => {
          console.error("Speech recognition error", event.error);
          setIsListening(false);
        };

        rec.onend = () => {
          setIsListening(false);
          if (interimRef.current.trim()) {
            appendMessage(interimRef.current, "voice");
            interimRef.current = "";
            setInterimVoice("");
          }
        };

        recognitionRef.current = rec;
      }
    }

    const handleStartMic = () => {
      if (recognitionRef.current) {
        interimRef.current = "";
        setInterimVoice("");
        try {
          recognitionRef.current.start();
          setIsListening(true);
        } catch {
          // Abaikan jika mic sudah aktif
        }
      }
    };

    window.addEventListener("bisapa:start_mic", handleStartMic);
    return () => {
      window.removeEventListener("bisapa:start_mic", handleStartMic);
      recognitionRef.current?.stop();
    };
  }, [isEn]);

  const toggleListen = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      interimRef.current = "";
      setInterimVoice("");
      try {
        recognitionRef.current?.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  const speakText = (text: string) => {
    if (!text || typeof window === "undefined" || !("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isEn ? "en-US" : "id-ID";
    window.speechSynthesis.speak(utterance);
  };

  const handleSendTyped = () => {
    const clean = draftText.trim();
    if (!clean) return;
    appendMessage(clean, "typed");
    speakText(clean);
    setDraftText("");
  };

  const handleQuickPhrase = (phrase: string) => {
    appendMessage(phrase, "typed");
    speakText(phrase);
  };

  const clearHistory = () => {
    setMessages([]);
    interimRef.current = "";
    setInterimVoice("");
    setDraftText("");
  };

  return (
    <div className="flex flex-col flex-1 w-full h-full bg-white font-sans selection:bg-sky-500/20 overflow-hidden">
      {/* ── TOP SECTION (Biru: Khusus Voice / Suara Saja, Tidak Bisa Mengetik) ── */}
      <div
        className={`relative shrink-0 bg-gradient-to-br ${themeGrad} rotate-180 rounded-b-[2.25rem] shadow-md z-20 overflow-hidden`}
      >
        <div className="w-full max-w-md mx-auto px-6 py-4 flex flex-col items-center justify-center gap-2.5">
          <div className="text-white/95 font-black tracking-wide text-[11px] uppercase flex items-center justify-center gap-1.5 drop-shadow-sm">
            <Mic className="w-3.5 h-3.5" strokeWidth={2.5} />
            <span>{isEn ? "Voice Area (Speaker)" : "Area Suara (Lawan Bicara)"}</span>
          </div>

          <div className="relative flex items-center justify-center">
            {isListening && (
              <span className="absolute inset-0 rounded-full bg-rose-400 animate-ping opacity-75" />
            )}
            <button
              type="button"
              onClick={toggleListen}
              aria-pressed={isListening}
              aria-label={
                isListening
                  ? isEn
                    ? "Stop listening"
                    : "Hentikan rekam suara"
                  : isEn
                  ? "Tap to speak"
                  : "Ketuk untuk bicara"
              }
              className={`relative w-[68px] h-[68px] rounded-full flex items-center justify-center border border-white/35 transition-all active:scale-95 backdrop-blur-md shadow-lg ${
                isListening
                  ? "bg-gradient-to-b from-rose-500 to-rose-600 shadow-[0_0_26px_rgba(244,63,94,0.65)]"
                  : "bg-white/20 hover:bg-white/30"
              }`}
            >
              {isListening ? (
                <MicOff className="w-7 h-7 text-white drop-shadow-md" strokeWidth={2.5} />
              ) : (
                <Mic className="w-7 h-7 text-white drop-shadow-md" strokeWidth={2.5} />
              )}
            </button>
          </div>

          <p className="text-white/95 text-[11px] font-bold tracking-wide text-center px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-sm">
            {isListening
              ? isEn
                ? "Listening... text appears below"
                : "Mendengarkan... teks muncul di bawah"
              : isEn
              ? "Voice only · Tap mic to speak"
              : "Khusus suara · Ketuk mikrofon untuk bicara"}
          </p>
        </div>
      </div>

      {/* ── BOTTOM SECTION (Full Putih: Riwayat Teks + Teks Cepat di Bawah Card + Input Ketik) ── */}
      <div className="flex-1 min-h-0 flex flex-col px-4 pt-3 pb-7 bg-white z-10">
        <div className="w-full h-full flex flex-col max-w-md mx-auto gap-2.5 min-h-0">
          {/* Header Riwayat */}
          <div className="flex items-center justify-between gap-2 shrink-0 px-1">
            <div className="text-slate-800 font-black tracking-wide text-[12px] uppercase flex items-center gap-1.5">
              <Type className="w-4 h-4 text-sky-600" strokeWidth={2.5} />
              <span>{isEn ? "Conversation & Typing" : "Riwayat Percakapan & Ketik"}</span>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                aria-label={isEn ? "Clear history" : "Hapus riwayat"}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-bold border border-sky-200 transition active:scale-95"
              >
                <Trash2 className="w-3 h-3" />
                <span>{isEn ? "Clear" : "Hapus"}</span>
              </button>
            )}
          </div>

          {/* Card Riwayat Tulisan (Scrollable ke atas/bawah) */}
          <div className="flex-1 min-h-0 rounded-[24px] bg-white border border-slate-200 shadow-[inset_0_2px_8px_rgba(15,23,42,0.04)] p-3.5 overflow-y-auto space-y-2.5">
            {messages.length === 0 && !interimVoice ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 text-slate-400">
                <p className="text-sm font-bold text-slate-500">
                  {isEn
                    ? "No messages yet"
                    : "Belum ada percakapan"}
                </p>
                <p className="text-xs mt-1 leading-relaxed">
                  {isEn
                    ? "Tap the blue mic above to speak, or type / tap a quick phrase below."
                    : "Bicara lewat mic biru di atas, atau ketik / pilih teks cepat di bawah."}
                </p>
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  const isVoice = msg.source === "voice";
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isVoice ? "items-start" : "items-end"}`}
                    >
                      <button
                        type="button"
                        onClick={() => speakText(msg.text)}
                        title={isEn ? "Tap to speak again" : "Ketuk untuk putar suara"}
                        className={`max-w-[85%] text-left rounded-2xl px-3.5 py-2.5 shadow-sm transition active:scale-[0.98] ${
                          isVoice
                            ? "bg-sky-50 text-slate-800 border border-sky-200 rounded-tl-sm"
                            : "bg-sky-600 text-white rounded-tr-sm"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wide ${
                              isVoice ? "text-sky-600" : "text-sky-100"
                            }`}
                          >
                            {isVoice
                              ? isEn
                                ? "Voice"
                                : "Suara"
                              : isEn
                              ? "Typed"
                              : "Ketik"}
                          </span>
                          <span
                            className={`text-[10px] ${
                              isVoice ? "text-slate-400" : "text-sky-200"
                            }`}
                          >
                            · {msg.time}
                          </span>
                          <Volume2
                            className={`w-3 h-3 ml-auto ${
                              isVoice ? "text-sky-500" : "text-sky-100"
                            }`}
                          />
                        </div>
                        <p className="text-[16px] font-bold leading-snug break-words">
                          {msg.text}
                        </p>
                      </button>
                    </div>
                  );
                })}

                {interimVoice && (
                  <div className="flex flex-col items-start">
                    <div className="max-w-[85%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 bg-sky-50/70 border border-dashed border-sky-300 text-slate-600">
                      <span className="text-[10px] font-extrabold uppercase text-sky-600 block mb-0.5">
                        {isEn ? "Listening..." : "Mendengarkan..."}
                      </span>
                      <p className="text-[15px] font-semibold italic leading-snug">
                        {interimVoice}
                      </p>
                    </div>
                  </div>
                )}

                <div ref={historyEndRef} />
              </>
            )}
          </div>

          {/* Teks Cepat Dipindah ke Bawah Card Riwayat (Button Biru) */}
          <div className="flex gap-2 overflow-x-auto py-0.5 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:'none'] [scrollbar-width:'none'] shrink-0">
            {QUICK_PHRASES.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleQuickPhrase(p)}
                className="shrink-0 px-3.5 py-2 rounded-full bg-sky-500 hover:bg-sky-600 text-white text-[12px] font-bold shadow-sm active:scale-95 transition"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Input Ketik + Tombol Biru Kirim/Bicara */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendTyped();
            }}
            className="flex items-center gap-2 shrink-0 pr-12 sm:pr-12"
          >
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder={isEn ? "Type your message..." : "Ketik pesan Anda..."}
              className="flex-1 min-h-[46px] px-4 rounded-2xl bg-white border border-slate-300 text-sm font-bold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="submit"
              disabled={!draftText.trim()}
              aria-label={isEn ? "Send and speak message" : "Kirim dan bacakan pesan"}
              className="h-[46px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:bg-sky-300 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition shrink-0"
            >
              <Volume2 className="w-4 h-4" />
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
