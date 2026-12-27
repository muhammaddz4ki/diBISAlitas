/// <reference lib="webworker" />
import { defaultCache } from "@serwist/next/worker";
import { CacheFirst, NetworkFirst, type PrecacheEntry, type RuntimeCaching, type SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const customRuntimeCaching: RuntimeCaching[] = [
  // Model 3D Avatar: NetworkFirst agar pembaruan morph/rig langsung aktif namun tetap siap offline
  {
    matcher: ({ url }) => url.pathname.startsWith("/avatars/"),
    handler: new NetworkFirst({
      cacheName: "dibisalitas-static-ai-3d-v7",
      networkTimeoutSeconds: 2,
    }),
  },
  // WebAssembly ONNX & model lokal besar: CacheFirst agar cepat & tidak 404 saat mode standalone
  {
    matcher: ({ url }) =>
      url.pathname.startsWith("/wasm/") ||
      url.pathname.startsWith("/models/"),
    handler: new CacheFirst({
      cacheName: "dibisalitas-static-ai-3d-v7",
    }),
  },
  // Rute navigasi & RSC payload Next.js (/app/*, /_rsc): NetworkFirst agar Back/re-enter lancar saat offline
  {
    matcher: ({ request, url }) =>
      request.mode === "navigate" ||
      url.searchParams.has("_rsc") ||
      url.pathname.startsWith("/app"),
    handler: new NetworkFirst({
      cacheName: "dibisalitas-pages",
      networkTimeoutSeconds: 3,
    }),
  },
  ...defaultCache,
];

const precacheList: (PrecacheEntry | string)[] = [
  ...(self.__SW_MANIFEST ?? []),
  { url: "/avatars/rian_rigged.glb", revision: "tripo3d-cute-v5" },
];

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches.delete("dibisalitas-static-ai-3d-v5"),
      caches.delete("dibisalitas-static-ai-3d-v6"),
    ]).catch(() => false)
  );
});

const serwist = new Serwist({
  precacheEntries: precacheList,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: customRuntimeCaching,
  fallbacks: {
    entries: [
      {
        url: "/",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();
