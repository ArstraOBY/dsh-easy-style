#!/usr/bin/env python
"""Turn an image into a spec draft.

    python tools/from-image.py art/cyber-alley.jpg --id <id> --name <名字>
    python tools/from-image.py art/ink.jpg --id yefeng --name 夜风 --design serif,aura,single

What this does and does not do, stated plainly because the difference is the
whole point of the framework:

  It DOES read the image's colours and propose a coherent palette: an ink dark
  enough to be a console background, a leading colour with enough chroma to
  carry an accent, a supporting colour, and the derived steps the generator
  needs. It also reports the contrast of the proposed pairs so a bad extraction
  is visible immediately rather than after a screenshot.

  It DOES NOT decide the design axes. Whether a world's hover effect loops or
  fires once, whether its edges are chamfered or bracketed, whether its type is
  serif or terminal — that is a reading of the artwork's *behaviour*, and a
  colour histogram cannot see it. The flags let you state it; the defaults give
  a neutral starting point you then edit.

The output is a spec file, not a chunk: you are expected to open it, fix the copy,
and choose the axes. `forge` then turns it into a real pack.

Requires Pillow (bundled with the DSH runtime).
"""

import argparse
import json
import math
import os
import sys

try:
    from PIL import Image
except ImportError:  # pragma: no cover - the runtime always ships Pillow
    sys.stderr.write("Pillow is required: run this with the DSH bundled python\n")
    raise SystemExit(2)


# ── colour math (mirrors lib/palette.js so both halves agree) ───────────

def hex_to_rgb(value):
    text = str(value).strip().lstrip("#")
    if len(text) == 3:
        text = "".join(c * 2 for c in text)
    return tuple(int(text[i:i + 2], 16) for i in (0, 2, 4))


def rgb_to_hex(rgb):
    return "#%02x%02x%02x" % tuple(max(0, min(255, int(round(c)))) for c in rgb)


def luminance(rgb):
    def channel(c):
        c = c / 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = luminance(hex_to_rgb(a)), luminance(hex_to_rgb(b))
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def mix(a, b, t):
    ra, rb = hex_to_rgb(a), hex_to_rgb(b)
    return rgb_to_hex(tuple(ra[i] + (rb[i] - ra[i]) * t for i in range(3)))


def chroma(rgb):
    """A cheap saturation proxy: max-min of the channels, normalised."""
    hi, lo = max(rgb), min(rgb)
    return (hi - lo) / 255.0


def hsv(rgb):
    r, g, b = (c / 255.0 for c in rgb)
    hi, lo = max(r, g, b), min(r, g, b)
    delta = hi - lo
    if delta == 0:
        h = 0.0
    elif hi == r:
        h = ((g - b) / delta) % 6
    elif hi == g:
        h = (b - r) / delta + 2
    else:
        h = (r - g) / delta + 4
    return h * 60.0, (0.0 if hi == 0 else delta / hi), hi


# ── extraction ─────────────────────────────────────────────────────────

def load_pixels(path, sample=240):
    """Downsample to a bounded grid and return opaque pixels only.

    Two things this has to get right, both learned from real character art:

    1. A bounded grid, so a 4K reference and a 400px thumbnail yield the same
       palette — the sampling must not depend on resolution.

    2. Transparency. A character portrait is almost always a transparent PNG;
       converting straight to RGB turns every transparent pixel into black, and
       on a full-body standing pose that is most of the frame. The "ink" then
       comes back as pure black from the empty margin, which has nothing to do
       with the artwork. Pixels below a real alpha floor are dropped instead.
    """
    image = Image.open(path)
    has_alpha = image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info)
    if has_alpha:
        image = image.convert("RGBA")
    else:
        image = image.convert("RGB")

    width, height = image.size
    scale = min(1.0, sample / max(width, height))
    if scale < 1.0:
        image = image.resize((max(1, int(width * scale)), max(1, int(height * scale))), Image.LANCZOS)

    raw = image.tobytes()
    if has_alpha:
        pixels = []
        for i in range(0, len(raw), 4):
            if raw[i + 3] < 200:      # 78% alpha: excludes soft edges and empty margin
                continue
            pixels.append((raw[i], raw[i + 1], raw[i + 2]))
        coverage = len(pixels) / max(1.0, (len(raw) / 4.0))
    else:
        pixels = [(raw[i], raw[i + 1], raw[i + 2]) for i in range(0, len(raw), 3)]
        coverage = 1.0

    if not pixels:
        raise SystemExit("no opaque pixels in " + path + " — nothing to extract")
    return pixels, image.size, coverage


