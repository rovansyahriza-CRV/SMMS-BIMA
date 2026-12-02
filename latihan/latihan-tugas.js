// SMMS-BIMA — MODE LATIHAN: panel "Tugas Saya" untuk peserta.
// Soal, paket review, dan penilaian ada di Google Sheet (Code.gs). Panel ini hanya menampilkan
// soal, lalu saat peserta klik "Saya sudah selesai", nilai dibekukan dan rapor ditampilkan.
(function () {
  const L = window.LATIHAN;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const css = `
  #ltBtn{position:fixed;right:18px;bottom:56px;z-index:10000;background:#E8562C;color:#fff;border:0;border-radius:999px;padding:12px 18px;
    font:700 14px 'Plus Jakarta Sans',system-ui,sans-serif;box-shadow:0 8px 24px rgba(232,86,44,.35);cursor:pointer;display:none}
  #ltBtn:hover{background:#d14a22}
  #ltOv{position:fixed;inset:0;z-index:10001;background:rgba(15,23,42,.55);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:40px 16px}
  #ltCard{background:#fff;border-radius:18px;max-width:780px;width:100%;box-shadow:0 30px 80px rgba(0,0,0,.3);font:14px/1.55 'Plus Jakarta Sans',system-ui,sans-serif;color:#1f2937}
  #ltCard header{padding:20px 24px 12px;border-bottom:1px solid #f1ece6;display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
  #ltCard h3{margin:0;font-size:19px} #ltCard .sub{color:#6b7280;font-size:13px;margin-top:2px}
  #ltCard .body{padding:16px 24px 8px} #ltCard footer{padding:14px 24px 20px;display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;border-top:1px solid #f1ece6}
  #ltCard .tg{border:1px solid #efe7df;border-radius:14px;margin-bottom:14px;overflow:hidden}
  #ltCard .tg h4{margin:0;padding:10px 14px;background:#FFF4EE;color:#9A3412;font-size:14px;display:flex;justify-content:space-between}
  #ltCard table{width:100%;border-collapse:collapse} #ltCard td{padding:8px 14px;border-top:1px solid #f4efe9;vertical-align:top}
  #ltCard td.k{width:170px;color:#6b7280;font-weight:600;white-space:nowrap} #ltCard td.v{white-space:pre-line}
  #ltCard .note{padding:8px 14px;color:#9A3412;font-size:12.5px;background:#fffaf6;border-top:1px solid #f4efe9}
  #ltCard .btn{border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;border:1px solid #dcd8cc;background:#fff;font-family:inherit}
  #ltCard .btn.pri{background:#E8562C;border-color:#E8562C;color:#fff} #ltCard .btn.warn{background:#9A3412;border-color:#9A3412;color:#fff}
  #ltCard .btn:disabled{opacity:.6;cursor:wait}
  #ltCard .score{display:flex;gap:12px;margin-bottom:14px;flex-wrap:wrap}
  #ltCard .score div{flex:1;min-width:150px;border:1px solid #efe7df;border-radius:14px;padding:12px 14px}
  #ltCard .score b{display:block;font-size:26px;color:#E8562C} #ltCard .score span{color:#6b7280;font-size:12.5px}
  #ltCard td.p{text-align:right;white-space:nowrap;font-weight:700;width:70px} #ltCard .ok{color:#15803d} #ltCard .ng{color:#b91c1c}
  #ltCard .msg{color:#b91c1c;font-size:13px;margin-right:auto;align-self:center}
  #ltCard .warnbox{border:1px solid #f5c38b;background:#fff7ed;color:#9A3412;border-radius:12px;padding:10px 14px;margin:0 0 14px;font-size:13.5px}
  #ltCard .warnbox ul{margin:6px 0 0 18px;padding:0}
  #ltCard .x{border:0;background:none;font-size:22px;cursor:pointer;color:#9ca3af;line-height:1}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'ltBtn'; btn.type = 'button'; btn.textContent = '📋 Tugas Saya';
  const ov = document.createElement('div'); ov.id = 'ltOv'; ov.innerHTML = '<div id="ltCard" role="dialog" aria-modal="true" aria-label="Tugas praktik"></div>';
  document.body.appendChild(btn); document.body.appendChild(ov);
  const card = ov.firstChild;
  let yakin = false;

  const akun = () => (L.akunAktif ? L.akunAktif() : null);
  async function panggil(action) {
    const a = akun(), url = String(window.LATIHAN_SHEET_URL || '').trim();
    if (!a || !a.peserta) throw new Error('Login sebagai peserta dulu.');
    if (!url) throw new Error('Google Sheet latihan belum diatur.');
    const kode = sessionStorage.getItem('latihan_kode') || '';
    if (!kode) throw new Error('Kode latihan tidak ditemukan. Silakan logout lalu login lagi.');
    const res = await window.__latihanFetch(url, { method: 'POST', body: JSON.stringify({ action, result_id: a.resultId, kode }) });
    const j = await res.json();
    if (!j || j.ok !== true) throw new Error((j && j.message) || 'Sheet latihan tidak merespons.');
    return j;
  }
  const tabelSoal = (t) => `<div class="tg"><h4>${esc(t.judul)}</h4><table>${t.baris.map((b) => `<tr><td class="k">${esc(b[0])}</td><td class="v">${esc(b[1])}</td></tr>`).join('')}</table>${t.catatan ? `<div class="note">${esc(t.catatan)}</div>` : ''}</div>`;
  const tabelNilai = (t) => `<div class="tg"><h4><span>${esc(t.judul)}</span><span>${esc(t.nilai)} / 100</span></h4><table>${t.rincian.map((r) => {
    const cls = r.poin >= r.maks && r.maks > 0 ? 'ok' : (r.poin <= 0 ? 'ng' : '');
    return `<tr><td class="k">${esc(r.label)}</td><td class="v">${esc(r.ket)}</td><td class="p ${cls}">${r.maks ? `${esc(r.poin)}/${esc(r.maks)}` : esc(r.poin)}</td></tr>`;
  }).join('')}</table></div>`;

  // Daftar hal yang belum tuntas (tanpa membocorkan mana request benar / jebakan).
  function belumTuntas(pr) {
    if (!pr) return [];
    const out = [];
    if (!pr.t1) out.push('Tugas 1: request belum dikirim.');
    const rev = pr.t2.filter((x) => x.level === 'Review').map((x) => x.ref);
    const dir = pr.t2.filter((x) => x.level === 'Approval').map((x) => x.ref);
    if (rev.length) out.push(`Tugas 2: ${rev.length} request belum diproses (${rev.join(', ')}).`);
    if (dir.length) out.push(`Tugas 2: ${dir.length} request sudah di-review tapi belum disetujui/ditolak sebagai Direktur (${dir.join(', ')}). Cek lagi antrean Approval, level "Approval".`);
    return out;
  }
  function render(j, pesan) {
    const r = j.rapor, a = akun();
    let body;
    if (r) {
      body = `<div class="score"><div><b>${esc(r.nilai)}</b><span>Nilai praktik (50% Tugas 1 + 50% Tugas 2)</span></div>
        <div><b>${esc(r.tugas1)}</b><span>Tugas 1 · Membuat request</span></div><div><b>${esc(r.tugas2)}</b><span>Tugas 2 · Review & approval</span></div></div>
        ${tabelNilai(r.detail.tugas1)}${tabelNilai(r.detail.tugas2)}
        <p class="sub">Nilai sudah dikunci${r.selesai ? ' pada ' + esc(r.selesai) : ''}. Trainer mengambil nilai ini ke SmartFin; nilai akhir = 40% post-test + 60% praktik.</p>`;
    } else {
      const sisa = yakin ? belumTuntas(j.progres) : [];
      body = (sisa.length ? `<div class="warnbox"><b>Belum semua tugas tuntas.</b> Kalau nilai dikunci sekarang, bagian ini tidak dapat nilai penuh:<ul>${sisa.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '') +
        tabelSoal(j.soal.tugas1) + tabelSoal(j.soal.tugas2) +
        `<p class="sub">Kerjakan kedua tugas di aplikasi ini (menu Request & Approval). Panel ini bisa dibuka kapan saja lewat tombol "📋 Tugas Saya". Setelah semua selesai, klik <b>Saya sudah selesai</b>: nilai dikunci dan rapor tampil.</p>`;
    }
    card.innerHTML = `<header><div><h3>${r ? 'Rapor praktik' : 'Tugas praktik'} · Modul SMMS 2</h3><div class="sub">${esc(a ? a.nama : '')} · Request & Approval Request</div></div>
      <button type="button" class="x" data-lt="tutup" aria-label="Tutup">×</button></header>
      <div class="body">${body}</div>
      <footer><span class="msg">${esc(pesan || '')}</span>
        ${r ? '' : `<button type="button" class="btn" data-lt="muat">↻ Muat ulang</button><button type="button" class="btn ${yakin ? 'warn' : 'pri'}" data-lt="selesai">${yakin ? (belumTuntas(j.progres).length ? 'Tetap kunci nilai sekarang' : 'Ya, kunci nilai saya') : 'Saya sudah selesai'}</button>`}
        <button type="button" class="btn" data-lt="tutup">Tutup</button></footer>`;
  }
  let terakhir = null;
  async function buka(pesan) {
    ov.style.display = 'flex'; yakin = false;
    card.innerHTML = '<div class="body" style="padding:28px">Memuat tugas…</div>';
    try { terakhir = await panggil('tugas'); render(terakhir, pesan); }
    catch (e) { card.innerHTML = `<div class="body" style="padding:24px"><p class="ng">${esc(e.message)}</p></div><footer><button type="button" class="btn" data-lt="tutup">Tutup</button></footer>`; }
  }
  ov.addEventListener('click', async (ev) => {
    const t = ev.target.closest('[data-lt]');
    if (!t) { if (ev.target === ov) ov.style.display = 'none'; return; }
    const act = t.dataset.lt;
    if (act === 'tutup') { ov.style.display = 'none'; return; }
    if (act === 'muat') return buka();
    if (act === 'selesai') {
      if (!yakin) {
        t.disabled = true; t.textContent = 'Memeriksa tugas…';
        try { terakhir = await panggil('tugas'); } catch (e) { /* pakai data terakhir */ }
        if (terakhir && terakhir.rapor) { render(terakhir); return; }
        yakin = true;
        const sisa = belumTuntas(terakhir && terakhir.progres);
        render(terakhir, sisa.length ? 'Masih ada tugas yang belum tuntas (lihat kotak kuning di atas).' : 'Semua tugas sudah diproses. Setelah dikunci, aksi berikutnya tidak dihitung lagi.');
        card.querySelector('.body').scrollTop = 0; ov.scrollTop = 0;
        return;
      }
      t.disabled = true; t.textContent = 'Menghitung nilai…';
      try { const j = await panggil('selesai'); terakhir = Object.assign({}, terakhir, { rapor: j.rapor }); yakin = false; render(terakhir); }
      catch (e) { yakin = false; render(terakhir, e.message); }
    }
  });
  btn.addEventListener('click', () => buka());

  // Tampilkan tombol hanya untuk peserta yang login; buka otomatis sekali setelah login.
  setInterval(() => {
    const a = akun(), show = !!(a && a.peserta);
    btn.style.display = show ? 'block' : 'none';
    if (!show) { if (ov.style.display !== 'none' && !a) ov.style.display = 'none'; return; }
    const flag = 'latihan_tugas_dibuka_' + a.resultId;
    if (!sessionStorage.getItem(flag)) { sessionStorage.setItem(flag, '1'); buka(); }
  }, 1200);
})();
