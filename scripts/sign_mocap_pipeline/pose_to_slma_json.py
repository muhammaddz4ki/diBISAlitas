"""
3D Landmark (.pose / Mendeley .npy / MediaPipe CSV & JSON) -> diBISAlitas SLMA JSON Converter
------------------------------------------------------------------------------------------
Converts 3D pose + bilateral 21-point hand landmarks directly onto Rian POLMAN's
Mixamo skeleton (`rian_rigged.glb`) using reflection-free orthonormal palm basis
reconstruction (`SO(3)`), anatomical flexion-plane finger solving, and 24 FPS SLERP.

Supported inputs:
  1. Binary `.pose` (`sign-language-processing/pose-format`, built-in v0.0/v0.1/v0.2 parser!)
  2. BINUS University Mendeley BISINDO `.npy` `(T, 447)` (33 pose + 74 face NMM + 21 LH + 21 RH)
  3. MediaPipe Holistic `.json` (`sign_mocap_extractor.py` or landmark sequence JSON)
  4. Hand CSV (`BISINDO-SLR/ML/train.csv` / `num.csv`) extracting clean per-label medoids

Examples:
  python pose_to_slma_json.py --input Halo_001.npy --sign halo --lang bisindo
  python pose_to_slma_json.py --input sample.pose --sign example --lang asl
  python pose_to_slma_json.py --input BISINDO-SLR/ML/train.csv --csv-class A --sign A --lang bisindo
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import struct
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from slma_rig_utils import (
    MOTIONS_ROOT_DEFAULT,
    RIAN_GLB_DEFAULT,
    bake_slma_clip_from_world_frames,
    load_rian_rig,
    q_conj,
    q_from_axis_angle,
    q_from_two_vectors,
    q_mul,
    q_norm,
    q_rot,
    q_slerp,
    rot_mat_to_quat,
    write_slma_clip_and_manifest,
)

# Standard MediaPipe 21-point hand landmark chain (for Index, Middle, Ring, Pinky, Thumb)
_FINGER_CHAINS = {
    "Thumb": (1, 2, 3, 4),
    "Index": (5, 6, 7, 8),
    "Middle": (9, 10, 11, 12),
    "Ring": (13, 14, 15, 16),
    "Pinky": (17, 18, 19, 20),
}


def _unpack_str(buf: bytes, off: int) -> Tuple[str, int]:
    (slen,) = struct.unpack_from("<H", buf, off)
    off += 2
    s = buf[off : off + slen].decode("utf-8", errors="replace")
    return s, off + slen


def read_pose_binary(path: Path) -> Tuple[float, Dict[str, List[str]], np.ndarray]:
    """
    Pure-Python reader for `sign-language-processing` `.pose` binary files (v0.0, v0.1, v0.2).
    Returns `(fps, components_map, coords[T, total_pts, 3])`.
    """
    buf = path.read_bytes()
    off = 0
    (version,) = struct.unpack_from("<f", buf, off)
    off += 4
    w, h, d, n_comp = struct.unpack_from("<HHHH", buf, off)
    off += 8

    components: Dict[str, List[str]] = {}
    comp_defs: List[Tuple[str, int, str]] = []
    pt_cursor = 0
    for _ in range(n_comp):
        cname, off = _unpack_str(buf, off)
        pfmt, off = _unpack_str(buf, off)
        n_pts, n_limbs, n_cols = struct.unpack_from("<HHH", buf, off)
        off += 6
        pts = []
        for _ in range(n_pts):
            pname, off = _unpack_str(buf, off)
            pts.append(pname)
        off += n_limbs * 4 + n_cols * 6  # skip limbs (2*H) & colors (3*H)
        components[cname] = (pts, pt_cursor)  # type: ignore[assignment]
        comp_defs.append((cname, n_pts, pfmt))
        pt_cursor += n_pts

    total_pts = pt_cursor
    max_dims = max(len(c[2]) for c in comp_defs) - 1 if comp_defs else 3

    if round(version, 2) == 0.0:
        fps, n_frames = struct.unpack_from("<HH", buf, off)
        off += 4
        coords = np.zeros((n_frames, total_pts, max(3, max_dims)), dtype=float)
        for fi in range(n_frames):
            (n_people,) = struct.unpack_from("<H", buf, off)
            off += 2
            for pi in range(n_people):
                off += 2  # person id short
                cur = 0
                for _, n_pts, pfmt in comp_defs:
                    nf = len(pfmt)
                    arr = np.frombuffer(buf, dtype="<f4", count=n_pts * nf, offset=off).reshape(n_pts, nf)
                    off += n_pts * nf * 4
                    if pi == 0:
                        conf = arr[:, -1]
                        valid = conf > 0
                        coords[fi, cur : cur + n_pts, : min(3, nf - 1)] = arr[:, : min(3, nf - 1)]
                        coords[fi, cur : cur + n_pts, :][~valid] = 0.0
                    cur += n_pts
        return float(fps or 24.0), components, coords

    # v0.1 / v0.2 layout
    if round(version, 3) >= 0.2:
        (fps,) = struct.unpack_from("<f", buf, off)
        off += 4
        (n_frames,) = struct.unpack_from("<I", buf, off)
        off += 4
    else:
        fps_u, n_frames = struct.unpack_from("<HH", buf, off)
        fps = float(fps_u)
        off += 4

    (n_people,) = struct.unpack_from("<H", buf, off)
    off += 2
    data_count = n_frames * n_people * total_pts * max_dims
    raw_coords = np.frombuffer(buf, dtype="<f4", count=data_count, offset=off).reshape(
        n_frames, n_people, total_pts, max_dims
    )
    off += data_count * 4
    raw_conf = np.frombuffer(buf, dtype="<f4", count=n_frames * n_people * total_pts, offset=off).reshape(
        n_frames, n_people, total_pts
    )
    out = np.zeros((n_frames, total_pts, 3), dtype=float)
    d_copy = min(3, max_dims)
    out[:, :, :d_copy] = raw_coords[:, 0, :, :d_copy]
    out[raw_conf[:, 0, :] <= 0] = 0.0
    return float(fps or 24.0), components, out


def _convert_mp_point_to_world(pt: np.ndarray, scale: float, center: np.ndarray, z_scale: Optional[float] = None) -> np.ndarray:
    """Maps MediaPipe normalized/pixel coords (+X viewer right, +Y down, -Z toward cam) -> Rian world (+Y up, +Z forward)."""
    zs = scale if z_scale is None else z_scale
    return np.array([(pt[0] - center[0]) / scale, -(pt[1] - center[1]) / scale, -(pt[2] - center[2]) / zs], dtype=float)


def _palm_basis_from_points(
    wrist: np.ndarray,
    index_mcp: np.ndarray,
    middle_mcp: np.ndarray,
    pinky_mcp: np.ndarray,
    side: str,
) -> Optional[np.ndarray]:
    """Builds right-handed SO(3) palm basis B = [u_distal, n_palm, w_lateral]."""
    u = middle_mcp - wrist
    nu = float(np.linalg.norm(u))
    if nu < 1e-6:
        return None
    u = u / nu
    lat = pinky_mcp - index_mcp
    nl = float(np.linalg.norm(lat))
    if nl < 1e-6:
        return None
    lat = lat / nl
    n_raw = np.cross(u, lat) if side == "Right" else np.cross(lat, u)
    nn = float(np.linalg.norm(n_raw))
    if nn < 1e-6:
        return None
    n = n_raw / nn
    w = np.cross(u, n)
    w /= max(1e-8, float(np.linalg.norm(w)))
    n = np.cross(w, u)
    return np.column_stack([u, n, w])


def _extract_rian_hand_bases(rian_rig: dict) -> Dict[str, dict]:
    """Precomputes Rian T-pose palm basis & finger flexion axes for Right and Left hands."""
    wp = rian_rig["t_wp"]
    bn = rian_rig["by_name"]
    t_wq = rian_rig["t_wq"]
    info: Dict[str, dict] = {}
    for side in ("Right", "Left"):
        B_T = _palm_basis_from_points(
            wp[bn[f"mixamorig:{side}Hand"]],
            wp[bn[f"mixamorig:{side}HandIndex1"]],
            wp[bn[f"mixamorig:{side}HandMiddle1"]],
            wp[bn[f"mixamorig:{side}HandPinky1"]],
            side,
        )
        u_T = B_T[:, 0]
        n_T = B_T[:, 1]
        # Positive curl rotation bends distal vector u_T inward toward palm normal n_T
        flex_axis_T = np.cross(u_T, n_T)
        flex_axis_T /= max(1e-8, float(np.linalg.norm(flex_axis_T)))
        info[side] = {
            "B_T": B_T,
            "u_T": u_T,
            "n_T": n_T,
            "flex_axis_T": flex_axis_T,
            "hand_wq_T": t_wq[bn[f"mixamorig:{side}Hand"]],
        }
    return info


def _solve_hand_world_quats(
    hand_pts_world: np.ndarray,
    side: str,
    rian_rig: dict,
    rian_hand_info: dict,
    shoulder_pos: Optional[np.ndarray],
    elbow_pos: Optional[np.ndarray],
    pose_wrist_pos: Optional[np.ndarray],
) -> Dict[str, np.ndarray]:
    """Solves UpperArm, ForeArm, Hand, and all 15 finger world quaternions in canonical Rian world space."""
    out: Dict[str, np.ndarray] = {}
    bn = rian_rig["by_name"]
    t_wq = rian_rig["t_wq"]
    t_wp = rian_rig["t_wp"]
    hinfo = rian_hand_info[side]

    def_dir = np.array([-1.0, 0.0, 0.0]) if side == "Right" else np.array([1.0, 0.0, 0.0])

    # 1. Solve Hand orientation first (available whenever 21 landmarks are tracked)
    has_hand = hand_pts_world is not None and np.count_nonzero(hand_pts_world) > 10
    B_t = None
    if has_hand:
        B_t = _palm_basis_from_points(
            hand_pts_world[0], hand_pts_world[5], hand_pts_world[9], hand_pts_world[17], side
        )

    # 2. Solve UpperArm & ForeArm
    arm_w_dir = shoulder_pos is not None and elbow_pos is not None
    w_pt = pose_wrist_pos if pose_wrist_pos is not None else (hand_pts_world[0] if has_hand else None)

    arm_wq = t_wq[bn[f"mixamorig:{side}Arm"]]
    fore_wq = t_wq[bn[f"mixamorig:{side}ForeArm"]]

    if arm_w_dir and np.linalg.norm(elbow_pos - shoulder_pos) > 1e-4:
        d_arm = elbow_pos - shoulder_pos
        d_arm = d_arm / np.linalg.norm(d_arm)
        q_delta_arm = q_from_two_vectors(def_dir, d_arm)

        # Constrain natural elbow hinge twist slightly if wrist available
        if w_pt is not None and np.linalg.norm(w_pt - elbow_pos) > 1e-4:
            d_fore = (w_pt - elbow_pos) / np.linalg.norm(w_pt - elbow_pos)
            arm_wq = q_norm(q_mul(q_delta_arm, t_wq[bn[f"mixamorig:{side}Arm"]]))
            # Orient ForeArm from upper arm vector to forearm vector
            d_fore_after_arm = q_rot(q_delta_arm, def_dir)
            q_fore_rel = q_from_two_vectors(d_fore_after_arm, d_fore)
            fore_wq = q_norm(q_mul(q_fore_rel, q_mul(q_delta_arm, t_wq[bn[f"mixamorig:{side}ForeArm"]])))
        else:
            arm_wq = q_norm(q_mul(q_delta_arm, t_wq[bn[f"mixamorig:{side}Arm"]]))
            fore_wq = q_norm(q_mul(q_delta_arm, t_wq[bn[f"mixamorig:{side}ForeArm"]]))
    elif has_hand:
        # Hand-only fallback (e.g. BISINDO-SLR CSV): ergonomic signing arm pose at chest level
        arm_wq = q_norm(
            q_mul(
                q_from_axis_angle([0.0, 0.0, 1.0], 1.15 if side == "Right" else -1.15),
                q_mul(
                    q_from_axis_angle([1.0, 0.0, 0.0], 0.35),
                    t_wq[bn[f"mixamorig:{side}Arm"]],
                ),
            )
        )
        fore_wq = q_norm(
            q_mul(
                q_from_two_vectors(def_dir, [0.15 if side == "Right" else -0.15, 0.65, 0.72]),
                t_wq[bn[f"mixamorig:{side}ForeArm"]],
            )
        )
    else:
        # Relaxed arms at side
        drop_axis = [0.0, 0.0, 1.0] if side == "Right" else [0.0, 0.0, -1.0]
        q_drop = q_from_axis_angle(drop_axis, 1.32)
        arm_wq = q_norm(q_mul(q_drop, t_wq[bn[f"mixamorig:{side}Arm"]]))
        fore_wq = q_norm(q_mul(q_drop, t_wq[bn[f"mixamorig:{side}ForeArm"]]))

    out[f"{side}Arm"] = arm_wq
    out[f"{side}ForeArm"] = fore_wq

    if B_t is not None:
        R_palm_delta = B_t @ hinfo["B_T"].T
        q_palm_delta = rot_mat_to_quat(R_palm_delta)
        hand_wq = q_norm(q_mul(q_palm_delta, hinfo["hand_wq_T"]))
        out[f"{side}Hand"] = hand_wq

        # Share partial forearm pronation/supination twist along forearm axis from wrist orientation
        # (smooths sudden wrist twists when palm rotates toward viewer/signer)
        u_t = B_t[:, 0]
        n_t = B_t[:, 1]
        w_t = B_t[:, 2]
        # Axis transforming Rian finger flexion vector u_T -> n_T inside current posed hand
        flex_axis_now = q_rot(q_palm_delta, hinfo["flex_axis_T"])
        splay_axis_now = n_t

        for fname, (i0, i1, i2, i3) in _FINGER_CHAINS.items():
            if fname == "Thumb":
                # Thumb: orient segments directly into target palm space using segment direction vectors
                parent_q_delta = q_palm_delta
                pts_idx = [(0, i0), (i0, i1), (i1, i2), (i2, i3)]
                t_bone_names = [f"{side}HandThumb1", f"{side}HandThumb2", f"{side}HandThumb3"]
                for s_k, t_name in enumerate(t_bone_names):
                    pa, pb = pts_idx[s_k + 1]
                    seg_vec = hand_pts_world[pb] - hand_pts_world[pa]
                    if np.linalg.norm(seg_vec) > 1e-6:
                        cur_dir = q_rot(parent_q_delta, (t_wp[bn[f"mixamorig:{side}HandThumb{min(3,s_k+2)}"]] - t_wp[bn[f"mixamorig:{t_name}"]]) if s_k < 2 else hinfo["u_T"])
                        q_step = q_from_two_vectors(cur_dir, seg_vec)
                        # Limit large extreme flips on noisy thumb landmarks
                        parent_q_delta = q_slerp(parent_q_delta, q_mul(q_step, parent_q_delta), 0.72)
                    out[t_name] = q_norm(q_mul(parent_q_delta, t_wq[bn[f"mixamorig:{t_name}"]]))
                continue

            # Planar anatomical curl + MCP splay for Index / Middle / Ring / Pinky
            prev_dir = u_t
            cum_q_delta = q_palm_delta
            segs = [(i0, i1, 1), (i1, i2, 2), (i2, i3, 3)]
            for idx_a, idx_b, seg_num in segs:
                t_name = f"{side}Hand{fname}{seg_num}"
                v_seg = hand_pts_world[idx_b] - hand_pts_world[idx_a]
                nv = float(np.linalg.norm(v_seg))
                if nv > 1e-6:
                    v_seg = v_seg / nv
                    cos_c = float(np.dot(v_seg, prev_dir))
                    sin_c = float(np.dot(v_seg, n_t))
                    curl = float(np.clip(math.atan2(sin_c, cos_c), -0.25 if seg_num == 1 else -0.1, 1.75))
                    splay = 0.0
                    if seg_num == 1:
                        splay = float(np.clip(math.atan2(float(np.dot(v_seg, w_t)), max(0.2, cos_c)), -0.35, 0.35))
                        cum_q_delta = q_mul(q_from_axis_angle(splay_axis_now, splay), cum_q_delta)
                    cum_q_delta = q_mul(q_from_axis_angle(flex_axis_now, curl), cum_q_delta)
                    prev_dir = v_seg
                out[t_name] = q_norm(q_mul(cum_q_delta, t_wq[bn[f"mixamorig:{t_name}"]]))
    else:
        # Relaxed hand inheriting forearm rotation
        q_hand_rel = q_mul(fore_wq, q_conj(t_wq[bn[f"mixamorig:{side}ForeArm"]]))
        out[f"{side}Hand"] = q_norm(q_mul(q_hand_rel, hinfo["hand_wq_T"]))

    return out


def _fill_short_hand_gaps(hand_pts: Optional[np.ndarray], max_gap: int = 4) -> Optional[np.ndarray]:
    if hand_pts is None or len(hand_pts) == 0:
        return hand_pts
    out = hand_pts.copy()
    valid = [i for i in range(len(out)) if np.count_nonzero(out[i]) > 10]
    if not valid:
        return out
    for idx_a, idx_b in zip(valid, valid[1:]):
        gap = idx_b - idx_a - 1
        if 1 <= gap <= max_gap:
            for g in range(1, gap + 1):
                t = g / (gap + 1)
                out[idx_a + g] = out[idx_a] * (1.0 - t) + out[idx_b] * t
    return out


def _landmark_sequence_to_slma(
    fps: float,
    pose_pts: Optional[np.ndarray],  # (T, >=33 or subset dict) handled below
    lh_pts: Optional[np.ndarray],    # (T, 21, 3) in Rian world units (shoulder-normalized)
    rh_pts: Optional[np.ndarray],    # (T, 21, 3) in Rian world units
    l_shoulder: Optional[np.ndarray],
    r_shoulder: Optional[np.ndarray],
    l_elbow: Optional[np.ndarray],
    r_elbow: Optional[np.ndarray],
    l_wrist_p: Optional[np.ndarray],
    r_wrist_p: Optional[np.ndarray],
    nose_p: Optional[np.ndarray],
    rian_rig: dict,
    sign_key: str,
    language: str,
    source_id: str,
    license_str: str,
    is_static_letter: bool,
    trim_active: bool,
) -> dict:
    lh_pts = _fill_short_hand_gaps(lh_pts)
    rh_pts = _fill_short_hand_gaps(rh_pts)
    n_src = len(rh_pts) if rh_pts is not None else len(lh_pts)  # type: ignore[arg-type]
    rian_hand_info = _extract_rian_hand_bases(rian_rig)
    bn = rian_rig["by_name"]
    t_wq = rian_rig["t_wq"]

    src_rest_wq = {
        short: t_wq[bn["mixamorig:" + short]]
        for short in (
            "Spine", "Spine1", "Spine2", "Neck", "Head",
            "LeftArm", "LeftForeArm", "LeftHand",
            "LeftHandThumb1", "LeftHandThumb2", "LeftHandThumb3",
            "LeftHandIndex1", "LeftHandIndex2", "LeftHandIndex3",
            "LeftHandMiddle1", "LeftHandMiddle2", "LeftHandMiddle3",
            "LeftHandRing1", "LeftHandRing2", "LeftHandRing3",
            "LeftHandPinky1", "LeftHandPinky2", "LeftHandPinky3",
            "RightArm", "RightForeArm", "RightHand",
            "RightHandThumb1", "RightHandThumb2", "RightHandThumb3",
            "RightHandIndex1", "RightHandIndex2", "RightHandIndex3",
            "RightHandMiddle1", "RightHandMiddle2", "RightHandMiddle3",
            "RightHandRing1", "RightHandRing2", "RightHandRing3",
            "RightHandPinky1", "RightHandPinky2", "RightHandPinky3",
        )
        if "mixamorig:" + short in bn
    }

    src_frames_wq: List[Dict[str, np.ndarray]] = []
    active_flags: List[bool] = []
    two_handed_frames = 0

    for f in range(n_src):
        frame_q: Dict[str, np.ndarray] = {}

        # Subtle natural torso & head orientation from shoulders/nose
        ls = l_shoulder[f] if l_shoulder is not None and np.any(l_shoulder[f] != 0) else None
        rs = r_shoulder[f] if r_shoulder is not None and np.any(r_shoulder[f] != 0) else None
        if ls is not None and rs is not None and np.linalg.norm(ls - rs) > 1e-4:
            sh_vec = (ls - rs) / np.linalg.norm(ls - rs)
            yaw = float(np.clip(-sh_vec[2] * 0.65, -0.35, 0.35))
            roll = float(np.clip(sh_vec[1] * 0.35, -0.18, 0.18))
            q_sp = q_from_axis_angle([0.0, 1.0, 0.0], yaw)
            q_sp = q_mul(q_from_axis_angle([0.0, 0.0, 1.0], roll), q_sp)
            frame_q["Spine2"] = q_norm(q_mul(q_sp, t_wq[bn["mixamorig:Spine2"]]))
            if nose_p is not None and np.any(nose_p[f] != 0):
                sh_mid = (ls + rs) * 0.5
                hd_vec = nose_p[f] - sh_mid
                hd_yaw = float(np.clip(math.atan2(hd_vec[0], max(0.15, abs(hd_vec[2]))) * 0.45, -0.4, 0.4))
                q_hd = q_mul(q_from_axis_angle([0.0, 1.0, 0.0], hd_yaw), q_sp)
                frame_q["Head"] = q_norm(q_mul(q_hd, t_wq[bn["mixamorig:Head"]]))

        r_hand_f = rh_pts[f] if rh_pts is not None else None
        l_hand_f = lh_pts[f] if lh_pts is not None else None

        frame_q.update(
            _solve_hand_world_quats(
                r_hand_f,
                "Right",
                rian_rig,
                rian_hand_info,
                rs,
                r_elbow[f] if r_elbow is not None and np.any(r_elbow[f] != 0) else None,
                r_wrist_p[f] if r_wrist_p is not None and np.any(r_wrist_p[f] != 0) else None,
            )
        )
        frame_q.update(
            _solve_hand_world_quats(
                l_hand_f,
                "Left",
                rian_rig,
                rian_hand_info,
                ls,
                l_elbow[f] if l_elbow is not None and np.any(l_elbow[f] != 0) else None,
                l_wrist_p[f] if l_wrist_p is not None and np.any(l_wrist_p[f] != 0) else None,
            )
        )
        src_frames_wq.append(frame_q)

        rh_on = r_hand_f is not None and np.count_nonzero(r_hand_f) > 12
        lh_on = l_hand_f is not None and np.count_nonzero(l_hand_f) > 12
        rw_up = (r_wrist_p is not None and rs is not None and (r_wrist_p[f][1] - rs[1]) > -0.95) or (
            rh_on and rs is not None and (r_hand_f[0][1] - rs[1]) > -0.95
        )
        lw_up = (l_wrist_p is not None and ls is not None and (l_wrist_p[f][1] - ls[1]) > -0.95) or (
            lh_on and ls is not None and (l_hand_f[0][1] - ls[1]) > -0.95
        )
        active_flags.append(bool((rh_on and rw_up) or (lh_on and lw_up) or (rs is None and (rh_on or lh_on))))
        if lh_on and lw_up:
            two_handed_frames += 1

    return bake_slma_clip_from_world_frames(
        rian_rig=rian_rig,
        src_frames_wq=src_frames_wq,
        src_rest_wq=src_rest_wq,
        src_fps=fps,
        sign_key=sign_key,
        language=language,
        source_id=source_id,
        license_str=license_str,
        is_static_letter=is_static_letter,
        trim_active=trim_active,
        active_flags=active_flags,
        two_handed=two_handed_frames >= max(2, int(0.15 * n_src)),
    )


def convert_pose_file(path: Path, rian_rig: dict, sign_key: str, language: str, license_str: str, is_static: bool, trim: bool) -> dict:
    fps, comps, coords = read_pose_binary(path)
    n_f = coords.shape[0]

    def _comp_slice(name: str) -> Optional[Tuple[List[str], int]]:
        if name in comps:
            return comps[name]  # type: ignore[return-value]
        for k, v in comps.items():
            if name.lower() in k.lower():
                return v  # type: ignore[return-value]
        return None

    p_info = _comp_slice("POSE_LANDMARKS") or _comp_slice("BODY")
    lh_info = _comp_slice("LEFT_HAND_LANDMARKS")
    rh_info = _comp_slice("RIGHT_HAND_LANDMARKS")

    # Compute stable shoulder midpoint and width for world normalization
    ls_arr = rs_arr = le_arr = re_arr = lw_arr = rw_arr = nose_arr = None
    center = np.zeros(3)
    scale = 1.0
    z_scale = 1.0
    if p_info:
        p_names, p_off = p_info
        raw_pose = coords[:, p_off : p_off + len(p_names), :]
        if "LEFT_SHOULDER" in p_names and "RIGHT_SHOULDER" in p_names:
            li, ri = p_names.index("LEFT_SHOULDER"), p_names.index("RIGHT_SHOULDER")
            ls_raw, rs_raw = raw_pose[:, li], raw_pose[:, ri]
            valid = (np.linalg.norm(ls_raw - rs_raw, axis=1) > 1e-4) & np.any(ls_raw != 0, axis=1)
            if np.any(valid):
                center = ((ls_raw[valid] + rs_raw[valid]) * 0.5).mean(axis=0)
                scale = max(1e-3, float(np.linalg.norm(ls_raw[valid] - rs_raw[valid], axis=1).mean()) * 0.5)
                pose_nz = raw_pose[np.any(raw_pose != 0, axis=2)]
                z_span = float(np.ptp(pose_nz[:, 2])) if len(pose_nz) > 0 else 0.0
                # Some `.pose` files store X,Y in pixels (0..1280) while Z stays in normalized body-width units
                z_scale = 1.0 if (scale > 10.0 and z_span < 0.1 * scale) else scale

        def _extract_pt(pname: str) -> Optional[np.ndarray]:
            if pname not in p_names:
                return None
            idx = p_names.index(pname)
            out = np.zeros((n_f, 3))
            for f in range(n_f):
                if np.any(raw_pose[f, idx] != 0):
                    out[f] = _convert_mp_point_to_world(raw_pose[f, idx], scale, center, z_scale)
            return out

        ls_arr = _extract_pt("LEFT_SHOULDER")
        rs_arr = _extract_pt("RIGHT_SHOULDER")
        le_arr = _extract_pt("LEFT_ELBOW")
        re_arr = _extract_pt("RIGHT_ELBOW")
        lw_arr = _extract_pt("LEFT_WRIST")
        rw_arr = _extract_pt("RIGHT_WRIST")
        nose_arr = _extract_pt("NOSE")

    def _extract_hand(h_info: Optional[Tuple[List[str], int]]) -> Optional[np.ndarray]:
        if not h_info:
            return None
        _, h_off = h_info
        raw_h = coords[:, h_off : h_off + 21, :]
        out = np.zeros_like(raw_h)
        h_nz = raw_h[np.any(raw_h != 0, axis=2)]
        h_zs = 1.0 if (scale > 10.0 and len(h_nz) > 0 and float(np.ptp(h_nz[:, 2])) < 0.1 * scale) else scale
        for f in range(n_f):
            if np.count_nonzero(raw_h[f]) > 10:
                for k in range(21):
                    out[f, k] = _convert_mp_point_to_world(raw_h[f, k], scale, center, h_zs)
        return out

    return _landmark_sequence_to_slma(
        fps=fps,
        pose_pts=None,
        lh_pts=_extract_hand(lh_info),
        rh_pts=_extract_hand(rh_info),
        l_shoulder=ls_arr,
        r_shoulder=rs_arr,
        l_elbow=le_arr,
        r_elbow=re_arr,
        l_wrist_p=lw_arr,
        r_wrist_p=rw_arr,
        nose_p=nose_arr,
        rian_rig=rian_rig,
        sign_key=sign_key,
        language=language,
        source_id=f"pose:{path.stem}",
        license_str=license_str,
        is_static_letter=is_static,
        trim_active=trim,
    )


def convert_mendeley_npy(path: Path, rian_rig: dict, sign_key: str, language: str, license_str: str, is_static: bool, trim: bool) -> dict:
    """Reads BINUS University Mendeley BISINDO `(T, 447)` .npy arrays (`33 pose + 74 face + 21 LH + 21 RH`)."""
    arr = np.load(path, allow_pickle=True)
    if arr.ndim == 2 and arr.shape[1] == 447:
        pts = arr.reshape(arr.shape[0], 149, 3).astype(float)
    elif arr.ndim == 3 and arr.shape[1:] == (149, 3):
        pts = arr.astype(float)
    else:
        raise ValueError(f"Unsupported .npy shape {arr.shape}; expected (T, 447) or (T, 149, 3)")

    # In Mendeley BISINDO normalized space: +X is Left, -Y is Up, -Z is Forward toward camera
    def _to_world_arr(sub: np.ndarray) -> np.ndarray:
        w = np.zeros_like(sub)
        w[..., 0] = sub[..., 0]
        w[..., 1] = -sub[..., 1]
        w[..., 2] = -sub[..., 2]
        return w

    pose_w = _to_world_arr(pts[:, 0:33, :])
    lh_raw = pts[:, 107:128, :]
    rh_raw = pts[:, 128:149, :]

    lh_w = _to_world_arr(lh_raw)
    rh_w = _to_world_arr(rh_raw)
    # Zero back missing hands cleanly
    for f in range(len(pts)):
        if np.count_nonzero(lh_raw[f]) < 12:
            lh_w[f] = 0.0
        if np.count_nonzero(rh_raw[f]) < 12:
            rh_w[f] = 0.0

    # Derive subtle mouth/head NMM metadata from pose/face slice (indices 33..106)
    return _landmark_sequence_to_slma(
        fps=30.0,
        pose_pts=None,
        lh_pts=lh_w,
        rh_pts=rh_w,
        l_shoulder=pose_w[:, 11],
        r_shoulder=pose_w[:, 12],
        l_elbow=pose_w[:, 13],
        r_elbow=pose_w[:, 14],
        l_wrist_p=pose_w[:, 15],
        r_wrist_p=pose_w[:, 16],
        nose_p=pose_w[:, 0],
        rian_rig=rian_rig,
        sign_key=sign_key,
        language=language,
        source_id=f"BINUS-Mendeley:{path.stem}",
        license_str=license_str,
        is_static_letter=is_static,
        trim_active=trim,
    )


def convert_bisindo_slr_csv(path: Path, rian_rig: dict, target_label: str, language: str, license_str: str) -> dict:
    """Computes highest-confidence medoid 21-point 3D pose for a class from BISINDO-SLR CSV."""
    rows = [r for r in csv.DictReader(open(path, encoding="utf-8")) if r.get("LABEL", "").strip().upper() == target_label.strip().upper()]
    if not rows:
        raise ValueError(f"Label '{target_label}' not found in {path}")

    # Prefer rows where both hands (if present in majority) have highest summed detection confidence
    rows.sort(key=lambda r: float(r.get("RIGHT_HAND_PROB", 0)) + float(r.get("LEFT_HAND_PROB", 0)), reverse=True)
    top_k = rows[: max(1, min(15, len(rows)))]

    mp_names = [
        "WRIST", "THUMB_CMC", "THUMB_MCP", "THUMB_IP", "THUMB_TIP",
        "INDEX_FINGER_MCP", "INDEX_FINGER_PIP", "INDEX_FINGER_DIP", "INDEX_FINGER_TIP",
        "MIDDLE_FINGER_MCP", "MIDDLE_FINGER_PIP", "MIDDLE_FINGER_DIP", "MIDDLE_FINGER_TIP",
        "RING_FINGER_MCP", "RING_FINGER_PIP", "RING_FINGER_DIP", "RING_FINGER_TIP",
        "PINKY_MCP", "PINKY_PIP", "PINKY_DIP", "PINKY_TIP",
    ]

    def _row_hand(r: dict, side_prefix: str) -> np.ndarray:
        prob = float(r.get(f"{side_prefix}_HAND_PROB", 0))
        if prob < 0.45:
            return np.zeros((21, 3))
        arr = np.array([[float(r[f"{side_prefix}_X_{p}"]), -float(r[f"{side_prefix}_Y_{p}"]), -float(r[f"{side_prefix}_Z_{p}"])] for p in mp_names], dtype=float)
        if np.count_nonzero(arr) < 10:
            return np.zeros((21, 3))
        arr -= arr[0:1]
        return arr

    rh_list = [_row_hand(r, "RIGHT") for r in top_k]
    lh_list = [_row_hand(r, "LEFT") for r in top_k]
    rh_valid = [a for a in rh_list if np.any(a != 0)]
    lh_valid = [a for a in lh_list if np.any(a != 0)]

    rh_med = np.median(np.stack(rh_valid), axis=0) if rh_valid else np.zeros((21, 3))
    lh_med = np.median(np.stack(lh_valid), axis=0) if lh_valid else np.zeros((21, 3))

    return _landmark_sequence_to_slma(
        fps=24.0,
        pose_pts=None,
        lh_pts=lh_med[None, :, :],
        rh_pts=rh_med[None, :, :],
        l_shoulder=None,
        r_shoulder=None,
        l_elbow=None,
        r_elbow=None,
        l_wrist_p=None,
        r_wrist_p=None,
        nose_p=None,
        rian_rig=rian_rig,
        sign_key=target_label,
        language=language,
        source_id=f"BISINDO-SLR:{target_label}",
        license_str=license_str,
        is_static_letter=True,
        trim_active=False,
    )


def convert_mediapipe_json(path: Path, rian_rig: dict, sign_key: str, language: str, license_str: str, is_static: bool, trim: bool) -> dict:
    """Reads JSON extracted by `sign_mocap_extractor.py` or a list of `{pose, leftHand, rightHand}` frames."""
    data = json.loads(path.read_text(encoding="utf-8"))
    fps = float(data.get("fps", 24.0)) if isinstance(data, dict) else 24.0
    frames = data.get("frames", data) if isinstance(data, dict) else data
    n_f = len(frames)

    lh_arr = np.zeros((n_f, 21, 3))
    rh_arr = np.zeros((n_f, 21, 3))
    ls_arr = np.zeros((n_f, 3))
    rs_arr = np.zeros((n_f, 3))
    le_arr = np.zeros((n_f, 3))
    re_arr = np.zeros((n_f, 3))
    lw_arr = np.zeros((n_f, 3))
    rw_arr = np.zeros((n_f, 3))

    def _pt3(p) -> np.ndarray:
        if isinstance(p, dict):
            return np.array([float(p.get("x", 0)), -float(p.get("y", 0)), -float(p.get("z", 0))], dtype=float)
        return np.array([float(p[0]), -float(p[1]), -float(p[2] if len(p) > 2 else 0.0)], dtype=float)

    for fi, fr in enumerate(frames):
        lm = fr.get("landmarks", fr) if isinstance(fr, dict) else {}
        pose = lm.get("pose", {})
        if isinstance(pose, dict):
            for key, target in [
                ("leftShoulder", ls_arr), ("rightShoulder", rs_arr),
                ("leftElbow", le_arr), ("rightElbow", re_arr),
                ("leftWrist", lw_arr), ("rightWrist", rw_arr),
            ]:
                if key in pose and pose[key] is not None:
                    target[fi] = _pt3(pose[key])
        for hk, htarget in [("leftHand", lh_arr), ("rightHand", rh_arr)]:
            hl = lm.get(hk)
            if isinstance(hl, list) and len(hl) >= 21:
                for k in range(21):
                    htarget[fi, k] = _pt3(hl[k])

    return _landmark_sequence_to_slma(
        fps=fps,
        pose_pts=None,
        lh_pts=lh_arr,
        rh_pts=rh_arr,
        l_shoulder=ls_arr,
        r_shoulder=rs_arr,
        l_elbow=le_arr,
        r_elbow=re_arr,
        l_wrist_p=lw_arr,
        r_wrist_p=rw_arr,
        nose_p=None,
        rian_rig=rian_rig,
        sign_key=sign_key,
        language=language,
        source_id=f"json:{path.stem}",
        license_str=license_str,
        is_static_letter=is_static,
        trim_active=trim,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert .pose / Mendeley .npy / MediaPipe JSON or CSV to SLMA JSON.")
    parser.add_argument("--input", "-i", required=True, help="Path to .pose, .npy, .json, or .csv file")
    parser.add_argument("--sign", "-s", help="Target sign key (default derived from filename or --csv-class)")
    parser.add_argument("--csv-class", help="Class label if reading BISINDO-SLR CSV")
    parser.add_argument("--lang", default="bisindo", choices=["bisindo", "asl"])
    parser.add_argument("--out-dir", help="Output folder (defaults to web/public/motions/<lang>)")
    parser.add_argument("--rian-glb", default=str(RIAN_GLB_DEFAULT))
    parser.add_argument("--license", default="CC BY 4.0 / Research Pose")
    parser.add_argument("--static", action="store_true")
    parser.add_argument("--no-trim", action="store_true")
    args = parser.parse_args()

    p = Path(args.input)
    out_dir = Path(args.out_dir) if args.out_dir else (MOTIONS_ROOT_DEFAULT / args.lang)
    rian = load_rian_rig(Path(args.rian_glb))

    ext = p.suffix.lower()
    skey = args.sign or args.csv_class or p.stem
    is_fs = args.static or (len(skey.strip()) <= 2 and skey.strip().isalnum())

    if ext == ".pose":
        clip = convert_pose_file(p, rian, skey, args.lang, args.license, is_fs, not args.no_trim)
    elif ext == ".npy":
        clip = convert_mendeley_npy(p, rian, skey, args.lang, args.license, is_fs, not args.no_trim)
    elif ext == ".csv":
        if not args.csv_class:
            parser.error("Provide --csv-class when reading a CSV dataset")
        clip = convert_bisindo_slr_csv(p, rian, args.csv_class, args.lang, args.license)
        is_fs = True
    elif ext == ".json":
        clip = convert_mediapipe_json(p, rian, skey, args.lang, args.license, is_fs, not args.no_trim)
    else:
        raise ValueError(f"Unsupported input extension: {ext}")

    cpath, mpath = write_slma_clip_and_manifest(
        out_dir, skey, clip, language=args.lang, is_fingerspelling=is_fs, default_license=args.license
    )
    print(f"[OK] {p.name} -> {cpath.name} ({clip['frameCount']} frames, {clip['duration']}s) | manifest: {mpath}")


if __name__ == "__main__":
    main()
