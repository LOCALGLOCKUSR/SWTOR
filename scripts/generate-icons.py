#!/usr/bin/env python3
"""Generate original Holocom presence icons. These are not official game assets."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[1] / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

STYLES = {
    "sorcier": ("SO", "#7c3aed"),
    "assassin": ("AS", "#6d28d9"),
    "ravageur": ("RA", "#b91c1c"),
    "maraudeur": ("MA", "#dc2626"),
    "mercenaire": ("ME", "#c2410c"),
    "specialiste": ("SP", "#ea580c"),
    "agent-secret": ("AG", "#0f766e"),
    "tireur-elite": ("TE", "#115e59"),
    "erudit": ("ER", "#1d4ed8"),
    "ombre": ("OM", "#1e40af"),
    "gardien": ("GA", "#0369a1"),
    "sentinelle": ("SE", "#0284c7"),
    "commando": ("CO", "#b45309"),
    "avant-garde": ("AV", "#a16207"),
    "malfrat": ("MF", "#4d7c0f"),
    "franc-tireur": ("FT", "#3f6212"),
}

OTHER = {
    "holocom": ("H", "#d6b25e"),
    "empire": ("EM", "#b91c1c"),
    "republic": ("RE", "#1d4ed8"),
    "tank": ("TK", "#64748b"),
    "heal": ("SO", "#16a34a"),
    "dps": ("DP", "#d97706"),
    "combat": ("CB", "#dc2626"),
    "idle": ("OK", "#16a34a"),
    "dead": ("KO", "#7f1d1d"),
    "unknown": ("SW", "#d6b25e"),
}


def font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ):
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def draw_icon(path: Path, label: str, color: str) -> None:
    image = Image.new("RGBA", (1024, 1024), "#0b1020")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((48, 48, 976, 976), radius=180, fill="#12182b", outline=color, width=28)
    draw.ellipse((292, 210, 732, 650), outline=color, width=22)
    text_font = font(168 if len(label) < 3 else 140)
    bbox = draw.textbbox((0, 0), label, font=text_font)
    width = bbox[2] - bbox[0]
    height = bbox[3] - bbox[1]
    draw.text(((1024 - width) / 2, 390 - height / 2), label, font=text_font, fill="#f8fafc")
    image.save(path, "PNG")


def main() -> None:
    for name, (label, color) in {**STYLES, **OTHER}.items():
        draw_icon(OUT / f"{name}.png", label, color)
    print(f"wrote {len(STYLES) + len(OTHER)} icons to {OUT}")


if __name__ == "__main__":
    main()
