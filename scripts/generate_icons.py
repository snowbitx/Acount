#!/usr/bin/env python3
"""Generate Acount application icons."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
SCALE = 4
SIZE = 1024


def lerp(start, end, ratio):
    return tuple(round(a + (b - a) * ratio) for a, b in zip(start, end))


def render_icon():
    canvas_size = SIZE * SCALE
    image = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    gradient = Image.new("RGBA", (canvas_size, canvas_size))
    gradient_pixels = gradient.load()
    start = (24, 35, 82)
    end = (92, 112, 246)

    for y in range(canvas_size):
        for x in range(canvas_size):
            ratio = min(1.0, max(0.0, (x * 0.45 + y * 0.55) / canvas_size))
            r, g, b = lerp(start, end, ratio)
            gradient_pixels[x, y] = (r, g, b, 255)

    mask = Image.new("L", (canvas_size, canvas_size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (36 * SCALE, 36 * SCALE, 988 * SCALE, 988 * SCALE),
        radius=228 * SCALE,
        fill=255,
    )
    image.paste(gradient, (0, 0), mask)

    glow = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    glow_draw.ellipse(
        (520 * SCALE, -160 * SCALE, 1220 * SCALE, 540 * SCALE),
        fill=(136, 220, 255, 82),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(90 * SCALE))
    image.alpha_composite(Image.composite(glow, Image.new("RGBA", glow.size), mask))

    draw = ImageDraw.Draw(image)
    white = (250, 252, 255, 255)
    cyan = (148, 233, 255, 255)
    navy = (24, 37, 88, 255)

    # Padlock shackle
    draw.arc(
        (352 * SCALE, 250 * SCALE, 672 * SCALE, 570 * SCALE),
        start=180,
        end=360,
        fill=white,
        width=72 * SCALE,
    )
    draw.rounded_rectangle(
        (352 * SCALE, 410 * SCALE, 424 * SCALE, 560 * SCALE),
        radius=36 * SCALE,
        fill=white,
    )
    draw.rounded_rectangle(
        (600 * SCALE, 410 * SCALE, 672 * SCALE, 560 * SCALE),
        radius=36 * SCALE,
        fill=white,
    )

    # Lock body
    draw.rounded_rectangle(
        (250 * SCALE, 480 * SCALE, 774 * SCALE, 826 * SCALE),
        radius=96 * SCALE,
        fill=white,
    )
    draw.ellipse(
        (462 * SCALE, 584 * SCALE, 562 * SCALE, 684 * SCALE),
        fill=navy,
    )
    draw.rounded_rectangle(
        (492 * SCALE, 648 * SCALE, 532 * SCALE, 756 * SCALE),
        radius=20 * SCALE,
        fill=navy,
    )

    # Small verification dot
    draw.ellipse(
        (754 * SCALE, 170 * SCALE, 858 * SCALE, 274 * SCALE),
        fill=cyan,
    )

    return image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def main():
    BUILD.mkdir(parents=True, exist_ok=True)
    icon = render_icon()
    icon.save(BUILD / "icon.png")

    icon.save(
        BUILD / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    icon.save(BUILD / "icon.icns", format="ICNS")
    print("Generated build/icon.png, build/icon.ico, build/icon.icns")


if __name__ == "__main__":
    main()
