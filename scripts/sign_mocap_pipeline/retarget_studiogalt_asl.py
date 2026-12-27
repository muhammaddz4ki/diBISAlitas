"""
diBISAlitas CC0 ASL Motion Capture Retargeter (StudioGalt Mixamo -> rian_rigged.glb)
---------------------------------------------------------------------------------
Reads Mixamo JSON sequences from StudioGalt's Sign Language Mocap Archive (CC0)
and retargets them onto Rian POLMAN's exact skeletal rest/world coordinate frames,
automatically handling 2024 Y-up and 2026 Z-up Mixamo TPose files, trimming
leading/trailing T-pose & neutral drop frames so signs co-articulate smoothly,
resampling to 24 fps with binomial SLERP smoothing, and outputting compact JSON clips.
"""

import zipfile
import json
import struct
import math
import re
import numpy as np
from pathlib import Path

SLMA_ZIP = Path(r"C:\Users\Fadzkal Luthfi\.gemini\antigravity\brain\b96775c0-7bcc-41ec-b059-612fb5ef2e3c\scratch\refs\studiogalt_meta\SLMA-2026-12-01-json.zip")
RIAN_GLB = Path(r"c:\diBISAlitas_webdesign\diBISAlitas\web\public\avatars\rian_rigged.glb")
OUT_DIR = Path(r"c:\diBISAlitas_webdesign\diBISAlitas\web\public\motions\asl")

