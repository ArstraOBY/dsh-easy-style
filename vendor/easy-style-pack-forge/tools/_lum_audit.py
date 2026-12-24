"""Luminance audit of the five packs' code text and emptyLine colours, plus the
search for hue-preserving colours at target luminance (0.8 / 0.4)."""
import colorsys

def lin(v):
    c = v / 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

def lum_hex(h):
    h = h.lstrip('#')
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)

def composite(fg_hex, alpha, bg_hex):
    f = fg_hex.lstrip('#'); b = bg_hex.lstrip('#')
    fr, fg, fb = int(f[0:2],16), int(f[2:4],16), int(f[4:6],16)
    br, bg, bb = int(b[0:2],16), int(b[2:4],16), int(b[4:6],16)
    return '#%02x%02x%02x' % (
        round(fr*alpha + br*(1-alpha)),
        round(fg*alpha + bg*(1-alpha)),
        round(fb*alpha + bb*(1-alpha)))

def target_lum(hexs, target, hue_deg=None, sat=None):
    """Find a colour with same hue & saturation as hexs (or given), luminance closest to target."""
    h = hexs.lstrip('#')
    r, g, b = int(h[0:2],16)/255, int(h[2:4],16)/255, int(h[4:6],16)/255
    hh, ll, ss = colorsys.rgb_to_hls(r, g, b)
    if hue_deg is not None: hh = (hue_deg % 360) / 360.0
    if sat is not None: ss = sat
    best = None
    # search lightness float; also allow desaturating if sat blocks the target
    for i in range(1001):
        L = i / 1000
        rr, gg, bb = colorsys.hls_to_rgb(hh, L, ss)
        hx = '#%02x%02x%02x' % (round(rr*255), round(gg*255), round(bb*255))
        d = abs(lum_hex(hx) - target)
        if best is None or d < best[0]:
            best = (d, hx, L)
    return best

packs = {
 'qingxiao': dict(code='#c8ecdf', empty='#7fe3f0', alpha=0.55, ink='#08161f'),
 'cyberpunk': dict(code='#fcee0a', empty='#00f0ff', alpha=0.55, ink='#05070d'),
 'frostcrown': dict(code='#c8e8fb', empty='#8fd0ee', alpha=0.55, ink='#080e26'),
 'remielle': dict(code='#bdfafb', empty='#f08cae', alpha=0.55, ink='#0d0a16'),
 'zhenhong': dict(code='#8f5fd4', empty='#e02040', alpha=0.55, ink='#0e0a15'),
}
print('%-12s %-16s %-10s %-16s %-10s %s' % ('pack','code hex','L','empty(px)','L(px)','target code / target empty'))
for k,v in packs.items():
    print('%-12s %-16s %-10.4f %-16s %-10.4f' % (k, v['code'], lum_hex(v['code']), v['empty'] + '@0.55', lum_hex(composite(v['empty'], 0.55, v['ink']))))
print()
print('goal 1: code colour for each pack at L=0.80 (same hue+saturation):')
for k,v in packs.items():
    d,hx,L = target_lum(v['code'], 0.80)
    print('  %-12s %s -> %s (L=%.4f, d=%.4f)' % (k, v['code'], hx, lum_hex(hx), d))
print()
print('goal 2: emptyLine colour at L=0.40 — two readings:')
print('  reading A: opaque colour (ignore alpha) at L=0.40, hue kept:')
for k,v in packs.items():
    d,hx,L = target_lum(v['empty'], 0.40)
    print('    %-12s %s -> %s (L=%.4f)' % (k, v['empty'], hx, lum_hex(hx)))
print('  reading B: displayed (composited over ink) at L=0.40:')
for k,v in packs.items():
    best=None
    hh,ll,ss = colorsys.rgb_to_hls(*[int(v['empty'][i:i+2],16)/255 for i in (1,3,5)])
    for i in range(1001):
        L = i/1000
        rr,gg,bb = colorsys.hls_to_rgb(hh, L, ss)
        hx = '#%02x%02x%02x' % (round(rr*255), round(gg*255), round(bb*255))
        comp = composite(hx, 0.55, v['ink'])
        d = abs(lum_hex(comp) - 0.40)
        if best is None or d < best[0]:
            best = (d, hx, comp, lum_hex(comp))
    print('    %-12s %s -> %s (composited %s L=%.4f, d=%.4f)' % (k, v['empty'], best[1], best[2], best[3], best[0]))