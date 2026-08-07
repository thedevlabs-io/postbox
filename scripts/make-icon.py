#!/usr/bin/env python3
# ABOUTME: Regenerates media/icon.png — the marketplace icon — with a real alpha channel.
# ABOUTME: macOS qlmanage flattens SVGs onto white, so the mark is drawn here instead.
#
# Geometry mirrors media/logo.svg (128x128 viewBox); keep the two in step.
# Usage: python3 scripts/make-icon.py   (needs Pillow, dev-only — not a runtime dep)

from PIL import Image, ImageDraw

SCALE = 8           # supersample, then downscale for clean antialiasing
SIZE = 128
S = SIZE * SCALE

INK = (14, 14, 16, 255)          # thedevlabs near-black
ORANGE_A = (244, 124, 32)        # #f47c20
ORANGE_B = (217, 102, 12)        # #d9660c
BONE = (244, 243, 241)           # #f4f3f1

STROKE = 9 * SCALE


def px(v):
    return int(v * SCALE)


def gradient(from_x, to_x, start, end, start_alpha, end_alpha):
    """Horizontal gradient across the full canvas, sampled between two x stops."""
    img = Image.new("RGBA", (S, S))
    pixels = img.load()
    span = max(px(to_x) - px(from_x), 1)
    for x in range(S):
        t = min(max((x - px(from_x)) / span, 0.0), 1.0)
        colour = tuple(round(start[i] + (end[i] - start[i]) * t) for i in range(3))
        alpha = round(start_alpha + (end_alpha - start_alpha) * t)
        for y in range(S):
            pixels[x, y] = (*colour, alpha)
    return img


def arrow(mask_draw, shaft, head):
    """A shaft plus a chevron, with discs at the joins to fake round caps."""
    mask_draw.line(shaft, fill=255, width=STROKE)
    mask_draw.line(head, fill=255, width=STROKE)
    radius = STROKE // 2
    for x, y in list(shaft) + list(head):
        mask_draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=255)


def scaled(points):
    return [(px(x), px(y)) for x, y in points]


canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
draw = ImageDraw.Draw(canvas)

# Rounded tile, and a hairline edge so it reads on a dark marketplace background.
draw.rounded_rectangle((px(4), px(4), px(124), px(124)), radius=px(26), fill=INK)
draw.rounded_rectangle(
    (px(4), px(4), px(124), px(124)),
    radius=px(26),
    outline=(244, 243, 241, 18),
    width=max(SCALE // 2, 1),
)

# Request going out.
out_mask = Image.new("L", (S, S), 0)
arrow(
    ImageDraw.Draw(out_mask),
    scaled([(28, 44), (92, 44)]),
    scaled([(76, 28), (92, 44), (76, 60)]),
)
canvas.paste(gradient(24, 104, ORANGE_A, ORANGE_B, 255, 255), (0, 0), out_mask)

# Response coming back — dimmer, and fading to bone so the pair reads as a round trip.
back_mask = Image.new("L", (S, S), 0)
arrow(
    ImageDraw.Draw(back_mask),
    scaled([(100, 84), (36, 84)]),
    scaled([(52, 68), (36, 84), (52, 100)]),
)
canvas.paste(gradient(24, 104, BONE, ORANGE_A, 217, 140), (0, 0), back_mask)

canvas.resize((SIZE, SIZE), Image.LANCZOS).save("media/icon.png")
print("wrote media/icon.png")
