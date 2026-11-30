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
  // Aset 3D GLB & WebAssembly ONNX: CacheFirst agar cepat & tidak 404 saat mode standalone
  {
    matcher: ({ url }) =>
      url.pathname.startsWith("/avatars/") ||
      url.pathname.startsWith("/wasm/") ||
      url.pathname.startsWith("/models/"),
    handler: new CacheFirst({
      cacheName: "dibisalitas-static-ai-3d-v2",
    }),
  },
  // Rute navigasi utama & fitur standalone: NetworkFirst dengan fallback aman
  {
    matcher: ({ request }) => request.mode === "navigate",
    handler: new NetworkFirst({
      cacheName: "dibisalitas-pages",
      networkTimeoutSeconds: 4,
    }),
  },
  ...defaultCache,
];

const precacheList: (PrecacheEntry | string)[] = [
  ...(self.__SW_MANIFEST ?? []),
  { url: "/avatars/rian_rigged.glb", revision: "tripo3d-v2" },
];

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
