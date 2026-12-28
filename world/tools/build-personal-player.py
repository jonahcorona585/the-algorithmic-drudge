#!/usr/bin/env python3
"""Build an articulated, depth-shaped player from an authorized transparent standing illustration.

Usage: python3 build-personal-player.py standing.webp output-prefix
Requires Pillow, numpy and scipy. The source is never copied by this script.
The output atlas contains the supplied front and a simplified shaded rear.
"""
import math
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

source, prefix = Path(sys.argv[1]), Path(sys.argv[2])
image = Image.open(source).convert("RGBA")
rgba = np.asarray(image).copy()
h, w = rgba.shape[:2]
if h < 100 or w < 30 or np.min(rgba[:, :, 3]) > 50:
    raise SystemExit("A full-body transparent image is required")
scale = 1.76 / h
mask = rgba[:, :, 3] >= 128
distance = distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1] * scale

# Rear colors follow the original clothing. Use smooth illumination and a
# restrained fabric grain without repeating the face or chest lettering.
back = np.empty_like(rgba)
rng = np.random.default_rng(585)
yy, xx = np.mgrid[0:h, 0:w]
colors = np.zeros((h, 3), dtype=float)
for y in range(h):
    if y < h * .105:
        colors[y] = (160, 107, 49)
    elif y < h * .15:
        colors[y] = (112, 76, 44)
    elif y < h * .515:
        colors[y] = (175, 111, 52)
    elif y < h * .875:
        colors[y] = (58, 77, 92)
    else:
        colors[y] = (155, 106, 54)
# Match the broad lighting of the original while avoiding text/face details.
shade = .84 + .17 * np.sin(np.pi * np.clip(xx / w, 0, 1))
grain = rng.normal(0, 2.1, (h, w)) + 1.2 * np.sin(yy * 2.1 + xx * .7)
back[:, :, :3] = np.clip(colors[:, None, :] * shade[:, :, None] + grain[:, :, None], 0, 255)
back[:, :, 3] = rgba[:, :, 3]
tile = 1
while tile < w + 16:
    tile *= 2
height = math.ceil((h + 16) / 16) * 16
atlas = Image.new("RGBA", (tile * 2, height))
atlas.paste(image, (8, 8))
atlas.paste(Image.fromarray(back), (tile + 8, 8))
prefix.parent.mkdir(parents=True, exist_ok=True)
atlas.save(str(prefix) + ".webp", "WEBP", quality=93, method=6)

# Two depth-shaped shells meet at the silhouette. Alpha testing preserves
# fine edges and the space between the legs, including during articulation.
nx, ny = 64, 176
vertices, uv, indices = [], [], []
for side in (1, -1):
    for iy in range(ny + 1):
        y = (h - 1) * iy / ny
        for ix in range(nx + 1):
            x = (w - 1) * ix / nx
            d = float(distance[round(y), round(x)])
            radius = .12 if y < h * .53 else .082
            t = min(1., max(0., (d - .003) / radius))
            depth = radius * math.sqrt(max(0., 1. - (1. - t) ** 2))
            vertices.append(((x - w / 2) * scale, (h - y) * scale, side * depth))
            uv.append(((x + 8 + (0 if side == 1 else tile) + .5) / (2 * tile),
                       1 - (y + 8 + .5) / height))
stride = nx + 1
shell = stride * (ny + 1)
for iy in range(ny):
    for ix in range(nx):
        a = iy * stride + ix
        # Skip cells far outside the image, keeping a small edge margin.
        x0, x1 = int((w-1)*ix/nx), int((w-1)*(ix+1)/nx)+1
        y0, y1 = int((h-1)*iy/ny), int((h-1)*(iy+1)/ny)+1
        if not mask[y0:y1+1, x0:x1+1].any():
            continue
        b, c, d = a + 1, a + stride, a + stride + 1
        indices.extend((a, c, b, b, c, d))
        indices.extend((a+shell, b+shell, c+shell, b+shell, d+shell, c+shell))
v = np.asarray(vertices, dtype="<f4")
u = np.asarray(uv, dtype="<f4")
i = np.asarray(indices, dtype="<u4")
with open(str(prefix) + ".mesh", "wb") as f:
    f.write(struct.pack("<4sII", b"HSM1", len(v), len(i)))
    f.write(v.tobytes())
    f.write(u.tobytes())
    f.write(i.tobytes())
print(f"Built {prefix.name}: {len(v)} vertices, {len(i)//3} triangles")
