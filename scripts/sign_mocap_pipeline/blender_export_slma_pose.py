"""
Blender Pose Library / Action -> diBISAlitas SLMA JSON Exporter
----------------------------------------------------------------
Run inside Blender (GUI or headless `--background`) after posing `rian_rigged.glb`
(e.g. a 26-frame Pose Library for BISINDO alphabet A-Z, or full NLA Actions/FBX/GLB retargets).

Uses Blender's native glTF exporter into a temporary `.glb` and passes it straight
through `glb_to_slma_json.convert_glb_to_slma`, guaranteeing 100% exact Mixamo bone
axis fidelity between Blender Viewport and Three.js `RianSkeletalController`.

Examples:
1) Single Action -> SLMA JSON:
  blender rian_posed.blend --background --python blender_export_slma_pose.py -- ^
    --sign selamat_pagi --lang bisindo

2) Multi-Pose Frame Map (e.g., 26 BISINDO alphabet keyframes in 1 file!):
  blender bisindo_alphabet_poses.blend --background --python blender_export_slma_pose.py -- ^
    --frame-map "A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,I:9,J:10,K:11,L:12,M:13,N:14,O:15,P:16,Q:17,R:18,S:19,T:20,U:21,V:22,W:23,X:24,Y:25,Z:26" ^
    --lang bisindo --static
"""

from __future__ import annotations

import argparse
import copy
import sys
import tempfile
from pathlib import Path
from typing import Dict

try:
    import bpy  # type: ignore
except ImportError:
    print("[ERROR] Must run inside Blender: blender <scene.blend> --background --python blender_export_slma_pose.py -- ...")
    sys.exit(1)

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from glb_to_slma_json import convert_glb_to_slma
from slma_rig_utils import (
    MOTIONS_ROOT_DEFAULT,
    RIAN_GLB_DEFAULT,
    load_rian_rig,
    write_slma_clip_and_manifest,
)


def _export_scene_slice_to_slma(
    rian_rig: dict,
    tmp_dir: Path,
    sign_key: str,
    language: str,
    start_frame: int,
    end_frame: int,
    fps: float,
    is_static: bool,
    license_str: str,
) -> dict:
    sc = bpy.context.scene
    prev_start, prev_end = sc.frame_start, sc.frame_end
    sc.frame_start = start_frame
    sc.frame_end = max(start_frame, end_frame)
    sc.frame_set(start_frame)
    tmp_glb = tmp_dir / f"{sign_key}.glb"

    try:
        bpy.ops.export_scene.gltf(
            filepath=str(tmp_glb),
            export_format="GLB",
            export_animations=True,
            export_frame_range=True,
            export_frame_step=1,
            export_force_sampling=True,
        )
    finally:
        sc.frame_start, sc.frame_end = prev_start, prev_end

    clip = convert_glb_to_slma(
        tmp_glb,
        rian_rig,
        sign_key=sign_key,
        language=language,
        src_fps=fps,
        license_str=license_str,
        source_id=f"Blender:{sign_key}",
        is_static_letter=is_static,
        trim_active=not is_static,
    )
    if is_static and start_frame == end_frame and clip["frameCount"] < 12:
        # Hold static pose at least 12 frames (~0.46s) for smooth SLERP blend
        hold = 12
        quats = {}
        for b, flat in clip["quats"].items():
            q0 = flat[:4]
            quats[b] = q0 * hold
        clip["quats"] = quats
        clip["frameCount"] = hold
        clip["duration"] = round((hold - 1) / 24.0, 3)
    return clip


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Export Blender Rian poses/actions to SLMA JSON.")
    parser.add_argument("--sign", help="Sign key for active scene frame range or action")
    parser.add_argument("--frame-map", help='Comma list of static keyframe poses, e.g. "A:1,B:2,C:3"')
    parser.add_argument("--lang", default="bisindo", choices=["bisindo", "asl"])
    parser.add_argument("--out-dir", help="Defaults to web/public/motions/<lang>")
    parser.add_argument("--rian-glb", default=str(RIAN_GLB_DEFAULT))
    parser.add_argument("--fps", type=float, default=24.0)
    parser.add_argument("--static", action="store_true")
    parser.add_argument("--license", default="diBISAlitas Blender Studio")
    args = parser.parse_args(argv)

    out_dir = Path(args.out_dir) if args.out_dir else (MOTIONS_ROOT_DEFAULT / args.lang)
    rian = load_rian_rig(Path(args.rian_glb))

    with tempfile.TemporaryDirectory() as td:
        tmp_dir = Path(td)
        if args.frame_map:
            frame_pairs: Dict[str, int] = {}
            for pair in args.frame_map.split(","):
                pair = pair.strip()
                if ":" not in pair:
                    continue
                skey, fstr = pair.split(":", 1)
                frame_pairs[skey.strip()] = int(fstr)
            for skey, fnum in frame_pairs.items():
                is_fs = args.static or len(skey) <= 2
                clip = _export_scene_slice_to_slma(
                    rian, tmp_dir, skey, args.lang, fnum, fnum, args.fps, is_fs, args.license
                )
                cpath, mpath = write_slma_clip_and_manifest(
                    out_dir, skey, copy.deepcopy(clip), language=args.lang, is_fingerspelling=is_fs, default_license=args.license
                )
                print(f"[OK] Frame {fnum} -> {cpath.name} | manifest: {mpath}")
        elif args.sign:
            sc = bpy.context.scene
            is_fs = args.static or len(args.sign.strip()) <= 2
            clip = _export_scene_slice_to_slma(
                rian, tmp_dir, args.sign.strip(), args.lang, sc.frame_start, sc.frame_end, args.fps, is_fs, args.license
            )
            cpath, mpath = write_slma_clip_and_manifest(
                out_dir, args.sign.strip(), clip, language=args.lang, is_fingerspelling=is_fs, default_license=args.license
            )
            print(f"[OK] Frames {sc.frame_start}..{sc.frame_end} -> {cpath.name} | manifest: {mpath}")
        else:
            parser.error("Provide --sign or --frame-map after `--`")


if __name__ == "__main__":
    main()
