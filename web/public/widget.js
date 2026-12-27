/**
 * diBISAlitas 3D Rian POLMAN — Universal Embeddable Widget v1.0
 * Zero-dependency, isolated Shadow DOM, bidirectional postMessage bridge.
 *
 * Penggunaan pada Website Eksternal:
 * <script src="http://localhost:3000/widget.js" data-position="bottom-right" defer></script>
 */
(function () {
  "use strict";

  // Mencegah inisialisasi ganda jika skrip dimuat lebih dari sekali
  if (window.__DIBISA_WIDGET_INITIALIZED__) {
    return;
  }
  window.__DIBISA_WIDGET_INITIALIZED__ = true;

  // 1. Ekstraksi Konfigurasi dari Tag Script
  const currentScript =
    document.currentScript ||
    document.querySelector('script[src*="widget.js"]') ||
    document.querySelector('script[data-dibisa-widget]');

  let scriptOrigin = "http://localhost:3000";
  if (currentScript && currentScript.src) {
    try {
      const url = new URL(currentScript.src);
      scriptOrigin = url.origin;
    } catch (e) {
      // Fallback ke origin default
    }
  }

  const CONFIG = {
    server: (currentScript && currentScript.getAttribute("data-server")) || scriptOrigin,
    position: (currentScript && currentScript.getAttribute("data-position")) || "bottom-right", // 'bottom-right' | 'bottom-left'
    primaryColor: (currentScript && currentScript.getAttribute("data-color")) || "#1B9981",
    autoOpen: (currentScript && currentScript.getAttribute("data-auto-open")) === "true",
    selectionHelper: (currentScript && currentScript.getAttribute("data-selection-helper")) !== "false",
    initialText: (currentScript && currentScript.getAttribute("data-text")) || "",
    signLang:
      ((currentScript &&
        (currentScript.getAttribute("data-sign-lang") || currentScript.getAttribute("data-lang"))) ||
        "bisindo").toLowerCase() === "asl"
        ? "asl"
        : "bisindo",
  };

  // State Internal Widget
  const state = {
    isOpen: false,
    isIframeReady: false,
    queuedText: CONFIG.initialText || "",
    listeners: {},
  };

  // 2. Pembuatan Host Container dengan Shadow DOM (Isolasi CSS 100%)
  const hostElement = document.createElement("div");
  hostElement.id = "dibisa-widget-container";
  hostElement.style.cssText = "position: relative; z-index: 2147483647;";
  document.body.appendChild(hostElement);

  const shadow = hostElement.attachShadow({ mode: "open" });

  // 3. Inject Styling Khusus ke Shadow DOM
  const style = document.createElement("style");
  const isRight = CONFIG.position !== "bottom-left";

  style.textContent = `
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    /* Floating Action Button (FAB) */
    .dibisa-fab {
      position: fixed;
      bottom: 24px;
      ${isRight ? "right: 24px;" : "left: 24px;"}
      width: 58px;
      height: 58px;
      border-radius: 20px;
      background: linear-gradient(135deg, ${CONFIG.primaryColor} 0%, #2EC4B6 100%);
      color: #ffffff;
      border: 2px solid rgba(255, 255, 255, 0.4);
      box-shadow: 0 10px 25px rgba(27, 153, 129, 0.4), 0 4px 10px rgba(0, 0, 0, 0.1);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      z-index: 2147483647;
      outline: none;
      user-select: none;
    }

    .dibisa-fab:hover {
      transform: scale(1.08) translateY(-2px);
      box-shadow: 0 15px 35px rgba(27, 153, 129, 0.5), 0 6px 15px rgba(0, 0, 0, 0.15);
    }

    .dibisa-fab:active {
      transform: scale(0.94);
    }

    /* Pulse Glow Animation */
    .dibisa-pulse-ring {
      position: absolute;
      inset: -4px;
      border-radius: 24px;
      border: 2px solid ${CONFIG.primaryColor};
      opacity: 0.75;
      animation: dibisa-pulse 2.2s cubic-bezier(0.24, 0, 0.38, 1) infinite;
      pointer-events-none;
    }

    @keyframes dibisa-pulse {
      0% {
        transform: scale(0.95);
        opacity: 0.8;
      }
      50% {
        transform: scale(1.18);
        opacity: 0;
      }
      100% {
        transform: scale(1.18);
        opacity: 0;
      }
    }

    /* Tooltip Banner on Hover & Discreet Notice */
    .dibisa-tooltip {
      position: fixed;
      bottom: 28px;
      ${isRight ? "right: 94px;" : "left: 94px;"}
      background: rgba(10, 17, 40, 0.94);
      color: #ffffff;
      padding: 9px 16px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 500;
      white-space: nowrap;
      pointer-events: none;
      opacity: 1;
      transform: translateX(0);
      transition: opacity 0.8s ease, transform 0.4s ease;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.25);
      backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.15);
      display: flex;
      align-items: center;
      gap: 8px;
      z-index: 2147483647;
    }

    .dibisa-tooltip kbd {
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 4px;
      padding: 1px 6px;
      font-size: 11px;
      font-family: inherit;
      font-weight: 700;
      color: #F4C322;
    }

    .dibisa-tooltip.fade-out {
      opacity: 0;
      transform: translateX(${isRight ? "10px" : "-10px"});
      pointer-events: none;
    }

    .dibisa-fab:hover + .dibisa-tooltip {
      opacity: 1;
      transform: translateX(0);
      pointer-events: auto;
    }

    /* Popover Iframe Container */
    .dibisa-popover {
      position: fixed;
      bottom: 94px;
      ${isRight ? "right: 24px;" : "left: 24px;"}
      width: 335px;
      height: 535px;
      max-width: calc(100vw - 32px);
      max-height: calc(100vh - 120px);
      background: #ffffff;
      border-radius: 30px;
      box-shadow: 0 25px 70px rgba(0, 0, 0, 0.25), 0 10px 25px rgba(0, 0, 0, 0.1);
      border: 2px solid rgba(255, 255, 255, 0.85);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      opacity: 0;
      visibility: hidden;
      transform: translateY(24px) scale(0.92);
      transform-origin: ${isRight ? "bottom right" : "bottom left"};
      transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
      z-index: 2147483646;
    }

    .dibisa-popover.open {
      opacity: 1;
      visibility: visible;
      transform: translateY(0) scale(1);
    }

    .dibisa-iframe {
      width: 100%;
      height: 100%;
      border: none;
      display: block;
      background: transparent;
    }

    /* Floating Selection Pill Helper */
    .dibisa-selection-pill {
      position: fixed;
      background: #000080;
      color: #ffffff;
      padding: 8px 16px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 10px 25px rgba(0, 0, 128, 0.4), 0 4px 10px rgba(0, 0, 0, 0.2);
      display: none;
      align-items: center;
      gap: 8px;
      z-index: 2147483647;
      transform: translate(-50%, -100%);
      transition: transform 0.15s ease, opacity 0.15s ease, background-color 0.2s;
      border: 1.5px solid rgba(255, 255, 255, 0.9);
      user-select: none;
      white-space: nowrap;
      pointer-events: auto;
    }

    .dibisa-selection-pill:hover {
      background: #013880;
      transform: translate(-50%, -108%) scale(1.04);
      box-shadow: 0 14px 30px rgba(0, 0, 128, 0.5);
    }

    .dibisa-selection-pill svg {
      width: 16px;
      height: 16px;
      stroke: #ffffff;
      flex-shrink: 0;
    }
  `;
  shadow.appendChild(style);

  // 4. Render DOM Elemen Widget ke dalam Shadow DOM
  // a. FAB Button
  const fab = document.createElement("button");
  fab.className = "dibisa-fab";
  fab.setAttribute("aria-label", "Buka Penerjemah Isyarat 3D Rian POLMAN");
  fab.innerHTML = `
    <div class="dibisa-pulse-ring"></div>
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0"></path>
      <path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2"></path>
      <path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8"></path>
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"></path>
    </svg>
  `;

  // b. Tooltip (Discreet Keyboard Hint with 5s Auto Fade-out)
  const tooltip = document.createElement("div");
  tooltip.className = "dibisa-tooltip";
  tooltip.innerHTML = `<span>Tekan <kbd>Alt+A</kbd> atau ketik huruf apa saja untuk mulai isyarat</span>`;

  // Otomatis memudar (fade out) setelah 5 detik agar rekaman video tetap bersih
  setTimeout(function () {
    tooltip.classList.add("fade-out");
  }, 5000);

  // c. Popover Box & Iframe
  const popover = document.createElement("div");
  popover.className = "dibisa-popover";

  const iframe = document.createElement("iframe");
  iframe.className = "dibisa-iframe";
  iframe.title = "diBISAlitas 3D Rian POLMAN";
  iframe.setAttribute("allow", "autoplay; microphone");
  iframe.src = `${CONFIG.server}/embed/rian?lang=${encodeURIComponent(CONFIG.signLang)}`;

  popover.appendChild(iframe);

  // d. Selection Pill Helper (Muncul saat user menyeleksi teks di host page)
  const selectionPill = document.createElement("div");
  selectionPill.className = "dibisa-selection-pill";
  selectionPill.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0"></path>
      <path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2"></path>
      <path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8"></path>
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"></path>
    </svg>
    <span>Terjemahkan dengan Rian (3D)</span>
  `;

  shadow.appendChild(fab);
  shadow.appendChild(tooltip);
  shadow.appendChild(popover);
  shadow.appendChild(selectionPill);

  // 5. Komunikasi PostMessage Antara Host dan Embed Iframe
  function postToIframe(payload) {
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage(payload, "*");
    }
  }

  window.addEventListener("message", function (event) {
    let data = event.data;
    if (typeof data === "string") {
      try {
        data = JSON.parse(data);
      } catch (e) {
        return;
      }
    }

    if (!data || data.source !== "DIBISA_WIDGET") return;

    switch (data.type) {
      case "DIBISA_READY":
        state.isIframeReady = true;
        emitEvent("ready");
        if (state.queuedText) {
          postToIframe({
            type: "DIBISA_TRANSLATE",
            action: "translate",
            text: state.queuedText,
          });
          state.queuedText = "";
        }
        break;

      case "DIBISA_PLAY_FINISHED":
        emitEvent("finished", { sentence: data.sentence });
        break;

      case "DIBISA_TOKEN_CHANGE":
        emitEvent("word", { word: data.word, index: data.index, total: data.total });
        break;

      case "DIBISA_CLOSE_REQUEST":
        closeWidget();
        break;
    }
  });

  function emitEvent(eventName, eventData) {
    if (state.listeners[eventName]) {
      state.listeners[eventName].forEach(function (callback) {
        try {
          callback(eventData);
        } catch (err) {
          console.error("[diBISAlitas Widget] Listener error:", err);
        }
      });
    }
  }

  // 6. Logika Kontrol Buka / Tutup Popover
  function openWidget() {
    state.isOpen = true;
    popover.classList.add("open");
    fab.style.transform = "rotate(90deg)";
    emitEvent("open");
  }

  function closeWidget() {
    state.isOpen = false;
    popover.classList.remove("open");
    fab.style.transform = "none";
    emitEvent("close");
  }

  function toggleWidget() {
    if (state.isOpen) {
      closeWidget();
    } else {
      openWidget();
    }
  }

  fab.addEventListener("click", toggleWidget);

  // 7. Terjemahkan Teks ke Isyarat Secara Programmatic
  function translateText(text, lang) {
    if (!text || !text.trim()) return;
    const cleanText = text.trim();
    openWidget();

    const payload = {
      type: "DIBISA_TRANSLATE",
      action: "translate",
      text: cleanText,
      lang: lang || undefined,
    };

    if (state.isIframeReady) {
      postToIframe(payload);
    } else {
      state.queuedText = cleanText;
    }
  }

  // 8. Seleksi Teks Otomatis di Host Website (Text Selection Helper)
  if (CONFIG.selectionHelper) {
    let currentSelectedText = "";

    function checkTextSelection() {
      setTimeout(function () {
        const selection = window.getSelection();
        const text = selection ? selection.toString().trim() : "";

        if (text && text.length > 0) {
          currentSelectedText = text;
          try {
            const range = selection.getRangeAt(0);
            const rect = range.getBoundingClientRect();

            if (rect && (rect.width > 0 || rect.height > 0)) {
              selectionPill.style.display = "inline-flex";

              // Posisi horizontal: tengah seleksi, dipastikan tidak keluar viewport
              const centerX = Math.max(120, Math.min(window.innerWidth - 120, rect.left + rect.width / 2));
              selectionPill.style.left = `${centerX}px`;

              // Posisi vertikal: jika cukup ruang di atas (tidak terhalang navbar), taruh di atas; jika tidak, taruh di bawah
              if (rect.top > 80) {
                selectionPill.style.top = `${rect.top - 10}px`;
                selectionPill.style.transform = "translate(-50%, -100%)";
              } else {
                selectionPill.style.top = `${rect.bottom + 10}px`;
                selectionPill.style.transform = "translate(-50%, 0)";
              }
              return;
            }
          } catch (err) {
            // Abaikan error range
          }
        }

        selectionPill.style.display = "none";
        currentSelectedText = "";
      }, 50);
    }

    document.addEventListener("mouseup", function (e) {
      if (hostElement.contains(e.target)) return;
      checkTextSelection();
    });

    document.addEventListener("touchend", function (e) {
      if (hostElement.contains(e.target)) return;
      checkTextSelection();
    });

    // Mencegah mousedown menghilangkan seleksi sebelum tombol diklik
    selectionPill.addEventListener("mousedown", function (e) {
      e.preventDefault();
      e.stopPropagation();
    });

    // Klik tombol popover seleksi teks
    selectionPill.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (currentSelectedText) {
        openWidget();
        translateText(currentSelectedText);
        selectionPill.style.display = "none";
      }
    });

    // Sembunyikan saat klik di luar area seleksi
    document.addEventListener("mousedown", function (e) {
      if (!hostElement.contains(e.target)) {
        setTimeout(function () {
          const selection = window.getSelection();
          if (!selection || !selection.toString().trim()) {
            selectionPill.style.display = "none";
            currentSelectedText = "";
          }
        }, 100);
      }
    });
  }

  // Auto Open jika dikonfigurasi
  if (CONFIG.autoOpen) {
    setTimeout(openWidget, 800);
  }

  // 9. Aksesibilitas Keyboard Global (Live Keypress & Shortcuts)
  document.addEventListener("keydown", function (e) {
    // Abaikan jika fokus sedang berada pada elemen form / input
    const target = e.target;
    if (target) {
      const tagName = target.tagName ? target.tagName.toLowerCase() : "";
      if (tagName === "input" || tagName === "textarea" || tagName === "select") return;
      if (target.isContentEditable) return;
    }

    // Alt + A: Toggle Buka / Tutup Widget
    if (e.altKey && (e.key === "a" || e.key === "A")) {
      e.preventDefault();
      toggleWidget();
      return;
    }

    // Escape: Tutup modal Rian jika sedang terbuka
    if (e.key === "Escape") {
      if (state.isOpen) {
        e.preventDefault();
        closeWidget();
      }
      return;
    }

    // Space: Pause / Resume peragaan jika widget sedang terbuka
    if (e.key === " " || e.code === "Space") {
      if (state.isOpen) {
        e.preventDefault();
        postToIframe({ type: "TOGGLE_PLAY" });
      }
      return;
    }

    // Jangan proses hotkey angka/huruf jika modifier lain aktif
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Quick Preset Hotkeys (Angka):
    // 1: "Pionir Pendidikan Politeknik di Indonesia"
    // 2: "Selamat datang di Politeknik Manufaktur Bandung"
    // 3: "Aksesibilitas cerdas kemandirian tanpa batas"
    if (e.key === "1") {
      e.preventDefault();
      translateText("Pionir Pendidikan Politeknik di Indonesia");
      return;
    }
    if (e.key === "2") {
      e.preventDefault();
      translateText("Selamat datang di Politeknik Manufaktur Bandung");
      return;
    }
    if (e.key === "3") {
      e.preventDefault();
      translateText("Aksesibilitas cerdas kemandirian tanpa batas");
      return;
    }

    // Mode Abjad Langsung (Live Fingerspelling A-Z):
    if (/^[a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      const letter = e.key.toUpperCase();
      translateText(letter);
      return;
    }
  });

  // 10. Ekspos Public JavaScript API ke window.DiBISAWidget
  window.DiBISAWidget = {
    version: "1.0.0",
    open: openWidget,
    close: closeWidget,
    toggle: toggleWidget,
    translate: translateText,
    togglePlay: function () {
      postToIframe({ type: "TOGGLE_PLAY" });
    },
    stop: function () {
      postToIframe({ type: "STOP_SIGN" });
    },
    setSpeed: function (spd) {
      postToIframe({ type: "SET_SPEED", speed: spd });
    },
    setSignLanguage: function (lang) {
      postToIframe({ type: "SET_SIGN_LANGUAGE", lang: lang });
    },
    on: function (eventName, callback) {
      if (!state.listeners[eventName]) {
        state.listeners[eventName] = [];
      }
      state.listeners[eventName].push(callback);
    },
  };

  console.log(
    "%c[diBISAlitas]%c 3D Rian POLMAN Widget siap digunakan. Panggil window.DiBISAWidget.translate('...')",
    "background: #1B9981; color: #fff; font-weight: bold; padding: 2px 6px; border-radius: 4px;",
    "color: #1B9981; font-weight: bold; margin-left: 6px;"
  );
})();

