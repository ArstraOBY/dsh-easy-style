"""Rewrite the card assertions for the compact six-column grid.

Every assertion here tested a property of the OLD card (234x79, three layouts, hollow
ring, visible tagline row, per-pack rail). The properties still matter; the criteria
are what changed. None is deleted — a deleted assertion stops guarding anything.

Mapping:
  hollow ring           -> the neutral pack's own identity glyph
  two-line block        -> one uniform two-row structure for every pack
  tagline as 2nd line   -> tagline carried by the `title`
  vertical accent rail  -> the pack's motif (清宵 = moon disc)
  layout capability表   -> a single layout, no per-pack branch
  grid pins 3 columns   -> grid pins 6 columns
"""
import io

PATH = r'D:\My AI\Plugin\dsh-easy-style\scripts\check.mjs'
src = io.open(PATH, encoding='utf-8').read()

EDITS = []

# ── 1. neutral card: glyph instead of hollow ring ──
EDITS.append((
	'''		// The neutral card shows a hollow ring instead of swatches (a dashed
		// card with no plate reads as "nothing loaded").
		check("neutral card shows the hollow ring",
			/className: "easy-packcard-hole"/.test(HUB_SRC));''',
	'''		// The neutral card is marked by its own identity glyph (○) rather than a
		// hollow ring: with one uniform row structure, "empty" is said by the
		// glyph the roster declares for it.
		check("neutral card shows its identity glyph",
			/glyph: "○"/.test(HUB_SRC) && /easy-packcard-glyph/.test(HUB_SRC));'''
))

# ── 2. two-line block -> uniform structure ──
EDITS.append((
	'''		// 0.9.0 gave the neutral card a SECOND line. It used to be a single
		// title row, which left a lone word in a 168px tile while its two
		// neighbours showed name + tagline — the layout the user reported as
		// 「错乱」. The tagline is now rendered under the title row, indented
		// past the ring so both lines share the name's left edge.
		check("neutral card renders a two-line block",
			/plain\\s*\\n?\\s*\\? \\[\\s*\\n?\\s*h\\("span", \\{ className: "easy-packcard-top"/.test(HUB_SRC));
		check("neutral card keeps the tagline as its second line",
			/plain\\s*\\n?\\s*\\?[\\s\\S]{0,400}?easy-packcard-tagline/.test(HUB_SRC));''',
	'''		// Every card renders the same two rows — glyph, then name — so a mixed
		// grid keeps one height. The old design gave each pack its own row count
		// (ring+name / three stacked lines / mono row) and the grid went ragged
		// as soon as a fourth pack existed.
		check("every card renders the same two-row structure",
			/easy-packcard-glyph"[\\s\\S]{0,200}?easy-packcard-name/.test(HUB_SRC)
				&& !/PACK_CARD_LAYOUT\\[entry\\.id\\]/.test(HUB_SRC));
		check("the tagline is carried by the title, not a text row",
			/title: plain[\\s\\S]{0,400}?tagline === undefined/.test(HUB_SRC)
				|| /name \\+ \\(tagline === undefined/.test(HUB_SRC));'''
))

# ── 3. tagline alignment -> centred, no left drift ──
EDITS.append((
	'''		// 24px, not the 22px the ring width and gap suggest: the ring is 13px of
		// content plus a 1px border each side, so it lays out 15px wide and the
		// name starts at 15 + 9. `probe-cards.mjs` measures both rendered edges.
		check("the neutral tagline lines up with the name",
			/\\.easy-packcard\\.is-plain \\.easy-packcard-tagline \\{[^}]*padding-left:\\s*24px/.test(HUB_SRC));
		// It no longer carries an English name: that row would make three lines
		// where the other two cards have two.
		check("neutral card has no English-name row",
			!/plain\\s*\\n?\\s*\\?[\\s\\S]{0,300}?easy-packcard-en/.test(HUB_SRC));''',
	'''		// No text row is indented any more: the tile is centred, so there is no
		// left edge to line up. The load-bearing property is that the pack's
		// decoration cannot push the glyph off centre — it is absolutely
		// positioned and the card centres with flex.
		check("the card centres its content instead of indenting a row",
			/\\.easy-packcard \\{[^}]*align-items: center;[^}]*justify-content: center/.test(HUB_SRC));
		// No card carries an English-name row any more: at 113x58 there is room
		// for one text line, and the romanised name moved into the title.
		check("no card renders an English-name row",
			!/plain\\s*\\n?\\s*\\?[\\s\\S]{0,300}?easy-packcard-en/.test(HUB_SRC));'''
))

