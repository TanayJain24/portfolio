"""
Turn public/me.jpg into the hero's point cloud (scripts/portrait-cloud/portrait-points.raw.bin;
scripts/pack-portrait-cloud.mjs then packs it into public/hero/ for the web).

Same idea as the ROV pipeline (pngTo3DPointCloud): MiDaS monocular depth ->
back-project every pixel -> coloured point cloud. Extra steps for the web:
  1. segment the person from the backdrop (colour key on the flat studio
     background + MiDaS depth threshold, keep the largest blob, close holes),
  2. soft edge falloff so the silhouette dissolves instead of ending in a wall,
  3. importance-sample ~45k points (denser on the face, thinner toward the
     bottom of the suit), jittered sub-pixel so there is no visible grid,
  4. quantise: Int16 xyz + Uint8 rgb, interleaved per point.

Binary layout (little endian), N = file_size / 9:
  [N * 3 * int16 positions][N * 3 * uint8 colours]
  position = int16 / 32767 * meta.scale  (scene units, head ~1.6 tall)
Meta (count, scale, bounds) goes next to it as portrait-points.raw.json.

Rerun (any Python env with torch + timm + opencv + numpy; the ROV venv works):
  ~/TanayJain/TanayCoding/ROV/pngTo3DPointCloud/venv310/bin/python \
      scripts/make-portrait-cloud.py --work /tmp/portrait-cloud
  node scripts/pack-portrait-cloud.mjs
The depth map is cached in --work, so tweaking sampling is fast after the
first run. MiDaS weights load from torch hub (~/.cache/torch/hub).
"""

import argparse
import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent


def midas_depth(img_rgb: np.ndarray, model_name: str) -> np.ndarray:
    import torch

    hub_repo = Path.home() / ".cache/torch/hub/intel-isl_MiDaS_master"
    if hub_repo.exists():  # offline: use the cached hub checkout
        midas = torch.hub.load(str(hub_repo), model_name, source="local")
        transforms = torch.hub.load(str(hub_repo), "transforms", source="local")
    else:
        midas = torch.hub.load("intel-isl/MiDaS", model_name)
        transforms = torch.hub.load("intel-isl/MiDaS", "transforms")
    midas.eval()
    t = transforms.small_transform if model_name.lower().endswith("small") else transforms.dpt_transform
    with torch.no_grad():
        pred = midas(t(img_rgb))
        pred = torch.nn.functional.interpolate(
            pred.unsqueeze(1), size=img_rgb.shape[:2], mode="bicubic", align_corners=False
        ).squeeze()
    return pred.cpu().numpy().astype(np.float32)  # inverse relative depth: bigger = nearer


