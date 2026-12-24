"""Rewrite the card probe's assertions for the compact six-column tile.

The probe's markup and measurement were already updated to glyph+name. Its assertions
still described the old 234x79 design: a hollow ring, a plate wrapper, a serif name at
16px, chamfered corners, a yellow rail. Those elements no longer exist, so every one of
them fails while the cards render correctly.

What each assertion is changed TO, and why the property still matters:

  hollow ring / hole       -> the neutral card shows its identity glyph
  moon ring on plate       -> the moon motif on the card's own ::before
  chamfer via clip-path    -> no card clips itself; decoration is a pseudo-element
  yellow rail on cp        -> the chevron motif (a rotated border)
  crystal hexagon on fc    -> the crystal motif (clip-path on ::before)
  serif/16px name scale    -> one uniform 11px scale for every card, which is what
                              keeps a six-column row even
  body padding             -> the card centres with flex; no inner wrapper
"""
import io

PATH = r'D:\My AI\Plugin\dsh-easy-style\scripts\probe-cardart.mjs'
src = io.open(PATH, encoding='utf-8').read()

START = '// 默认: a hollow ring and a dashed ghost frame, no plate.'
END = '// Every character card must sit at the same height so one grid row stays tidy.'

i = src.find(START)
j = src.find(END)
if i == -1 or j == -1:
    raise SystemExit('assertion block markers not found')

NEW = '''// 默认: a ghost frame (dashed, no plate) marked by its own glyph. It is the
// empty state, so it must read as empty without borrowing a character's motif.
need(data.none.dash === "dashed", "the neutral card is not a dashed ghost: " + data.none.dash);
need(data.none.glyph === "○", "the neutral card does not show its glyph: " + data.none.glyph);
need(data.none.motifBg === "none", "the neutral card must not carry a motif: " + data.none.motifBg);

// Every card is the same tile now, so size is asserted once for all five.
const sizes = [data.none, data.qx, data.cp, data.fc, data.rm]
	.map((c) => String(c.w) + "x" + String(c.h));
need(new Set(sizes).size === 1, "the cards are not all one size: " + sizes.join(" / "));
need(data.qx.h === 58, "the card height is not the pinned 58px: " + data.qx.h);
need(data.none.clip === "none", "no card clips itself any more — the motif does");

// 清宵: the moon motif — a radial disc on the card's ::before, in this pack's blue.
need(/radial-gradient\\(circle at 34% 34%/.test(String(data.qx.motifBg)),
	"清宵's moon motif is missing: " + data.qx.motifBg);
need(/127,\\s*227,\\s*240/.test(String(data.qx.motifBg)),
	"清宵's motif is not this character's blue: " + data.qx.motifBg);
need(data.qx.motifPosition === "absolute",
	"清宵's motif is not absolutely positioned, so it can shift the glyph: " + data.qx.motifPosition);

// 赛博朋克: the chevron — two rotated borders, no background paint.
need(/9px/.test(String(data.cp.motifWidth)),
	"the cyberpunk chevron did not render: " + data.cp.motifWidth);
need(/252,\\s*227,\\s*0|0,\\s*240,\\s*255/.test(String(data.cp.motifBorder)),
	"the chevron is not in the pack's colour: " + data.cp.motifBorder);

// 冰皇: the crystal — a clipped hexagon with a conic wash.
need(/polygon/.test(String(data.fc.motifClip)),
	"the icequeen crystal is not a polygon: " + data.fc.motifClip);
need(/143,\\s*208,\\s*238/.test(String(data.fc.motifBg)),
	"the icequeen crystal is not in this pack's colour: " + data.fc.motifBg);

// 蕾米埃尔: the corner bracket — four strokes drawn via background-size.
need(/240,\\s*140,\\s*174/.test(String(data.rm.motifBg)),
	"the 蕾米埃尔 bracket did not render: " + data.rm.motifBg);

// The load-bearing part: every card shares ONE type scale. A per-pack font-size is
// what blew a single-row tile out of the grid when the card became compact.
const scales = [data.qx, data.cp, data.fc, data.rm]
	.map((c) => c.nameSize + "/" + c.nameLine + "/" + c.nameTracking);
need(new Set(scales).size === 1, "the name scale differs between cards: " + scales.join(" / "));
need(data.qx.nameSize === "11px", "the card name is not the compact 11px: " + data.qx.nameSize);
need(data.qx.nameLine === "13px", "the card name line-height is not 13px: " + data.qx.nameLine);

// Each card carries its own plate as an inline background, so a grid of twelve is
// twelve different colours rather than one repeated tile.
const plates = [data.qx, data.cp, data.fc, data.rm].map((c) => c.plateColor);
need(new Set(plates).size === plates.length, "two cards share a plate colour: " + plates.join(" / "));

'''

src = src[:i] + NEW + src[j:]
io.open(PATH, 'w', encoding='utf-8', newline='\n').write(src)
print('probe assertions rewritten')