UPPER_BODY_BONES = [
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


def q_mul(q1, q2):
    x1, y1, z1, w1 = q1
    x2, y2, z2, w2 = q2
    return np.array([
        w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
        w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
    ], dtype=float)


def q_conj(q):
    return np.array([-q[0], -q[1], -q[2], q[3]], dtype=float)


def q_rot(q, v):
    qv = np.array([v[0], v[1], v[2], 0.0], dtype=float)
    return q_mul(q_mul(q, qv), q_conj(q))[:3]


def q_norm(q):
    n = float(np.linalg.norm(q))
    return (q / n) if n > 1e-8 else np.array([0.0, 0.0, 0.0, 1.0], dtype=float)


def q_slerp(q0, q1, t):
    q0 = q_norm(q0)
    q1 = q_norm(q1)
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


def q_from_axis_angle(axis, angle):
    s = math.sin(angle / 2.0)
    ax = np.array(axis, dtype=float)
    ax = ax / np.linalg.norm(ax)
    return np.array([ax[0] * s, ax[1] * s, ax[2] * s, math.cos(angle / 2.0)], dtype=float)


def q_from_two_vectors(v_from, v_to):
    a = np.array(v_from, dtype=float)
    b = np.array(v_to, dtype=float)
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    d = float(np.clip(np.dot(a, b), -1.0, 1.0))
    if d > 0.999999:
        return np.array([0.0, 0.0, 0.0, 1.0])
    if d < -0.999999:
        ortho = np.cross([1, 0, 0], a)
        if np.linalg.norm(ortho) < 1e-4:
            ortho = np.cross([0, 1, 0], a)
        return q_from_axis_angle(ortho, math.pi)
    c = np.cross(a, b)
    return q_norm(np.array([c[0], c[1], c[2], 1.0 + d]))


def mat4_to_trs(m):
    M = np.array(m, dtype=float).reshape(4, 4).T
    t = M[:3, 3]
    sx = np.linalg.norm(M[:3, 0]) or 1.0
    sy = np.linalg.norm(M[:3, 1]) or 1.0
    sz = np.linalg.norm(M[:3, 2]) or 1.0
    R = np.column_stack([M[:3, 0] / sx, M[:3, 1] / sy, M[:3, 2] / sz])
    tr = R[0, 0] + R[1, 1] + R[2, 2]
    if tr > 0:
        s = math.sqrt(tr + 1.0) * 2
        q = np.array([(R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, 0.25 * s])
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]:
        s = math.sqrt(1.0 + R[0, 0] - R[1, 1] - R[2, 2]) * 2
        q = np.array([0.25 * s, (R[0, 1] + R[1, 0]) / s, (R[0, 2] + R[2, 0]) / s, (R[2, 1] - R[1, 2]) / s])
    elif R[1, 1] > R[2, 2]:
        s = math.sqrt(1.0 + R[1, 1] - R[0, 0] - R[2, 2]) * 2
        q = np.array([(R[0, 1] + R[1, 0]) / s, 0.25 * s, (R[1, 2] + R[2, 1]) / s, (R[0, 2] - R[2, 0]) / s])
    else:
        s = math.sqrt(1.0 + R[2, 2] - R[0, 0] - R[1, 1]) * 2
        q = np.array([(R[0, 2] + R[2, 0]) / s, (R[1, 2] + R[2, 1]) / s, 0.25 * s, (R[1, 0] - R[0, 1]) / s])
    return t, q_norm(q)


def compute_fk(node_ids, parents_map, local_t_map, local_q_map):
    wp, wq = {}, {}

    def get_w(i):
        if i in wq:
            return wp[i], wq[i]
        t, q = local_t_map[i], local_q_map[i]
        if i in parents_map:
            pp, pq = get_w(parents_map[i])
            pos = pp + q_rot(pq, t)
            quat = q_mul(pq, q)
        else:
            pos, quat = t.copy(), q.copy()
        wp[i] = pos
        wq[i] = q_norm(quat)
        return wp[i], wq[i]

    for i in node_ids:
        get_w(i)
    return wp, wq


def load_rian_rig(glb_path: Path):
    raw = glb_path.read_bytes()
    offset = 12
    gltf = None
    while offset + 8 <= len(raw):
        clen, ctype = struct.unpack_from("<I4s", raw, offset)
        cdata = raw[offset + 8 : offset + 8 + clen]
        offset += 8 + clen
        if ctype == b"JSON":
            gltf = json.loads(cdata.decode("utf-8"))
            break
    nodes = gltf["nodes"]
    parents = {}
    for pi, n in enumerate(nodes):
        for ci in n.get("children", []):
            parents[ci] = pi
    by_name = {n.get("name", ""): i for i, n in enumerate(nodes) if n.get("name")}
    rest_t, rest_q = {}, {}
    for i, n in enumerate(nodes):
        if "matrix" in n:
            t, q = mat4_to_trs(n["matrix"])
        else:
            t = np.array(n.get("translation", [0, 0, 0]), dtype=float)
            q = np.array(n.get("rotation", [0, 0, 0, 1]), dtype=float)
        rest_t[i] = t
        rest_q[i] = q_norm(q)

    tpose_q = {i: q.copy() for i, q in rest_q.items()}
    ids = list(range(len(nodes)))

    def set_aim(bname, cname, target_dir):
        bi, ci = by_name[bname], by_name[cname]
        wp, wq = compute_fk(ids, parents, rest_t, tpose_q)
        rot_w = q_from_two_vectors(wp[ci] - wp[bi], target_dir)
        new_wq = q_mul(rot_w, wq[bi])
        pq = wq[parents[bi]]
        tpose_q[bi] = q_norm(q_mul(q_conj(pq), new_wq))

    set_aim("mixamorig:RightArm", "mixamorig:RightForeArm", [-1, 0, 0])
    set_aim("mixamorig:RightForeArm", "mixamorig:RightHand", [-1, 0, 0])
    set_aim("mixamorig:RightHand", "mixamorig:RightHandMiddle1", [-1, 0, 0])
    set_aim("mixamorig:LeftArm", "mixamorig:LeftForeArm", [1, 0, 0])
    set_aim("mixamorig:LeftForeArm", "mixamorig:LeftHand", [1, 0, 0])
    set_aim("mixamorig:LeftHand", "mixamorig:LeftHandMiddle1", [1, 0, 0])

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


def retarget_clip(sg: dict, rian_rig: dict, sign_key: str, is_static_letter: bool = False):
    sg_bones = sg["bones"]
    sg_parents = {i: p for i, p in enumerate(sg["parents"]) if p >= 0}
    sg_ids = list(range(len(sg_bones)))
    sg_rt = {i: np.array(sg["rest"][b]["t"], dtype=float) for i, b in enumerate(sg_bones)}
    sg_rq = {i: q_norm(np.array(sg["rest"][b]["q"], dtype=float)) for i, b in enumerate(sg_bones)}

    hips_i = sg_bones.index("mixamorig:Hips")
    spine2_i = sg_bones.index("mixamorig:Spine2")
    raw_wp, raw_wq = compute_fk(sg_ids, sg_parents, sg_rt, sg_rq)
    spine_y = q_rot(raw_wq[spine2_i], [0, 1, 0])
    needs_z_to_y = spine_y[2] < -0.5
    q_root = q_from_axis_angle([1, 0, 0], math.pi / 2) if needs_z_to_y else np.array([0.0, 0.0, 0.0, 1.0])

    sg_rq_fixed = dict(sg_rq)
    sg_rq_fixed[hips_i] = q_norm(q_mul(q_root, sg_rq[hips_i]))
    sg_rest_wp, sg_rest_wq = compute_fk(sg_ids, sg_parents, sg_rt, sg_rq_fixed)

    M = {}
    for bi, bname in enumerate(sg_bones):
        if bname in rian_rig["by_name"]:
            ri = rian_rig["by_name"][bname]
            M[bname] = q_norm(q_mul(q_conj(sg_rest_wq[bi]), rian_rig["t_wq"][ri]))

    src_fps = sg.get("fps", 60) or 60
    n_src = sg["frames"]
    sg_head_i = (
        sg_bones.index("mixamorig:Head")
        if "mixamorig:Head" in sg_bones
        else (sg_bones.index("mixamorig:Neck") if "mixamorig:Neck" in sg_bones else spine2_i)
    )
    sg_rh_i = sg_bones.index("mixamorig:RightHand")
    sg_lh_i = sg_bones.index("mixamorig:LeftHand")

    active_flags = []
    rh_heights = []
    lh_heights = []
    for f in range(n_src):
        fq = {}
        for bi, bname in enumerate(sg_bones):
            if bname in sg["quats"]:
                fq[bi] = q_norm(np.array(sg["quats"][bname][f * 4 : f * 4 + 4], dtype=float))
            else:
                fq[bi] = sg_rq[bi]
        fq[hips_i] = q_norm(q_mul(q_root, fq[hips_i]))
        fwp, _ = compute_fk(sg_ids, sg_parents, sg_rt, fq)
        ch = fwp[spine2_i]
        sc = np.linalg.norm(fwp[sg_head_i] - ch)
        if sc < 1.0:
            sc = 36.0  # Mixamo chest-to-head fallback (cm)
        span = np.linalg.norm(fwp[sg_rh_i] - fwp[sg_lh_i]) / sc
        rh_y = (fwp[sg_rh_i][1] - ch[1]) / sc
        lh_y = (fwp[sg_lh_i][1] - ch[1]) / sc
        rh_z = (fwp[sg_rh_i][2] - ch[2]) / sc
        lh_z = (fwp[sg_lh_i][2] - ch[2]) / sc
        rh_heights.append(rh_y)
        lh_heights.append(lh_y)
        # Active signing window: not in T-pose calibration AND at least one hand raised above waist into signing space
        in_sign = (span < 2.0) and ((rh_z > 0.25 and rh_y > -0.35) or (lh_z > 0.25 and lh_y > -0.35))
        active_flags.append(in_sign)

    if any(active_flags):
        first_idx = active_flags.index(True)
        last_idx = len(active_flags) - 1 - active_flags[::-1].index(True)
        if is_static_letter:
            # Focus tightly on central hold for crisp fingerspelling (~0.55s)
            mid = (first_idx + last_idx) // 2
            half_win = max(4, int(round(src_fps * 0.26)))
            first_idx = max(first_idx, mid - half_win)
            last_idx = min(last_idx, mid + half_win)
        else:
            pad = max(1, int(round(src_fps * 0.04)))
            first_idx = max(0, first_idx - pad)
            last_idx = min(n_src - 1, last_idx + pad)
            # If clip is excessively long (>2.1s), trim symmetrically around peak signing zone
            max_frames_src = int(round(src_fps * 2.1))
            if (last_idx - first_idx) > max_frames_src:
                mid = (first_idx + last_idx) // 2
                first_idx = max(first_idx, mid - max_frames_src // 2)
                last_idx = min(last_idx, first_idx + max_frames_src)
    else:
        first_idx = max(0, n_src // 4)
        last_idx = min(n_src - 1, (3 * n_src) // 4)
        if is_static_letter:
            mid = (first_idx + last_idx) // 2
            half_win = max(4, int(round(src_fps * 0.26)))
            first_idx = max(0, mid - half_win)
            last_idx = min(n_src - 1, mid + half_win)

    # Hard-cap source window so neither words (>1.85s) nor fingerspelling (>0.70s unless J/Z) ever stall
    max_sec = 0.65 if is_static_letter else 1.85
    max_frames_src = max(6, int(round(src_fps * max_sec)))
    if (last_idx - first_idx) > max_frames_src:
        mid = (first_idx + last_idx) // 2
        first_idx = max(0, mid - max_frames_src // 2)
        last_idx = min(n_src - 1, first_idx + max_frames_src)

    target_fps = 24
    trim_dur = max(0.45 if is_static_letter else 0.70, min(max_sec, (last_idx - first_idx) / src_fps))
    out_frames = max(10, int(round(trim_dur * target_fps)) + 1)
    sample_src_times = np.linspace(first_idx, last_idx, out_frames)

    hips_ri = rian_rig["by_name"]["mixamorig:Hips"]
    hips_rest_wq = rian_rig["t_wq"][hips_ri]

    bone_tracks = {short: [] for short in UPPER_BODY_BONES}
    handedness_2h = False
    prev_frame_q = {}

    for sf in sample_src_times:
        f0 = int(math.floor(sf))
        f1 = min(n_src - 1, f0 + 1)
        alpha = sf - f0

        fq = {}
        for bi, bname in enumerate(sg_bones):
            if bname in sg["quats"]:
                q0 = np.array(sg["quats"][bname][f0 * 4 : f0 * 4 + 4], dtype=float)
                q1 = np.array(sg["quats"][bname][f1 * 4 : f1 * 4 + 4], dtype=float)
                fq[bi] = q_slerp(q0, q1, alpha)
            else:
                fq[bi] = sg_rq[bi]
        fq[hips_i] = q_norm(q_mul(q_root, fq[hips_i]))
        fwp, fwq = compute_fk(sg_ids, sg_parents, sg_rt, fq)

        ch = fwp[spine2_i]
        sc = np.linalg.norm(fwp[sg_head_i] - ch)
        if sc < 1.0:
            sc = 36.0  # Mixamo chest-to-head fallback (cm)
        if (fwp[sg_lh_i][1] - ch[1]) / sc > -0.35 and (fwp[sg_lh_i][2] - ch[2]) / sc > 0.28:
            handedness_2h = True

        tgt_wq = {hips_ri: hips_rest_wq}
        for bname, ri in rian_rig["by_name"].items():
            if bname == "mixamorig:Hips":
                continue
            if bname in M:
                bi = sg_bones.index(bname)
                tgt_wq[ri] = q_norm(q_mul(fwq[bi], M[bname]))

        for short in UPPER_BODY_BONES:
            full = "mixamorig:" + short
            ri = rian_rig["by_name"].get(full)
            if ri is None or ri not in tgt_wq:
                continue
            pi = rian_rig["parents"][ri]
            pwq = tgt_wq.get(pi, rian_rig["t_wq"][pi])
            ql = q_norm(q_mul(q_conj(pwq), tgt_wq[ri]))
            if short in prev_frame_q and np.dot(prev_frame_q[short], ql) < 0.0:
                ql = -ql
            prev_frame_q[short] = ql
            bone_tracks[short].extend([round(float(v), 4) for v in ql])

    # Binomial 3-tap SLERP smoothing on interior frames for silky playback
    for short, flat in bone_tracks.items():
        if not flat:
            continue
        nf = len(flat) // 4
        if nf >= 4:
            qs = [np.array(flat[i * 4 : i * 4 + 4], dtype=float) for i in range(nf)]
            smoothed = [qs[0]]
            for i in range(1, nf - 1):
                q_mid = q_slerp(qs[i - 1], qs[i + 1], 0.5)
                q_f = q_slerp(qs[i], q_mid, 0.35)
                if np.dot(smoothed[-1], q_f) < 0.0:
                    q_f = -q_f
                smoothed.append(q_f)
            smoothed.append(qs[-1])
            bone_tracks[short] = [round(float(v), 4) for q in smoothed for v in q]

    return {
        "signKey": sign_key,
        "language": "asl",
        "fps": target_fps,
        "frameCount": out_frames,
        "duration": round((out_frames - 1) / target_fps, 3),
        "loop": not is_static_letter,
        "twoHanded": handedness_2h,
        "sourceId": sg.get("id", ""),
        "license": "CC0 (Studio Galt)",
        "quats": {k: v for k, v in bone_tracks.items() if v},
    }


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rian = load_rian_rig(RIAN_GLB)

    with zipfile.ZipFile(SLMA_ZIP) as zf:
        all_names = [n for n in zf.namelist() if n.endswith(".json")]

        # 1. Select Fingerspelling A-Z and 0-10
        fs_targets = {}
        for ch in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
            # Match e.g. "SG ASL A " or "SG ASL C 1 " or "SG ASL P2 "
            pat = re.compile(rf"/SG ASL {ch}(?: ?\d)? \d{{4}}-")
            hits = sorted([n for n in all_names if "/Fingerspelling/" in n and pat.search(n)])
            if hits:
                fs_targets[ch] = (hits[0], ch not in ("J", "Z"))
        for num in [str(i) for i in range(11)]:
            pat = re.compile(rf"/SG ASL {num}(?:\.\d)? \d{{4}}-")
            hits = sorted([n for n in all_names if "/Fingerspelling/" in n and pat.search(n)])
            if hits:
                fs_targets[num] = (hits[0], True)

        # 2. Select Curated International Vocabulary
        wanted_words = [
            "hello", "bye", "please", "my", "you", "my name is", "disability", "blind",
            "assist", "alert", "caregiver", "calm", "carefully", "bathroom", "eat",
            "book", "bus", "camera", "communicate", "community", "confirm", "connect",
            "contact", "continue", "cost", "country", "create", "cross", "deep", "delay",
            "delete", "deliver", "depend", "describe", "design", "develop", "different",
            "difficult", "direct", "direction", "early", "easy", "equal", "everyone",
            "ask", "answer", "arrive", "area", "attention", "and", "any", "app",
            "appointment", "baby", "back", "bad", "balance", "bank", "because", "bed",
            "before", "begin", "behind", "best", "better", "between", "body", "both",
            "breathe", "bridge", "bright", "bring", "busy", "but", "buy", "chat", "check",
            "child", "city", "class", "clean", "clear", "close", "cold", "color", "come",
            "compare", "complete", "computer", "control", "copy", "count", "cut",
            "bright smart", "change adapt", "come together", "crowd people",
            "browse website", "camera video", "brainstorm", "brand new",
            "equal status", "critical thinking", "dilate open", "associate work",
            "beloved", "ask you",
            "where", "which", "this", "future", "call phone", "close friend", "celebrate deaf applause"
        ]

        word_targets = {}
        by_norm = {}
        for n in all_names:
            if "/Fingerspelling/" in n:
                continue
            fname = n.split("/")[-1]
            m = re.match(r"^SG ASL (.+?) \d{4}-\d{1,2}-\d{1,2}", fname)
            if not m:
                continue
            raw_lbl = m.group(1).strip()
            clean_lbl = re.sub(r"\s+", " ", re.sub(r"\([^)]*\)|\b(Alt|Var|Ext|Variant|Eng|2H|1H)\b|\b\d+\b", "", raw_lbl)).strip().lower()
            score = (0 if raw_lbl.lower() == clean_lbl else 1, len(raw_lbl))
            if clean_lbl not in by_norm or score < by_norm[clean_lbl][0]:
                by_norm[clean_lbl] = (score, n)

        for w in wanted_words:
            if w in by_norm:
                word_targets[w.replace(" ", "_")] = (by_norm[w][1], False)

        # Special clean aliases for multi-word StudioGalt clips
        alias_renames = {
            "celebrate_deaf_applause": "applause",
            "bright_smart": "smart",
            "associate_work": "work",
            "dilate_open": "open",
        }
        for old_k, new_k in alias_renames.items():
            if old_k in word_targets and new_k not in word_targets:
                word_targets[new_k] = word_targets.pop(old_k)
        # Fallback match for "associate (work)" or "computer 2h"
        if "work" not in word_targets:
            for k, v in by_norm.items():
                if "associate" in k:
                    pass
        for fname_pat, alias_k in [("Associate (Work)", "work"), ("Bright Smart 1", "smart"), ("Camera Video", "camera_video"), ("Come Together", "come_together"), ("Crowd People", "crowd_people"), ("Change Adapt", "change_adapt")]:
            if alias_k not in word_targets:
                hits = sorted([n for n in all_names if fname_pat in n])
                if hits:
                    word_targets[alias_k] = (hits[0], False)
        if "alert" not in word_targets:
            for k, v in by_norm.items():
                if k.startswith("alert"):
                    word_targets["alert"] = (v[1], False)
                    break

        manifest = {
            "version": 1,
            "license": "CC0 (Studio Galt Sign Language Mocap Archive)",
            "skeleton": "mixamo_rian",
            "clips": {},
        }

        total_bytes = 0
        for key, (zip_member, is_static) in sorted({**fs_targets, **word_targets}.items()):
            sg = json.loads(zf.read(zip_member).decode("utf-8"))
            clip = retarget_clip(sg, rian, key, is_static_letter=is_static)
            prefix = "fs_" if key in fs_targets else "w_"
            fname = f"{prefix}{key}.json"
            out_path = OUT_DIR / fname
            raw_json = json.dumps(clip, separators=(",", ":"))
            out_path.write_text(raw_json, encoding="utf-8")
            total_bytes += len(raw_json)
            manifest["clips"][key] = {
                "file": f"/motions/asl/{fname}",
                "duration": clip["duration"],
                "twoHanded": clip["twoHanded"],
                "type": "fingerspelling" if key in fs_targets else "word",
                "sourceId": clip["sourceId"],
            }

        manifest_path = OUT_DIR / "manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        print(f"Generated {len(manifest['clips'])} ASL CC0 mocap clips ({total_bytes/1024/1024:.2f} MB total) in {OUT_DIR}")


if __name__ == "__main__":
    main()
