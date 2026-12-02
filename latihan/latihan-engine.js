// =====================================================================================
// SMMS-BIMA — MODE LATIHAN: database tiruan pengganti supabase-js
// - Data referensi (katalog, project, WO, fungsi) dari latihan-ref.js (salinan data SMMS asli),
//   dan bisa ditimpa trainer lewat tab ref_* di Google Sheet. Akun latihan dari latihan-seed.js.
// - Data transaksi (request, request_approval, ...) disimpan bersama di Google Sheet lewat
//   Apps Script (LATIHAN_SHEET_URL), supaya peserta A bisa mengajukan dan peserta B menyetujui.
// - Tidak ada satu pun panggilan ke database SMMS asli.
// =====================================================================================
window.LATIHAN = (function () {
  const T = {};                 // tabel: nama -> array baris
  const RPC = {};               // nama RPC -> function(params) (boleh async)
  // Tabel transaksi yang disimpan di Sheet, beserta kolom kuncinya.
  const SYNC = { request: 'ID', request_approval: 'RefNo', resource_latihan: 'KEY' };
  const seedRows = {};          // salinan baris awal tabel SYNC (dari seed)
  let lastLoad = 0, loading = null, sheetOk = null, sheetMsg = '';

  const url = () => String(window.LATIHAN_SHEET_URL || '').trim();
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function snapshotSeed() {
    Object.keys(SYNC).forEach((t) => { seedRows[t] = clone(T[t] || []); });
  }

  // ---------- Sinkron dengan Google Sheet ----------
  async function reload(force) {
    if (!url()) { sheetOk = null; return; }
    if (!force && Date.now() - lastLoad < 4000) return;
    if (loading) return loading;
    loading = (async () => {
      try {
        const res = await window.__latihanFetch(url() + '?action=load&_=' + Date.now());
        const j = await res.json();
        if (!j || j.ok !== true) throw new Error((j && j.message) || 'Respon Sheet tidak valid');
        Object.keys(SYNC).forEach((t) => {
          const key = SYNC[t];
          const merged = clone(seedRows[t] || []);
          (j.tables && j.tables[t] || []).forEach((row) => {
            const i = merged.findIndex((r) => String(r[key]) === String(row[key]));
            if (i >= 0) merged[i] = row; else merged.push(row);
          });
          T[t] = merged;
        });
        // Peserta sesi training (dikirim trainer dari SmartFin; tanpa kode).
        if (typeof window.LATIHAN.applyPeserta === 'function') window.LATIHAN.applyPeserta(j.peserta || []);
        if (typeof window.LATIHAN.afterReload === 'function') window.LATIHAN.afterReload();
        // Data referensi (project, WO, fungsi, katalog) yang bisa diedit trainer di tab ref_* Sheet.
        if (j.ref && typeof window.LATIHAN.applyRef === 'function') {
          try { window.LATIHAN.applyRef(j.ref); } catch (e) { console.warn('[LATIHAN] data referensi Sheet tidak valid:', e); }
        }
        lastLoad = Date.now(); sheetOk = true; sheetMsg = '';
      } catch (e) {
        sheetOk = false; sheetMsg = e.message;
        console.warn('[LATIHAN] Gagal memuat Sheet:', e);
      } finally { loading = null; updateBanner(); }
    })();
    return loading;
  }

  // Simpan baris ke tabel lokal + kirim ke Sheet (upsert berdasarkan kolom kunci).
  async function persist(table, rows, logAksi) {
    const key = SYNC[table];
    rows.forEach((row) => {
      const arr = T[table] = T[table] || [];
      const i = key ? arr.findIndex((r) => String(r[key]) === String(row[key])) : -1;
      if (i >= 0) arr[i] = Object.assign({}, arr[i], row); else arr.push(row);
    });
    if (!key || !url()) return;
    const full = rows.map((row) => T[table].find((r) => String(r[key]) === String(row[key])));
    try {
      const res = await window.__latihanFetch(url(), {
        method: 'POST',
        body: JSON.stringify({ action: 'upsert', table, key, rows: full,
          akun: (currentUserName() || '-'), aksi: logAksi || ('simpan ' + table) }),
      });
      const j = await res.json();
      if (!j || j.ok !== true) throw new Error((j && j.message) || 'Gagal simpan ke Sheet');
      sheetOk = true; sheetMsg = '';
    } catch (e) {
      sheetOk = false; sheetMsg = e.message;
      console.warn('[LATIHAN] Gagal simpan ke Sheet:', e);
      throw new Error('Data latihan gagal disimpan ke Google Sheet (' + e.message + '). Coba lagi.');
    } finally { updateBanner(); }
  }

  // Simpan beberapa tabel sekaligus dalam 1 panggilan ke Sheet (aksi upsertMany). list: [[tabel, baris[]], ...]
  async function persistMany(list, logAksi) {
    list.forEach(([table, rows]) => {
      const key = SYNC[table], arr = T[table] = T[table] || [];
      rows.forEach((row) => {
        const i = key ? arr.findIndex((r) => String(r[key]) === String(row[key])) : -1;
        if (i >= 0) arr[i] = Object.assign({}, arr[i], row); else arr.push(row);
      });
    });
    if (!url()) return;
    const items = list.filter(([t, rows]) => SYNC[t] && rows.length).map(([table, rows]) => ({ table, key: SYNC[table],
      rows: rows.map((row) => T[table].find((r) => String(r[SYNC[table]]) === String(row[SYNC[table]]))) }));
    if (!items.length) return;
    try {
      const res = await window.__latihanFetch(url(), { method: 'POST',
        body: JSON.stringify({ action: 'upsertMany', items, akun: (currentUserName() || '-'), aksi: logAksi || 'simpan data' }) });
      const j = await res.json();
      if (!j || j.ok !== true) throw new Error((j && j.message) || 'Gagal simpan ke Sheet');
      sheetOk = true; sheetMsg = '';
    } catch (e) {
      sheetOk = false; sheetMsg = e.message;
      console.warn('[LATIHAN] Gagal simpan ke Sheet:', e);
      throw new Error('Data latihan gagal disimpan ke Google Sheet (' + e.message + '). Coba lagi.');
    } finally { updateBanner(); }
  }

  function currentUserName() {
    try { return (JSON.parse(sessionStorage.getItem('bima_user') || 'null') || {}).nama; } catch (e) { return ''; }
  }

  // ---------- Pengganti supabase-js ----------
  function applyFilters(rows, f) {
    return rows.filter((r) => f.every(([op, col, val]) => {
      const v = r[col];
      if (op === 'eq') return String(v) === String(val);
      if (op === 'neq') return String(v) !== String(val);
      if (op === 'in') return (val || []).map(String).includes(String(v));
      if (op === 'is') return val === null ? v == null : v === val;
      if (op === 'not_is') return v != null;
      if (op === 'gte') return v >= val;
      if (op === 'lte') return v <= val;
      if (op === 'gt') return v > val;
      if (op === 'lt') return v < val;
      if (op === 'ilike') return String(v || '').toLowerCase().includes(String(val).replace(/%/g, '').toLowerCase());
      return true;
    }));
  }
  function builder(table) {
    const st = { f: [], order: [], limit: null, single: false, maybe: false, mode: 'select' };
    const exec = async () => {
      if (st.mode !== 'select') {
        // Aplikasi asli menulis lewat RPC; tulis langsung ke tabel diabaikan di mode latihan.
        console.info('[LATIHAN] tulis langsung ke tabel diabaikan:', table, st.mode);
        return { data: [], error: null };
      }
      await reload(false);
      let rows = clone(T[table] || []);
      // Peserta hanya melihat request miliknya + paket review untuknya (lihat latihan-seed.js).
      if (typeof window.LATIHAN.viewFilter === 'function') rows = window.LATIHAN.viewFilter(table, rows);
      rows = applyFilters(rows, st.f);
      st.order.forEach(([c, asc]) => rows.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1)));
      if (st.limit != null) rows = rows.slice(0, st.limit);
      if (st.single || st.maybe) return { data: rows[0] || null, error: (st.single && !rows[0]) ? { message: 'not found' } : null };
      return { data: rows, error: null, count: rows.length };
    };
    const b = {
      select() { return b; }, insert() { st.mode = 'insert'; return b; }, update() { st.mode = 'update'; return b; },
      upsert() { st.mode = 'upsert'; return b; }, delete() { st.mode = 'delete'; return b; },
      eq(c, v) { st.f.push(['eq', c, v]); return b; }, neq(c, v) { st.f.push(['neq', c, v]); return b; },
      in(c, v) { st.f.push(['in', c, v]); return b; }, is(c, v) { st.f.push(['is', c, v]); return b; },
      not(c, op, v) { if (op === 'is') st.f.push(['not_is', c, v]); return b; },
      gte(c, v) { st.f.push(['gte', c, v]); return b; }, lte(c, v) { st.f.push(['lte', c, v]); return b; },
      gt(c, v) { st.f.push(['gt', c, v]); return b; }, lt(c, v) { st.f.push(['lt', c, v]); return b; },
      like(c, v) { st.f.push(['ilike', c, v]); return b; }, ilike(c, v) { st.f.push(['ilike', c, v]); return b; },
      or() { return b; }, filter() { return b; }, match(o) { Object.entries(o).forEach(([c, v]) => st.f.push(['eq', c, v])); return b; },
      order(c, o) { st.order.push([c, !(o && o.ascending === false)]); return b; }, limit(n) { st.limit = n; return b; }, range() { return b; },
      single() { st.single = true; return b; }, maybeSingle() { st.maybe = true; return b; },
      then(res, rej) { return exec().then(res, rej); },
    };
    return b;
  }
  const client = {
    from: (t) => builder(t),
    rpc: async (name, params) => {
      const h = RPC[name];
      try {
        if (/^op_list_/.test(name)) await reload(false);
        if (typeof h === 'function') return { data: await h(params || {}), error: null };
        if (h !== undefined) return { data: clone(h), error: null };
        return { data: { status: 'LATIHAN', message: 'Fitur ini belum tersedia di Mode Latihan.' }, error: null };
      } catch (e) {
        return { data: null, error: { message: e.message } };
      }
    },
    storage: { from: () => ({ upload: async () => ({ data: {}, error: null }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    auth: { getSession: async () => ({ data: { session: null } }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel() {},
  };

  // ---------- Banner MODE LATIHAN ----------
  function updateBanner() {
    const el = document.getElementById('latihanBanner');
    if (!el) return;
    const status = !url()
      ? '<span class="lb-pill">Mode lokal · data hanya di browser ini</span>'
      : sheetOk === false
        ? `<span class="lb-pill lb-bad">Sheet tidak terhubung: ${sheetMsg.replace(/[<>&]/g, '')}</span>`
        : '<span class="lb-pill">Tersimpan bersama di Google Sheet latihan</span>';
    el.querySelector('.lb-status').innerHTML = status;
  }

  return { T, RPC, SYNC, client, reload, persist, persistMany, snapshotSeed, updateBanner, clone };
})();

// fetch asli disimpan; fetch ke layanan Google lain (Drive, email RFQ) diblok di mode latihan.
window.__latihanFetch = window.fetch.bind(window);
window.fetch = function (input, init) {
  const u = String((input && input.url) || input);
  if (/^https:\/\/script\.google(usercontent)?\.com\//.test(u) && u.indexOf(String(window.LATIHAN_SHEET_URL || '').split('?')[0] || '\u0000') !== 0) {
    console.info('[LATIHAN] panggilan ke Google diblok:', u);
    return Promise.resolve(new Response(JSON.stringify({ status: 'success', ok: true, fileId: 'latihan-' + Date.now(), url: '' }),
      { headers: { 'Content-Type': 'application/json' } }));
  }
  if (/supabase\.co\//.test(u)) {
    return Promise.reject(new Error('Mode Latihan: koneksi ke database asli diblok.'));
  }
  return window.__latihanFetch(input, init);
};

window.supabase = { createClient: () => window.LATIHAN.client };
window.supabaseHeartbeat = function () {};