def person_mask(img_rgb: np.ndarray, disp: np.ndarray) -> np.ndarray:
    h, w = disp.shape
    lab = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    # Backdrop colour from the top corners (plain studio wall).
    patches = np.concatenate([lab[: h // 12, : w // 10].reshape(-1, 3), lab[: h // 12, -w // 10 :].reshape(-1, 3)])
    bg = np.median(patches, axis=0)
    dist = np.linalg.norm(lab - bg, axis=2)
    colour_fg = dist > 18

    d = (disp - disp.min()) / (np.ptp(disp) + 1e-6)
    bg_depth = np.median(d[~colour_fg]) if (~colour_fg).any() else 0.0
    depth_fg = d > bg_depth + 0.06

    m = (colour_fg & depth_fg).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lbl, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    if n > 1:
        biggest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        m = (lbl == biggest).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    # fill interior holes
    flood = m.copy()
    cv2.floodFill(flood, np.zeros((h + 2, w + 2), np.uint8), (0, 0), 1)
    m = m | (1 - flood)
    return m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--image", default=str(ROOT / "public/me.jpg"))
    ap.add_argument("--out", default=str(ROOT / "scripts/portrait-cloud/portrait-points.raw.bin"))
    ap.add_argument("--work", default="/tmp/portrait-cloud", help="cache dir for depth + debug images")
    ap.add_argument("--model", default="DPT_Large")
    ap.add_argument("--points", type=int, default=42000)
    ap.add_argument("--depth-scale", type=float, default=0.45, help="z extent relative to head-to-chest height")
    ap.add_argument("--relief", type=float, default=1.2, help="local depth detail boost")
    ap.add_argument("--crop", type=float, default=0.86, help="fraction of image height kept (suit fades out by here)")
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()

    work = Path(args.work)
    work.mkdir(parents=True, exist_ok=True)
    img = cv2.cvtColor(cv2.imread(args.image), cv2.COLOR_BGR2RGB)
    h, w = img.shape[:2]

    cache = work / f"depth-{args.model}.npy"
    if cache.exists():
        disp = np.load(cache)
    else:
        disp = midas_depth(img, args.model)
        np.save(cache, disp)
    cv2.imwrite(str(work / "depth.png"), cv2.normalize(disp, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8))

    mask = person_mask(img, disp)
    cv2.imwrite(str(work / "mask.png"), mask * 255)

    # Edge falloff: distance from silhouette (px) -> 0..1 density weight.
    edge = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    edge_w = np.clip(edge / 28.0, 0, 1) ** 0.8
    # The suit runs off the photo's left/right edges; fade those too so the
    # shoulders don't end in a straight vertical cut.
    xs = np.arange(w)[None, :]
    border = np.clip(np.minimum(xs, w - 1 - xs) / (0.16 * w), 0, 1) ** 1.2
    edge_w = edge_w * np.broadcast_to(border, (h, w))

    # Smooth the depth inside the mask (MiDaS is noisy on fabric / hair).
    disp_s = cv2.bilateralFilter(disp, 9, float(np.ptp(disp) * 0.05), 7)
    fg = disp_s[mask > 0]
    lo, hi = np.percentile(fg, 2), np.percentile(fg, 99.5)
    dn = np.clip((disp_s - lo) / (hi - lo), 0, 1)
    # MiDaS gets the big shapes right but flattens the face; add back some
    # local relief (nose, brow, eye sockets) with a high-pass of the disparity.
    detail = dn - cv2.GaussianBlur(dn, (0, 0), 22)
    dn = dn + args.relief * detail

    # Density: favour the face/hair (upper 55%), thin out the suit toward the bottom,
    # plus a little extra on luminance edges so eyes/brows/mouth read clearly.
    ys = np.linspace(0, 1, h)[:, None]
    # the suit dissolves toward the crop line (keeps the head the hero of the frame)
    vertical = (1.0 - np.clip((ys - 0.52) / (args.crop - 0.52), 0, 1)) ** 1.6
    vertical = np.broadcast_to(vertical, (h, w))
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    grad = cv2.GaussianBlur(np.hypot(cv2.Sobel(gray, cv2.CV_32F, 1, 0), cv2.Sobel(gray, cv2.CV_32F, 0, 1)), (0, 0), 2)
    grad = np.clip(grad / (np.percentile(grad[mask > 0], 95) + 1e-6), 0, 1)
    weight = mask * edge_w * vertical * (0.65 + 0.6 * grad)
    p = weight.ravel().astype(np.float64)
    p /= p.sum()

    rng = np.random.default_rng(args.seed)
    idx = rng.choice(p.size, size=args.points, replace=False, p=p)
    py, px = np.divmod(idx, w)
    jx = px + rng.random(args.points) - 0.5
    jy = py + rng.random(args.points) - 0.5

    # Scene coordinates: centred on the head, y up. Head-to-chest ~ 2 units.
    unit = h / 2.0
    cx, cy = w / 2.0, h * 0.42
    x = (jx - cx) / unit
    y = -(jy - cy) / unit
    z = (dn[py, px] - 0.5) * args.depth_scale * 2
    # Points on the silhouette edge sink back a little so the rim curves away.
    z -= (1 - edge_w[py, px]) * 0.08

    cols = img[py, px].astype(np.uint8)

    pos = np.stack([x, y, z], 1).astype(np.float32)
    scale = float(np.abs(pos).max()) * 1.0001
    q = np.round(pos / scale * 32767).astype("<i2")

    # Sort by depth-ish random so partial loads still look even (not needed, but cheap).
    order = rng.permutation(args.points)
    q, cols = q[order], cols[order]

    # Debug preview: front and side orthographic splats.
    prev = np.full((600, 900, 3), 240, np.uint8)
    for k, (a, b, ox) in enumerate([(0, 1, 150), (2, 1, 450), (0, 1, 750)]):
        P = pos.copy()
        if k == 2:  # 35 degree yaw
            th = np.radians(35)
            P[:, 0], P[:, 2] = pos[:, 0] * np.cos(th) + pos[:, 2] * np.sin(th), -pos[:, 0] * np.sin(th) + pos[:, 2] * np.cos(th)
        u = (ox + P[:, a] * 200).astype(int)
        v = (300 - P[:, b] * 200).astype(int)
        ok = (u >= 0) & (u < 900) & (v >= 0) & (v < 600)
        prev[v[ok], u[ok]] = cols[ok][:, ::-1] if False else cols[ok]
    cv2.imwrite(str(work / "preview.png"), cv2.cvtColor(prev, cv2.COLOR_RGB2BGR))

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with open(out, "wb") as f:
        f.write(q.tobytes())
        f.write(cols.tobytes())
    meta = {
        "count": int(args.points),
        "scale": round(scale, 6),
        "layout": "int16 xyz[count] then uint8 rgb[count]",
        "bounds": {k: [round(float(v.min()), 3), round(float(v.max()), 3)] for k, v in zip("xyz", pos.T)},
        "source": "public/me.jpg -> MiDaS " + args.model,
    }
    out.with_suffix(".json").write_text(json.dumps(meta, indent=2) + "\n")
    print(f"wrote {out} ({out.stat().st_size / 1024:.1f} KB), {args.points} pts, scale {scale:.4f}")


if __name__ == "__main__":
    main()
