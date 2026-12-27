"""
SMPL-X (SignAvatars / SMPLer-X / OSX / SGNify) -> diBISAlitas SLMA JSON Converter
---------------------------------------------------------------------------------
Pure-NumPy SMPL-X 55-joint forward kinematics & orientation retargeter onto
`rian_rigged.glb` Mixamo bones (no PyTorch or proprietary SMPL-X `.npz` weights required).

Supported inputs:
  - SignAvatars `.pkl` with `data['smplx']` `(N, 182)` (WLASL / How2Sign / HamNoSys)
  - SMPLer-X / OSX / SGNify `.npz`, `.pkl`, or `.json` dicts containing
    `global_orient`, `body_pose`, `left_hand_pose`, `right_hand_pose`, optional `jaw_pose` & `expression`.

Examples:
  python smplx_to_slma_json.py --input wlasl_social.pkl --sign social --lang asl
  python smplx_to_slma_json.py --input-dir ./smplerx_bisindo --lang bisindo --coord-system opencv
"""

from __future__ import annotations

import argparse
import json
import math
import pickle
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from slma_rig_utils import (
    MOTIONS_ROOT_DEFAULT,
    RIAN_GLB_DEFAULT,
    axis_angle_to_quat,
    bake_slma_clip_from_world_frames,
    load_rian_rig,
    q_conj,
    q_from_axis_angle,
    q_mul,
    q_norm,
    q_rot,
    write_slma_clip_and_manifest,
)

# Exact SMPL-X 55-joint kinematic hierarchy (from SignAvatars/smplx/joint_names.py)
SMPLX_PARENTS = [
    -1,  # 0 pelvis
    0, 0, 0,  # 1 left_hip, 2 right_hip, 3 spine1
    1, 2, 3,  # 4 left_knee, 5 right_knee, 6 spine2
    4, 5, 6,  # 7 left_ankle, 8 right_ankle, 9 spine3
    7, 8, 9,  # 10 left_foot, 11 right_foot, 12 neck
    9, 9, 12,  # 13 left_collar, 14 right_collar, 15 head
    13, 14, 16, 17, 18, 19,  # 16 l_sh, 17 r_sh, 18 l_el, 19 r_el, 20 l_wr, 21 r_wr
    15, 15, 15,  # 22 jaw, 23 left_eye, 24 right_eye
    # 25..39 Left Hand (Index, Middle, Pinky, Ring, Thumb)
    20, 25, 26,
    20, 28, 29,
    20, 31, 32,
    20, 34, 35,
    20, 37, 38,
    # 40..54 Right Hand (Index, Middle, Pinky, Ring, Thumb)
    21, 40, 41,
    21, 43, 44,
    21, 46, 47,
    21, 49, 50,
    21, 52, 53,
]

# SMPL-X joint index -> Rian short Mixamo bone name
SMPLX_TO_RIAN: Dict[int, str] = {
    3: "Spine",
    6: "Spine1",
    9: "Spine2",
    12: "Neck",
    15: "Head",
    13: "LeftShoulder",
    16: "LeftArm",
    18: "LeftForeArm",
    20: "LeftHand",
    14: "RightShoulder",
    17: "RightArm",
    19: "RightForeArm",
    21: "RightHand",
    # Left fingers (SMPL-X order: Index, Middle, Pinky, Ring, Thumb)
    25: "LeftHandIndex1", 26: "LeftHandIndex2", 27: "LeftHandIndex3",
    28: "LeftHandMiddle1", 29: "LeftHandMiddle2", 30: "LeftHandMiddle3",
    31: "LeftHandPinky1", 32: "LeftHandPinky2", 33: "LeftHandPinky3",
    34: "LeftHandRing1", 35: "LeftHandRing2", 36: "LeftHandRing3",
    37: "LeftHandThumb1", 38: "LeftHandThumb2", 39: "LeftHandThumb3",
    # Right fingers
    40: "RightHandIndex1", 41: "RightHandIndex2", 42: "RightHandIndex3",
    43: "RightHandMiddle1", 44: "RightHandMiddle2", 45: "RightHandMiddle3",
    46: "RightHandPinky1", 47: "RightHandPinky2", 48: "RightHandPinky3",
    49: "RightHandRing1", 50: "RightHandRing2", 51: "RightHandRing3",
    52: "RightHandThumb1", 53: "RightHandThumb2", 54: "RightHandThumb3",
}


