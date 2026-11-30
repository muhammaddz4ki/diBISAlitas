"use client";

import { useEffect, useRef, useState, useCallback } from "react";

export interface PendingSelectionButton {
  text: string;
  x: number;
  y: number;
}

interface UseGlobalSignSelectionOptions {
  enabled: boolean;
  isPanelOpen: boolean;
  onTranslate: (text: string, autoOpen: boolean) => void;
}

const READABLE_SELECTOR =
  "p, h1, h2, h3, h4, h5, h6, li, blockquote, dd, dt, figcaption, span";

const IGNORED_INPUT_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [data-rian-ui="true"]';

const INTERACTIVE_PRESS_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [data-rian-ui="true"], button, a, [role="button"]';

function isNodeInsideSelector(node: Node | null, selector: string): boolean {
  if (!node) return false;
  const el =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  return Boolean(el && el.closest(selector));
}

function clampText(text: string, maxLen: number = 450): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLen) return normalized;
  return normalized.slice(0, maxLen).trim();
}

/**
 * Mengekstrak kalimat utuh di sekitar koordinat pointer atau teks elemen ringkas.
 */
function extractSentenceAtPoint(
  el: Element,
  clientX: number,
  clientY: number
): string {
  const fullText = (el.textContent || "").replace(/\s+/g, " ").trim();
  if (!fullText || fullText.length < 2) return "";
  if (fullText.length <= 180) return clampText(fullText);

  let charOffset = -1;
  try {
    const doc = document as Document & {
      caretPositionFromPoint?: (x: number, y: number) => {
        offsetNode: Node;
        offset: number;
      } | null;
    };
    let targetNode: Node | null = null;
    let nodeOffset = 0;

    if (typeof doc.caretRangeFromPoint === "function") {
      const range = doc.caretRangeFromPoint(clientX, clientY);
      if (range) {
        targetNode = range.startContainer;
        nodeOffset = range.startOffset;
      }
    } else if (typeof doc.caretPositionFromPoint === "function") {
      const pos = doc.caretPositionFromPoint(clientX, clientY);
      if (pos) {
        targetNode = pos.offsetNode;
        nodeOffset = pos.offset;
      }
    }

    if (targetNode && el.contains(targetNode)) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let accumulated = 0;
      let cur = walker.nextNode();
      while (cur) {
        if (cur === targetNode) {
          charOffset = accumulated + nodeOffset;
          break;
        }
        accumulated += (cur.textContent || "").length;
        cur = walker.nextNode();
      }
    }
  } catch {
    charOffset = -1;
  }

  if (charOffset < 0) {
    return clampText(fullText);
  }

  // Cari batas kalimat di sekitar charOffset
  const before = fullText.slice(0, charOffset);
  const after = fullText.slice(charOffset);
  const startMatch = Math.max(
    before.lastIndexOf("."),
    before.lastIndexOf("!"),
    before.lastIndexOf("?")
  );
  const startIdx = startMatch >= 0 ? startMatch + 1 : 0;

  const endRel = after.search(/[.!?]/);
  const endIdx = endRel >= 0 ? charOffset + endRel + 1 : fullText.length;

  const sentence = fullText.slice(startIdx, endIdx).trim();
  return clampText(sentence.length >= 2 ? sentence : fullText);
}

/**
 * Hook Global Text Selection & Press-and-Hold (Long-Press 550ms) Sentence Translator.
 * Memungkinkan pengguna Tuli memblok teks atau menekan-tahan kalimat mana pun
 * di seluruh halaman untuk langsung diterjemahkan ke BISINDO 3D.
 */
