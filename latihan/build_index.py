import re, sys
src = open(sys.argv[1], encoding='utf-8', newline='').read()
nl = '\r\n' if '\r\n' in src else '\n'
s = src
# 1. Path relatif -> folder induk
def fix(m):
    attr, q, val = m.group(1), m.group(2), m.group(3)
    if re.match(r'^(https?:|#|javascript:|data:|mailto:|tel:|/|\.\./)', val): return m.group(0)
    return f'{attr}={q}../{val}{q}'
s = re.sub(r'\b(src|href)=(["\'])([^"\']+)\2', fix, s)
# 2. supabase-js asli -> mesin latihan (yang kedua dihapus), heartbeat dihapus
V = '11'  # naikkan kalau file latihan-*.js berubah (supaya browser tidak pakai cache lama)
engine = (f'<script src="latihan-config.js?v={V}"></script>' + nl +
          f'  <script src="latihan-engine.js?v={V}"></script>' + nl +
          f'  <script src="latihan-ref.js?v={V}"></script>' + nl +
          f'  <script src="latihan-seed.js?v={V}"></script>' + nl +
          f'  <script src="latihan-rfq.js?v={V}"></script>' + nl +
          f'  <script src="latihan-s5.js?v={V}"></script>')
cdn = '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>'
assert s.count(cdn) >= 1
s = s.replace(cdn, engine, 1).replace(cdn, '')
s = re.sub(r'<script src="\.\./supabase-heartbeat\.js[^"]*"></script>\s*', '', s)
# 3. Upload Drive diganti tiruan (sebelum app.js)
# PDF/foto tidak dikirim ke Drive: disimpan sementara di browser (blob URL) supaya tetap bisa dibuka.
stub = ('<script>/* MODE LATIHAN: tidak upload ke Google Drive */' + nl +
        '(function () { window.__latihanFiles = {};' + nl +
        '  function simpan(blob) { var id = "latihan-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);' + nl +
        '    var u = ""; try { u = URL.createObjectURL(blob); } catch (e) {} window.__latihanFiles[id] = u;' + nl +
        '    return { fileId: id, url: u, directUrl: u, viewUrl: u, webViewLink: u }; }' + nl +
        '  window.uploadToDrive = async function (category, fileName, mimeType, blob) { return simpan(blob); };' + nl +
        '  window.uploadReportPdfToDrive = async function (blob) { return simpan(blob); };' + nl +
        '})();</script>' + nl)
s = re.sub(r'(<script src="\.\./app\.js)', stub.replace('\\', '\\\\') + r'\1', s, count=1)
# 3b. Petunjuk akun di layar login
hint = ('<p>Pilih nama karyawan dan masukkan password</p>' + nl +
        '        <p style="margin-top:8px;padding:8px 12px;border-radius:10px;background:#FFF1EA;color:#9A3412;font-size:13px;line-height:1.5">'
        '<b>Mode Latihan</b> — ketik <b>nama Anda</b> lalu pilih modul sesi training Anda.<br>'
        'Password = <b>password SMMS / Fusion4</b> Anda.</p>')
assert '<p>Pilih nama karyawan dan masukkan password</p>' in s
s = s.replace('<p>Pilih nama karyawan dan masukkan password</p>', hint, 1)
# 4. Judul, banner, sembunyikan link ke sistem asli
s = re.sub(r'<title>([^<]*)</title>', r'<title>LATIHAN · \1</title>', s, count=1)
css = ('<style>' + nl +
 'body{padding-bottom:44px}' + nl +
 '#latihanBanner{position:fixed;left:0;right:0;bottom:0;z-index:9999;pointer-events:none;box-shadow:0 -4px 14px rgba(0,0,0,.18);display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;'
 'padding:8px 14px;background:#B8441A;color:#FFF8F2;font:600 13px "Plus Jakarta Sans",sans-serif;letter-spacing:.02em}' + nl +
 '#latihanBanner b{font-weight:800;letter-spacing:.08em}' + nl +
 '#latihanBanner .lb-pill{background:rgba(255,255,255,.18);padding:3px 10px;border-radius:999px;font-weight:600}' + nl +
 '#latihanBanner .lb-bad{background:#FFE1D6;color:#8A2B0C}' + nl +
 '#latihanBanner button{pointer-events:auto;background:#FFF8F2;color:#B8441A;border:0;border-radius:6px;padding:4px 10px;font:700 12px inherit;cursor:pointer}' + nl +
 'a.sidebar-nav-btn[href*="monitoring.html"],#lnkTraining{display:none!important}' + nl +
 '</style>' + nl)
s = s.replace('</head>', css + '</head>', 1)
banner = ('<div id="latihanBanner"><b>MODE LATIHAN</b><span>Transaksi fiktif · tidak tersambung ke SMMS asli · login: nama + password SMMS</span><span class="lb-status"></span>'
          '<button type="button" onclick="LATIHAN.reload(true).then(()=>{if(typeof loadCurrentCategory===\'function\')loadCurrentCategory();if(typeof loadApprovalList===\'function\')loadApprovalList();if(typeof loadRequestTableData===\'function\')loadRequestTableData();})">↻ Muat ulang data</button></div>' + nl)
s = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + nl + banner, s, count=1)
s = s.replace('</body>', f'<script src="latihan-tugas.js?v={V}"></script>' + nl +
              '<script>LATIHAN.updateBanner(); LATIHAN.reload(true);</script>' + nl + '</body>', 1)
open(sys.argv[2], 'w', encoding='utf-8', newline='').write(s)
print('ok')
