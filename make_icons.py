#!/usr/bin/env python3
"""
Generate BitM Shield extension icons.
Creates three PNGs (16, 48, 128 px) in icons/.
Requires Pillow: pip install Pillow
"""

import os
import math

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    print("Pillow not found — install it: pip install Pillow")
    raise

OUT = os.path.join(os.path.dirname(__file__), 'icons')
os.makedirs(OUT, exist_ok=True)

# Brand palette
RED    = (220, 38,  38)   # Tailwind red-600
DARK   = (127, 29,  29)   # Tailwind red-900
WHITE  = (255, 255, 255)
TRANS  = (0,   0,   0,  0)

def draw_shield(size):
    """Draw a shield icon at the given pixel size."""
    img = Image.new('RGBA', (size, size), TRANS)
    d   = ImageDraw.Draw(img)

    pad  = max(1, size // 10)
    w, h = size - pad * 2, size - pad * 2
    ox, oy = pad, pad

    # Shield path approximation with rounded top and pointed bottom
    # Drawn as a polygon: top-left arc → top-right → sides → point at bottom
    pts = []
    # Top half (rounded) — approximate arc with polyline
    cx = ox + w // 2
    top_arc_r = w // 2
    top_arc_cy = oy + top_arc_r
    for angle in range(180, 361, 5):
        r   = math.radians(angle)
        pts.append((cx + top_arc_r * math.cos(r),
                     top_arc_cy + top_arc_r * math.sin(r)))
    # Right side down to point
    pts.append((ox + w, oy + h * 0.55))
    # Bottom point
    pts.append((cx, oy + h))
    # Left side up
    pts.append((ox, oy + h * 0.55))

    d.polygon(pts, fill=RED)

    # Inner highlight — slightly smaller, lighter shade
    inset = max(1, size // 16)
    inner = [(x + inset if x < cx else x - inset,
              y + inset) for x, y in pts[:-1]]
    inner.append((cx, oy + h - inset * 3))
    # Skip inner fill for small sizes (too noisy at 16 px)
    if size >= 48:
        d.polygon(inner, fill=DARK)

    # "S" letter for Shield / Shield logo — use a bold checkmark at small sizes
    if size >= 48:
        font_size = size // 3
        try:
            font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', font_size)
        except Exception:
            font = ImageFont.load_default()
        text = '🛡' if size >= 128 else 'S'
        # Centre the text
        bbox = d.textbbox((0, 0), text, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        tx = (size - tw) // 2 - bbox[0]
        ty = (size - th) // 2 - bbox[1] - size // 12
        d.text((tx, ty), text, fill=WHITE, font=font)
    else:
        # 16 px — just a white dot in the middle of the shield
        r = max(2, size // 8)
        d.ellipse([cx - r, oy + h // 3 - r, cx + r, oy + h // 3 + r], fill=WHITE)

    return img


for px in (16, 48, 128):
    path = os.path.join(OUT, f'icon{px}.png')
    img  = draw_shield(px)
    img.save(path, 'PNG')
    print(f'  created {path}')

print('Done — icons ready in icons/')
