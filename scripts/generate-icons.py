#!/usr/bin/env python3
"""Original Holocom emblems. These are not official Star Wars or SWTOR assets."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[1] / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

STYLES = {
    "sorcier": ("lightning", "#7c3aed", "#1e1033"),
    "assassin": ("blades", "#8b5cf6", "#1a1030"),
    "ravageur": ("saber", "#dc2626", "#2a0d0d"),
    "maraudeur": ("twin", "#ef4444", "#2a0c0c"),
    "mercenaire": ("rocket", "#ea580c", "#2a1408"),
    "specialiste": ("shield", "#f97316", "#2a1208"),
    "agent-secret": ("scope", "#14b8a6", "#06221f"),
    "tireur-elite": ("rifle", "#2dd4bf", "#06211e"),
    "erudit": ("staff", "#3b82f6", "#0b1730"),
    "ombre": ("crescent", "#60a5fa", "#0b1730"),
    "gardien": ("guard", "#0ea5e9", "#082033"),
    "sentinelle": ("twin", "#38bdf8", "#082033"),
    "commando": ("cannon", "#f59e0b", "#2a1c06"),
    "avant-garde": ("bulwark", "#eab308", "#2a2206"),
    "malfrat": ("pistol", "#84cc16", "#142006"),
    "franc-tireur": ("crosshair", "#a3e635", "#142006"),
}

DISCIPLINES = {
    "eclairs": "sorcier",
    "folie": "sorcier",
    "corruption": "sorcier",
    "haine": "assassin",
    "obscurite": "assassin",
    "tromperie": "assassin",
    "vengeance": "ravageur",
    "immortalite": "ravageur",
    "rage": "ravageur",
    "annihilation": "maraudeur",
    "carnage": "maraudeur",
    "fureur": "maraudeur",
    "arsenal": "mercenaire",
    "artillerie-novatrice": "mercenaire",
    "garde-du-corps": "mercenaire",
    "technicien-du-bouclier": "specialiste",
    "pyrotechnie": "specialiste",
    "prototype-avance": "specialiste",
    "dissimulation": "agent-secret",
    "letalite": "agent-secret",
    "medecine": "agent-secret",
    "tir-a-distance": "tireur-elite",
    "ingenierie": "tireur-elite",
    "virulence": "tireur-elite",
    "telekinesie": "erudit",
    "equilibre": "erudit",
    "protection": "erudit",
    "infiltration": "ombre",
    "combat-cinetique": "ombre",
    "serenite": "ombre",
    "focus": "gardien",
    "vigilance": "gardien",
    "defense": "gardien",
    "combat": "sentinelle",
    "surveillance": "sentinelle",
    "concentration": "sentinelle",
    "artillerie": "commando",
    "assaut": "commando",
    "medecine-de-guerre": "commando",
    "plasmatechnie": "avant-garde",
    "maitrise-du-bouclier": "avant-garde",
    "tactique": "avant-garde",
    "bagarre": "malfrat",
    "crapule": "malfrat",
    "chirurgie": "malfrat",
    "tir-de-precision": "franc-tireur",
    "sabotage": "franc-tireur",
    "combat-deloyal": "franc-tireur",
}


def font(size: int):
    path = Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
    if path.exists():
        return ImageFont.truetype(str(path), size)
    return ImageFont.load_default()


def base(fill: str, accent: str) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    image = Image.new("RGBA", (1024, 1024), fill)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((36, 36, 988, 988), radius=160, outline=accent, width=28)
    draw.ellipse((196, 196, 828, 828), outline=accent, width=16)
    return image, draw


def emblem(draw: ImageDraw.ImageDraw, kind: str, color: str) -> None:
    c = color
    if kind == "lightning":
        draw.polygon([(560, 250), (430, 520), (530, 520), (460, 780), (640, 470), (530, 470)], fill=c)
    elif kind == "blades":
        draw.polygon([(360, 760), (500, 250), (540, 270), (410, 780)], fill=c)
        draw.polygon([(664, 760), (524, 250), (484, 270), (614, 780)], fill=c)
    elif kind == "saber":
        draw.rounded_rectangle((470, 230, 554, 700), radius=30, fill=c)
        draw.rectangle((430, 700, 594, 760), fill="#f8fafc")
    elif kind == "twin":
        draw.rounded_rectangle((390, 250, 460, 740), radius=24, fill=c)
        draw.rounded_rectangle((564, 250, 634, 740), radius=24, fill=c)
    elif kind == "rocket":
        draw.polygon([(512, 240), (620, 430), (404, 430)], fill=c)
        draw.rectangle((444, 430, 580, 700), fill=c)
        draw.polygon([(444, 700), (512, 790), (580, 700)], fill="#f8fafc")
    elif kind == "shield":
        draw.polygon([(512, 240), (740, 340), (700, 620), (512, 790), (324, 620), (284, 340)], fill=c)
    elif kind == "scope":
        draw.ellipse((332, 332, 692, 692), outline=c, width=28)
        draw.line((512, 280, 512, 744), fill=c, width=16)
        draw.line((280, 512, 744, 512), fill=c, width=16)
    elif kind == "rifle":
        draw.rectangle((250, 470, 760, 530), fill=c)
        draw.rectangle((700, 430, 790, 570), fill=c)
        draw.polygon([(300, 530), (250, 700), (360, 530)], fill=c)
    elif kind == "staff":
        draw.rounded_rectangle((486, 250, 538, 780), radius=20, fill=c)
        draw.ellipse((430, 220, 594, 384), outline=c, width=22)
    elif kind == "crescent":
        draw.ellipse((340, 280, 700, 740), fill=c)
        draw.ellipse((430, 280, 790, 740), fill="#0b1730")
    elif kind == "guard":
        draw.polygon([(512, 230), (760, 360), (700, 700), (512, 800), (324, 700), (264, 360)], outline=c, width=28)
        draw.rectangle((470, 400, 554, 680), fill=c)
    elif kind == "cannon":
        draw.rectangle((280, 430, 700, 560), fill=c)
        draw.ellipse((640, 400, 790, 590), fill=c)
        draw.rectangle((340, 560, 430, 720), fill=c)
    elif kind == "bulwark":
        draw.rectangle((300, 300, 724, 724), outline=c, width=36)
        draw.rectangle((400, 400, 624, 624), fill=c)
    elif kind == "pistol":
        draw.rectangle((300, 430, 680, 520), fill=c)
        draw.polygon([(360, 520), (330, 740), (470, 520)], fill=c)
    elif kind == "crosshair":
        draw.ellipse((300, 300, 724, 724), outline=c, width=24)
        draw.ellipse((430, 430, 594, 594), outline=c, width=16)
        draw.line((512, 250, 512, 774), fill=c, width=12)
        draw.line((250, 512, 774, 512), fill=c, width=12)
    elif kind == "republic":
        draw.polygon([(512, 230), (590, 430), (800, 430), (630, 560), (700, 770), (512, 640), (324, 770), (394, 560), (224, 430), (434, 430)], fill=c)
    elif kind == "empire":
        draw.polygon([(512, 220), (780, 420), (680, 780), (344, 780), (244, 420)], fill=c)
        draw.polygon([(512, 340), (640, 460), (512, 700), (384, 460)], fill="#2a0d0d")
    elif kind == "holocom":
        draw.ellipse((300, 300, 724, 724), outline=c, width=28)
        draw.arc((360, 360, 664, 664), 200, 340, fill=c, width=22)
    else:
        draw.ellipse((400, 400, 624, 624), fill=c)


def save(name: str, kind: str, accent: str, fill: str, caption: str | None = None) -> None:
    image, draw = base(fill, accent)
    emblem(draw, kind, accent)
    if caption:
        label = font(54)
        box = draw.textbbox((0, 0), caption, font=label)
        width = box[2] - box[0]
        draw.text(((1024 - width) / 2, 860), caption, font=label, fill="#f8fafc")
    image.save(OUT / f"{name}.png", "PNG")


def main() -> None:
    save("holocom", "holocom", "#d6b25e", "#0b1020")
    save("unknown", "holocom", "#d6b25e", "#0b1020")
    save("republic", "republic", "#60a5fa", "#071428")
    save("empire", "empire", "#ef4444", "#2a0d0d")
    save("tank", "shield", "#94a3b8", "#111827")
    save("heal", "staff", "#4ade80", "#052e16")
    save("dps", "saber", "#fbbf24", "#2a1c06")
    save("combat", "crosshair", "#f87171", "#2a0d0d")
    save("idle", "holocom", "#4ade80", "#052e16")
    save("dead", "crescent", "#fca5a5", "#2a0d0d")
    for name, (kind, accent, fill) in STYLES.items():
        save(name, kind, accent, fill, name.replace("-", " ").title())
    for name, style in DISCIPLINES.items():
        kind, accent, fill = STYLES[style]
        save(f"discipline-{name}", kind, accent, fill, name.replace("-", " ").title())
    print(f"icons ready in {OUT}")


if __name__ == "__main__":
    main()
