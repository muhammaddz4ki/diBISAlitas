"""
Shared Mixamo / Rian POLMAN Skeletal Utilities & SLMA Compact JSON Helpers
-------------------------------------------------------------------------
Centralized quaternion math, forward kinematics, GLB skeleton extraction for
`rian_rigged.glb`, active signing window trimming, binomial SLERP smoothing,
compact SLMA JSON writer, and `manifest.json` updater shared across all converters.
"""

from __future__ import annotations

import json
import math
import re
import struct
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent.parent
RIAN_GLB_DEFAULT = REPO_ROOT / "web" / "public" / "avatars" / "rian_rigged.glb"
MOTIONS_ROOT_DEFAULT = REPO_ROOT / "web" / "public" / "motions"

UPPER_BODY_BONES: List[str] = [
    "Spine", "Spine1", "Spine2", "Neck", "Head",
    "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
    "LeftHandThumb1", "LeftHandThumb2", "LeftHandThumb3",
    "LeftHandIndex1", "LeftHandIndex2", "LeftHandIndex3",
    "LeftHandMiddle1", "LeftHandMiddle2", "LeftHandMiddle3",
    "LeftHandRing1", "LeftHandRing2", "LeftHandRing3",
    "LeftHandPinky1", "LeftHandPinky2", "LeftHandPinky3",
    "RightShoulder", "RightArm", "RightForeArm", "RightHand",
    "RightHandThumb1", "RightHandThumb2", "RightHandThumb3",
    "RightHandIndex1", "RightHandIndex2", "RightHandIndex3",
    "RightHandMiddle1", "RightHandMiddle2", "RightHandMiddle3",
    "RightHandRing1", "RightHandRing2", "RightHandRing3",
    "RightHandPinky1", "RightHandPinky2", "RightHandPinky3",
]


def q_mul(q1: np.ndarray, q2: np.ndarray) -> np.ndarray:
    x1, y1, z1, w1 = q1
    x2, y2, z2, w2 = q2
    return np.array(
        [
            w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
            w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
            w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
            w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
        ],
        dtype=float,
    )


def q_conj(q: np.ndarray) -> np.ndarray:
    return np.array([-q[0], -q[1], -q[2], q[3]], dtype=float)


def q_rot(q: np.ndarray, v: Iterable[float]) -> np.ndarray:
    vx, vy, vz = v
    qv = np.array([vx, vy, vz, 0.0], dtype=float)
    return q_mul(q_mul(q, qv), q_conj(q))[:3]


def q_norm(q: np.ndarray) -> np.ndarray:
    n = float(np.linalg.norm(q))
    return (q / n) if n > 1e-8 else np.array([0.0, 0.0, 0.0, 1.0], dtype=float)


def q_slerp(q0: np.ndarray, q1: np.ndarray, t: float) -> np.ndarray:
    q0 = q_norm(np.asarray(q0, dtype=float))
    q1 = q_norm(np.asarray(q1, dtype=float))
    dot = float(np.dot(q0, q1))
    if dot < 0.0:
        q1 = -q1
        dot = -dot
    if dot > 0.9995:
        return q_norm(q0 * (1.0 - t) + q1 * t)
    theta0 = math.acos(min(1.0, max(-1.0, dot)))
    sin0 = math.sin(theta0)
    theta = theta0 * t
    s0 = math.cos(theta) - dot * math.sin(theta) / sin0
    s1 = math.sin(theta) / sin0
    return q_norm(q0 * s0 + q1 * s1)


def q_from_axis_angle(axis: Iterable[float], angle: float) -> np.ndarray:
    ax = np.asarray(axis, dtype=float)
    n = float(np.linalg.norm(ax))
    if n < 1e-9 or abs(angle) < 1e-9:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=float)
    ax = ax / n
    s = math.sin(angle * 0.5)
    return np.array([ax[0] * s, ax[1] * s, ax[2] * s, math.cos(angle * 0.5)], dtype=float)


def axis_angle_to_quat(rot_vec: Iterable[float]) -> np.ndarray:
    rv = np.asarray(rot_vec, dtype=float)
    angle = float(np.linalg.norm(rv))
    if angle < 1e-8:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=float)
    return q_from_axis_angle(rv / angle, angle)


