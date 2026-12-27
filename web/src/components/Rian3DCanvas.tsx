"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Loader2 } from "lucide-react";
import {
  RianSkeletalController,
  type SentenceTimelineItem,
  type SignLanguageMode,
} from "@/utils/rianSkeletalEngine";
import { registerAslClipsOnController } from "@/utils/aslDictionary";
import { registerDynamicClipsOnController } from "@/utils/mocapManifestRegistry";

export interface SentenceTokenInput {
  poseKey: string;
  durationMs: number;
  type?: string;
  displayWord?: string;
  rawText?: string;
}

export interface Rian3DCanvasProps {
  currentSign?: string;
  nextSign?: string | null;
  loop?: boolean;
  signLanguage?: SignLanguageMode;
  sentenceType?: "statement" | "question" | "urgent";
  sentenceTokens?: SentenceTokenInput[];
  sentenceSequenceId?: number;
  seekTrigger?: { index: number; nonce: number } | null;
  onSentenceTokenChange?: (index: number) => void;
  onSentenceComplete?: () => void;
  isAnimating?: boolean;
  speed?: number;
  jacketColor?: "blue" | "dark" | "mustard";
  enableParallax?: boolean;
  enableBreathing?: boolean;
  className?: string;
  onLoaded?: () => void;
  onError?: (error: Error) => void;
}

const BLAZER_COLORS: Record<"blue" | "dark" | "mustard", number[]> = {
  blue: [0.15, 0.20, 0.58, 1.0],     // Biru Almamater POLMAN Bandung
  dark: [0.12, 0.15, 0.22, 1.0],     // Charcoal Hitam Elegan
  mustard: [0.72, 0.45, 0.10, 1.0],  // Emas / Mustard Modern
};

