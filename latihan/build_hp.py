# Membuat versi latihan halaman HP (delivery-to-site.html / end-user-receiving.html).
# Pakai: python build_hp.py ../delivery-to-site.html delivery-to-site.html
import re, sys
src = open(sys.argv[1], encoding='utf-8', newline='').read()
nl = '\r\n' if '\r\n' in src else '\n'
s = src
def fix(m):
    attr, q, val = m.group(1), m.group(2), m.group(3)
    if re.match(r'^(https?:|#|javascript:|data:|mailto:|tel:|/|\.\./)', val): return m.group(0)
    return f'{attr}={q}../{val}{q}'
s = re.sub(r'\b(src|href)=(["\'])([^"\']+)\2', fix, s)
V = '11'  # samakan dengan build_index.py
engine = nl.join(f'<script src="{f}?v={V}"></script>' for f in
                 ['latihan-config.js', 'latihan-engine.js', 'latihan-ref.js', 'latihan-seed.js', 'latihan-rfq.js', 'latihan-s5.js'])
cdn = '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>'
assert s.count(cdn) == 1
s = s.replace(cdn, engine, 1)
s = re.sub(r'<script src="\.\./supabase-heartbeat\.js[^"]*"></script>\s*', '', s)
stub = ('<script>/* MODE LATIHAN: tidak upload ke Google Drive */' + nl +
        '(function () { window.__latihanFiles = window.__latihanFiles || {};' + nl +
        '  function simpan(blob) { var id = "latihan-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);' + nl +
        '    var u = ""; try { u = URL.createObjectURL(blob); } catch (e) {} window.__latihanFiles[id] = u;' + nl +
        '    return { fileId: id, url: u, directUrl: u, viewUrl: u, webViewLink: u }; }' + nl +
        '  window.uploadToDrive = async function (category, fileName, mimeType, blob) { return simpan(blob); };' + nl +
        '})();</script>')
m = re.search(r'<script src="\.\./sesi-badge\.js[^"]*"></script>', s)
assert m
s = s[:m.end()] + nl + stub + s[m.end():]
s = re.sub(r'<title>([^<]*)</title>', r'<title>LATIHAN · \1</title>', s, count=1)
banner = ('<div style="position:sticky;top:0;z-index:50;background:#B8441A;color:#FFF8F2;font:700 12px sans-serif;letter-spacing:.06em;'
          'text-align:center;padding:6px 10px">MODE LATIHAN · transaksi fiktif, tidak tersambung ke SMMS asli</div>')
s = re.sub(r'(<body[^>]*>)', lambda mm: mm.group(1) + nl + banner, s, count=1)
s = s.replace('</body>', '<script>LATIHAN.reload(true);</script>' + nl + '</body>', 1)
open(sys.argv[2], 'w', encoding='utf-8', newline='').write(s)
print('ok', sys.argv[2])