def q_from_two_vectors(v_from: Iterable[float], v_to: Iterable[float]) -> np.ndarray:
    a = np.asarray(v_from, dtype=float)
    b = np.asarray(v_to, dtype=float)
    na = float(np.linalg.norm(a))
    nb = float(np.linalg.norm(b))
    if na < 1e-8 or nb < 1e-8:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=float)
    a = a / na
    b = b / nb
    d = float(np.clip(np.dot(a, b), -1.0, 1.0))
    if d > 0.999999:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=float)
    if d < -0.999999:
        ortho = np.cross([1.0, 0.0, 0.0], a)
        if np.linalg.norm(ortho) < 1e-4:
            ortho = np.cross([0.0, 1.0, 0.0], a)
        return q_from_axis_angle(ortho, math.pi)
    c = np.cross(a, b)
    return q_norm(np.array([c[0], c[1], c[2], 1.0 + d], dtype=float))


def rot_mat_to_quat(R: np.ndarray) -> np.ndarray:
    """Convert 3x3 proper rotation matrix into unit quaternion [x, y, z, w]."""
    R = np.asarray(R, dtype=float)
    tr = R[0, 0] + R[1, 1] + R[2, 2]
    if tr > 0.0:
        s = math.sqrt(tr + 1.0) * 2.0
        q = np.array(
            [
                (R[2, 1] - R[1, 2]) / s,
                (R[0, 2] - R[2, 0]) / s,
                (R[1, 0] - R[0, 1]) / s,
                0.25 * s,
            ],
            dtype=float,
        )
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]:
        s = math.sqrt(max(1e-12, 1.0 + R[0, 0] - R[1, 1] - R[2, 2])) * 2.0
        q = np.array(
            [
                0.25 * s,
                (R[0, 1] + R[1, 0]) / s,
                (R[0, 2] + R[2, 0]) / s,
                (R[2, 1] - R[1, 2]) / s,
            ],
            dtype=float,
        )
    elif R[1, 1] > R[2, 2]:
        s = math.sqrt(max(1e-12, 1.0 + R[1, 1] - R[0, 0] - R[2, 2])) * 2.0
        q = np.array(
            [
                (R[0, 1] + R[1, 0]) / s,
                0.25 * s,
                (R[1, 2] + R[2, 1]) / s,
                (R[0, 2] - R[2, 0]) / s,
            ],
            dtype=float,
        )
    else:
        s = math.sqrt(max(1e-12, 1.0 + R[2, 2] - R[0, 0] - R[1, 1])) * 2.0
        q = np.array(
            [
                (R[0, 2] + R[2, 0]) / s,
                (R[1, 2] + R[2, 1]) / s,
                0.25 * s,
                (R[1, 0] - R[0, 1]) / s,
            ],
            dtype=float,
        )
    return q_norm(q)


def quat_to_rot_mat(q: np.ndarray) -> np.ndarray:
    x, y, z, w = q_norm(np.asarray(q, dtype=float))
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    return np.array(
        [
            [1.0 - 2.0 * (yy + zz), 2.0 * (xy - wz), 2.0 * (xz + wy)],
            [2.0 * (xy + wz), 1.0 - 2.0 * (xx + zz), 2.0 * (yz - wx)],
            [2.0 * (xz - wy), 2.0 * (yz + wx), 1.0 - 2.0 * (xx + yy)],
        ],
        dtype=float,
    )


def mat4_to_trs(m: Iterable[float]) -> Tuple[np.ndarray, np.ndarray]:
    """Convert column-major glTF 4x4 matrix array into (translation, unit quat)."""
    M = np.array(list(m), dtype=float).reshape(4, 4).T
    t = M[:3, 3]
    sx = np.linalg.norm(M[:3, 0]) or 1.0
    sy = np.linalg.norm(M[:3, 1]) or 1.0
    sz = np.linalg.norm(M[:3, 2]) or 1.0
    R = np.column_stack([M[:3, 0] / sx, M[:3, 1] / sy, M[:3, 2] / sz])
    return t, rot_mat_to_quat(R)


def compute_fk(
    node_ids: List[int],
    parents_map: Dict[int, int],
    local_t_map: Dict[int, np.ndarray],
    local_q_map: Dict[int, np.ndarray],
) -> Tuple[Dict[int, np.ndarray], Dict[int, np.ndarray]]:
    wp: Dict[int, np.ndarray] = {}
    wq: Dict[int, np.ndarray] = {}

    def get_w(i: int) -> Tuple[np.ndarray, np.ndarray]:
        if i in wq:
            return wp[i], wq[i]
        t = local_t_map.get(i, np.zeros(3, dtype=float))
        q = local_q_map.get(i, np.array([0.0, 0.0, 0.0, 1.0], dtype=float))
        if i in parents_map and parents_map[i] in local_q_map:
            pp, pq = get_w(parents_map[i])
            pos = pp + q_rot(pq, t)
            quat = q_mul(pq, q)
        else:
            pos, quat = t.copy(), q.copy()
        wp[i] = pos
        wq[i] = q_norm(quat)
        return wp[i], wq[i]

    for nid in node_ids:
        get_w(nid)
    return wp, wq


