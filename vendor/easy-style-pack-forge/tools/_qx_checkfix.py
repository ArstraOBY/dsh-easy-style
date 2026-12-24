import io

CP = r'D:\My AI\Plugin\dsh-easy-style\scripts\check.mjs'
DEV = r'D:\My AI\Plugin\dsh-easy-style\DEVELOPMENT.md'

c = io.open(CP, encoding='utf-8').read()

def rep(old, new, label):
    global c
    if c.count(old) != 1:
        raise SystemExit('anchor count=%d %s: %r' % (c.count(old), label, old[:80]))
    c = c.replace(old, new, 1)
    print('ok', label)

rep(r'/var\(--qx-serif\)/.test(plate[0].body)', r'/var\(--easy-display\)/.test(plate[0].body)', 'hint plate font token')
rep(r'/(^|[;\s])color\s*:\s*var\(--easy-jade\)\s*!important/', r'/(^|[;\s])color\s*:\s*var\(--easy-cyan\)\s*!important/', 'title colour token')

old_pal = '''\t\tconst packPalette = /'body\\[data-easy-pack="' \\+ PACK_ID \\+ '"\\] \\{([\\s\\S]*?)"\\}/.exec(PACK_SRC);
\t\tcheck("pack re-states the skeleton it needs", packPalette !== null);
\t\tif (packPalette !== null) {
\t\t\tconst own = packPalette[1];
\t\t\tfor (const token of ["--easy-fill-1", "--easy-fill-2", "--easy-danger", "--easy-mono"]) {
\t\t\t\tcheck("pack overrides " + token, own.includes(token + ":"));
\t\t\t}
\t\t}'''
# the line above is tricky; find via simpler substrings instead
if old_pal not in c:
    # locate by line markers
    a = c.index('const packPalette = /')
    b = c.index('// ── the sword sweep stays on the window', a)
    print('replacing block at', a, b)
    new_pal = '''\t\tconst packPalette = /body\\[data-easy-pack=\\\\"qingxiao\\\\"\\] \\{",([\\s\\S]*?)"\\},/.exec(PACK_SRC);
\t\tcheck("pack re-states the skeleton it needs", packPalette !== null);
\t\tif (packPalette !== null) {
\t\t\tconst own = packPalette[1];
\t\t\tfor (const token of ["--easy-fill-1", "--easy-fill-2", "--easy-danger", "--easy-mono"]) {
\t\t\t\tcheck("pack overrides " + token, own.includes(token + ":"));
\t\t\t}
\t\t}
\t}

'''
    # preserve the closing brace of the outer block: replace from 'const packPalette' up to just before the comment
    # The original block includes closing "\t}" of the outer scope; keep it by cutting exactly to before "\t// ── the sword sweep"? 
    raise SystemExit('manual fallback needed')
else:
    pass

io.open(CP, 'w', encoding='utf-8', newline='\n').write(c)