export default function Rian3DCanvas({
  currentSign = "neutral",
  nextSign = null,
  loop,
  signLanguage = "bisindo",
  sentenceType = "statement",
  sentenceTokens,
  sentenceSequenceId = 0,
  seekTrigger = null,
  onSentenceTokenChange,
  onSentenceComplete,
  isAnimating = true,
  speed = 1.0,
  jacketColor = "blue",
  enableParallax = true,
  enableBreathing = true,
  className = "w-full h-full",
  onLoaded,
  onError,
}: Rian3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);

  // Reference instance Three.js
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controllerRef = useRef<RianSkeletalController | null>(null);
  const blazerMaterialRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const faceUniformsRef = useRef<{
    uEyeBlink: { value: number };
    uBrowFurrow: { value: number };
    uSmile: { value: number };
    uMouthOpen: { value: number };
    uMouthRound: { value: number };
  }>({
    uEyeBlink: { value: 0 },
    uBrowFurrow: { value: 0 },
    uSmile: { value: 0 },
    uMouthOpen: { value: 0 },
    uMouthRound: { value: 0 },
  });
  const skinnedMeshesRef = useRef<THREE.SkinnedMesh[]>([]);
  const modelRootRef = useRef<THREE.Object3D | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  // Refs untuk callback agar WebGL useEffect tidak pernah unmount saat parent re-render
  const onLoadedRef = useRef(onLoaded);
  const onErrorRef = useRef(onError);
  const onSentenceTokenChangeRef = useRef(onSentenceTokenChange);
  const onSentenceCompleteRef = useRef(onSentenceComplete);
  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);
  useEffect(() => {
    onSentenceTokenChangeRef.current = onSentenceTokenChange;
  }, [onSentenceTokenChange]);
  useEffect(() => {
    onSentenceCompleteRef.current = onSentenceComplete;
  }, [onSentenceComplete]);

  // Parallax koordinat mouse kursor
  const mousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  // Waktu render loop presisi tinggi (pengganti THREE.Clock yang deprecated)
  const lastTimeRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  // Refs reaktif untuk props agar tidak memicu unmount WebGL berulang
  const currentSignRef = useRef<string>(currentSign);
  const nextSignRef = useRef<string | null>(nextSign);
  const loopRef = useRef<boolean | undefined>(loop);
  const signLanguageRef = useRef<SignLanguageMode>(signLanguage);
  const sentenceTypeRef = useRef<"statement" | "question" | "urgent">(sentenceType);
  const sentenceTokensRef = useRef<SentenceTokenInput[] | undefined>(sentenceTokens);
  const sentenceSeqIdRef = useRef<number>(sentenceSequenceId);
  const timelineRunNonceRef = useRef<number>(0);
  const isAnimatingRef = useRef<boolean>(isAnimating);
  const speedRef = useRef<number>(speed);
  const enableParallaxRef = useRef<boolean>(enableParallax);
  const enableBreathingRef = useRef<boolean>(enableBreathing);
  const jacketColorRef = useRef<"blue" | "dark" | "mustard">(jacketColor);

  const launchSentenceTimeline = useCallback(
    async (
      controller: RianSkeletalController,
      tokens: SentenceTokenInput[],
      lang: SignLanguageMode,
      sType: "statement" | "question" | "urgent"
    ) => {
      const nonce = ++timelineRunNonceRef.current;
      const keys = tokens.filter((t) => t.type !== "pause").map((t) => t.poseKey);
      if (keys.length > 0) {
        if (lang === "asl") {
          await registerAslClipsOnController(controller, keys);
        } else {
          await registerDynamicClipsOnController(controller, lang, keys);
        }
      }
      if (timelineRunNonceRef.current !== nonce) return;

      const items: SentenceTimelineItem[] = tokens.map((t) => ({
        poseKey: t.poseKey || "neutral",
        durationSec: Math.max(0.28, (t.durationMs || 950) / 1000),
        isFingerspelling: t.type === "fingerspelling",
        displayWord: t.displayWord,
        rawText: t.rawText,
      }));

      controller.playSentenceTimeline(items, {
        language: lang,
        sentenceType: sType,
        onStepChange: (idx) => onSentenceTokenChangeRef.current?.(idx),
        onComplete: () => onSentenceCompleteRef.current?.(),
      });
    },
    []
  );

  useEffect(() => {
    currentSignRef.current = currentSign;
    nextSignRef.current = nextSign;
    loopRef.current = loop;
    signLanguageRef.current = signLanguage;
    sentenceTypeRef.current = sentenceType;
    sentenceTokensRef.current = sentenceTokens;
    sentenceSeqIdRef.current = sentenceSequenceId;

    // Jika sedang memutar timeline kalimat kontinu, jangan interupsi dengan pose tunggal
    if (sentenceSequenceId > 0 && sentenceTokens && sentenceTokens.length > 0) {
      return;
    }

    if (controllerRef.current) {
      const target = currentSign && currentSign.trim() ? currentSign : "neutral";
      controllerRef.current.setTargetSign(target, {
        nextSign: nextSign ?? null,
        loop,
        language: signLanguage,
      });
    }
  }, [currentSign, nextSign, loop, signLanguage, sentenceType, sentenceTokens, sentenceSequenceId]);

  useEffect(() => {
    if (!controllerRef.current) return;
    if (sentenceSequenceId > 0 && sentenceTokens && sentenceTokens.length > 0) {
      void launchSentenceTimeline(controllerRef.current, sentenceTokens, signLanguage, sentenceType);
    } else if (sentenceSequenceId === 0) {
      timelineRunNonceRef.current++;
      controllerRef.current.stopSentenceTimeline();
    }
  }, [sentenceSequenceId, sentenceTokens, signLanguage, sentenceType, launchSentenceTimeline]);

  useEffect(() => {
    if (seekTrigger && controllerRef.current) {
      controllerRef.current.seekSentenceTimeline(seekTrigger.index);
    }
  }, [seekTrigger]);

  useEffect(() => {
    if (controllerRef.current) {
      controllerRef.current.setSentenceType(sentenceType);
    }
  }, [sentenceType]);

  useEffect(() => {
    isAnimatingRef.current = isAnimating;
  }, [isAnimating]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    enableParallaxRef.current = enableParallax;
  }, [enableParallax]);

  useEffect(() => {
    enableBreathingRef.current = enableBreathing;
  }, [enableBreathing]);

  // Update warna jas almamater secara dinamis tanpa recreate context
  useEffect(() => {
    jacketColorRef.current = jacketColor;
    if (blazerMaterialRef.current) {
      const rgba = BLAZER_COLORS[jacketColor] || BLAZER_COLORS.blue;
      blazerMaterialRef.current.color.setRGB(rgba[0], rgba[1], rgba[2]);
      blazerMaterialRef.current.needsUpdate = true;
    }
  }, [jacketColor]);

  // Handler interaksi mouse untuk efek parallax leher & kepala
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!enableParallaxRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      mousePosRef.current = {
        x: Math.max(-1, Math.min(1, x)),
        y: Math.max(-1, Math.min(1, y)),
      };
    },
    []
  );

  const handlePointerLeave = useCallback(() => {
    mousePosRef.current = { x: 0, y: 0 };
  }, []);

  // Inisialisasi Siklus Hidup Three.js (Hanya Sekali saat Mount)
  useEffect(() => {
    const mountContainer = canvasMountRef.current;
    if (!mountContainer) return;

    let isDisposed = false;
    const width = mountContainer.clientWidth || 320;
    const height = mountContainer.clientHeight || 480;

    // 1. Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // 2. Camera: Komposisi Waist-Up Terfokus ke Dada-Leher & Tangan (20-25% lebih dekat untuk keterbacaan 5 jari)
    // Model Tripo3D memiliki tinggi 1.00m (0..1.00) menghadap +Z; pada skala 1.55 tinggi total 1.55m
    // Dengan z=1.90 dan lookAt(0, 1.03, 0), rentang Y terlihat [0.41m..1.65m]: kepala utuh & tangan di atas panel bawah
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);
    camera.position.set(0, 1.06, 1.90);
    camera.lookAt(0, 1.03, 0);
    cameraRef.current = camera;

    // 3. WebGLRenderer Fotorealistik (ACESFilmic + sRGB + Dynamic DevicePixelRatio)
    let renderer: THREE.WebGLRenderer;
    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envRenderTarget: THREE.WebGLRenderTarget | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.20;
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      // PMREM RoomEnvironment lembut untuk studio PBR Bright Matte Clay
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      pmremGenerator.compileEquirectangularShader();
      const roomEnv = new RoomEnvironment();
      envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
      scene.environment = envRenderTarget.texture;
      (scene as any).environmentIntensity = 0.65;

      // Injeksi canvas secara defensif ke isolated mount container
      if (renderer.domElement.parentNode !== mountContainer) {
        mountContainer.appendChild(renderer.domElement);
      }
      rendererRef.current = renderer;
    } catch (err) {
      console.error("[Rian3DCanvas] Gagal inisialisasi WebGLRenderer:", err);
      setHasError(true);
      onErrorRef.current?.(err instanceof Error ? err : new Error(String(err)));
      return;
    }

    // 4. Tata Cahaya "Bright Matte Clay Studio" (Mencerahkan wajah, bawah kacamata, dan leher merata)
    // A. Hemisphere Light utama untuk pantulan langit putih bersih & bounce lantai lembut
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.15);
    hemiLight.position.set(0, 2.5, 0);
    scene.add(hemiLight);

    // B. Ambient Light halus (0.35 intensitas) agar shadow tidak pernah menghitam kusam
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(ambientLight);

    // C. Directional Key Light hangat dari kanan depan-atas (1.25 intensitas)
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.25);
    keyLight.position.set(1.3, 2.3, 2.5);
    scene.add(keyLight);

    // D. Soft Fill Light dari kiri depan (0.75 intensitas, menerangi sisi bawah kacamata & pipi kiri)
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.75);
    fillLight.position.set(-1.6, 1.5, 2.1);
    scene.add(fillLight);

    // E. Subtle Rim / Hair Light dari belakang atas (0.95 intensitas, memisahkan bahu & rambut)
    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.95);
    rimLight.position.set(0, 2.2, -2.0);
    scene.add(rimLight);

    // F. Chin / Chest Bounce Light dari bawah-depan agar area bawah kacamata & dagu bebas bayangan gelap
    const chestFill = new THREE.DirectionalLight(0xfffaf0, 0.38);
    chestFill.position.set(0, 0.9, 1.9);
    scene.add(chestFill);

    // 5. Muat Model Rian Berkerangka (rian_rigged.glb dengan cache-bust versi ekspresi cute)
    const loader = new GLTFLoader();
    const modelUrl = "/avatars/rian_rigged.glb?v=20261227-cute5";

    loader.load(
      modelUrl,
      (gltf) => {
        if (isDisposed) return;
        const root = gltf.scene;

        // Skala 1.55 mengonversi model Tripo3D (tinggi 1.00m) ke proporsi waist-up ideal
        root.scale.set(1.55, 1.55, 1.55);
        root.position.set(0, 0, 0);
        scene.add(root);
        root.updateMatrixWorld(true);
        modelRootRef.current = root;

        // Kumpulkan semua tulang langsung dari skinnedMesh.skeleton.bones terlebih dahulu
        const bones: THREE.Bone[] = [];
        const seenBones = new Set<THREE.Bone>();
        const collectedSkinnedMeshes: THREE.SkinnedMesh[] = [];

        const ensureAncestorMatrixAutoUpdate = (node: THREE.Object3D | null) => {
          let cur: THREE.Object3D | null = node;
          while (cur) {
            cur.matrixAutoUpdate = true;
            if (cur === root) break;
            cur = cur.parent;
          }
        };

        root.traverse((child) => {
          if ((child as any).isMesh) {
            // Matikan frustum culling agar avatar tidak pernah hilang saat tulang/bounding sphere berputar
            child.frustumCulled = false;
          }

          if ((child as any).isSkinnedMesh && (child as any).skeleton) {
            const sm = child as THREE.SkinnedMesh;
            sm.frustumCulled = false;
            collectedSkinnedMeshes.push(sm);
            if (Array.isArray(sm.skeleton.bones)) {
              sm.skeleton.bones.forEach((b) => {
                if (b) {
                  ensureAncestorMatrixAutoUpdate(b);
                  if (!seenBones.has(b)) {
                    seenBones.add(b);
                    bones.push(b);
                  }
                }
              });
            }
          }
        });

        root.traverse((child) => {
          if ((child as any).isBone || child.type === "Bone") {
            const b = child as THREE.Bone;
            ensureAncestorMatrixAutoUpdate(b);
            if (!seenBones.has(b)) {
              seenBones.add(b);
              bones.push(b);
            }
          }

          // Deteksi material blazer untuk penggantian warna dinamis
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            const materials = Array.isArray(mesh.material)
              ? mesh.material
              : [mesh.material];

            materials.forEach((mat) => {
              if (!mat) return;
              if (mat.name === "Blazer") {
                blazerMaterialRef.current = mat as THREE.MeshStandardMaterial;
                const rgba =
                  BLAZER_COLORS[jacketColorRef.current] || BLAZER_COLORS.blue;
                (mat as THREE.MeshStandardMaterial).color.setRGB(
                  rgba[0],
                  rgba[1],
                  rgba[2]
                );
              } else if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                const stdMat = mat as THREE.MeshStandardMaterial;
                const faceU = faceUniformsRef.current;
                stdMat.customProgramCacheKey = () => "rian-face-nmm-v3-cute";
                stdMat.onBeforeCompile = (shader) => {
                  shader.uniforms.uEyeBlink = faceU.uEyeBlink;
                  shader.uniforms.uBrowFurrow = faceU.uBrowFurrow;
                  shader.uniforms.uSmile = faceU.uSmile;
                  shader.uniforms.uMouthOpen = faceU.uMouthOpen;
                  shader.uniforms.uMouthRound = faceU.uMouthRound;

                  shader.vertexShader =
                    "varying vec3 vRianRestPos;\n" +
                    shader.vertexShader.replace(
                      "#include <begin_vertex>",
                      "#include <begin_vertex>\nvRianRestPos = position;"
                    );

                  shader.fragmentShader =
                    `varying vec3 vRianRestPos;
uniform float uEyeBlink;
uniform float uBrowFurrow;
uniform float uSmile;
uniform float uMouthOpen;
uniform float uMouthRound;
` +
                    shader.fragmentShader.replace(
                      "#include <map_fragment>",
                      `#include <map_fragment>
if (vRianRestPos.x > 0.036 && vRianRestPos.z > 0.295 && vRianRestPos.z < 0.420 && abs(vRianRestPos.y) < 0.072) {
  // Mulut mungil Pixar lembut & ramah (tanpa celah merah besar atau gigi tajam)
  float openAmt = clamp(max(uMouthOpen * 0.85, uMouthRound * 0.72), 0.0, 0.85);
  if (openAmt > 0.08) {
    float smileBias = clamp(uSmile, 0.0, 1.0);
    float mW = mix(0.0068, 0.0098, smileBias) * (1.0 - 0.30 * uMouthRound);
    float mH = mix(0.0018, 0.0052, openAmt);
    float mCz = 0.3185 - 0.0018 * openAmt;
    float dxM = (vRianRestPos.y - (-0.0025)) / max(0.003, mW);
    float dzM = (vRianRestPos.z - mCz) / max(0.0018, mH);
    float ellip = dxM * dxM + dzM * dzM;
    float cavMask = (1.0 - smoothstep(0.32, 1.0, ellip)) * smoothstep(0.048, 0.056, vRianRestPos.x) * smoothstep(0.08, 0.38, openAmt);
    vec3 softMouthCol = vec3(0.42, 0.14, 0.13);
    diffuseColor.rgb = mix(diffuseColor.rgb, softMouthCol, cavMask * 0.62);
  }
  // Rona pipi hangat super halus saat tersenyum
  if (uSmile > 0.20) {
    vec2 cL = (vec2(vRianRestPos.y, vRianRestPos.z) - vec2(-0.029, 0.333)) / vec2(0.013, 0.009);
    vec2 cR = (vec2(vRianRestPos.y, vRianRestPos.z) - vec2(0.024, 0.333)) / vec2(0.013, 0.009);
    float cheekM = max(exp(-dot(cL, cL)), exp(-dot(cR, cR))) * smoothstep(0.044, 0.053, vRianRestPos.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.46, 0.38), cheekM * clamp(uSmile, 0.0, 1.0) * 0.10);
  }
  // Kelopak mata hangat alami saat berkedip
  if (uEyeBlink > 0.20 && vRianRestPos.x < 0.0522) {
    float pkt = smoothstep(0.0522, 0.0496, vRianRestPos.x) * smoothstep(0.011, 0.017, abs(vRianRestPos.y - (-0.0025)));
    vec2 eL = (vec2(vRianRestPos.y, vRianRestPos.z) - vec2(-0.030, 0.369)) / vec2(0.012, 0.010);
    vec2 eR = (vec2(vRianRestPos.y, vRianRestPos.z) - vec2(0.025, 0.369)) / vec2(0.012, 0.010);
    float eyeBallM = max(exp(-dot(eL, eL)), exp(-dot(eR, eR))) * pkt;
    float lidBlend = smoothstep(0.25, 0.85, uEyeBlink) * eyeBallM;
    float lashLine = exp(-pow((vRianRestPos.z - 0.367) / 0.0018, 2.0)) * eyeBallM * smoothstep(0.45, 0.90, uEyeBlink);
    vec3 skinCol = vec3(0.84, 0.48, 0.30);
    vec3 lidCol = mix(skinCol, vec3(0.18, 0.09, 0.06), lashLine * 0.82);
    diffuseColor.rgb = mix(diffuseColor.rgb, lidCol, clamp(lidBlend, 0.0, 1.0));
  }
}`
                    );
                };
                stdMat.needsUpdate = true;
              }
            });
          }
        });

        skinnedMeshesRef.current = collectedSkinnedMeshes;

        // Inisialisasi Skeletal Motion Controller dengan Fuzzy Bone Resolver + Ekspresi Wajah Morph Targets
        const controller = new RianSkeletalController(bones);
        controller.registerMorphMeshes(collectedSkinnedMeshes);
        controllerRef.current = controller;

        if (
          sentenceSeqIdRef.current > 0 &&
          sentenceTokensRef.current &&
          sentenceTokensRef.current.length > 0
        ) {
          void launchSentenceTimeline(
            controller,
            sentenceTokensRef.current,
            signLanguageRef.current,
            sentenceTypeRef.current
          );
        } else {
          const initialSign =
            currentSignRef.current && currentSignRef.current.trim()
              ? currentSignRef.current
              : "neutral";
          controller.setTargetSign(initialSign, {
            nextSign: nextSignRef.current ?? null,
            loop: loopRef.current,
            language: signLanguageRef.current,
          });
        }

        setIsLoading(false);
        onLoadedRef.current?.();
      },
      undefined,
      (err) => {
        if (isDisposed) return;
        console.error("[Rian3DCanvas] Gagal memuat model rian_rigged.glb:", err);
        setHasError(true);
        setIsLoading(false);
        onErrorRef.current?.(err instanceof Error ? err : new Error(String(err)));
      }
    );

    // 6. Loop Animasi Utama (Render Loop murni presisi tinggi performance.now())
    lastTimeRef.current = performance.now();
    startTimeRef.current = performance.now();
    const renderLoop = (timeNow?: number) => {
      animFrameIdRef.current = requestAnimationFrame(renderLoop);

      const currentTime = typeof timeNow === "number" && timeNow > 0 ? timeNow : performance.now();
      const delta = Math.min((currentTime - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = currentTime;
      const elapsed = (currentTime - startTimeRef.current) / 1000;

      // Controller selalu di-update setiap frame agar slerp pose dan fase BISINDO tereksekusi
      if (controllerRef.current) {
        controllerRef.current.update({
          deltaTime: delta,
          speed: speedRef.current,
          mouseParallax: enableParallaxRef.current
            ? mousePosRef.current
            : { x: 0, y: 0 },
          enableBreathing: enableBreathingRef.current,
          clockTime: elapsed,
          isAnimating: isAnimatingRef.current,
        });
        const mv = controllerRef.current.getMorphValues();
        const fu = faceUniformsRef.current;
        fu.uEyeBlink.value = mv.eyeBlink ?? 0;
        fu.uBrowFurrow.value = mv.browFurrow ?? 0;
        fu.uSmile.value = mv.smile ?? 0;
        fu.uMouthOpen.value = mv.mouthOpen ?? 0;
        fu.uMouthRound.value = mv.mouthRound ?? 0;
      }

      if (modelRootRef.current) {
        modelRootRef.current.updateMatrixWorld(true);
      }
      if (skinnedMeshesRef.current.length > 0) {
        for (let i = 0; i < skinnedMeshesRef.current.length; i++) {
          skinnedMeshesRef.current[i].skeleton?.update();
        }
      }

      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    };

    animFrameIdRef.current = requestAnimationFrame(renderLoop);

    // 7. Penanganan Ukuran Responsif (Resize Observer)
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: newW, height: newH } = entry.contentRect;
        if (newW > 0 && newH > 0 && cameraRef.current && rendererRef.current) {
          cameraRef.current.aspect = newW / newH;
          cameraRef.current.updateProjectionMatrix();
          rendererRef.current.setSize(newW, newH);
        }
      }
    });

    resizeObserver.observe(mountContainer);

    // 8. Pembersihan Defensif & Pencegahan Kebocoran Memori WebGL (Mencegah "Too many active WebGL contexts")
    return () => {
      isDisposed = true;

      // Hentikan render loop sesegera mungkin
      if (animFrameIdRef.current !== null) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
      resizeObserver.disconnect();

      // Bersihkan dan buang semua geometry, material, dan tekstur dari scene
      try {
        if (sceneRef.current) {
          sceneRef.current.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.geometry?.dispose();
              if (Array.isArray(mesh.material)) {
                mesh.material.forEach((m) => {
                  if (m) {
                    (m as any).map?.dispose();
                    (m as any).normalMap?.dispose();
                    (m as any).roughnessMap?.dispose();
                    m.dispose();
                  }
                });
              } else if (mesh.material) {
                (mesh.material as any).map?.dispose();
                (mesh.material as any).normalMap?.dispose();
                (mesh.material as any).roughnessMap?.dispose();
                mesh.material.dispose();
              }
            }
          });
          sceneRef.current.environment = null;
          sceneRef.current.clear();
        }
        envRenderTarget?.dispose();
        pmremGenerator?.dispose();
      } catch {
        // Abaikan error traversal pada scene saat unmount
      }

      // Pembuangan WebGLRenderer defensif & pelepasan konteks WebGL total
      try {
        const renderer = rendererRef.current;
        if (renderer) {
          // 1. Paksa pelepasan konteks WebGL Three.js
          renderer.forceContextLoss();

          // 2. Panggil ekstensi WEBGL_lose_context browser secara langsung
          const gl = renderer.getContext?.();
          if (gl) {
            const loseContextExt = gl.getExtension("WEBGL_lose_context");
            loseContextExt?.loseContext();
          }

          // 3. Lepaskan elemen canvas dari mount container
          const canvas = renderer.domElement;
          if (mountContainer && canvas && canvas.parentNode === mountContainer) {
            mountContainer.removeChild(canvas);
          }

          // 4. Hancurkan resource internal renderer Three.js
          renderer.dispose();
        }
      } catch {
        // Abaikan error pelepasan WebGL context
      }

      controllerRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      blazerMaterialRef.current = null;
      skinnedMeshesRef.current = [];
      modelRootRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative overflow-hidden select-none cursor-pointer ${className}`}
      style={{ touchAction: "none" }}
    >
      {/* Kontainer Khusus Terisolasi untuk Canvas WebGL Three.js (Bebas Anak React) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Loading Overlay Halus */}
      {isLoading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/40 backdrop-blur-sm z-30 transition-opacity duration-300 pointer-events-none">
          <Loader2 className="w-7 h-7 text-[#1B9981] animate-spin mb-2" />
          <span className="text-[11px] font-bold text-white/80 uppercase tracking-wider">
            Memuat 3D Rian POLMAN...
          </span>
        </div>
      )}

      {/* Fallback jika WebGL error */}
      {hasError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center z-30 bg-slate-900/60 pointer-events-none">
          <p className="text-xs font-semibold text-rose-300">
            Gagal memuat akselerasi 3D WebGL.
          </p>
        </div>
      )}
    </div>
  );
}
