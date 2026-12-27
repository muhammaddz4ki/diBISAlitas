"""
Universal .GLB / .glTF -> diBISAlitas SLMA JSON Converter
---------------------------------------------------------
Converts humanoid 3D animation files (.glb or .gltf) exported from DeepMotion,
QuickMagic, Plask, FreeMoCap, Mixamo, or Blender directly into compact 24 fps
Mixamo quaternion JSON clips compatible with `RianSkeletalController` & `textToSignEngine.ts`,
and automatically updates `manifest.json` in `web/public/motions/{bisindo|asl}/`.

Examples:
  python glb_to_slma_json.py --input halo.glb --sign halo --lang bisindo
  python glb_to_slma_json.py --input-dir ./quickmagic_glbs --lang asl --license "Custom CC0"
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import struct
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from slma_rig_utils import (
    MOTIONS_ROOT_DEFAULT,
    RIAN_GLB_DEFAULT,
    UPPER_BODY_BONES,
    bake_slma_clip_from_world_frames,
    compute_fk,
    mat4_to_trs,
    q_conj,
    q_from_axis_angle,
    q_from_two_vectors,
    q_mul,
    q_norm,
    q_rot,
    q_slerp,
    read_glb_chunks,
    write_slma_clip_and_manifest,
)

# Normalize bone names across Mixamo, DeepMotion, QuickMagic, ReadyPlayerMe, VRM, Rigify
_BONE_ALIASES: Dict[str, str] = {}


def _build_alias_table() -> None:
    for short in UPPER_BODY_BONES + ["Hips"]:
        _BONE_ALIASES[short.lower()] = short
        _BONE_ALIASES[f"mixamorig{short}".lower()] = short
        _BONE_ALIASES[f"mixamorig:{short}".lower()] = short

    explicit = {
        "hips": "Hips",
        "pelvis": "Hips",
        "root": "Hips",
        "spine_01": "Spine",
        "spine01": "Spine",
        "spine_02": "Spine1",
        "spine02": "Spine1",
        "chest": "Spine1",
        "upperchest": "Spine2",
        "upper_chest": "Spine2",
        "spine_03": "Spine2",
        "spine03": "Spine2",
        "neck_01": "Neck",
        "headtop_end": "Head",
        "clavicle_l": "LeftShoulder",
        "leftclavicle": "LeftShoulder",
        "shoulder.l": "LeftShoulder",
        "upperarm_l": "LeftArm",
        "leftupperarm": "LeftArm",
        "upper_arm.l": "LeftArm",
        "lowerarm_l": "LeftForeArm",
        "leftlowerarm": "LeftForeArm",
        "forearm.l": "LeftForeArm",
        "hand_l": "LeftHand",
        "hand.l": "LeftHand",
        "leftwrist": "LeftHand",
        "clavicle_r": "RightShoulder",
        "rightclavicle": "RightShoulder",
        "shoulder.r": "RightShoulder",
        "upperarm_r": "RightArm",
        "rightupperarm": "RightArm",
        "upper_arm.r": "RightArm",
        "lowerarm_r": "RightForeArm",
        "rightlowerarm": "RightForeArm",
        "forearm.r": "RightForeArm",
        "hand_r": "RightHand",
        "hand.r": "RightHand",
        "rightwrist": "RightHand",
    }
    _BONE_ALIASES.update(explicit)

    finger_map = {
        "thumb": "Thumb",
        "index": "Index",
        "middle": "Middle",
        "ring": "Ring",
        "pinky": "Pinky",
        "little": "Pinky",
    }
    for side_full, side_dot in [("Left", "l"), ("Right", "r")]:
        s_low = side_full.lower()
        for src_f, mix_f in finger_map.items():
            for seg in (1, 2, 3):
                target = f"{side_full}Hand{mix_f}{seg}"
                _BONE_ALIASES[f"{s_low}{src_f}{seg}"] = target
                _BONE_ALIASES[f"{s_low}_{src_f}_{seg}"] = target
                _BONE_ALIASES[f"{s_low}_{src_f}_0{seg}"] = target
                _BONE_ALIASES[f"{src_f}_0{seg}_{side_dot}"] = target
                _BONE_ALIASES[f"f_{src_f}.0{seg}.{side_dot.upper()}"] = target
                _BONE_ALIASES[f"{src_f}.0{seg}.{side_dot.upper()}"] = target
                _BONE_ALIASES[f"{s_low}hand{src_f}{seg}"] = target


_build_alias_table()


def normalize_to_mixamo_short(name: str) -> Optional[str]:
    if not name:
        return None
    low = name.strip().lower()
    if low in _BONE_ALIASES:
        return _BONE_ALIASES[low]
    # Strip namespaces like Armature|mixamorig:RightArm or Character1_RightArm
    stripped = low.split("|")[-1].split("/")[-1]
    if stripped in _BONE_ALIASES:
        return _BONE_ALIASES[stripped]
    for prefix in ("mixamorig:", "mixamorig_", "mixamorig", "character1_", "j_bip_"):
        if stripped.startswith(prefix):
            tail = stripped[len(prefix) :]
            if tail in _BONE_ALIASES:
                return _BONE_ALIASES[tail]
    compact = stripped.replace(":", "").replace("-", "").replace(".", "_")
    return _BONE_ALIASES.get(compact)


_DTYPE_MAP = {
    5120: ("b", 1, 127.0),
    5121: ("B", 1, 255.0),
    5122: ("h", 2, 32767.0),
    5123: ("H", 2, 65535.0),
    5125: ("I", 4, 1.0),
    5126: ("f", 4, 1.0),
}
_TYPE_COUNT = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def _load_gltf_container(path: Path) -> Tuple[dict, List[bytes]]:
    if path.suffix.lower() == ".glb":
        gltf, bin_chunk = read_glb_chunks(path)
        buffers = [bin_chunk] if bin_chunk else []
    else:
        gltf = json.loads(path.read_text(encoding="utf-8"))
        buffers = []

    for idx, buf_def in enumerate(gltf.get("buffers", [])):
        if idx == 0 and len(buffers) > 0 and "uri" not in buf_def:
            continue
        uri = buf_def.get("uri", "")
        if uri.startswith("data:"):
            raw = base64.b64decode(uri.split(",", 1)[1])
        elif uri:
            raw = (path.parent / uri).read_bytes()
        elif idx < len(buffers):
            raw = buffers[idx]
        else:
            raw = b""
        if idx < len(buffers):
            buffers[idx] = raw
        else:
            buffers.append(raw)
    return gltf, buffers


def _read_accessor(gltf: dict, buffers: List[bytes], acc_idx: int) -> np.ndarray:
    acc = gltf["accessors"][acc_idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    buf = buffers[bv.get("buffer", 0)]
    base_off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    fmt_char, comp_bytes, norm_div = _DTYPE_MAP[acc["componentType"]]
    num_comps = _TYPE_COUNT[acc["type"]]
    count = acc["count"]
    stride = bv.get("byteStride") or (comp_bytes * num_comps)
    out = np.zeros((count, num_comps), dtype=float)
    elem_struct = struct.Struct("<" + fmt_char * num_comps)
    for i in range(count):
        vals = elem_struct.unpack_from(buf, base_off + i * stride)
        out[i] = vals
    if acc.get("normalized") and acc["componentType"] != 5126:
        out = out / norm_div
        if acc["componentType"] in (5120, 5122):
            out = np.clip(out, -1.0, 1.0)
    return out[:, 0] if num_comps == 1 else out


def _eval_rotation_channel(times: np.ndarray, values: np.ndarray, interp: str, t: float) -> np.ndarray:
    if len(times) == 0:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=float)
    is_cubic = interp == "CUBICSPLINE"
    if t <= times[0]:
        v = values[1] if is_cubic else values[0]
        return q_norm(v)
    if t >= times[-1]:
        v = values[(len(times) - 1) * 3 + 1] if is_cubic else values[-1]
        return q_norm(v)
    i1 = int(np.searchsorted(times, t, side="right"))
    i0 = max(0, i1 - 1)
    i1 = min(len(times) - 1, i1)
    if i0 == i1 or interp == "STEP":
        v = values[i0 * 3 + 1] if is_cubic else values[i0]
        return q_norm(v)
    dt = max(1e-6, float(times[i1] - times[i0]))
    u = float((t - times[i0]) / dt)
    if is_cubic:
        v0 = values[i0 * 3 + 1]
        b0 = values[i0 * 3 + 2] * dt
        a1 = values[i1 * 3 + 0] * dt
        v1 = values[i1 * 3 + 1]
        u2 = u * u
        u3 = u2 * u
        h00 = 2 * u3 - 3 * u2 + 1
        h10 = u3 - 2 * u2 + u
        h01 = -2 * u3 + 3 * u2
        h11 = u3 - u2
        return q_norm(h00 * v0 + h10 * b0 + h01 * v1 + h11 * a1)
    return q_slerp(values[i0], values[i1], u)


def convert_glb_to_slma(
    glb_path: Path,
    rian_rig: dict,
    sign_key: str,
    language: str = "bisindo",
    anim_index: int = 0,
    src_fps: float = 30.0,
    license_str: str = "diBISAlitas GLB Import",
    source_id: Optional[str] = None,
    is_static_letter: bool = False,
    trim_active: bool = True,
) -> dict:
    gltf, buffers = _load_gltf_container(glb_path)
    nodes = gltf.get("nodes", [])
    if not nodes:
        raise ValueError(f"No nodes found in {glb_path}")

    parents: Dict[int, int] = {}
    for pi, n in enumerate(nodes):
        for ci in n.get("children", []):
            parents[ci] = pi

    rest_t: Dict[int, np.ndarray] = {}
    rest_q: Dict[int, np.ndarray] = {}
    short_to_node: Dict[str, int] = {}
    for i, n in enumerate(nodes):
        if "matrix" in n:
            t, q = mat4_to_trs(n["matrix"])
        else:
            t = np.array(n.get("translation", [0.0, 0.0, 0.0]), dtype=float)
            q = np.array(n.get("rotation", [0.0, 0.0, 0.0, 1.0]), dtype=float)
        rest_t[i] = t
        rest_q[i] = q_norm(q)
        short = normalize_to_mixamo_short(n.get("name", ""))
        if short and short not in short_to_node:
            short_to_node[short] = i

    if "RightHand" not in short_to_node and "LeftHand" not in short_to_node:
        raise ValueError(
            f"Could not find humanoid RightHand/LeftHand bones in {glb_path.name}. "
            f"Nodes: {[n.get('name') for n in nodes[:25]]}"
        )

    ids = list(range(len(nodes)))
    wp_rest, wq_rest = compute_fk(ids, parents, rest_t, rest_q)

    # Align source skeleton orientation (+Y up, LeftArm -> RightArm = -X, facing +Z)
    q_world_align = np.array([0.0, 0.0, 0.0, 1.0], dtype=float)
    if "Hips" in short_to_node and ("Head" in short_to_node or "Spine2" in short_to_node):
        p_hips = wp_rest[short_to_node["Hips"]]
        top_short = "Head" if "Head" in short_to_node else "Spine2"
        p_top = wp_rest[short_to_node[top_short]]
        up_vec = p_top - p_hips
        q_up = q_from_two_vectors(up_vec, [0.0, 1.0, 0.0])
        if abs(np.dot(up_vec / (np.linalg.norm(up_vec) + 1e-8), [0.0, 1.0, 0.0])) < 0.95:
            q_world_align = q_up

    if "LeftArm" in short_to_node and "RightArm" in short_to_node:
        la = q_rot(q_world_align, wp_rest[short_to_node["LeftArm"]])
        ra = q_rot(q_world_align, wp_rest[short_to_node["RightArm"]])
        if ra[0] - la[0] > 0.05:  # Character facing -Z -> rotate 180 deg around Y
            q_world_align = q_mul(q_from_axis_angle([0.0, 1.0, 0.0], math.pi), q_world_align)

    # Virtual canonical T-pose rest quaternions (corrects A-pose bind rigs automatically)
    tpose_local_q = {i: q.copy() for i, q in rest_q.items()}
    root_nodes = [i for i in ids if i not in parents]
    for r_id in root_nodes:
        tpose_local_q[r_id] = q_norm(q_mul(q_world_align, tpose_local_q[r_id]))

    def _aim_source_tpose(b_short: str, c_short: str, target_dir: List[float]) -> None:
        if b_short not in short_to_node or c_short not in short_to_node:
            return
        bi, ci = short_to_node[b_short], short_to_node[c_short]
        wp, wq = compute_fk(ids, parents, rest_t, tpose_local_q)
        rot_w = q_from_two_vectors(wp[ci] - wp[bi], target_dir)
        new_wq = q_mul(rot_w, wq[bi])
        pq = wq[parents[bi]] if bi in parents else np.array([0.0, 0.0, 0.0, 1.0])
        tpose_local_q[bi] = q_norm(q_mul(q_conj(pq), new_wq))

    _aim_source_tpose("RightArm", "RightForeArm", [-1.0, 0.0, 0.0])
    _aim_source_tpose("RightForeArm", "RightHand", [-1.0, 0.0, 0.0])
    _aim_source_tpose("RightHand", "RightHandMiddle1", [-1.0, 0.0, 0.0])
    _aim_source_tpose("LeftArm", "LeftForeArm", [1.0, 0.0, 0.0])
    _aim_source_tpose("LeftForeArm", "LeftHand", [1.0, 0.0, 0.0])
    _aim_source_tpose("LeftHand", "LeftHandMiddle1", [1.0, 0.0, 0.0])

    _, t_wq_src = compute_fk(ids, parents, rest_t, tpose_local_q)
    src_rest_wq = {short: t_wq_src[ni] for short, ni in short_to_node.items() if short != "Hips"}

    anims = gltf.get("animations", [])
    if not anims:
        # Static pose GLB without animation track -> export 12-frame hold of current rest pose
        src_frames_wq = [{short: wq_rest[ni] for short, ni in short_to_node.items() if short != "Hips"}]
        return bake_slma_clip_from_world_frames(
            rian_rig=rian_rig,
            src_frames_wq=src_frames_wq,
            src_rest_wq=src_rest_wq,
            src_fps=24.0,
            sign_key=sign_key,
            language=language,
            source_id=source_id or glb_path.stem,
            license_str=license_str,
            is_static_letter=True,
            trim_active=False,
            two_handed=False,
        )

    anim = anims[min(anim_index, len(anims) - 1)]
    samplers = anim.get("samplers", [])
    rot_channels: Dict[int, Tuple[np.ndarray, np.ndarray, str]] = {}
    t_min, t_max = float("inf"), 0.0
    for ch in anim.get("channels", []):
        tgt = ch.get("target", {})
        if tgt.get("path") != "rotation" or "node" not in tgt:
            continue
        smp = samplers[ch["sampler"]]
        times = _read_accessor(gltf, buffers, smp["input"]).astype(float).reshape(-1)
        vals = _read_accessor(gltf, buffers, smp["output"]).astype(float)
        if len(times) > 0:
            t_min = min(t_min, float(times[0]))
            t_max = max(t_max, float(times[-1]))
        rot_channels[int(tgt["node"])] = (times, vals, smp.get("interpolation", "LINEAR"))

    if not math.isfinite(t_min) or t_max <= t_min:
        t_min, t_max = 0.0, 1.0

    n_src = max(8, int(round((t_max - t_min) * src_fps)) + 1)
    sample_ts = np.linspace(t_min, t_max, n_src)

    src_frames_wq: List[Dict[str, np.ndarray]] = []
    active_flags: List[bool] = []
    two_handed = False

    spine_i = short_to_node.get("Spine2", short_to_node.get("Spine", -1))
    head_i = short_to_node.get("Head", short_to_node.get("Neck", -1))
    rh_i = short_to_node.get("RightHand", -1)
    lh_i = short_to_node.get("LeftHand", -1)

    for ts in sample_ts:
        fq = {i: q.copy() for i, q in rest_q.items()}
        for nid, (times, vals, interp) in rot_channels.items():
            fq[nid] = _eval_rotation_channel(times, vals, interp, float(ts))
        for r_id in root_nodes:
            fq[r_id] = q_norm(q_mul(q_world_align, fq[r_id]))
        fwp, fwq = compute_fk(ids, parents, rest_t, fq)
        src_frames_wq.append({short: fwq[ni] for short, ni in short_to_node.items() if short != "Hips"})

        if spine_i >= 0 and rh_i >= 0 and lh_i >= 0:
            ch = fwp[spine_i]
            sc = float(np.linalg.norm(fwp[head_i] - ch)) if head_i >= 0 else 0.35
            if sc < 0.05:
                sc = 0.35
            span = float(np.linalg.norm(fwp[rh_i] - fwp[lh_i])) / sc
            rh_y = float(fwp[rh_i][1] - ch[1]) / sc
            lh_y = float(fwp[lh_i][1] - ch[1]) / sc
            rh_z = float(fwp[rh_i][2] - ch[2]) / sc
            lh_z = float(fwp[lh_i][2] - ch[2]) / sc
            active_flags.append((span < 2.0) and ((rh_y > -0.35 and rh_z > 0.2) or (lh_y > -0.35 and lh_z > 0.2)))
            if lh_y > -0.35 and lh_z > 0.28:
                two_handed = True

    return bake_slma_clip_from_world_frames(
        rian_rig=rian_rig,
        src_frames_wq=src_frames_wq,
        src_rest_wq=src_rest_wq,
        src_fps=src_fps,
        sign_key=sign_key,
        language=language,
        source_id=source_id or glb_path.stem,
        license_str=license_str,
        is_static_letter=is_static_letter,
        trim_active=trim_active,
        active_flags=active_flags if active_flags else None,
        two_handed=two_handed,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert .GLB/.glTF Mixamo/DeepMotion/QuickMagic animations to SLMA JSON.")
    parser.add_argument("--input", "-i", help="Path to single .glb or .gltf file")
    parser.add_argument("--input-dir", help="Batch directory containing .glb/.gltf files")
    parser.add_argument("--sign", "-s", help="Target sign key (for single file mode)")
    parser.add_argument("--lang", default="bisindo", choices=["bisindo", "asl"], help="Target dictionary language")
    parser.add_argument("--out-dir", help="Output folder (defaults to web/public/motions/<lang>)")
    parser.add_argument("--rian-glb", default=str(RIAN_GLB_DEFAULT), help="Reference Rian GLB rig path")
    parser.add_argument("--anim-index", type=int, default=0, help="glTF animation index (default 0)")
    parser.add_argument("--fps", type=float, default=30.0, help="Sampling FPS before 24 FPS bake")
    parser.add_argument("--license", default="Custom Motion Capture", help="License metadata string")
    parser.add_argument("--static", action="store_true", help="Treat sign as short static fingerspelling letter")
    parser.add_argument("--no-trim", action="store_true", help="Keep full clip duration without T-pose trimming")
    args = parser.parse_args()

    out_dir = Path(args.out_dir) if args.out_dir else (MOTIONS_ROOT_DEFAULT / args.lang)
    rian = load_rian_rig_safe(Path(args.rian_glb))

    files: List[Tuple[Path, str]] = []
    if args.input:
        p = Path(args.input)
        files.append((p, args.sign or p.stem))
    elif args.input_dir:
        d = Path(args.input_dir)
        for p in sorted(list(d.glob("*.glb")) + list(d.glob("*.gltf"))):
            files.append((p, p.stem))
    else:
        parser.error("Provide --input or --input-dir")

    for path, skey in files:
        clip = convert_glb_to_slma(
            path,
            rian,
            sign_key=skey,
            language=args.lang,
            anim_index=args.anim_index,
            src_fps=args.fps,
            license_str=args.license,
            is_static_letter=args.static or (len(skey.strip()) == 1 and skey.strip().isalnum()),
            trim_active=not args.no_trim,
        )
        cpath, mpath = write_slma_clip_and_manifest(
            out_dir,
            skey,
            clip,
            language=args.lang,
            is_fingerspelling=args.static or (len(skey.strip()) == 1 and skey.strip().isalnum()),
            default_license=args.license,
        )
        print(f"[OK] {path.name} -> {cpath.name} ({clip['frameCount']} frames, {clip['duration']}s) | manifest: {mpath}")


def load_rian_rig_safe(glb_path: Path) -> dict:
    from slma_rig_utils import load_rian_rig

    return load_rian_rig(glb_path)


if __name__ == "__main__":
    main()