def read_glb_chunks(glb_path: Path) -> Tuple[dict, bytes]:
    raw = glb_path.read_bytes()
    if raw[:4] != b"glTF":
        raise ValueError(f"{glb_path} is not a binary .glb container")
    offset = 12
    gltf_json = None
    bin_chunk = b""
    while offset + 8 <= len(raw):
        clen, ctype = struct.unpack_from("<I4s", raw, offset)
        cdata = raw[offset + 8 : offset + 8 + clen]
        offset += 8 + clen
        if ctype == b"JSON" and gltf_json is None:
            gltf_json = json.loads(cdata.decode("utf-8"))
        elif ctype == b"BIN\x00" and not bin_chunk:
            bin_chunk = cdata
    if gltf_json is None:
        raise ValueError(f"Missing JSON chunk in {glb_path}")
    return gltf_json, bin_chunk


def load_rian_rig(glb_path: Path = RIAN_GLB_DEFAULT) -> dict:
    """
    Loads `rian_rigged.glb`, builds its Mixamo hierarchy, and solves its exact
    world-space T-pose reference quaternions (`RightArm -> [-1,0,0]`, `LeftArm -> [+1,0,0]`).
    """
    gltf, _ = read_glb_chunks(Path(glb_path))
    nodes = gltf["nodes"]
    parents: Dict[int, int] = {}
    for pi, n in enumerate(nodes):
        for ci in n.get("children", []):
            parents[ci] = pi
    by_name: Dict[str, int] = {n.get("name", ""): i for i, n in enumerate(nodes) if n.get("name")}
    rest_t: Dict[int, np.ndarray] = {}
    rest_q: Dict[int, np.ndarray] = {}
    for i, n in enumerate(nodes):
        if "matrix" in n:
            t, q = mat4_to_trs(n["matrix"])
        else:
            t = np.array(n.get("translation", [0.0, 0.0, 0.0]), dtype=float)
            q = np.array(n.get("rotation", [0.0, 0.0, 0.0, 1.0]), dtype=float)
        rest_t[i] = t
        rest_q[i] = q_norm(q)

    tpose_q = {i: q.copy() for i, q in rest_q.items()}
    ids = list(range(len(nodes)))

    def set_aim(bname: str, cname: str, target_dir: List[float]) -> None:
        if bname not in by_name or cname not in by_name:
            return
        bi, ci = by_name[bname], by_name[cname]
        wp, wq = compute_fk(ids, parents, rest_t, tpose_q)
        rot_w = q_from_two_vectors(wp[ci] - wp[bi], target_dir)
        new_wq = q_mul(rot_w, wq[bi])
        pq = wq[parents[bi]] if bi in parents else np.array([0.0, 0.0, 0.0, 1.0])
        tpose_q[bi] = q_norm(q_mul(q_conj(pq), new_wq))

    set_aim("mixamorig:RightArm", "mixamorig:RightForeArm", [-1.0, 0.0, 0.0])
    set_aim("mixamorig:RightForeArm", "mixamorig:RightHand", [-1.0, 0.0, 0.0])
    set_aim("mixamorig:RightHand", "mixamorig:RightHandMiddle1", [-1.0, 0.0, 0.0])
    set_aim("mixamorig:LeftArm", "mixamorig:LeftForeArm", [1.0, 0.0, 0.0])
    set_aim("mixamorig:LeftForeArm", "mixamorig:LeftHand", [1.0, 0.0, 0.0])
    set_aim("mixamorig:LeftHand", "mixamorig:LeftHandMiddle1", [1.0, 0.0, 0.0])

    t_wp, t_wq = compute_fk(ids, parents, rest_t, tpose_q)
    return {
        "ids": ids,
        "nodes": nodes,
        "parents": parents,
        "by_name": by_name,
        "rest_t": rest_t,
        "rest_q": rest_q,
        "tpose_q": tpose_q,
        "t_wp": t_wp,
        "t_wq": t_wq,
    }


