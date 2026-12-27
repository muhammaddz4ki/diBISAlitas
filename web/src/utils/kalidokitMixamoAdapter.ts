/**
 * KALIDOKIT TO MIXAMO (RIAN POLMAN) KINEMATICS ADAPTER
 *
 * Mengonversi output Google MediaPipe Holistic (543 titik: Pose, Face, RightHand, LeftHand)
 * menggunakan solver Kalidokit (VRM Euler kinematics) menjadi sudut rotasi Character-Space
 * dan fleksi 30 ruas jari terkalibrasi untuk model 3D rian_rigged.glb (Tripo3D Mixamo).
 */

import { Pose, Hand, Face, type THand, type TPose, type TFace } from "kalidokit";
import type { MediaPipeHolisticResults } from "./mediaPipeHolisticService";

export interface CharacterFrameSolution {
  /** Character-space YXZ rotations [pitchX, yawY, rollZ] relative to resting A-pose compensation */
  charBones: Record<string, [number, number, number]>;
  /** Local Tripo3D finger rotations [curlX, yawY, spreadZ] for RightHand* & LeftHand* */
  fingerBones: Record<string, [number, number, number]>;
  /** Telemetry summary */
  trackedSubsystems: {
    pose: boolean;
    rightHand: boolean;
    leftHand: boolean;
    face: boolean;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : 0;
}

function mapKalidoHandFingers(
  handRig: THand<"Right" | "Left">,
  side: "Right" | "Left"
): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  const isRight = side === "Right";
  const sign = isRight ? 1 : -1;
  const pfx = isRight ? "RightHand" : "LeftHand";

  // Di Kalidokit HandSolver:
  // Right fingers curl negative around Z (-PI..0), Left fingers curl positive around Z (0..+PI).
  // Di Tripo3D rian_rigged.glb:
  // Right fingers menekuk saat ax negatif (engine membalik -ax => +X local), Left saat ax negatif (+ax => -X local).
  const convertCurl = (kalidoZ: number): number => {
    const mag = isRight ? Math.min(0, kalidoZ) : -Math.max(0, kalidoZ);
    return clamp(mag * 0.92, -1.72, 0.12);
  };

  const mapFingerChain = (
    kalidoName: "Index" | "Middle" | "Ring" | "Little",
    mixamoName: "Index" | "Middle" | "Ring" | "Pinky"
  ) => {
    const prox = (handRig as Record<string, { x: number; y: number; z: number }>)[`${side}${kalidoName}Proximal`];
    const inter = (handRig as Record<string, { x: number; y: number; z: number }>)[`${side}${kalidoName}Intermediate`];
    const dist = (handRig as Record<string, { x: number; y: number; z: number }>)[`${side}${kalidoName}Distal`];

    if (prox) out[`${pfx}${mixamoName}1`] = [convertCurl(prox.z), 0, clamp((prox.y || 0) * 0.25 * sign, -0.25, 0.25)];
    if (inter) out[`${pfx}${mixamoName}2`] = [convertCurl(inter.z) * 0.85, 0, 0];
    if (dist) out[`${pfx}${mixamoName}3`] = [convertCurl(dist.z) * 0.65, 0, 0];
  };

  mapFingerChain("Index", "Index");
  mapFingerChain("Middle", "Middle");
  mapFingerChain("Ring", "Ring");
  mapFingerChain("Little", "Pinky");

  // Ibu jari (Thumb) memiliki orientasi khusus di Mixamo vs VRM
  const t1 = (handRig as Record<string, { x: number; y: number; z: number }>)[`${side}ThumbProximal`];
  const t2 = (handRig as Record<string, { x: number; y: number; z: number }>)[`${side}ThumbIntermediate`];
  const t3 = (handRig as Record<string, { x: number; y: number; z: number }>)[`${side}ThumbDistal`];

