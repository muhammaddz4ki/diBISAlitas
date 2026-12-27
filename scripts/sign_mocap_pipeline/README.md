# diBISAlitas 3D Sign Language Mocap & Retargeting Pipeline

Pipeline produksi aset gerak 3D bahasa isyarat (**BISINDO & ASL**) untuk avatar **Rian POLMAN** (`web/public/avatars/rian_rigged.glb`).
Semua konverter mengekspor klip **SLMA JSON terkompresi (24 FPS quaternion)** langsung ke:
- `web/public/motions/bisindo/` + `manifest.json`
- `web/public/motions/asl/` + `manifest.json`

Web engine (`RianSkeletalController` & `textToSignEngine.ts`) membaca kedua `manifest.json` secara otomatis, sehingga **setiap file `.json` baru yang dihasilkan konverter langsung diputar di website tanpa perlu edit kode TypeScript**.

---

## Struktur Berkas

```text
scripts/sign_mocap_pipeline/
├── requirements.txt             # Dependensi Python (numpy, scipy, mediapipe/opencv opsional)
├── slma_rig_utils.py            # Utilitas kuaternion, FK, rest/T-pose Rian & penulis manifest.json
├── glb_to_slma_json.py          # Konverter .glb/.gltf (DeepMotion / QuickMagic / Plask / FreeMoCap) -> SLMA JSON
├── smplx_to_slma_json.py        # Konverter SMPL-X 55-sendi (SignAvatars / SMPLer-X / SGNify) -> SLMA JSON
├── pose_to_slma_json.py         # Konverter .pose (sign.mt), .npy (Mendeley BINUS BISINDO), JSON & CSV -> SLMA JSON
├── blender_export_slma_pose.py  # Ekspor Pose Library 26 huruf A-Z atau Action di Blender -> SLMA JSON
├── retarget_studiogalt_asl.py   # Generator batch 150 klip CC0 ASL dari StudioGalt SLMA Archive
├── sign_mocap_extractor.py      # Ekstraktor video MediaPipe Holistic -> motion_data.json
└── blender_retarget.py          # Retargeting motion_data.json ke Blender scene (.glb / .mp4 render)
```

---

## 4 Jalur Pembuatan & Konversi Aset 3D

### 1. Jalur Tercepat: Video MP4 -> QuickMagic / DeepMotion / Plask -> `.glb` -> SLMA JSON
Tidak butuh setup GPU/CUDA: unggah video BISINDO atau ASL (E–Z) dengan **Hand Tracking** aktif, unduh `.glb`, lalu konversi:

```bash
# Satu klip
python glb_to_slma_json.py --input path/ke/halo.glb --sign halo --lang bisindo

# Satu folder berisi puluhan klip (nama file otomatis menjadi key kamus)
python glb_to_slma_json.py --input-dir ./folder_glb_asl --lang asl --license "Custom CC0"
```

### 2. Jalur Korpus Besar / Penelitian: `SignAvatars` / `SMPLer-X` / `SGNify` (`.pkl` / `.npz`) -> SLMA JSON
Untuk menambal kata ASL huruf **E–Z** dari **SignAvatars** (`WLASL` / `How2Sign`) atau mengekstrak video BISINDO massal via `SMPLer-X`/`OSX`/`SGNify`:

```bash
# Dari SignAvatars (otomatis mendeteksi koordinat OpenCV vs SMPL-X canonical)
python smplx_to_slma_json.py --input wlasl_social.pkl --sign social --lang asl --fps 25

# Batch folder hasil SMPLer-X / SGNify untuk BISINDO
python smplx_to_slma_json.py --input-dir ./output_smplerx --lang bisindo --coord-system opencv
```

### 3. Jalur Landmark 3D: `.pose` (`sign.mt`) / Mendeley BINUS BISINDO `.npy` / MediaPipe CSV & JSON -> SLMA JSON
Mengonversi koordinat 3D ke orientasi telapak `SO(3)` bebas-gimbal dan sudut fleksi jari anatomis:

```bash
# Dari file biner .pose (sign-language-processing / pose-format)
python pose_to_slma_json.py --input sample.pose --sign halo --lang bisindo

# Dari dataset landmark BISINDO Mendeley (DOI: 10.17632/yzhzkzbnmw.3, CC BY 4.0)
python pose_to_slma_json.py --input "Terima Kasih_001.npy" --sign terima_kasih --lang bisindo

# Dari video lokal -> ekstrak MediaPipe -> konversi SLMA JSON
python sign_mocap_extractor.py --input video_salam.mp4 --output motion_salam.json
python pose_to_slma_json.py --input motion_salam.json --sign salam --lang bisindo
```

### 4. Jalur Presisi Huruf Eja A–Z: Blender Pose Library -> SLMA JSON
Buka `web/public/avatars/rian_rigged.glb` di Blender, atur keyframe pose 2 tangan untuk A–Z di frame 1..26, lalu ekspor sekaligus:

```bash
blender bisindo_alphabet.blend --background --python blender_export_slma_pose.py -- ^
  --frame-map "A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,I:9,J:10,K:11,L:12,M:13,N:14,O:15,P:16,Q:17,R:18,S:19,T:20,U:21,V:22,W:23,X:24,Y:25,Z:26" ^
  --lang bisindo --static
```

---

## Verifikasi Sintaks Python

```bash
python -m py_compile slma_rig_utils.py glb_to_slma_json.py smplx_to_slma_json.py pose_to_slma_json.py
```