def smooth_quat_track_binomial(flat_quats: List[float], passes: int = 1) -> List[float]:
    nf = len(flat_quats) // 4
    if nf < 4:
        return [round(float(v), 4) for v in flat_quats]
    qs = [np.array(flat_quats[i * 4 : i * 4 + 4], dtype=float) for i in range(nf)]
    for _ in range(max(1, passes)):
        smoothed = [qs[0]]
        for i in range(1, nf - 1):
            q_mid = q_slerp(qs[i - 1], qs[i + 1], 0.5)
            q_f = q_slerp(qs[i], q_mid, 0.35)
            if float(np.dot(smoothed[-1], q_f)) < 0.0:
                q_f = -q_f
            smoothed.append(q_f)
        smoothed.append(qs[-1])
        qs = smoothed
    return [round(float(v), 4) for q in qs for v in q]


def _trim_active_window(
    active_flags: List[bool],
    n_src: int,
    src_fps: float,
    is_static_letter: bool,
    max_sec: Optional[float] = None,
) -> Tuple[int, int]:
    if n_src <= 1:
        return 0, 0
    if any(active_flags):
        first_idx = active_flags.index(True)
        last_idx = len(active_flags) - 1 - active_flags[::-1].index(True)
        if is_static_letter:
            mid = (first_idx + last_idx) // 2
            half_win = max(4, int(round(src_fps * 0.26)))
            first_idx = max(first_idx, mid - half_win)
            last_idx = min(last_idx, mid + half_win)
        else:
            first_idx = max(0, first_idx)
            last_idx = min(n_src - 1, last_idx)
    else:
        first_idx = 0
        last_idx = n_src - 1

    eff_max = max_sec if max_sec is not None else (0.70 if is_static_letter else 2.2)
    max_frames_src = max(6, int(round(src_fps * eff_max)))
    if (last_idx - first_idx) > max_frames_src:
        mid = (first_idx + last_idx) // 2
        first_idx = max(0, mid - max_frames_src // 2)
        last_idx = min(n_src - 1, first_idx + max_frames_src)
    return first_idx, last_idx


def bake_slma_clip_from_world_frames(
    rian_rig: dict,
    src_frames_wq: List[Dict[str, np.ndarray]],
    src_rest_wq: Dict[str, np.ndarray],
    src_fps: float,
    sign_key: str,
    language: str = "bisindo",
    source_id: str = "",
    license_str: str = "Custom",
    is_static_letter: bool = False,
    trim_active: bool = True,
    active_flags: Optional[List[bool]] = None,
    two_handed: bool = False,
    target_fps: int = 24,
    max_sec: Optional[float] = None,
    min_sec: Optional[float] = None,
    smooth_passes: int = 1,
    extra_fields: Optional[dict] = None,
) -> dict:
    """
    Core orientation retargeting engine shared across StudioGalt JSON, GLB, SMPL-X, and `.pose`.

    Given per-frame world quaternions keyed directly by Rian short bone name
    (`src_frames_wq[f][short_bone] = q_world_src`) plus source canonical T-pose
    world quaternions (`src_rest_wq[short_bone]`), computes:
      M[b] = conj(W_src_T[b]) * W_rian_T[b]
      W'_tgt(b, t) = W_src(b, t) * M[b]
      L_tgt(b, t)  = conj(W'_tgt(parent(b), t)) * W'_tgt(b, t)
    resamples to 24 fps, smooths with binomial SLERP, and packs compact SLMA JSON.
    """
    n_src = len(src_frames_wq)
    if n_src == 0:
        raise ValueError(f"No frames provided for sign '{sign_key}'")

    by_name = rian_rig["by_name"]
    t_wq = rian_rig["t_wq"]
    rest_q = rian_rig["rest_q"]
    parents = rian_rig["parents"]
    hips_ri = by_name["mixamorig:Hips"]
    hips_rest_wq = t_wq[hips_ri]

    M: Dict[str, np.ndarray] = {}
    for short in UPPER_BODY_BONES:
        full = "mixamorig:" + short
        if short in src_rest_wq and full in by_name:
            ri = by_name[full]
            M[short] = q_norm(q_mul(q_conj(src_rest_wq[short]), t_wq[ri]))

    if trim_active and active_flags and len(active_flags) == n_src:
        first_idx, last_idx = _trim_active_window(
            active_flags, n_src, src_fps, is_static_letter, max_sec=max_sec
        )
    else:
        first_idx = 0
        last_idx = n_src - 1
        eff_max = max_sec if max_sec is not None else (0.75 if is_static_letter else 2.8)
        max_frames_src = max(6, int(round(src_fps * eff_max)))
        if (last_idx - first_idx) > max_frames_src:
            mid = (first_idx + last_idx) // 2
            first_idx = max(0, mid - max_frames_src // 2)
            last_idx = min(n_src - 1, first_idx + max_frames_src)

    raw_dur = (last_idx - first_idx) / max(1.0, float(src_fps))
    floor_sec = min_sec if min_sec is not None else (0.45 if is_static_letter else 0.70)
    ceil_sec = max_sec if max_sec is not None else (0.75 if is_static_letter else 2.8)
    trim_dur = max(floor_sec, min(ceil_sec, raw_dur if n_src > 1 else floor_sec))
    out_frames = max(10, int(round(trim_dur * target_fps)) + 1)
    sample_src_times = np.linspace(first_idx, last_idx, out_frames) if n_src > 1 else np.zeros(out_frames)

    bone_tracks: Dict[str, List[float]] = {short: [] for short in UPPER_BODY_BONES}
    prev_frame_q: Dict[str, np.ndarray] = {}

    for sf in sample_src_times:
        f0 = int(math.floor(sf))
        f1 = min(n_src - 1, f0 + 1)
        alpha = float(sf - f0)

        tgt_wq: Dict[int, np.ndarray] = {hips_ri: hips_rest_wq}
        for short in UPPER_BODY_BONES:
            full = "mixamorig:" + short
            ri = by_name.get(full)
            if ri is None:
                continue
            pi = parents.get(ri)
            pwq = tgt_wq.get(pi, t_wq[pi]) if pi is not None else hips_rest_wq

            if short in M and short in src_frames_wq[f0]:
                wq0 = src_frames_wq[f0][short]
                wq1 = src_frames_wq[f1].get(short, wq0)
                wq_src = q_slerp(wq0, wq1, alpha) if f1 != f0 else wq0
                tgt_wq[ri] = q_norm(q_mul(wq_src, M[short]))
            else:
                tgt_wq[ri] = q_norm(q_mul(pwq, rest_q[ri]))

            ql = q_norm(q_mul(q_conj(pwq), tgt_wq[ri]))
            if short in prev_frame_q and float(np.dot(prev_frame_q[short], ql)) < 0.0:
                ql = -ql
            prev_frame_q[short] = ql
            bone_tracks[short].extend([round(float(v), 4) for v in ql])

    smoothed_tracks = {
        k: smooth_quat_track_binomial(v, passes=smooth_passes)
        for k, v in bone_tracks.items()
        if v
    }

    clip = {
        "signKey": sign_key,
        "language": language,
        "fps": target_fps,
        "frameCount": out_frames,
        "duration": round((out_frames - 1) / target_fps, 3),
        "loop": not is_static_letter,
        "twoHanded": bool(two_handed),
        "sourceId": source_id,
        "license": license_str,
        "quats": smoothed_tracks,
    }
    if extra_fields:
        clip.update(extra_fields)
    return clip


def sanitize_sign_key(sign_key: str, is_fingerspelling: bool = False) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_\- ]+", "", sign_key.strip())
    if is_fingerspelling and len(cleaned) <= 2:
        return cleaned.upper()
    return re.sub(r"[\s\-]+", "_", cleaned).lower() or "custom_sign"


def write_slma_clip_and_manifest(
    out_dir: Path,
    sign_key: str,
    clip: dict,
    language: str = "bisindo",
    is_fingerspelling: bool = False,
    default_license: str = "diBISAlitas Sign Mocap Pipeline",
) -> Tuple[Path, Path]:
    """
    Writes `<prefix><key>.json` into `out_dir` (usually `web/public/motions/{lang}`)
    and safely merges the clip metadata into `manifest.json` without losing existing clips.
    """
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    safe_key = sanitize_sign_key(sign_key, is_fingerspelling=is_fingerspelling)
    clip["signKey"] = safe_key
    clip["language"] = language

    prefix = "fs_" if is_fingerspelling else "w_"
    fname = f"{prefix}{safe_key}.json"
    clip_path = out_dir / fname
    clip_path.write_text(json.dumps(clip, separators=(",", ":")), encoding="utf-8")

    manifest_path = out_dir / "manifest.json"
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}
    else:
        manifest = {}

    if not isinstance(manifest, dict):
        manifest = {}
    manifest.setdefault("version", 1)
    manifest.setdefault("license", default_license)
    manifest.setdefault("skeleton", "mixamo_rian")
    clips = manifest.setdefault("clips", {})

    clips[safe_key] = {
        "file": f"/motions/{language}/{fname}",
        "duration": clip["duration"],
        "twoHanded": bool(clip.get("twoHanded", False)),
        "type": "fingerspelling" if is_fingerspelling else "word",
        "sourceId": clip.get("sourceId", ""),
        "license": clip.get("license", default_license),
    }

    # Sort keys deterministically
    manifest["clips"] = {k: clips[k] for k in sorted(clips.keys())}
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return clip_path, manifest_path