export function useGlobalSignSelection({
  enabled,
  isPanelOpen,
  onTranslate,
}: UseGlobalSignSelectionOptions) {
  const [pendingSelection, setPendingSelection] =
    useState<PendingSelectionButton | null>(null);

  const isPanelOpenRef = useRef(isPanelOpen);
  const onTranslateRef = useRef(onTranslate);
  const lastAutoTextRef = useRef<{ text: string; time: number }>({
    text: "",
    time: 0,
  });
  const suppressClickUntilRef = useRef<number>(0);

  useEffect(() => {
    isPanelOpenRef.current = isPanelOpen;
    if (isPanelOpen) {
      setPendingSelection(null);
    }
  }, [isPanelOpen]);

  useEffect(() => {
    onTranslateRef.current = onTranslate;
  }, [onTranslate]);

  const dismissPending = useCallback(() => {
    setPendingSelection(null);
  }, []);

  const triggerPendingTranslation = useCallback(() => {
    setPendingSelection((current) => {
      if (!current) return null;
      lastAutoTextRef.current = { text: current.text, time: Date.now() };
      onTranslateRef.current(current.text, true);
      window.getSelection()?.removeAllRanges();
      return null;
    });
  }, []);

  useEffect(() => {
    if (!enabled || typeof document === "undefined" || typeof window === "undefined") {
      setPendingSelection(null);
      return;
    }

    let selectionTimer: ReturnType<typeof setTimeout> | null = null;
    let longPressTimer: ReturnType<typeof setTimeout> | null = null;
    let pressOrigin: { x: number; y: number } | null = null;
    let highlightTimer: ReturnType<typeof setTimeout> | null = null;
    let highlightedEl: HTMLElement | null = null;
    let prevStyles: {
      outline: string;
      backgroundColor: string;
      borderRadius: string;
      transition: string;
    } | null = null;

    const clearHighlight = () => {
      if (highlightTimer) {
        clearTimeout(highlightTimer);
        highlightTimer = null;
      }
      if (highlightedEl && prevStyles) {
        highlightedEl.style.outline = prevStyles.outline;
        highlightedEl.style.backgroundColor = prevStyles.backgroundColor;
        highlightedEl.style.borderRadius = prevStyles.borderRadius;
        highlightedEl.style.transition = prevStyles.transition;
      }
      highlightedEl = null;
      prevStyles = null;
    };

    const flashElementHighlight = (el: HTMLElement) => {
      clearHighlight();
      highlightedEl = el;
      prevStyles = {
        outline: el.style.outline,
        backgroundColor: el.style.backgroundColor,
        borderRadius: el.style.borderRadius,
        transition: el.style.transition,
      };
      el.style.transition = "background-color 0.2s ease, outline-color 0.2s ease";
      el.style.outline = "2px solid rgba(27, 153, 129, 0.65)";
      el.style.backgroundColor = "rgba(27, 153, 129, 0.10)";
      el.style.borderRadius = "6px";

      highlightTimer = setTimeout(() => {
        clearHighlight();
      }, 1200);
    };

    const cancelLongPress = () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
      pressOrigin = null;
    };

    const evaluateSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        setPendingSelection(null);
        return;
      }

      if (
        isNodeInsideSelector(sel.anchorNode, IGNORED_INPUT_SELECTOR) ||
        isNodeInsideSelector(sel.focusNode, IGNORED_INPUT_SELECTOR)
      ) {
        setPendingSelection(null);
        return;
      }

      const raw = sel.toString().trim();
      if (raw.length < 2) {
        setPendingSelection(null);
        return;
      }

      const text = clampText(raw, 450);
      if (text.length < 2) {
        setPendingSelection(null);
        return;
      }

      if (isPanelOpenRef.current) {
        const now = Date.now();
        if (
          lastAutoTextRef.current.text === text &&
          now - lastAutoTextRef.current.time < 1800
        ) {
          return;
        }
        lastAutoTextRef.current = { text, time: now };
        setPendingSelection(null);
        onTranslateRef.current(text, false);
        return;
      }

      try {
        const range = sel.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
          setPendingSelection(null);
          return;
        }

        const margin = 12;
        const btnWidth = 178;
        const rawX = rect.left + rect.width / 2;
        const clampedX = Math.max(
          btnWidth / 2 + margin,
          Math.min(window.innerWidth - btnWidth / 2 - margin, rawX)
        );
        const preferTop = rect.top > 64;
        const rawY = preferTop ? rect.top - 46 : rect.bottom + 10;
        const clampedY = Math.max(
          12,
          Math.min(window.innerHeight - 48, rawY)
        );

        setPendingSelection({ text, x: clampedX, y: clampedY });
      } catch {
        setPendingSelection(null);
      }
    };

    const scheduleSelectionEvaluation = () => {
      if (selectionTimer) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(evaluateSelection, 350);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;

      const target = e.target as Element | null;
      if (!target || target.closest(INTERACTIVE_PRESS_SELECTOR)) {
        return;
      }

      const textEl = target.closest(READABLE_SELECTOR) as HTMLElement | null;
      if (!textEl || textEl.closest(INTERACTIVE_PRESS_SELECTOR)) {
        return;
      }

      const clientX = e.clientX;
      const clientY = e.clientY;
      pressOrigin = { x: clientX, y: clientY };

      if (longPressTimer) clearTimeout(longPressTimer);
      longPressTimer = setTimeout(() => {
        longPressTimer = null;
        pressOrigin = null;

        // Jika user sedang memblok teks panjang, biarkan selection handler yang menangani
        const existingSel = window.getSelection()?.toString().trim() || "";
        if (existingSel.length >= 2) return;

        const sentence = extractSentenceAtPoint(textEl, clientX, clientY);
        if (sentence.length < 2) return;

        suppressClickUntilRef.current = Date.now() + 550;
        lastAutoTextRef.current = { text: sentence, time: Date.now() };
        setPendingSelection(null);
        flashElementHighlight(textEl);
        onTranslateRef.current(sentence, true);
      }, 550);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!pressOrigin || !longPressTimer) return;
      const dist = Math.hypot(e.clientX - pressOrigin.x, e.clientY - pressOrigin.y);
      if (dist > 10) {
        cancelLongPress();
      }
    };

    const handlePointerUpOrCancel = () => {
      cancelLongPress();
      scheduleSelectionEvaluation();
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (Date.now() < suppressClickUntilRef.current) {
        e.preventDefault();
      }
    };

    const handleClickCapture = (e: MouseEvent) => {
      if (Date.now() < suppressClickUntilRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    document.addEventListener("selectionchange", scheduleSelectionEvaluation);
    document.addEventListener("mouseup", scheduleSelectionEvaluation);
    document.addEventListener("touchend", scheduleSelectionEvaluation, { passive: true });
    document.addEventListener("pointerdown", handlePointerDown, { passive: true });
    document.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerup", handlePointerUpOrCancel, { passive: true });
    document.addEventListener("pointercancel", cancelLongPress, { passive: true });
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("click", handleClickCapture, true);

    return () => {
      if (selectionTimer) clearTimeout(selectionTimer);
      cancelLongPress();
      clearHighlight();
      document.removeEventListener("selectionchange", scheduleSelectionEvaluation);
      document.removeEventListener("mouseup", scheduleSelectionEvaluation);
      document.removeEventListener("touchend", scheduleSelectionEvaluation);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUpOrCancel);
      document.removeEventListener("pointercancel", cancelLongPress);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("click", handleClickCapture, true);
    };
  }, [enabled]);

  return {
    pendingSelection,
    triggerPendingTranslation,
    dismissPending,
  };
}
