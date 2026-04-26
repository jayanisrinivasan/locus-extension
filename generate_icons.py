#!/usr/bin/env python3
from PIL import Image, ImageDraw
import math

def draw_locus_icon(size):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    cx, cy = size / 2, size / 2
    pad = size * 0.06

    # White background circle with light border
    r = size / 2 - pad
    draw.ellipse(
        [cx - r, cy - r, cx + r, cy + r],
        fill=(255, 255, 255, 255),
        outline=(210, 205, 200, 255),
        width=max(1, int(size * 0.03))
    )

    # Draw concentric arcs (fingerprint rings) in muted blue
    ring_color = (37, 99, 235, 200)  # #2563eb
    num_rings = 4
    for i in range(num_rings):
        ring_r = r * (0.82 - i * 0.18)
        if ring_r < size * 0.08:
            continue
        lw = max(1, int(size * 0.055 - i * size * 0.008))
        # Draw arc segments (not full circle — fingerprint style)
        segments = 6 - i
        for j in range(segments):
            start = (j / segments) * 360 + i * 15
            end = start + (360 / segments) * 0.72
            bbox = [cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r]
            draw.arc(bbox, start=start, end=end, fill=ring_color, width=lw)

    # Center dot
    dot_r = max(2, size * 0.07)
    draw.ellipse(
        [cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r],
        fill=(28, 25, 23, 255)  # #1c1917
    )

    # Cross hairs — thin, dark
    arm = r * 0.28
    gap = r * 0.12
    lw2 = max(1, int(size * 0.04))
    dark = (28, 25, 23, 200)

    draw.line([(cx, cy - r * 0.9), (cx, cy - gap)], fill=dark, width=lw2)
    draw.line([(cx, cy + gap), (cx, cy + r * 0.9)], fill=dark, width=lw2)
    draw.line([(cx - r * 0.9, cy), (cx - gap, cy)], fill=dark, width=lw2)
    draw.line([(cx + gap, cy), (cx + r * 0.9, cy)], fill=dark, width=lw2)

    return img

import os
os.makedirs("icons", exist_ok=True)

for size in [16, 48, 128]:
    icon = draw_locus_icon(size)
    icon.save(f"icons/icon{size}.png")
    print(f"Generated icons/icon{size}.png")

print("Done.")