def _load_smplx_sequence(path: Path) -> dict:
    ext = path.suffix.lower()
    if ext == ".npz":
        npz = np.load(path, allow_pickle=True)
        raw = {k: npz[k] for k in npz.files}
    elif ext == ".json":
        raw = json.loads(path.read_text(encoding="utf-8"))
    else:
        try:
            import joblib  # type: ignore

            raw = joblib.load(path)
        except Exception:
            with open(path, "rb") as f:
                raw = pickle.load(f, encoding="latin1")

    if isinstance(raw, dict) and "smplx" in raw:
        arr = np.asarray(raw["smplx"], dtype=float)
        if arr.ndim == 1:
            arr = arr[None, :]
        n = arr.shape[0]
        return {
            "global_orient": arr[:, 0:3],
            "body_pose": arr[:, 3:66],
            "left_hand_pose": arr[:, 66:111] if arr.shape[1] >= 111 else np.zeros((n, 45)),
            "right_hand_pose": arr[:, 111:156] if arr.shape[1] >= 156 else np.zeros((n, 45)),
            "jaw_pose": arr[:, 156:159] if arr.shape[1] >= 159 else np.zeros((n, 3)),
            "expression": arr[:, 169:179] if arr.shape[1] >= 179 else np.zeros((n, 10)),
        }

    # Support SMPLer-X / OSX / SGNify / nested `smplx_params` dictionaries
    if isinstance(raw, dict) and "smplx_params" in raw and isinstance(raw["smplx_params"], dict):
        raw = raw["smplx_params"]

    body = np.asarray(raw.get("body_pose", raw.get("poses")), dtype=float)
    if body.ndim == 1:
        body = body[None, :]
    n = body.shape[0]

    def _get(k: str, cols: int) -> np.ndarray:
        if k not in raw or raw[k] is None:
            return np.zeros((n, cols), dtype=float)
        a = np.asarray(raw[k], dtype=float)
        if a.ndim == 1:
            a = a[None, :] if a.size == cols else a.reshape(n, -1)
        elif a.ndim == 3:
            a = a.reshape(a.shape[0], -1)
        if a.shape[1] < cols:
            pad = np.zeros((a.shape[0], cols - a.shape[1]), dtype=float)
            a = np.concatenate([a, pad], axis=1)
        return a[:, :cols]

    return {
        "global_orient": _get("global_orient", 3) if "global_orient" in raw else _get("root_pose", 3),
        "body_pose": body[:, :63],
        "left_hand_pose": _get("left_hand_pose", 45) if "left_hand_pose" in raw else _get("lhand_pose", 45),
        "right_hand_pose": _get("right_hand_pose", 45) if "right_hand_pose" in raw else _get("rhand_pose", 45),
        "jaw_pose": _get("jaw_pose", 3),
        "expression": _get("expression", 10),
    }


