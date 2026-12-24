"""Check how "unified" each reading of L=0.4 (emptyLine) actually is when composited."""
import colorsys

def lin(v):
    c = v / 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

def lum(hexs):
    h = hexs.lstrip('#')
    return 0.2126*lin(int(h[0:2],16)) + 0.7152*lin(int(h[2:4],16)) + 0.0722*lin(int(h[4:6],16))

def comp(fg, a, bg):
    f = fg.lstrip('#'); b = bg.lstrip('#')
    return '#%02x%02x%02x' % tuple(round(int(f[i:i+2],16)*a + int(b[i:i+2],16)*(1-a)) for i in (0,2,4))

packs = {
 'qingxiao':   dict(ink='#08161f', cand='#18bacf'),
 'cyberpunk':  dict(ink='#05070d', cand='#00bcc7'),
 'frostcrown': dict(ink='#080e26', cand='#4db4e4'),
 'remielle':   dict(ink='#0d0a16', cand='#f08bad'),
 'zhenhong':   dict(ink='#0e0a15', cand='#ef8d9e'),
}
print('Reading A: declared rgb at L=0.4, alpha kept 0.55 -> what does it actually render as?')
for k,v in packs.items():
    c = comp(v['cand'], 0.55, v['ink'])
    print('  %-11s %s  declared L=%.4f  composited %s L=%.4f' % (k, v['cand'], lum(v['cand']), c, lum(c)))

print()
print('Reading B: to get composited L=0.40, how much alpha do we need with hue-preserving brightness?')
for k,v in packs.items():
    best = None
    # search alpha & a base colour of same hue (lightness 1.0 max)
    for ai in range(1, 101):
        a = ai / 100
        for li in range(60, 101):
            hh, _, ss = None, None, None
            break
    # simpler: binary search alpha with the colour at its hue and saturation but L=1
    # take the current candidate hue (from the 0.4 candidate) and search base lightness + alpha
    hx = v['cand'].lstrip('#')
    hh, ll, ss = colorsys.rgb_to_hls(int(hx[0:2],16)/255, int(hx[2:4],16)/255, int(hx[4:6],16)/255)
    found = None
    for ai in range(30, 101):
        a = ai / 100
        for Li in range(400, 1001, 5):
            L = Li / 1000
            r,g,b = colorsys.hls_to_rgb(hh, L, ss)
            base = '#%02x%02x%02x' % (round(r*255), round(g*255), round(b*255))
            c = comp(base, a, v['ink'])
            d = abs(lum(c) - 0.40)
            if found is None or d < found[0]:
                found = (d, base, a, c)
        if found and found[0] < 0.005:
            break
    print('  %-11s base %s alpha %.2f -> composited %s L=%.4f' % (k, found[1], found[2], found[3], lum(found[3])))
