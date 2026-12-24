"""Renders the wax seal art in public/wax-seal: one pressed seal per letter and
digit, the wax before it is pressed, and the brass stamp.

Run from the repo root: python apps/web/scripts/render-wax-seals.py
Needs numpy and Pillow.
"""

import string
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

WEB = Path(__file__).resolve().parent.parent
OUT = WEB / "public" / "wax-seal"
FONT = WEB / "src" / "lib" / "og" / "fonts" / "Allo-SemiBold.otf"
N = 768
SAVED = 288
WELL = 0.61

axis = (np.arange(N) + 0.5) / N * 2 - 1
X, Y = np.meshgrid(axis, axis)
RHO, THETA = np.hypot(X, Y), np.arctan2(Y, X)


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(img, sigma):
    """Gaussian blur; sigma as a share of the half width."""
    f = np.fft.fftfreq(N) * N / 2
    fx, fy = np.meshgrid(f, f)
    kernel = np.exp(-2 * (np.pi * sigma) ** 2 * (fx**2 + fy**2))
    return np.real(np.fft.ifft2(np.fft.fft2(img) * kernel))


def noise(seed, sigma):
    n = blur(np.random.default_rng(seed).standard_normal((N, N)), sigma)
    return n / np.abs(n).max()


def outline():
    """Wax spreads unevenly: a few soft lobes and one longer run."""
    r = 0.87 + 0.026 * np.sin(3 * THETA + 0.6) + 0.02 * np.sin(5 * THETA + 2.1)
    r += 0.013 * np.sin(8 * THETA + 4.0) + 0.008 * np.sin(13 * THETA + 1.0)
    return r + 0.055 * np.exp(-(((THETA - 1.05) / 0.2) ** 2))


def shade(height, ramp, gloss, tight):
    gy, gx = np.gradient(height, 2 / N)
    nz = 1 / np.sqrt(gx**2 + gy**2 + 1)
    nx, ny = -gx * nz, -gy * nz
    light = np.array([-0.48, -0.62, 0.62])
    light /= np.linalg.norm(light)
    diffuse = np.clip(nx * light[0] + ny * light[1] + nz * light[2], 0, 1)
    half = light + np.array([0, 0, 1])
    half /= np.linalg.norm(half)
    spec = np.clip(nx * half[0] + ny * half[1] + nz * half[2], 0, 1)
    # Creases gather shade; edges that stand proud catch a little light.
    crease = np.clip((blur(height, 0.045) - height) * 2.6, -0.25, 0.6)
    tone = np.clip(diffuse * 0.98 - crease * 0.55, 0, 1)
    stops = np.linspace(0, 1, len(ramp))
    rgb = np.stack(
        [np.interp(tone, stops, [c[i] for c in ramp]) for i in range(3)], -1
    )
    shine = gloss * spec**22 + tight * spec**110
    return rgb + (255 - rgb) * np.clip(shine, 0, 1)[..., None] * [1, 0.9, 0.86]


WAX = [(38, 4, 10), (92, 12, 22), (146, 24, 34), (178, 36, 44), (206, 62, 64)]
BRASS = [(54, 32, 8), (122, 80, 28), (190, 142, 66), (226, 184, 104), (250, 222, 158)]


def save(rgb, alpha, name):
    rgba = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 1) * 255])
    # Shrink with colour multiplied by alpha, or the edge picks up a dark line.
    rgba[..., :3] *= rgba[..., 3:] / 255
    bands = [
        Image.fromarray(rgba[..., i].astype("float32"), "F").resize(
            (SAVED, SAVED), Image.LANCZOS
        )
        for i in range(4)
    ]
    small = np.dstack([np.asarray(b) for b in bands])
    small[..., :3] /= np.maximum(small[..., 3:] / 255, 1e-3)
    Image.fromarray(np.clip(small, 0, 255).astype("uint8"), "RGBA").save(
        OUT / f"{name}.webp", quality=82, method=6
    )


def dome(depth, width):
    return np.sqrt(np.clip(1 - (1 - np.clip(depth / width, 0, 1)) ** 2, 0, 1))


def mark_mask(char):
    big = Image.new("L", (N, N), 0)
    draw = ImageDraw.Draw(big)
    if char is None:
        # Names in other scripts get a four-point star.
        t = np.linspace(0, 2 * np.pi, 400, endpoint=False)
        r = 0.36 * N / 2 / (np.abs(np.cos(t)) ** 0.62 + np.abs(np.sin(t)) ** 0.62) ** 1.6
        r *= 1.12
        draw.polygon([(N / 2 + a * np.cos(b), N / 2 + a * np.sin(b)) for a, b in zip(r, t)], fill=255)
    else:
        font = ImageFont.truetype(str(FONT), int(N * 0.5))
        x0, y0, x1, y1 = draw.textbbox((0, 0), char, font=font)
        draw.text(((N - x0 - x1) / 2, (N - y0 - y1) / 2), char, font=font, fill=255)
    return np.asarray(big) / 255


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    depth = outline() - RHO
    alpha = smooth(-0.004, 0.006, depth)
    grain = 0.0032 * noise(3, 0.02)
    folds = 0.045 * noise(7, 0.11)

    poured = 0.2 * dome(depth, 0.42) + folds * 0.7
    save(shade(poured, WAX, 0.34, 0.5), alpha, "poured")

    pressed = 0.13 * dome(depth, 0.15) + folds * smooth(WELL, 0.72, RHO)
    pressed += 0.03 * np.exp(-(((RHO - WELL - 0.05) / 0.035) ** 2))
    pressed -= 0.085 * (1 - smooth(WELL - 0.022, WELL + 0.022, RHO))
    pressed += 0.016 * np.exp(-(((RHO - 0.53) / 0.011) ** 2)) + grain
    for char in [*string.ascii_uppercase, *string.digits, None]:
        mask = mark_mask(char)
        raised = 0.05 * blur(mask, 0.012) + 0.012 * blur(mask, 0.03)
        rgb = shade(pressed + raised, WAX, 0.26, 0.4)
        # Rubbed a little lighter on top, so it reads at 32px.
        rgb += (255 - rgb) * 0.2 * blur(mask, 0.006)[..., None] * [1, 0.72, 0.68]
        save(rgb, alpha, (char or "star").lower())

    # The stamp from above: a turned brass collar with a round handle.
    edge = 0.72 - RHO
    stamp = 0.07 * dome(edge, 0.07) - 0.03 * np.exp(-(((RHO - 0.56) / 0.018) ** 2))
    stamp += 0.3 * dome(0.4 - RHO, 0.4)
    sweep = 0.5 + 0.5 * np.cos(2 * (THETA + 0.75))
    brushed = 0.86 + 0.2 * sweep**3 * (RHO > 0.4)
    save(shade(stamp, BRASS, 0.3, 0.7) * brushed[..., None], smooth(-0.004, 0.006, edge), "stamp")


main()