def convert_smplx_to_slma(
    input_path: Path,
    rian_rig: dict,
    sign_key: str,
    language: str = "asl",
    src_fps: float = 25.0,
    coord_system: str = "auto",
    keep_pelvis_yaw: bool = False,
    license_str: str = "SignAvatars / SMPL-X Research",
    source_id: Optional[str] = None,
    is_static_letter: bool = False,
    trim_active: bool = True,
) -> dict:
    seq = _load_smplx_sequence(input_path)
    g_arr = seq["global_orient"]
    b_arr = seq["body_pose"]
    l_arr = seq["left_hand_pose"]
    r_arr = seq["right_hand_pose"]
    j_arr = seq["jaw_pose"]
    exp_arr = seq["expression"]
    n_src = g_arr.shape[0]
    if n_src == 0:
        raise ValueError(f"Empty SMPL-X sequence in {input_path}")

    # Detect OpenCV camera space (+Y down, +Z away -> rotate 180 deg around X)
    q0 = axis_angle_to_quat(g_arr[0])
    spine_up_0 = q_rot(q0, [0.0, 1.0, 0.0])
    use_opencv_flip = coord_system == "opencv" or (coord_system == "auto" and spine_up_0[1] < -0.35)
    q_cam_fix = q_from_axis_angle([1.0, 0.0, 0.0], math.pi) if use_opencv_flip else np.array([0.0, 0.0, 0.0, 1.0])

    # Remove initial pelvis yaw offset so avatar always signs facing +Z camera
    q0_fixed = q_mul(q_cam_fix, q0)
    fwd0 = q_rot(q0_fixed, [0.0, 0.0, 1.0])
    yaw0 = math.atan2(fwd0[0], fwd0[2])
    q_yaw_fix = np.array([0.0, 0.0, 0.0, 1.0]) if keep_pelvis_yaw else q_from_axis_angle([0.0, 1.0, 0.0], -yaw0)
    q_root_corr = q_norm(q_mul(q_yaw_fix, q_cam_fix))

    # In SMPL-X canonical T-pose, every joint local frame equals world SMPL-X (+X=Left, +Y=Up, +Z=Forward)
    src_rest_wq = {short: np.array([0.0, 0.0, 0.0, 1.0], dtype=float) for short in SMPLX_TO_RIAN.values()}

    src_frames_wq: List[Dict[str, np.ndarray]] = []
    two_handed = False
    mouth_open_track: List[float] = []

    for f in range(n_src):
        local_aa = np.zeros((55, 3), dtype=float)
        local_aa[0] = g_arr[f]
        local_aa[1:22] = b_arr[f].reshape(21, 3)
        local_aa[22] = j_arr[f]
        local_aa[25:40] = l_arr[f].reshape(15, 3)
        local_aa[40:55] = r_arr[f].reshape(15, 3)

        wq_frame: List[np.ndarray] = [np.array([0.0, 0.0, 0.0, 1.0])] * 55
        lq0 = axis_angle_to_quat(local_aa[0])
        wq_frame[0] = q_norm(q_mul(q_root_corr, lq0))
        for j in range(1, 55):
            lq = axis_angle_to_quat(local_aa[j])
            wq_frame[j] = q_norm(q_mul(wq_frame[SMPLX_PARENTS[j]], lq))

        src_frames_wq.append({short: wq_frame[jid] for jid, short in SMPLX_TO_RIAN.items()})

        # Estimate two-handedness: left upper arm lifted forward/inward vs hanging straight down
        l_arm_dir = q_rot(wq_frame[16], [1.0, 0.0, 0.0])
        l_fore_dir = q_rot(wq_frame[18], [1.0, 0.0, 0.0])
        if l_arm_dir[1] + l_fore_dir[1] > -0.6 or l_fore_dir[2] > 0.35:
            two_handed = True

        jaw_open = float(np.clip(abs(j_arr[f][0]) / 0.45, 0.0, 1.0))
        mouth_open_track.append(round(jaw_open, 3))

    extra = None
    if max(mouth_open_track or [0.0]) > 0.08 or np.abs(exp_arr).max() > 0.1:
        extra = {
            "faceSummary": {
                "peakJawOpen": round(float(max(mouth_open_track or [0.0])), 3),
                "meanExpressionSmile": round(float(np.clip(np.mean(exp_arr[:, 0]) * 0.25, 0.0, 1.0)), 3),
            }
        }

    return bake_slma_clip_from_world_frames(
        rian_rig=rian_rig,
        src_frames_wq=src_frames_wq,
        src_rest_wq=src_rest_wq,
        src_fps=src_fps,
        sign_key=sign_key,
        language=language,
        source_id=source_id or input_path.stem,
        license_str=license_str,
        is_static_letter=is_static_letter,
        trim_active=False if not trim_active else False,  # SignAvatars WLASL/How2Sign clips are pre-segmented
        two_handed=two_handed,
        extra_fields=extra,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert SignAvatars / SMPLer-X (.pkl/.npz/.json) to SLMA JSON.")
    parser.add_argument("--input", "-i", help="Single .pkl/.npz/.json SMPL-X file")
    parser.add_argument("--input-dir", help="Batch directory of SMPL-X .pkl/.npz files")
    parser.add_argument("--sign", "-s", help="Target sign key")
    parser.add_argument("--lang", default="asl", choices=["bisindo", "asl"])
    parser.add_argument("--out-dir", help="Output folder (defaults to web/public/motions/<lang>)")
    parser.add_argument("--rian-glb", default=str(RIAN_GLB_DEFAULT))
    parser.add_argument("--fps", type=float, default=25.0, help="Source FPS (SignAvatars How2Sign=25, WLASL=25/30)")
    parser.add_argument("--coord-system", default="auto", choices=["auto", "smplx", "opencv"])
    parser.add_argument("--keep-pelvis-yaw", action="store_true", help="Do not zero out initial facing yaw")
    parser.add_argument("--license", default="SignAvatars Non-Commercial Research")
    parser.add_argument("--static", action="store_true")
    args = parser.parse_args()

    out_dir = Path(args.out_dir) if args.out_dir else (MOTIONS_ROOT_DEFAULT / args.lang)
    rian = load_rian_rig(Path(args.rian_glb))

    files: List[Tuple[Path, str]] = []
    if args.input:
        p = Path(args.input)
        files.append((p, args.sign or p.stem))
    elif args.input_dir:
        d = Path(args.input_dir)
        for p in sorted(list(d.glob("*.pkl")) + list(d.glob("*.npz")) + list(d.glob("*.json"))):
            files.append((p, p.stem))
    else:
        parser.error("Provide --input or --input-dir")

    for path, skey in files:
        is_fs = args.static or (len(skey.strip()) == 1 and skey.strip().isalnum())
        clip = convert_smplx_to_slma(
            path,
            rian,
            sign_key=skey,
            language=args.lang,
            src_fps=args.fps,
            coord_system=args.coord_system,
            keep_pelvis_yaw=args.keep_pelvis_yaw,
            license_str=args.license,
            is_static_letter=is_fs,
        )
        cpath, mpath = write_slma_clip_and_manifest(
            out_dir,
            skey,
            clip,
            language=args.lang,
            is_fingerspelling=is_fs,
            default_license=args.license,
        )
        print(f"[OK] {path.name} -> {cpath.name} ({clip['frameCount']} frames, {clip['duration']}s) | manifest: {mpath}")


if __name__ == "__main__":
    main()