  if (t1) {
    out[`${pfx}Thumb1`] = [
      clamp(t1.x * 0.45, -0.5, 0.75),
      clamp(t1.y * 0.45 * -sign, -0.9, 0.9),
      clamp(t1.z * 0.35 * sign, -0.6, 0.6),
    ];
  }
  if (t2) {
    out[`${pfx}Thumb2`] = [clamp((t2.z || 0) * -0.45 * sign, -0.8, 0.6), 0, 0];
  }
  if (t3) {
    out[`${pfx}Thumb3`] = [clamp((t3.z || 0) * -0.35 * sign, -0.7, 0.5), 0, 0];
  }

  return out;
}

/**
 * Mengonversi hasil deteksi MediaPipe Holistic menjadi sudut tulang Character-Space
 * dan jari Tripo3D yang siap dimainkan langsung atau direkam oleh RianSkeletalController.
 */
export function solveKalidokitToMixamo(
  results: MediaPipeHolisticResults & { ea?: Array<{ x: number; y: number; z: number; visibility?: number }> },
  options: {
    imageSize?: { width: number; height: number };
    isMirrored?: boolean;
  } = {}
): CharacterFrameSolution {
  const imageSize = options.imageSize || { width: 640, height: 480 };
  const mirrored = options.isMirrored ?? false;

  const charBones: Record<string, [number, number, number]> = {};
  const fingerBones: Record<string, [number, number, number]> = {};
  const trackedSubsystems = {
    pose: false,
    rightHand: false,
    leftHand: false,
    face: false,
  };

  // Jika kamera selfie di-mirror secara visual, tukar kiri-kanan agar cermin alami
  const rawPose2D = results.poseLandmarks;
  const rawPose3D = (results as any).poseWorldLandmarks || results.ea || rawPose2D;

  // 1. Solve Face / Head NMM
  if (results.faceLandmarks && results.faceLandmarks.length >= 468) {
    try {
      const faceRig: TFace | undefined = Face.solve(results.faceLandmarks as any, {
        runtime: "mediapipe",
        imageSize,
        smoothBlink: true,
      });
      if (faceRig?.head) {
        const yawSign = mirrored ? -1 : 1;
        const hp = clamp(-faceRig.head.x * 0.85, -0.45, 0.45);
        const hy = clamp(faceRig.head.y * 0.85 * yawSign, -0.55, 0.55);
        const hr = clamp(faceRig.head.z * 0.75 * yawSign, -0.35, 0.35);
        charBones["Head"] = [hp, hy, hr];
        charBones["Neck"] = [hp * 0.42, hy * 0.42, hr * 0.35];
        trackedSubsystems.face = true;
      }
    } catch {
      // Abaikan jika landmark wajah parsial
    }
  }

  // 2. Solve Upper-Body Pose (UpperArm, LowerArm, Spine)
  if (rawPose3D && rawPose2D && rawPose2D.length >= 25) {
    try {
      const poseRig: TPose | undefined = Pose.solve(rawPose3D as any, rawPose2D as any, {
        runtime: "mediapipe",
        imageSize,
        enableLegs: false,
      });

      if (poseRig) {
        trackedSubsystems.pose = true;

        // Spine ringan agar torso tetap responsif
        if (poseRig.Spine) {
          const sy = mirrored ? -1 : 1;
          charBones["Spine2"] = [
            clamp(poseRig.Spine.x * 0.45, -0.22, 0.25),
            clamp(poseRig.Spine.y * 0.45 * sy, -0.30, 0.30),
            clamp(poseRig.Spine.z * 0.35 * sy, -0.18, 0.18),
          ];
        }

        // Di Kalidokit VRM: Resting pose RightUpperArm.z = -1.25 (lengan turun).
        // Di Rian Character Space: RightArm netral z = +0.58, angkat depan x < 0, angkat samping z < 0.
        const rUpper = mirrored ? poseRig.LeftUpperArm : poseRig.RightUpperArm;
        const lUpper = mirrored ? poseRig.RightUpperArm : poseRig.LeftUpperArm;
        const rLower = mirrored ? poseRig.LeftLowerArm : poseRig.RightLowerArm;
        const lLower = mirrored ? poseRig.RightLowerArm : poseRig.LeftLowerArm;
        const rHandP = mirrored ? poseRig.LeftHand : poseRig.RightHand;
        const lHandP = mirrored ? poseRig.RightHand : poseRig.LeftHand;

        if (rUpper) {
          const rRaise = clamp(rUpper.z + 0.78, -1.5, 0.85);
          charBones["RightArm"] = [
            clamp(-Math.abs(rUpper.x) * 0.9 - 0.15, -1.55, 0.35),
            clamp(rUpper.y * 0.75, -0.85, 0.85),
            clamp(-rRaise * 0.65 + 0.32, -0.95, 0.75),
          ];
        }
        if (rLower) {
          const rBend = clamp(-Math.abs(rLower.z) - 0.25, -2.1, -0.15);
          charBones["RightForeArm"] = [
            rBend,
            clamp(rLower.y * 0.7, -0.8, 0.85),
            clamp(rLower.x * 0.4, -0.45, 0.45),
          ];
        }
        if (rHandP) {
          charBones["RightHand"] = [
            clamp(rHandP.x * 0.65, -0.75, 0.75),
            clamp(rHandP.y * 0.65, -0.85, 0.85),
            clamp(-rHandP.z * 0.55, -0.65, 0.65),
          ];
        }

        if (lUpper) {
          const lRaise = clamp(lUpper.z - 0.78, -0.85, 1.5);
          charBones["LeftArm"] = [
            clamp(-Math.abs(lUpper.x) * 0.9 - 0.15, -1.55, 0.35),
            clamp(lUpper.y * 0.75, -0.85, 0.85),
            clamp(-lRaise * 0.65 - 0.32, -0.75, 0.95),
          ];
        }
        if (lLower) {
          const lBend = clamp(-Math.abs(lLower.z) - 0.25, -2.1, -0.15);
          charBones["LeftForeArm"] = [
            lBend,
            clamp(lLower.y * 0.7, -0.85, 0.8),
            clamp(lLower.x * 0.4, -0.45, 0.45),
          ];
        }
        if (lHandP) {
          charBones["LeftHand"] = [
            clamp(lHandP.x * 0.65, -0.75, 0.75),
            clamp(lHandP.y * 0.65, -0.85, 0.85),
            clamp(-lHandP.z * 0.55, -0.65, 0.65),
          ];
        }
      }
    } catch {
      // Abaikan jika pose terpotong
    }
  }

  // 3. Solve Right & Left 21-Point Hand Landmarks via Kalidokit.Hand
  const rightHandLm = mirrored ? results.leftHandLandmarks : results.rightHandLandmarks;
  const leftHandLm = mirrored ? results.rightHandLandmarks : results.leftHandLandmarks;

  if (rightHandLm && rightHandLm.length >= 21) {
    try {
      const rRig = Hand.solve(rightHandLm as any, "Right");
      if (rRig) {
        trackedSubsystems.rightHand = true;
        Object.assign(fingerBones, mapKalidoHandFingers(rRig, "Right"));
        charBones["RightHand"] = [
          clamp((rRig.RightWrist?.x || 0) * 0.85, -0.75, 0.75),
          clamp((rRig.RightWrist?.y || 0) * 0.75, -0.85, 0.85),
          clamp((rRig.RightWrist?.z || 0) * 0.65, -0.65, 0.65),
        ];
      }
    } catch {
      // Skip partial hand
    }
  }

  if (leftHandLm && leftHandLm.length >= 21) {
    try {
      const lRig = Hand.solve(leftHandLm as any, "Left");
      if (lRig) {
        trackedSubsystems.leftHand = true;
        Object.assign(fingerBones, mapKalidoHandFingers(lRig, "Left"));
        charBones["LeftHand"] = [
          clamp((lRig.LeftWrist?.x || 0) * 0.85, -0.75, 0.75),
          clamp((lRig.LeftWrist?.y || 0) * 0.75, -0.85, 0.85),
          clamp((lRig.LeftWrist?.z || 0) * 0.65, -0.65, 0.65),
        ];
      }
    } catch {
      // Skip partial hand
    }
  }

  return {
    charBones,
    fingerBones,
    trackedSubsystems,
  };
}
