// SMMS-BIMA — MODE LATIHAN: menu "Tugas & Nilai" dan "Post-test" di sidebar (satu window).
// - Tugas & Nilai: soal praktik + progres + rapor (dari Google Sheet / Code.gs) dan ringkasan nilai
//   (post-test & nilai akhir dari database lewat RPC latihan_status, read-only).
// - Post-test: memakai RPC latihan_quiz_start / latihan_quiz_submit (mesin post-test yang sama dengan SmartFin).
(function () {
  const L = window.LATIHAN;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => (v == null || v === '' ? '—' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 }));
  const css = `
  .lt-wrap{font:14px/1.55 'Plus Jakarta Sans',system-ui,sans-serif;color:#1f2937;max-width:980px}
  .lt-card{background:#fff;border:1px solid #efe7df;border-radius:16px;margin-bottom:16px;overflow:hidden}
  .lt-card h4{margin:0;padding:12px 16px;background:#FFF4EE;color:#9A3412;font-size:14.5px;display:flex;justify-content:space-between;gap:10px}
  .lt-card table{width:100%;border-collapse:collapse} .lt-card td{padding:9px 16px;border-top:1px solid #f4efe9;vertical-align:top}
  .lt-card td.k{width:190px;color:#6b7280;font-weight:600} .lt-card td.v{white-space:pre-line} .lt-card td.p{text-align:right;white-space:nowrap;font-weight:700;width:80px}
  .lt-note{padding:9px 16px;color:#9A3412;font-size:12.5px;background:#fffaf6;border-top:1px solid #f4efe9}
  .lt-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px}
  .lt-kpi{background:#fff;border:1px solid #efe7df;border-radius:16px;padding:14px 16px}
  .lt-kpi b{display:block;font-size:28px;color:#E8562C;line-height:1.2} .lt-kpi span{color:#6b7280;font-size:12.5px}
  .lt-kpi.good b{color:#15803d} .lt-kpi.bad b{color:#b91c1c}
  .lt-btns{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:4px 0 18px}
  .lt-btn{border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;border:1px solid #dcd8cc;background:#fff;font-family:inherit;font-size:14px}
  .lt-btn.pri{background:#E8562C;border-color:#E8562C;color:#fff} .lt-btn.warn{background:#9A3412;border-color:#9A3412;color:#fff} .lt-btn:disabled{opacity:.6;cursor:wait}
  .lt-msg{color:#b91c1c;font-size:13px} .lt-ok{color:#15803d} .lt-ng{color:#b91c1c} .lt-muted{color:#6b7280;font-size:13px}
  .lt-warn{border:1px solid #f5c38b;background:#fff7ed;color:#9A3412;border-radius:12px;padding:10px 14px;margin:0 0 16px;font-size:13.5px} .lt-warn ul{margin:6px 0 0 18px;padding:0}
  .lt-q{padding:14px 16px;border-top:1px solid #f4efe9} .lt-q p{margin:0 0 8px;font-weight:600}
  .lt-q label{display:flex;gap:10px;align-items:flex-start;padding:7px 10px;border:1px solid #efe7df;border-radius:10px;margin:6px 0;cursor:pointer}
  .lt-q label:hover{background:#fffaf6} .lt-q input{margin-top:4px}
  .lt-timer{position:sticky;top:0;z-index:5;background:#1f2937;color:#fff;border-radius:12px;padding:10px 16px;margin-bottom:12px;display:flex;justify-content:space-between;font-weight:700}
  .lt-timer.low{background:#b91c1c}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const akun = () => (L.akunAktif ? L.akunAktif() : null);
  const token = () => sessionStorage.getItem('latihan_token') || '';
  const siap = (a) => a && L.MODUL_SIAP && L.MODUL_SIAP.includes(a.moduleNo);
  const modLabel = (a) => 'Modul SMMS ' + (a.moduleNo - 10);

  async function sheet(action) {
    const a = akun(), url = String(window.LATIHAN_SHEET_URL || '').trim();
    if (!url) throw new Error('Google Sheet latihan belum diatur.');
    const res = await window.__latihanFetch(url, { method: 'POST', body: JSON.stringify({ action, result_id: a.resultId, kode: sessionStorage.getItem('latihan_kode') || '' }) });
    const j = await res.json();
    if (!j || j.ok !== true) throw new Error((j && j.message) || 'Sheet latihan tidak merespons.');
    return j;
  }
  const db = async (fn, extra) => {
    if (!token()) throw new Error('Sesi latihan tidak ditemukan. Silakan logout lalu login lagi.');
    return L.db(fn, Object.assign({ p_token: token() }, extra || {}));
  };

  // ---------- menu & section ----------
  function pasangMenu() {
    if (document.getElementById('ltNavTugas')) return;
    const vr = document.getElementById('btnNavViewReport'), first = document.querySelector('.app-section');
    if (!vr || !first) return;
    const mk = (id, sec, icon, label) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sidebar-nav-btn'; b.id = id; b.style.display = 'none';
      b.innerHTML = `<span class="nav-icon" style="display:inline-flex;align-items:center;justify-content:center;font-size:16px">${icon}</span><span>${label}</span>`;
      b.addEventListener('click', () => { window.switchMainSection(sec, b); render(sec); });
      return b;
    };
    const bT = mk('ltNavTugas', 'sec-lt-tugas', '📋', 'Tugas & Nilai'), bP = mk('ltNavPost', 'sec-lt-post', '📝', 'Post-test');
    vr.parentNode.insertBefore(bP, vr.nextSibling); vr.parentNode.insertBefore(bT, vr.nextSibling);
    const sec = (id, tag, judul, sub) => {
      const s = document.createElement('section'); s.id = id; s.className = 'app-section'; s.style.display = 'none';
      s.innerHTML = `<div class="page-title-section"><span class="category-tag">${tag}</span><h2>${judul}</h2><p>${sub}</p></div><div class="lt-wrap" id="${id}-body"></div>`;
      first.parentNode.appendChild(s);
    };
    sec('sec-lt-tugas', 'MODE LATIHAN', 'Tugas & Nilai', 'Soal praktik, progres, rapor praktik, dan ringkasan nilai Anda.');
    sec('sec-lt-post', 'MODE LATIHAN', 'Post-test', 'Post-test resmi modul ini. Nilai tersimpan di SmartFin, jatah percobaan sama dengan di SmartFin.');
  }
  const body = (sec) => document.getElementById(sec + '-body');
  function render(sec) { if (sec === 'sec-lt-tugas') renderTugas(); else renderPost(); }

  // ---------- Tugas & Nilai ----------
  let yakin = false, dataTugas = null;
  const tabelSoal = (t) => `<div class="lt-card"><h4>${esc(t.judul)}</h4><table>${t.baris.map((b) => `<tr><td class="k">${esc(b[0])}</td><td class="v">${esc(b[1])}</td></tr>`).join('')}</table>${t.catatan ? `<div class="lt-note">${esc(t.catatan)}</div>` : ''}</div>`;
  const tabelNilai = (t) => `<div class="lt-card"><h4><span>${esc(t.judul)}</span><span>${esc(t.nilai)} / 100</span></h4><table>${t.rincian.map((r) => {
    const cls = r.poin >= r.maks && r.maks > 0 ? 'lt-ok' : (r.poin <= 0 ? 'lt-ng' : '');
    return `<tr><td class="k">${esc(r.label)}</td><td class="v">${esc(r.ket)}</td><td class="p ${cls}">${r.maks ? `${esc(r.poin)}/${esc(r.maks)}` : esc(r.poin)}</td></tr>`;
  }).join('')}</table></div>`;
  function belumTuntas(pr) {
    if (!pr) return [];
    if (Array.isArray(pr.sisa)) return pr.sisa;
    const out = [];
    if (!pr.t1) out.push('Tugas 1: request belum dikirim.');
    const rev = pr.t2.filter((x) => x.level === 'Review').map((x) => x.ref), dir = pr.t2.filter((x) => x.level === 'Approval').map((x) => x.ref);
    if (rev.length) out.push(`Tugas 2: ${rev.length} request belum diproses (${rev.join(', ')}).`);
    if (dir.length) out.push(`Tugas 2: ${dir.length} request sudah di-review tapi belum disetujui/ditolak sebagai Direktur (${dir.join(', ')}). Cek antrean Approval, level "Approval".`);
    return out;
  }
  function ringkasan(stt, rapor) {
    if (!stt) return '';
    const prak = stt.practice_score != null ? Number(stt.practice_score) : (rapor ? Number(rapor.nilai) : null);
    const test = stt.score != null ? Number(stt.score) : null;
    const wT = Number(stt.w_test), wP = Number(stt.w_practice);
    const akhir = stt.final_score != null ? Number(stt.final_score) : (test != null && prak != null ? Math.round((test * wT + prak * wP) / (wT + wP) * 10) / 10 : null);
    const lulus = akhir != null && akhir >= Number(stt.pass_score) && test >= Number(stt.min_test) && prak >= Number(stt.min_practice);
    const resmi = stt.final_score != null;
    return `<div class="lt-kpis">
      <div class="lt-kpi ${test == null ? '' : test >= stt.min_test ? 'good' : 'bad'}"><b>${num(test)}</b><span>Post-test (terbaik) · min ${num(stt.min_test)}</span></div>
      <div class="lt-kpi ${prak == null ? '' : prak >= stt.min_practice ? 'good' : 'bad'}"><b>${num(prak)}</b><span>Praktik · min ${num(stt.min_practice)}${stt.practice_score == null && rapor ? ' (belum diambil trainer)' : ''}</span></div>
      <div class="lt-kpi ${akhir == null ? '' : lulus ? 'good' : 'bad'}"><b>${num(akhir)}</b><span>Nilai akhir = ${num(wT)}% post-test + ${num(wP)}% praktik · lulus ≥ ${num(stt.pass_score)}${resmi ? '' : ' (estimasi)'}</span></div>
      <div class="lt-kpi ${stt.passed ? 'good' : ''}"><b style="font-size:20px">${stt.passed ? 'LULUS' : (akhir != null ? (lulus ? 'Memenuhi syarat' : 'Belum lulus') : 'Belum lengkap')}</b><span>${stt.cert_no ? 'Sertifikat ' + esc(stt.cert_no) + ' (cetak di SmartFin)' : (lulus && !stt.passed ? 'Sertifikat terbit setelah trainer mengambil nilai praktik' : 'Selesaikan post-test & praktik')}</span></div>
    </div>`;
  }
  // Ulang praktik bila nilai di bawah batas minimal (jatah percobaan diatur di Code.gs: ULANG_MAKS, ULANG_BATAS).
  function riwayatUlang(riw) {
    if (!Array.isArray(riw) || !riw.length) return '';
    return `<p class="lt-muted">Riwayat praktik: ${riw.map((x) => `percobaan ${esc(x.percobaan)} = ${esc(x.nilai)}`).join(' · ')}</p>`;
  }
  function kotakUlang(r, pesan) {
    if (!r || !r.boleh_ulang) {
      if (r && Number(r.nilai) < Number(r.batas_ulang || 60) && Number(r.percobaan) >= Number(r.maks_percobaan || 1))
        return `<div class="lt-warn">Jatah ulang praktik sudah habis (${esc(r.maks_percobaan)} kali percobaan). Hubungi trainer.</div>`;
      return '';
    }
    const sisa = Number(r.maks_percobaan) - Number(r.percobaan);
    return `<div class="lt-warn"><b>Nilai praktik di bawah batas minimal ${esc(r.batas_ulang)}.</b> Anda boleh mengulang praktik dengan soal baru (sisa ${sisa} kali kesempatan).
      Semua data latihan Anda saat ini dihapus dan nilai percobaan barulah yang dipakai.
      <div class="lt-btns" style="margin-top:10px"><button type="button" class="btn primary" data-lt="ulang">${ulangYakin ? 'Ya, hapus data latihan & ulangi praktik' : 'Ulangi praktik'}</button>
      <span class="lt-msg">${esc(pesan || '')}</span></div></div>`;
  }
  let ulangYakin = false;
  async function renderTugas(pesan) {
    const a = akun(), el = body('sec-lt-tugas');
    if (!el || !a) return;
    el.innerHTML = '<p class="lt-muted">Memuat tugas & nilai…</p>';
    let stt = null, j = null, err = '';
    try { stt = await db('latihan_status'); } catch (e) { err = e.message; }
    if (siap(a)) { try { j = await sheet('tugas'); dataTugas = j; } catch (e) { err = err || e.message; } }
    const rapor = j && j.rapor;
    let html = ringkasan(stt, rapor);
    if (!siap(a)) html += `<div class="lt-warn">Latihan praktik ${esc(modLabel(a))} belum tersedia. Gunakan menu modul untuk mengenal tampilan aplikasi.</div>`;
    else if (rapor) {
      html += Object.keys(rapor.detail).filter((k) => rapor.detail[k] && rapor.detail[k].rincian).map((k) => tabelNilai(rapor.detail[k])).join('') +
        `<p class="lt-muted">Nilai praktik ${esc(rapor.nilai)} sudah dikunci${rapor.selesai ? ' pada ' + esc(rapor.selesai) : ''}${rapor.percobaan > 1 ? ` (percobaan ${esc(rapor.percobaan)} dari ${esc(rapor.maks_percobaan)})` : ''}. Trainer mengambil nilai ini ke SmartFin.</p>` +
        riwayatUlang(rapor.riwayat) + kotakUlang(rapor, pesan);
    } else if (j && j.soal) {
      if (Number(j.percobaan) > 1) html += `<div class="lt-warn"><b>Ulang praktik · percobaan ${esc(j.percobaan)} dari ${esc(j.maks_percobaan)}.</b> Soal dan data latihan sudah diganti baru. Nilai yang dipakai adalah nilai percobaan ini.</div>` + riwayatUlang(j.riwayat);
      const sisa = yakin ? belumTuntas(j.progres) : [];
      html += (sisa.length ? `<div class="lt-warn"><b>Belum semua tugas tuntas.</b> Kalau nilai dikunci sekarang, bagian ini tidak dapat nilai penuh:<ul>${sisa.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '') +
        (j.soal.tugas || [j.soal.tugas1, j.soal.tugas2]).map(tabelSoal).join('') +
        `<div class="lt-btns"><button type="button" class="lt-btn" data-lt="muat">↻ Muat ulang</button>
          <button type="button" class="lt-btn ${yakin ? 'warn' : 'pri'}" data-lt="selesai">${yakin ? (sisa.length ? 'Tetap kunci nilai sekarang' : 'Ya, kunci nilai praktik saya') : 'Saya sudah selesai praktik'}</button>
          <span class="lt-msg">${esc(pesan || '')}</span></div>
        <p class="lt-muted">${esc(j.soal.petunjuk || 'Setelah semua tugas selesai, klik "Saya sudah selesai praktik": nilai praktik dikunci dan rapor tampil di halaman ini.')}</p>`;
    }
    if (err) html += `<p class="lt-msg">${esc(err)}</p>`;
    el.innerHTML = html;
  }
  document.addEventListener('click', async (ev) => {
    const t = ev.target.closest('#sec-lt-tugas [data-lt]');
    if (!t) return;
    if (t.dataset.lt === 'muat') { yakin = false; return renderTugas(); }
    if (t.dataset.lt === 'ulang') {
      if (!ulangYakin) { ulangYakin = true; return renderTugas('Klik sekali lagi untuk memulai ulang. Langkah ini tidak bisa dibatalkan.'); }
      t.disabled = true; t.textContent = 'Menyiapkan soal baru…';
      try { await sheet('ulang'); await sheet('login'); ulangYakin = false; location.hash = 'lt-tugas'; location.reload(); }   // login: soal & data simulasi baru disiapkan dulu
      catch (e) { ulangYakin = false; renderTugas(e.message); }
      return;
    }
    if (t.dataset.lt === 'selesai') {
      t.disabled = true;
      if (!yakin) { yakin = true; t.textContent = 'Memeriksa tugas…'; const s0 = await sheet('tugas').catch(() => null); const sisa = belumTuntas(s0 && s0.progres);
        return renderTugas(sisa.length ? 'Masih ada tugas yang belum tuntas (lihat kotak kuning di atas).' : 'Semua tugas sudah diproses. Setelah dikunci, aksi berikutnya tidak dihitung lagi.'); }
      t.textContent = 'Menghitung nilai…';
      try { await sheet('selesai'); yakin = false; renderTugas(); } catch (e) { yakin = false; renderTugas(e.message); }
    }
  });

  // ---------- Post-test ----------
  let quiz = null, timer = null;
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  async function renderPost(pesan) {
    const el = body('sec-lt-post');
    if (!el) return;
    if (quiz) return renderQuiz();
    el.innerHTML = '<p class="lt-muted">Memuat status post-test…</p>';
    let s;
    try { s = await db('latihan_status'); } catch (e) { el.innerHTML = `<p class="lt-msg">${esc(e.message)}</p>`; return; }
    const sisa = Number(s.max_attempts) - Number(s.attempts_used), lulusTes = s.score != null && Number(s.score) >= Number(s.pass_score);
    let aksi;
    if (s.open_attempt) aksi = `<button type="button" class="lt-btn pri" data-lp="mulai">Lanjutkan post-test</button>`;
    else if (lulusTes) aksi = `<span class="lt-ok"><b>Post-test sudah lulus.</b></span>`;
    else if (sisa <= 0) aksi = `<span class="lt-ng">Jatah ${num(s.max_attempts)} percobaan habis. Hubungi trainer untuk remedial.</span>`;
    else if (Number(s.questions_ready) < Number(s.quiz_count)) aksi = `<span class="lt-ng">Bank soal modul ini belum siap. Hubungi trainer.</span>`;
    else aksi = `<button type="button" class="lt-btn pri" data-lp="mulai">${s.attempts_used ? 'Coba lagi' : 'Mulai post-test'}</button><span class="lt-muted">sisa ${num(sisa)} dari ${num(s.max_attempts)} percobaan</span>`;
    el.innerHTML = `<div class="lt-kpis">
        <div class="lt-kpi ${s.score == null ? '' : lulusTes ? 'good' : 'bad'}"><b>${num(s.score)}</b><span>Nilai terbaik · lulus post-test ≥ ${num(s.pass_score)}</span></div>
        <div class="lt-kpi"><b>${num(s.attempts_used)} / ${num(s.max_attempts)}</b><span>Percobaan terpakai</span></div>
        <div class="lt-kpi"><b>${num(s.quiz_count)}</b><span>Soal acak · ${num(s.quiz_minutes)} menit</span></div></div>
      <div class="lt-card"><h4>Aturan post-test</h4><table>
        <tr><td class="k">Soal</td><td class="v">${num(s.quiz_count)} soal pilihan ganda, diacak dari bank soal ${esc(s.module_name)}.</td></tr>
        <tr><td class="k">Waktu</td><td class="v">${num(s.quiz_minutes)} menit sejak tombol Mulai. Lewat waktu = percobaan dinilai 0.</td></tr>
        <tr><td class="k">Percobaan</td><td class="v">Maksimal ${num(s.max_attempts)}× (dihitung bersama post-test di SmartFin). Nilai yang dipakai = nilai terbaik.</td></tr>
        <tr><td class="k">Nilai akhir</td><td class="v">${num(s.w_test)}% post-test + ${num(s.w_practice)}% praktik. Lulus bila nilai akhir ≥ ${num(s.pass_score)}, post-test ≥ ${num(s.min_test)}, dan praktik ≥ ${num(s.min_practice)}.</td></tr>
      </table></div>
      <div class="lt-btns">${aksi}<span class="lt-msg">${esc(pesan || '')}</span></div>`;
  }
  function renderQuiz() {
    const el = body('sec-lt-post'), q = quiz;
    el.innerHTML = `<div class="lt-timer" id="ltTimer"><span>Post-test · ${q.total} soal</span><span id="ltSisa">--:--</span></div>
      <div class="lt-card"><h4>Jawab semua soal, lalu kirim</h4>${q.questions.map((x, i) => `<div class="lt-q"><p>${x.no}. ${esc(x.question)}</p>
        ${x.options.map((o, k) => `<label><input type="radio" name="ltq${i}" value="${k}" ${q.ans[i] === k ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`).join('')}</div>
      <div class="lt-btns"><button type="button" class="lt-btn pri" data-lp="kirim">Kirim jawaban</button><span class="lt-muted" id="ltTerjawab"></span><span class="lt-msg" id="ltQMsg"></span></div>`;
    const upd = () => { const n = q.ans.filter((v) => v != null).length; const e = document.getElementById('ltTerjawab'); if (e) e.textContent = `${n} dari ${q.total} terjawab`; };
    el.querySelectorAll('input[type=radio]').forEach((r) => r.addEventListener('change', () => { q.ans[Number(r.name.slice(3))] = Number(r.value); upd(); }));
    upd(); stopTimer();
    const tick = () => {
      const ms = q.deadline - Date.now(), e = document.getElementById('ltSisa');
      if (!e) return stopTimer();
      const s = Math.max(0, Math.floor(ms / 1000));
      e.textContent = `sisa ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      document.getElementById('ltTimer').classList.toggle('low', s < 120);
      if (ms <= 0) { stopTimer(); kirim(true); }
    };
    tick(); timer = setInterval(tick, 1000);
  }
  async function kirim(otomatis) {
    const q = quiz; if (!q) return;
    const kosong = q.ans.filter((v) => v == null).length;
    if (!otomatis && kosong && !q.konfirm) { q.konfirm = true; document.getElementById('ltQMsg').textContent = `${kosong} soal belum dijawab. Klik "Kirim jawaban" sekali lagi untuk tetap mengirim.`; return; }
    const btn = document.querySelector('#sec-lt-post [data-lp="kirim"]'); if (btn) { btn.disabled = true; btn.textContent = 'Mengirim…'; }
    try {
      const r = await db('latihan_quiz_submit', { p_attempt_id: q.attempt_id, p_answers: q.ans.map((v) => (v == null ? null : v)) });
      quiz = null; stopTimer();
      body('sec-lt-post').innerHTML = `<div class="lt-kpis"><div class="lt-kpi ${r.quiz_passed ? 'good' : 'bad'}"><b>${num(r.score)}</b><span>${r.correct} dari ${r.total} benar</span></div>
        <div class="lt-kpi"><b>${num(r.best)}</b><span>Nilai terbaik</span></div>
        <div class="lt-kpi ${r.passed ? 'good' : ''}"><b style="font-size:20px">${r.passed ? 'LULUS MODUL' : (r.quiz_passed ? 'Post-test lulus' : 'Belum lulus')}</b><span>${r.cert_no ? 'Sertifikat ' + esc(r.cert_no) : (r.quiz_passed ? 'Lanjutkan / selesaikan praktik' : 'Coba lagi bila masih ada jatah')}</span></div></div>
        <div class="lt-btns"><button type="button" class="lt-btn" data-lp="status">Kembali</button><button type="button" class="lt-btn pri" data-lp="nilai">Lihat Tugas & Nilai</button></div>`;
    } catch (e) {
      quiz = null; stopTimer(); renderPost(e.message);
    }
  }
  document.addEventListener('click', async (ev) => {
    const t = ev.target.closest('#sec-lt-post [data-lp]');
    if (!t) return;
    const act = t.dataset.lp;
    if (act === 'status') return renderPost();
    if (act === 'nilai') return document.getElementById('ltNavTugas').click();
    if (act === 'kirim') return kirim(false);
    if (act === 'mulai') {
      t.disabled = true; t.textContent = 'Menyiapkan soal…';
      try {
        const r = await db('latihan_quiz_start');
        const offset = new Date(r.server_now).getTime() - Date.now();
        quiz = { attempt_id: r.attempt_id, total: r.total, questions: r.questions || [], ans: (r.questions || []).map(() => null),
                 deadline: new Date(r.expires_at).getTime() - offset };
        renderQuiz();
      } catch (e) { renderPost(e.message); }
    }
  });

  // ---------- tampil hanya untuk peserta; buka Tugas & Nilai sekali setelah login ----------
  setInterval(() => {
    pasangMenu();
    const a = akun(), show = !!(a && a.peserta);
    ['ltNavTugas', 'ltNavPost'].forEach((id) => { const b = document.getElementById(id); if (b) b.style.display = show ? 'flex' : 'none'; });
    if (!show) { quiz = null; stopTimer(); return; }
    const flag = 'latihan_tugas_dibuka_' + a.resultId;
    if (!sessionStorage.getItem(flag) && document.getElementById('ltNavTugas')) { sessionStorage.setItem(flag, '1'); setTimeout(() => document.getElementById('ltNavTugas').click(), 300); }
  }, 1000);
})();