def quantise(pixels, buckets=24):
    """Bucket by a coarse RGB grid, then rank by population × chroma.

    Population alone picks the wallpaper's flat background; chroma alone picks a
    single stray pixel of antialiasing. The product is what a designer means by
    "the colour of this picture"."""
    counts = {}
    for rgb in pixels:
        key = (rgb[0] // 16, rgb[1] // 16, rgb[2] // 16)
        entry = counts.setdefault(key, [0, [0, 0, 0]])
        entry[0] += 1
        for i in range(3):
            entry[1][i] += rgb[i]
    ranked = []
    total = float(len(pixels)) or 1.0
    for count, (sr, sg, sb) in counts.values():
        avg = (sr / count, sg / count, sb / count)
        share = count / total
        ranked.append({
            "hex": rgb_to_hex(avg),
            "rgb": avg,
            "share": share,
            "chroma": chroma(avg),
            "score": share * (0.25 + chroma(avg))
        })
    ranked.sort(key=lambda item: item["score"], reverse=True)
    return ranked[:buckets]


def choose_ink(candidates, pixels):
    """The ink is the darkest thing that still covers real area.

    Not simply the darkest pixel: a single black glyph would win, and the console
    background would be pure black with no relationship to the artwork. Requiring
    a minimum share keeps it a *field* colour."""
    darkest = None
    for item in candidates:
        if item["share"] < 0.02:
            continue
        if darkest is None or item["rgb"][0] + item["rgb"][1] + item["rgb"][2] < sum(darkest["rgb"]):
            darkest = item
    if darkest is None:
        # Fall back to the true mean of the darkest decile.
        ordered = sorted(pixels, key=lambda p: sum(p))
        slice_ = ordered[:max(1, len(ordered) // 10)]
        avg = tuple(sum(c[i] for c in slice_) / len(slice_) for i in range(3))
        return rgb_to_hex(avg), 1.0
    return darkest["hex"], darkest["share"]


def choose_roles(candidates, ink, pixels):
    """Pick a leading colour and a supporting one.

    The leading colour must be far enough from the ink to read on it (contrast
    ≥ 3:1) and carry real chroma. The supporting colour should sit on the other
    side of the hue wheel, because a palette whose two accents are adjacent hues
    reads as one colour and loses the "two-tone" quality both shipped packs have.

    When the whole frame is near-neutral — a screenshot of a UI, a monochrome
    photograph — there is no accent to find. Rather than hand back grey and call
    it a palette, this detects that case and says so: the honest output is "this
    image has no accent, choose one", not a plausible-looking grey."""
    ink_l = luminance(hex_to_rgb(ink))

    # Rank by chroma first, population second. A 2% patch of vivid colour is a
    # better accent than a 40% field of grey, which is the mistake a pure
    # population ranking makes on any UI screenshot.
    vivid = sorted(candidates, key=lambda c: c["chroma"], reverse=True)
    max_chroma = vivid[0]["chroma"] if vivid else 0.0

    usable = [c for c in candidates
              if c["chroma"] >= max(0.12, max_chroma * 0.55)
              and contrast(c["hex"], ink) >= 3.0
              and abs(luminance(hex_to_rgb(c["hex"])) - ink_l) > 0.05]

    if not usable or max_chroma < 0.18:
        # Genuinely neutral source. Return nothing and let the caller warn.
        return None, None, max_chroma

    primary = max(usable, key=lambda c: c["chroma"] * (0.35 + c["share"]))
    primary_hue = hsv(primary["rgb"])[0]

    def hue_distance(item):
        h = hsv(item["rgb"])[0]
        d = abs(h - primary_hue) % 360
        return min(d, 360 - d)

    others = [c for c in usable if c["hex"] != primary["hex"]]
    if not others:
        return primary["hex"], mix(primary["hex"], "#ffffff", 0.35), max_chroma
    # Prefer a genuinely different hue; if every candidate is near the primary,
    # take the most chromatic remaining one so the pair still separates.
    far = [c for c in others if hue_distance(c) >= 60]
    secondary = max(far or others, key=lambda c: c["chroma"] * (0.35 + c["share"]))
    return primary["hex"], secondary["hex"], max_chroma


# ── the design axes ────────────────────────────────────────────────────

AXES = {
    "topEdge": ["hairline", "tape", "none"],
    "hover": ["single", "loop", "none"],
    "buttonMotion": ["breath", "pulse", "none"],
    "logoMotion": ["glitch", "aura", "none"],
    "edges": ["chamfer", "bracket", "rule", "none"],
    "type": ["serif", "mono", "display", "inherit"],
    "spin": ["linear", "steps"],
    "tempo": ["slow", "medium", "fast"]
}

# A neutral starting point. Every value is the generator's own default, so a
# spec that states nothing behaves exactly like one that states these.
DEFAULT_DESIGN = {
    "topEdge": "hairline",
    "hover": "loop",
    "buttonMotion": "pulse",
    "logoMotion": "glitch",
    "edges": "bracket",
    "type": "mono",
    "spin": "steps",
    "tempo": "medium"
}


def parse_design(text):
    design = dict(DEFAULT_DESIGN)
    if not text:
        return design
    for part in text.split(","):
        part = part.strip()
        if not part or "=" not in part:
            continue
        key, value = part.split("=", 1)
        key, value = key.strip(), value.strip()
        if key not in AXES:
            raise SystemExit("unknown design axis: " + key + " (known: " + ", ".join(AXES) + ")")
        if value not in AXES[key]:
            raise SystemExit("design." + key + " must be one of " + " | ".join(AXES[key]))
        design[key] = value
    return design


def main():
    parser = argparse.ArgumentParser(description="Image → spec draft for easy-style-pack-forge")
    parser.add_argument("image", help="reference image (jpg / png / webp)")
    parser.add_argument("--id", required=True, help="pack id, a lowercase slug")
    parser.add_argument("--name", required=True, help="Chinese name")
    parser.add_argument("--en", default=None, help="English name (default: upper-cased id)")
    parser.add_argument("--tagline", default=None, help="one-line setting")
    parser.add_argument("--prefix", default=None, help="1-4 lowercase letters for @keyframes")
    parser.add_argument("--design", default=None,
                        help="axis=value pairs, comma separated, e.g. type=serif,edges=chamfer,hover=single")
    parser.add_argument("--accent", default=None,
                        help="state the leading colour yourself, for sources with no colour to extract")
    parser.add_argument("--out", default=None, help="output spec path (default: spec/<id>.spec.json)")
    parser.add_argument("--report", action="store_true", help="print the extraction report and exit")
    args = parser.parse_args()

    if not os.path.exists(args.image):
        raise SystemExit("no such image: " + args.image)

    pixels, size, coverage = load_pixels(args.image)
    candidates = quantise(pixels)
    ink, ink_share = choose_ink(candidates, pixels)
    primary, secondary, max_chroma = choose_roles(candidates, ink, pixels)

    # A neutral source is a real answer, not a failure: say so instead of handing
    # back grey and calling it a palette.
    if primary is None:
        print("this image has no usable accent colour (peak chroma %.2f, floor 0.18)." % max_chroma)
        print("")
        print("That is expected for a UI screenshot or a monochrome photograph — there is no")
        print("character colour in it to extract. Two ways forward:")
        print("  · feed a reference with actual colour in it (artwork, a film still, a palette plate)")
        print("  · state the accent yourself and let this fill in the derived steps:")
        print("      --accent '#e2563f'")
        print("")
        if args.accent is None:
            raise SystemExit(1)
        primary = args.accent
        secondary = mix(primary, "#ffffff", 0.45)

    # A supporting role and a highlight, both derived so the spec is complete
    # without the author having to invent five colours for a five-colour system.
    tertiary = mix(primary, secondary, 0.5)
    quaternary = mix(secondary, "#ffffff", 0.30)
    highlight = mix(primary, "#ffffff", 0.32)

    design = parse_design(args.design)
    paper = "#f2f4f8" if luminance(hex_to_rgb(ink)) < 0.35 else "#101418"
    text = mix(ink, "#ffffff", 0.88)
    text_dim = mix(ink, "#ffffff", 0.58)

    slug = args.id.strip().lower()
    prefix = (args.prefix or "".join(c for c in slug if c.isalpha())[:2] or "fx").lower()

    spec = {
        "_note": "Draft from " + os.path.basename(args.image) + " (" + str(size[0]) + "x" + str(size[1]) + "). "
                 "Colours are extracted; design axes and copy are yours to decide.",
        "id": slug,
        "name": args.name,
        "en": (args.en or slug).upper(),
        "tagline": args.tagline or (args.name + " · 待定"),
        "prefix": prefix,
        "palette": {
            "ink": ink,
            "accent": primary,
            "accent3": secondary,
            "text": text,
            "textDim": text_dim,
            "paper": paper,
            "danger": "#f0728d" if luminance(hex_to_rgb(ink)) < 0.35 else "#c2263f"
        },
        "roles": {
            "primary": {"name": "primary", "hex": primary},
            "secondary": {"name": "secondary", "hex": secondary},
            "tertiary": {"name": "tertiary", "hex": tertiary},
            "quaternary": {"name": "quaternary", "hex": quaternary},
            "highlight": {"name": "highlight", "hex": highlight}
        },
        "swatches": [primary, secondary, tertiary, quaternary],
        "design": design,
        "copy": {
            "tabBase": "DSH // " + args.name,
            "tabWorking": "生成中 // ",
            "emptyLine": "— " + (args.tagline or args.name) + " —",
            "workingLabel": "PROCESSING_",
            "dockGlyph": "◈",
            "sendHint": "SEND ⏎"
        }
    }

    # The audit is printed with the draft, not after it: a palette that fails its
    # own contrast floors should be seen before it becomes a pack.
    report = [
        ("正文 text / ink", text, ink, 4.5),
        ("次级文字 text-dim / ink", text_dim, ink, 3.0),
        ("强调 accent / ink", primary, ink, 3.0),
        ("主按钮 ink / primary", ink, primary, 4.5),
        ("主按钮色 / paper（浅色）", primary, paper, 3.0),
        ("次级角色 / paper（浅色）", secondary, paper, 3.0)
    ]

    if args.report:
        print("source: " + args.image + "  " + str(size[0]) + "x" + str(size[1])
              + ("  (%.0f%% opaque)" % (coverage * 100) if coverage < 1.0 else ""))
        print("")
        print("top candidates (share × chroma):")
        for item in candidates[:8]:
            print("  %s  share %5.1f%%  chroma %.2f" % (item["hex"], item["share"] * 100, item["chroma"]))
        print("")
        print("proposed:")
        print("  ink       " + ink + ("  (%.1f%% of the frame)" % (ink_share * 100)))
        print("  primary   " + primary)
        print("  secondary " + secondary)
        print("")
        print("contrast:")
        for label, fg, bg, floor in report:
            ratio = contrast(fg, bg)
            mark = "ok  " if ratio >= floor else "NOTE"
            print("  %s %6.2f:1 (floor %.1f)  %s  %s on %s" % (mark, ratio, floor, label, fg, bg))
        print("")
        return

    out = args.out or os.path.join("spec", slug + ".spec.json")
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as handle:
        json.dump(spec, handle, ensure_ascii=False, indent=2)
        handle.write("\n")

    print("wrote " + out)
    print("")
    print("  ink " + ink + "   primary " + primary + "   secondary " + secondary)
    print("")
    print("contrast:")
    for label, fg, bg, floor in report:
        ratio = contrast(fg, bg)
        mark = "ok  " if ratio >= floor else "NOTE"
        print("  %s %6.2f:1 (floor %.1f)  %s" % (mark, ratio, floor, label))
    print("")
    print("next:")
    print("  1. open " + out + " and write the copy (tagline, emptyLine, tabBase, tabWorking)")
    print("  2. choose the design axes — a colour histogram cannot see them")
    print("  3. node tools/forge.mjs " + out)
    print("  4. node tools/forge.mjs " + out + " --audit")


if __name__ == "__main__":
    main()