# ── 4. neutral card carries a tagline -> carries a glyph ──
EDITS.append((
	'''		// The neutral card used to stack name + English + tagline + status. It
		// now carries exactly two text rows — the title row and the tagline —
		// which is what its two neighbours have. The English name is the row
		// that was dropped: three lines in one tile beside two-line tiles read
		// as a broken card.
		check("neutral card carries a tagline",
			/plain\\s*\\n?\\s*\\?[\\s\\S]{0,400}?easy-packcard-tagline/.test(HUB_SRC));''',
	'''		// The neutral card used to stack name + English + tagline + status; it now
		// matches its neighbours exactly — one glyph, one name — because a mixed
		// grid reads as broken when one tile has a different row count.
		check("neutral card carries the same rows as the others",
			/easy-packcard-glyph/.test(HUB_SRC) && /glyph: "○"/.test(HUB_SRC));'''
))

# ── 5. pre-load hover text ──
EDITS.append((
	'''		check("a pre-load card explains itself on hover",
			HUB_SRC.includes('"点击切换到「" + name + "」"'));''',
	'''		// The hover text now carries the pack's own line as well as the action,
		// since the tagline row is gone.
		check("a pre-load card explains itself on hover",
			/name \\+ \\(tagline === undefined[\\s\\S]{0,120}?点击切换/.test(HUB_SRC));'''
))

# ── 6. 清宵 rail -> 清宵 moon motif ──
EDITS.append((
	'''		// The qingxiao rail: the cyberpunk card's geometry, this card's palette.
		check("清宵 carries a vertical accent rail",
			/\\.easy-packcard-qx::before \\{[^}]*width: 3px/.test(hubCss));
		check("the rail is this character's blue, as a gradient",
			/\\.easy-packcard-qx::before \\{[^}]*linear-gradient\\(180deg, rgba\\(127,227,240/.test(hubCss));
		// The load-bearing half: the rail is drawn without moving the body, or
		// every text edge in that card shifts by 3px and probe-cards' measured
		// alignment stops meaning anything.
		check("the rail does not move the text",
			(() => {
				const own = /\\.easy-packcard-qx \\{([^}]*)\\}/.exec(hubCss);
				// `padding: 0` exactly — any left inset, shorthand or longhand,
				// shifts every text edge in that card by that amount.
				return own !== null && /padding:\\s*0;/.test(own[1])
					&& /\\.easy-packcard-qx \\.easy-packcard-body \\{[^}]*padding: 10px 12px/.test(hubCss);
			})());
		check("the rail has all three states",
			/\\.easy-packcard-qx::before \\{[^}]*opacity: \\.55/.test(hubCss)
			&& /\\.easy-packcard-qx:hover:not\\(:disabled\\)::before \\{[^}]*opacity: \\.8/.test(hubCss)
			&& /\\.easy-packcard-qx\\.is-active::before \\{[^}]*opacity: 1/.test(hubCss));''',
	'''		// 清宵's card draws the MOON motif (`spec.identity.motif: "moon"`), in
		// this pack's own blue. It replaced the vertical rail when the card
		// became a compact tile and the decoration moved to `identity`.
		check("清宵 carries the moon motif",
			/\\.easy-packcard-qx::before \\{[^}]*radial-gradient\\(circle at 34% 34%/.test(hubCss));
		check("the motif is this character's blue",
			/\\.easy-packcard-qx::before \\{[^}]*rgba\\(127,227,240/.test(hubCss));
		// The load-bearing half: the decoration is absolutely positioned, so it
		// cannot push the centred glyph off the tile's midpoint.
		check("the motif does not move the text",
			(() => {
				const before = /\\.easy-packcard-qx::before \\{([^}]*)\\}/.exec(hubCss);
				const own = /\\.easy-packcard-qx \\{([^}]*)\\}/.exec(hubCss);
				return before !== null && /position: absolute/.test(before[1])
					&& own !== null && !/padding-left:\\s*(?!5px)\\d/.test(own[1]);
			})());
		check("the motif has an active state",
			/\\.easy-packcard-qx\\.is-active \\{[^}]*border-color: rgba\\(127,227,240,0\\.85\\)/.test(hubCss));'''
))

# ── 7. layout capability table -> single layout ──
EDITS.append((
	'''		check("the stacked card layout is chosen from a capability table, not a literal id",''',
	'''		// There is no per-pack layout any more: one structure serves every pack,
		// so the failure this used to guard (a literal id silently sending later
		// packs down the wrong branch) cannot recur.
		check("the card layout is not chosen per pack",'''
))

# ── 8. grid columns ──
EDITS.append((
	'''		check("the pack grid pins three columns so a fourth card starts a new row",''',
	'''		// Six fixed columns: with twelve packs on the way, three columns needed
		// four rows and pushed the switches below the fold.
		check("the pack grid pins six columns so a seventh card starts a new row",'''
))

applied = 0
for old, new in EDITS:
	if src.count(old) != 1:
		print('SKIP (%d matches): %s' % (src.count(old), old.split('\n')[0].strip()[:60]))
		continue
	src = src.replace(old, new, 1)
	applied += 1

io.open(PATH, 'w', encoding='utf-8', newline='\n').write(src)
print('')
print('applied %d / %d edits' % (applied, len(EDITS)))