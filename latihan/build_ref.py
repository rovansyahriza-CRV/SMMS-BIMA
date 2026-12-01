# Buat latihan-ref.js dan blok REF_DATA di Code.gs dari ref-data.json.
# Pakai: python latihan/build_ref.py   (jalankan dari folder SMMS code atau folder latihan)
import json, os, re
here = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(os.path.join(here, 'ref-data.json'), encoding='utf-8'))
js = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
open(os.path.join(here, 'latihan-ref.js'), 'w', encoding='utf-8', newline='\n').write(
    '// SMMS-BIMA — MODE LATIHAN: data referensi (salinan sebagian data SMMS asli).\n'
    '// Dibuat otomatis oleh build_ref.py dari ref-data.json — jangan edit manual.\n'
    'window.LATIHAN_REF = ' + js + ';\n')
gs_path = os.path.join(here, 'Code.gs')
gs = open(gs_path, encoding='utf-8').read()
block = '// <REF_DATA>\nvar REF_DATA = ' + js + ';\n// </REF_DATA>'
gs = re.sub(r'// <REF_DATA>.*?// </REF_DATA>', lambda m: block, gs, flags=re.S)
open(gs_path, 'w', encoding='utf-8', newline='\n').write(gs)
print('ok', {k: len(v) for k, v in data.items()})
