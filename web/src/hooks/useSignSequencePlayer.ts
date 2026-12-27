"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  SignToken,
  parseTextToSignQueue,
  resolveBisindoSequenceAsync,
  BisindoSentenceType,
  BisindoGlossSource,
  type SignLanguageMode,
} from "@/utils/textToSignEngine";
import { fetchAslMocapClip, getAslClipUrl } from "@/utils/aslDictionary";
import { warmAllDynamicManifests } from "@/utils/mocapManifestRegistry";
import { BisindoItem } from "@/lib/types";

interface UseSignSequencePlayerOptions {
  customDictionary?: BisindoItem[];
  defaultSpeed?: number;
  enableTTS?: boolean;
  signLanguage?: SignLanguageMode;
}

export function useSignSequencePlayer(options: UseSignSequencePlayerOptions = {}) {
  const {
    customDictionary = [],
    defaultSpeed = 1.0,
    enableTTS: initialTTS = true,
    signLanguage: initialSignLanguage = "bisindo",
  } = options;

  const [sentence, setSentence] = useState<string>("");
  const [signLanguage, setSignLanguage] = useState<SignLanguageMode>(initialSignLanguage);
  const [tokens, setTokens] = useState<SignToken[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [activeFrameIndex, setActiveFrameIndex] = useState<number>(0);
  const [activeFrameUrl, setActiveFrameUrl] = useState<string>("/avatars/rian_neutral.jpg");
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(defaultSpeed);
  const [enableTTS, setEnableTTS] = useState<boolean>(initialTTS);
  const [sentenceType, setSentenceType] = useState<BisindoSentenceType>("statement");
  const [glossSource, setGlossSource] = useState<BisindoGlossSource>("local");
  const [sequenceId, setSequenceId] = useState<number>(0);
  const [seekTrigger, setSeekTrigger] = useState<{ index: number; nonce: number } | null>(null);

  // Refs untuk sinkronisasi timer tanpa stale closures
  const tokensRef = useRef<SignToken[]>([]);
  const currentIndexRef = useRef<number>(-1);
  const isPlayingRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const speedRef = useRef<number>(playbackSpeed);
  const enableTTSRef = useRef<boolean>(enableTTS);
  const signLanguageRef = useRef<SignLanguageMode>(signLanguage);
  const externalClockRef = useRef<boolean>(false);

  const tokenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frameIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const spokenWordsRef = useRef<Set<string>>(new Set());

  // Sinkronisasi refs
  useEffect(() => {
    tokensRef.current = tokens;
  }, [tokens]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
  }, [playbackSpeed]);

  useEffect(() => {
    enableTTSRef.current = enableTTS;
  }, [enableTTS]);

  useEffect(() => {
    signLanguageRef.current = signLanguage;
  }, [signLanguage]);

  useEffect(() => {
    setSignLanguage(initialSignLanguage);
    signLanguageRef.current = initialSignLanguage;
  }, [initialSignLanguage]);

  useEffect(() => {
    warmAllDynamicManifests();
  }, []);

  const updatePlaybackSpeed = useCallback((nextSpeed: number) => {
    const clamped = Number.isFinite(nextSpeed) && nextSpeed > 0 ? nextSpeed : 1.0;
    speedRef.current = clamped;
    setPlaybackSpeed(clamped);
  }, []);

  // Bersihkan semua timer
  const clearTimers = useCallback(() => {
    if (tokenTimerRef.current) {
      clearTimeout(tokenTimerRef.current);
      tokenTimerRef.current = null;
    }
    if (frameIntervalRef.current) {
      clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
  }, []);

  // Web Speech TTS Synthesizer
  const speakText = useCallback((textToSpeak: string) => {
    if (typeof window === "undefined" || !window.speechSynthesis || !enableTTSRef.current) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      const isAsl = signLanguageRef.current === "asl";
      utterance.lang = isAsl ? "en-US" : "id-ID";
      utterance.rate = Math.min(1.4, Math.max(0.7, 0.95 * speedRef.current));

      const voices = window.speechSynthesis.getVoices();
      const preferredVoice = voices.find((v) =>
        v.lang.toLowerCase().includes(isAsl ? "en" : "id")
      );
      if (preferredVoice) utterance.voice = preferredVoice;

      window.speechSynthesis.speak(utterance);
    } catch {
      // Abaikan jika speech synthesis dibatasi browser
    }
  }, []);

  // Eksekusi satu token aktif (termasuk perputaran frame gerak mikro)
  const executeToken = useCallback((index: number) => {
    clearTimers();

    const currentTokens = tokensRef.current;
    if (index < 0 || index >= currentTokens.length) {
      setIsPlaying(false);
      setIsPaused(false);
      setIsFinished(true);
      setActiveFrameUrl("/avatars/rian_neutral.jpg");
      return;
    }

    const token = currentTokens[index];
    setCurrentIndex(index);
    setActiveFrameIndex(0);

    // 1. Sinkronisasi Suara (TTS)
    if (token.type === "gesture") {
      speakText(token.displayWord || token.rawText);
    } else if (token.type === "fingerspelling") {
      // Sebutkan kata utuh saat mengeja huruf pertama agar terdengar natural
      if (token.letterIndex === 0 && !spokenWordsRef.current.has(token.displayWord)) {
        spokenWordsRef.current.add(token.displayWord);
        const prefix = signLanguageRef.current === "asl" ? "Spelling" : "Mengeja";
        speakText(`${prefix}: ${token.displayWord}`);
      }
    }

    // 2. Tentukan Frame Gambar Awal
    const frames = token.animationFrames && token.animationFrames.length > 0
      ? token.animationFrames
      : [token.assetUrl];

    setActiveFrameUrl(frames[0]);

    // 3 & 4. Timer JS hanya dijalankan jika clock 3D WebGL tidak mengambil alih timeline kalimat
    if (!externalClockRef.current) {
      const effectiveDuration = token.durationMs / speedRef.current;
      if (frames.length > 1) {
        const frameDuration = effectiveDuration / frames.length;
        let fIndex = 0;

        frameIntervalRef.current = setInterval(() => {
          fIndex++;
          if (fIndex < frames.length) {
            setActiveFrameIndex(fIndex);
            setActiveFrameUrl(frames[fIndex]);
          } else {
            if (frameIntervalRef.current) {
              clearInterval(frameIntervalRef.current);
              frameIntervalRef.current = null;
            }
          }
        }, frameDuration);
      }

      tokenTimerRef.current = setTimeout(() => {
        if (isPlayingRef.current && !isPausedRef.current) {
          executeToken(index + 1);
        }
      }, effectiveDuration);
    }
  }, [clearTimers, speakText]);

  const setExternalClockActive = useCallback((active: boolean) => {
    externalClockRef.current = active;
    if (active) {
      clearTimers();
    }
  }, [clearTimers]);

  const syncExternalStep = useCallback((index: number) => {
    const currentTokens = tokensRef.current;
    if (index < 0 || index >= currentTokens.length) return;
    const token = currentTokens[index];
    setCurrentIndex(index);
    setActiveFrameIndex(0);
    setActiveFrameUrl(token.animationFrames?.[0] || token.assetUrl);

    if (token.type === "gesture") {
      speakText(token.displayWord || token.rawText);
    } else if (token.type === "fingerspelling") {
      if (token.letterIndex === 0 && !spokenWordsRef.current.has(token.displayWord)) {
        spokenWordsRef.current.add(token.displayWord);
        const prefix = signLanguageRef.current === "asl" ? "Spelling" : "Mengeja";
        speakText(`${prefix}: ${token.displayWord}`);
      }
    }
  }, [speakText]);

  const completeExternalSequence = useCallback(() => {
    clearTimers();
    setIsPlaying(false);
    setIsPaused(false);
    setIsFinished(true);
    setActiveFrameUrl("/avatars/rian_neutral.jpg");
  }, [clearTimers]);

  // Memuat kalimat baru ke dalam antrean (Instan lokal + prefetch CC0 ASL + upgrade async Cloud Glossing)
  const loadSentence = useCallback((newSentence: string, overrideLang?: SignLanguageMode) => {
    clearTimers();
    spokenWordsRef.current.clear();

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    const activeLang = overrideLang ?? signLanguageRef.current;
    if (overrideLang) {
      signLanguageRef.current = overrideLang;
      setSignLanguage(overrideLang);
    }

    const parsedTokens = parseTextToSignQueue(newSentence, customDictionary, activeLang);
    if (activeLang === "asl") {
      parsedTokens.forEach((tok) => {
        if (tok.type !== "pause" && getAslClipUrl(tok.poseKey)) {
          void fetchAslMocapClip(tok.poseKey);
        }
      });
    }

    tokensRef.current = parsedTokens;
    setSentence(newSentence);
    setTokens(parsedTokens);
    setCurrentIndex(0);
    setActiveFrameIndex(0);
    setIsFinished(false);
    setIsPaused(false);
    setSentenceType(newSentence.includes("?") ? "question" : "statement");
    setGlossSource("local");

    if (parsedTokens.length > 0) {
      setActiveFrameUrl(parsedTokens[0].assetUrl);
    } else {
      setActiveFrameUrl("/avatars/rian_neutral.jpg");
    }

    if (newSentence.trim()) {
      const controller = new AbortController();
      abortControllerRef.current = controller;

      resolveBisindoSequenceAsync(newSentence, controller.signal, customDictionary, activeLang)
        .then((resolved) => {
          if (controller.signal.aborted) return;
          setSentenceType(resolved.sentenceType);
          setGlossSource(resolved.source);

          const prevSig = parsedTokens.map((t) => `${t.type}:${t.poseKey}`).join("|");
          const nextSig = resolved.tokens.map((t) => `${t.type}:${t.poseKey}`).join("|");
          const changed = resolved.tokens.length > 0 && (resolved.source === "ollama" || nextSig !== prevSig);

          if (changed) {
            if (activeLang === "asl") {
              resolved.tokens.forEach((tok) => {
                if (tok.type !== "pause" && getAslClipUrl(tok.poseKey)) {
                  void fetchAslMocapClip(tok.poseKey);
                }
              });
            }
            tokensRef.current = resolved.tokens;
            setTokens(resolved.tokens);
            setCurrentIndex(0);
            setActiveFrameIndex(0);
            setActiveFrameUrl(resolved.tokens[0].assetUrl);

            if (isPlayingRef.current && !isPausedRef.current) {
              setSequenceId((id) => id + 1);
              executeToken(0);
            }
          }
        })
        .catch(() => {
          // Tetap pada fallback lokal jika request dibatalkan atau gagal
        });
    }
  }, [clearTimers, customDictionary, executeToken]);

  // Memulai pemutaran sekuens
  const play = useCallback(() => {
    if (tokensRef.current.length === 0) return;

    clearTimers();
    setIsPlaying(true);
    setIsPaused(false);
    setIsFinished(false);
    setSequenceId((id) => id + 1);

    const startIndex = currentIndexRef.current >= 0 && currentIndexRef.current < tokensRef.current.length
      ? currentIndexRef.current
      : 0;

    executeToken(startIndex);
  }, [clearTimers, executeToken]);

  // Menjeda pemutaran (Pause)
  const pause = useCallback(() => {
    clearTimers();
    setIsPlaying(false);
    setIsPaused(true);
  }, [clearTimers]);

  // Melanjutkan pemutaran (Resume)
  const resume = useCallback(() => {
    if (currentIndexRef.current < 0 || currentIndexRef.current >= tokensRef.current.length) {
      play();
      return;
    }
    setIsPlaying(true);
    setIsPaused(false);
    if (!externalClockRef.current) {
      executeToken(currentIndexRef.current);
    }
  }, [executeToken, play]);

  // Menghentikan pemutaran (Stop) dan reset ke awal
  const stop = useCallback(() => {
    clearTimers();
    setIsPlaying(false);
    setIsPaused(false);
    setIsFinished(false);
    setSequenceId(0);
    setCurrentIndex(0);
    setActiveFrameIndex(0);
    spokenWordsRef.current.clear();
    if (tokensRef.current.length > 0) {
      setActiveFrameUrl(tokensRef.current[0].assetUrl);
    } else {
      setActiveFrameUrl("/avatars/rian_neutral.jpg");
    }
  }, [clearTimers]);

  // Memutar ulang dari awal (Replay)
  const replay = useCallback(() => {
    clearTimers();
    spokenWordsRef.current.clear();
    setCurrentIndex(0);
    setActiveFrameIndex(0);
    setIsPlaying(true);
    setIsPaused(false);
    setIsFinished(false);
    setSequenceId((id) => id + 1);
    executeToken(0);
  }, [clearTimers, executeToken]);

  // Lompat ke token spesifik
  const jumpToIndex = useCallback((targetIndex: number) => {
    if (targetIndex < 0 || targetIndex >= tokensRef.current.length) return;
    clearTimers();
    setCurrentIndex(targetIndex);
    setSeekTrigger((prev) => ({ index: targetIndex, nonce: (prev?.nonce || 0) + 1 }));
    executeToken(targetIndex);
  }, [clearTimers, executeToken]);

  // Cleanup saat unmount
  useEffect(() => {
    return () => {
      clearTimers();
      abortControllerRef.current?.abort();
    };
  }, [clearTimers]);

  const currentToken = currentIndex >= 0 && currentIndex < tokens.length ? tokens[currentIndex] : null;
  const nextToken = currentIndex >= 0 && currentIndex + 1 < tokens.length ? tokens[currentIndex + 1] : null;
  const nextPoseKey = isPlaying && nextToken ? nextToken.poseKey : null;
  const progress = tokens.length > 0 && currentIndex >= 0 ? Math.round(((currentIndex + 1) / tokens.length) * 100) : 0;

  return {
    sentence,
    signLanguage,
    setSignLanguage,
    tokens,
    sequenceId,
    seekTrigger,
    currentIndex,
    currentToken,
    nextToken,
    nextPoseKey,
    activeFrameIndex,
    activeFrameUrl,
    isPlaying,
    isPaused,
    isFinished,
    playbackSpeed,
    enableTTS,
    sentenceType,
    glossSource,
    progress,
    loadSentence,
    play,
    pause,
    resume,
    stop,
    replay,
    jumpToIndex,
    setPlaybackSpeed: updatePlaybackSpeed,
    setEnableTTS,
    setExternalClockActive,
    syncExternalStep,
    completeExternalSequence,
  };
}

