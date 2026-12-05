// =====================================================================================
// SMMS-BIMA — MODE LATIHAN: data awal & logika server tiruan (Modul SMMS 2: Request & Approval)
// Akun & transaksi di sini FIKTIF. Project, WO, fungsi & katalog = salinan data SMMS (latihan-ref.js).
// =====================================================================================
(function () {
  const L = window.LATIHAN, T = L.T, RPC = L.RPC;
  const ts = (d) => `2026-11-${String(d).padStart(2, '0')}T08:00:00+08:00`;
  const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // WITA

  // ---------- Akun ----------
  // 1) Trainer Latihan (password: LATIHAN_PASSWORD) — untuk demo & pengecekan trainer.
  // 2) Peserta sesi training SmartFin — dikirim trainer dari SmartFin ke tab "peserta" di Google Sheet.
  //    Login pakai nama sendiri + kode latihan (dicek oleh Sheet). Semua peran Modul 2: REQ, RR, AR.
  const AKUN = [{ id: 7399, nama: 'Trainer Latihan', kualifikasi: 'Trainer', dept: 'Project Control', pic: 'REQ, MR, IV, RFQ, SVR, PO, TV', author: 'RR, AR, RV, AV, ASV, APO', type: '015' }];
  const PESERTA_BASE = 80000000;
  let PESERTA = [];
  // Hak menu peserta HANYA dari modul sesinya (PIC/Author asli diabaikan).
  const PERAN_MODUL = {
    11: { pic: 'MR', author: '' },
    12: { pic: 'REQ', author: 'RR, AR' },
    13: { pic: 'IV, RFQ, SVR', author: 'RV, AV, ASV' },
    14: { pic: 'PO', author: 'APO' },
    15: { pic: 'TV', author: '' },
  };
  L.MODUL_SIAP = [11, 12, 13, 14, 15];
  // Panggil RPC latihan_* di database (login, status & post-test). Hanya fungsi latihan_* yang diizinkan.
  L.db = async function (fn, params) {
    if (!/^latihan_[a-z_]+$/.test(fn)) throw new Error('RPC tidak diizinkan di mode latihan');
    const cfg = window.LATIHAN_DB || {};
    if (!cfg.url || !cfg.key) throw new Error('Koneksi database latihan belum diatur (latihan-config.js).');
    let res;
    try {
      res = await window.__latihanFetch(cfg.url + '/rest/v1/rpc/' + fn, { method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.key, Authorization: 'Bearer ' + cfg.key }, body: JSON.stringify(params || {}) });
    } catch (e) { throw new Error('Tidak bisa terhubung ke server. Cek internet lalu coba lagi.'); }
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new Error((j && (j.message || j.hint)) || ('Server menolak (' + res.status + ')'));
    return j;
  };   // modul yang latihan + penilaiannya sudah tersedia
  const labelModul = (no) => 'Modul SMMS ' + (Number(no) - 10);
  const pesertaAkun = () => PESERTA.map((x) => {
    const no = Number(x.module_no) || 12, peran = PERAN_MODUL[no] || { pic: '', author: '' };
    return { id: PESERTA_BASE + Number(x.result_id), resultId: Number(x.result_id), nama: String(x.nama || ''), moduleNo: no,
      label: String(x.nama || '') + ' · ' + labelModul(no), kualifikasi: 'Peserta Training ' + labelModul(no), dept: '',
      pic: peran.pic, author: peran.author, type: '015', peserta: true };
  });
  const semuaAkun = () => AKUN.concat(pesertaAkun());
  const akunRows = () => semuaAkun().map((a) => ({ Id: a.id, NamaPersonnel: a.nama, Kualifikasi: a.kualifikasi, Departemen: a.dept,
    Type: a.type, IsActive: true, QrCodeId: 'LAT' + a.id }));
  let fungsiRows = [];
  const rebuildKaryawan = () => { T.karyawanTbl = akunRows().concat(fungsiRows); };
  L.applyPeserta = function (list) {
    // Hanya peserta modul SMMS (11–15); peserta modul SmartFin (1–7) memakai fin.fusion4app.com/latihan.
    PESERTA = (Array.isArray(list) ? list : []).filter((x) => x && x.result_id && x.nama && !(Number(x.module_no) >= 1 && Number(x.module_no) <= 10));
    rebuildKaryawan();
  };

  // ---------- Data referensi: project, WO, fungsi/bidang biaya, katalog ----------
  // Sumber: latihan-ref.js (salinan sebagian data SMMS asli). Kalau tab ref_* di Google Sheet terisi,
  // isinya menimpa data ini (trainer bisa tambah/ubah item tanpa ubah kode).
  const KATALOG = ['material', 'consumables', 'tools', 'heavyEquipment', 'serviceOrder'];
  const kosong = (v) => v === '' || v === undefined || v === null;
  const teks = (v) => (kosong(v) ? '' : String(v).trim());
  const kodeProj = (v) => { const t = teks(v); return /^\d{1,2}$/.test(t) ? t.padStart(3, '0') : t; }; // 14 -> "014"
  L.applyRef = function (ref) {
    if (!ref) return;
    KATALOG.forEach((t) => {
      const rows = (ref[t] || []).filter((r) => !kosong(r.ID) && !kosong(r.Group));
      if (rows.length) T[t] = rows.map((r) => ({ ID: /^\d+$/.test(teks(r.ID)) ? Number(r.ID) : teks(r.ID), Group: teks(r.Group),
        Specification: kosong(r.Specification) ? null : teks(r.Specification), Size: kosong(r.Size) ? null : teks(r.Size),
        Unit: kosong(r.Unit) ? null : teks(r.Unit), created_at: ts(1) }));
    });
    const projs = (ref.projects || []).filter((p) => !kosong(p.code));
    if (projs.length) RPC.op_list_projects_public = projs.map((p) => ({ id: 'p-' + kodeProj(p.code), code: kodeProj(p.code), name: teks(p.name),
      client: teks(p.client), divisi: teks(p.divisi), projectType: teks(p.projectType).toUpperCase() || 'CLIENT', status: teks(p.status).toUpperCase() || 'ACTIVE' }));
    const wos = (ref.workorders || []).filter((w) => !kosong(w.number) && !kosong(w.projectCode));
    if (wos.length) RPC.op_list_work_orders_public = wos.map((w) => {
      const code = kodeProj(w.projectCode), pr = (RPC.op_list_projects_public || []).find((p) => p.code === code) || {};
      return { id: 'w-' + teks(w.number), number: teks(w.number), title: teks(w.title), projectId: 'p-' + code, projectCode: code,
        projectName: pr.name || code, projectType: pr.projectType || '', status: teks(w.status).toUpperCase() || 'APPROVED',
        woKind: teks(w.woKind).toUpperCase() || 'DIRECT', departemen: teks(w.departemen) };
    });
    // Daftar Fungsi / bidang biaya di form = Departemen karyawan aktif -> baris "fungsi" (tidak bisa login).
    const depts = (ref.departemen || []).map((d) => teks(typeof d === 'object' ? d.Departemen : d)).filter(Boolean);
    if (depts.length) { fungsiRows = depts.map((d, i) => ({ Id: 9000 + i, NamaPersonnel: '(Fungsi) ' + d,
      Kualifikasi: '', Departemen: d, Type: '', IsActive: true, QrCodeId: null })); rebuildKaryawan(); }
  };
  rebuildKaryawan();
  L.applyRef(window.LATIHAN_REF || {});

  // Nomor WO departemen (meniru public.op_generate_dept_ref): <WO dept>-<tahun>-<urut 3 digit>[-<project>]
  RPC.op_generate_dept_ref = async (p) => {
    const dept = teks(p.p_departemen);
    if (!dept) throw new Error('Departemen wajib diisi');
    const base = (RPC.op_list_work_orders_public || []).find((w) => w.departemen === dept && w.projectType === 'INTERNAL');
    if (!base) throw new Error(`WO departemen "${dept}" tidak ditemukan`);
    if (!p.p_peek) await L.reload(true);
    const yr = today().slice(0, 4), prefix = `${base.number}-${yr}-`;
    const terpakai = T.request.map((r) => String(r.WO_NO || '')).filter((n) => n.startsWith(prefix))
      .map((n) => parseInt(n.slice(prefix.length, prefix.length + 3), 10) || 0);
    const seq = (terpakai.length ? Math.max(...terpakai) : 0) + 1;
    const proj = teks(p.p_project_code);
    return prefix + String(seq).padStart(3, '0') + (proj ? '-' + proj : '');
  };

  // ---------- Contoh transaksi awal (sama untuk semua peserta) ----------
  const req = (id, ref, wo, desc, grp, qty, unit, st, by, d, purpose) => ({ ID: id, RefNo: ref, PROJECTID: 15, WO_NO: wo, ItemGroup: grp,
    ItemDescription: desc, QTY: qty, UNIT: unit, ExpectedDate: '2026-12-15', Status: st, RequestBy: by, DATE_REQUEST: d, Purpose: purpose,
    created_at: d + 'T09:00:00+08:00' });
  T.request = [
    req(1, 'BIMA/REQ/20261127-0001', 'WO-001', '[Katup / Valve] Ball Valve (Kuningan/Stainless Steel) (Diameter 1/2 inci - 2 inci)', 'Material', 12, 'Ea', 'Disetujui', 'Contoh Pemohon A', '2026-11-27', 'CONTOH — Penggantian valve line air Tanjung Batu'),
    req(2, 'BIMA/REQ/20261128-0002', 'WO-001-PHM', '[Electrode] AWS E7016 / E7018 (Mild Steel) (3.2 mm)', 'Consumables', 40, 'kg', 'Menunggu Review', 'Contoh Pemohon B', '2026-11-28', 'CONTOH — Pengelasan support pipa'),
  ];
  T.request_approval = [
    { RefNo: 'BIMA/REQ/20261127-0001', ProjectID: '015', Area: null, CurrentLevel: 'Approved', CreatedAt: '2026-11-27T09:00:00+08:00' },
    { RefNo: 'BIMA/REQ/20261128-0002', ProjectID: '015', Area: null, CurrentLevel: 'Review', CreatedAt: '2026-11-28T09:00:00+08:00' },
  ];
  // Tabel modul lain dikosongkan supaya menu lain tidak error.
  ['vendor', 'rfq', 'rfqDetail', 'rfqVendor', 'rfqQuote', 'rfqVendorTerm', 'purchaseOrder', 'purchaseOrderDetail',
   'vendorReceiving', 'delivery', 'siteReceiving', 'endUserReceiving', 'materialReturn'].forEach((t) => { T[t] = T[t] || []; });
  T.resource_latihan = T.resource_latihan || [];
  L.snapshotSeed();

  // ---------- Login & sesi ----------
  const akunById = (id) => semuaAkun().find((a) => String(a.id) === String(id));
  const akunDariToken = (tok) => { const m = /^lat-(\d+)-/.exec(String(tok || '')); return m ? akunById(m[1]) : null; };
  const userOf = (a) => ({ id: a.id, nama: a.nama, kualifikasi: a.kualifikasi, author: a.author, pic: a.pic });
  RPC.search_active_karyawan = async (p) => {
    await L.reload(false);
    const q = String(p.p_query || '').toLowerCase().trim();
    return semuaAkun().filter((a) => a.nama.toLowerCase().includes(q)).slice(0, 12).map((a) => ({ id: a.id, nama: a.label || a.nama }));
  };
  RPC.fusion_login = async (p) => {
    await L.reload(false);
    const a = akunById(p.p_id);
    if (!a) return { error: 'Nama tidak terdaftar sebagai peserta latihan. Minta trainer mengirim ulang daftar peserta dari SmartFin.' };
    if (a.peserta) {
      // Password asli (paswordTbl) dicek oleh database lewat RPC latihan_login (read-only, batas 5x salah).
      const lg = await L.db('latihan_login', { p_result_id: a.resultId, p_password: String(p.p_password || '') });
      if (!lg || lg.error || !lg.token) return { error: (lg && lg.error) || 'Login gagal.' };
      try {
        sessionStorage.setItem('latihan_token', lg.token);
        sessionStorage.setItem('latihan_kode', String(lg.kode || '').toUpperCase());
      } catch (e) {}
      // Siapkan soal & paket review di Google Sheet (sekali per peserta per putaran).
      const url = String(window.LATIHAN_SHEET_URL || '').trim();
      if (url && L.MODUL_SIAP.includes(a.moduleNo)) {
        try {
          await window.__latihanFetch(url, { method: 'POST', body: JSON.stringify({ action: 'login', result_id: a.resultId, kode: lg.kode }) });
        } catch (e) { /* soal dibuat ulang saat membuka Tugas & Nilai */ }
      }
    } else if (String(p.p_password) !== String(window.LATIHAN_PASSWORD)) {
      return { error: 'Password Trainer Latihan salah.' };
    }
    return { token: `lat-${a.id}-${Math.random().toString(36).slice(2, 10)}`, expiresAt: new Date(Date.now() + 8 * 3600e3).toISOString(), user: userOf(a) };
  };
  RPC.fusion_session_info = async (p) => {
    let a = akunDariToken(p.p_token);
    if (!a) { await L.reload(true); a = akunDariToken(p.p_token); }
    if (!a) return { status: 'SESSION_EXPIRED', message: 'Sesi latihan habis, silakan login lagi.' };
    return { status: 'OK', expiresAt: new Date(Date.now() + 8 * 3600e3).toISOString(), user: userOf(a) };
  };
  RPC.fusion_logout = async () => {
    const t = sessionStorage.getItem('latihan_token');
    if (t) { try { await L.db('latihan_logout', { p_token: t }); } catch (e) {} }
    ['latihan_token', 'latihan_kode'].forEach((k) => sessionStorage.removeItem(k));
    return { status: 'OK' };
  };
  RPC.fin_sso_ticket = { status: 'LATIHAN', message: 'Training & Sertifikat tidak tersedia di Mode Latihan.' };

  // ---------- Request (meniru public.request_buat) ----------
  const uniqId = () => (Math.floor(Date.now() / 1000) % 10000000) * 100 + Math.floor(Math.random() * 100); // unik antar peserta
  function newRefNo() {
    const d = today().replace(/-/g, '');
    for (;;) {
      const ref = `BIMA/REQ/${d}-${String(Math.floor(1000 + Math.random() * 9000))}`;
      if (!T.request.some((r) => r.RefNo === ref)) return ref;
    }
  }
  RPC.request_buat = async (p) => {
    const a = akunDariToken(p.p_token);
    if (!a) return { status: 'SESSION_EXPIRED', message: 'Sesi habis, silakan login lagi.' };
    const h = p.p_header || {}, items = p.p_items || [];
    const proj = String(h.projectId || '').trim();
    if (!proj) return { status: 'INVALID', message: 'Project wajib diisi.' };
    if (!Array.isArray(items) || items.length === 0 || items.length > 200) return { status: 'INVALID', message: 'Item request kosong / terlalu banyak.' };
    await L.reload(true);
    const ref = newRefNo(), now = new Date().toISOString(), area = String(h.area || '').trim().toUpperCase() || null;
    const rows = items.map((it) => {
      const grp = it.ItemGroup || 'Material', tanpaDurasi = ['material', 'consumables'].includes(String(grp).toLowerCase());
      return { ID: uniqId(), DATE_REQUEST: today(), PROJECTID: Number(proj.replace(/\D/g, '')) || proj, Area: area,
        WO_NO: h.woNo || null, ItemGroup: grp, ItemID: /^\d+$/.test(String(it.ItemID)) ? Number(it.ItemID) : null,
        ItemDescription: String(it.ItemDescription || ''), QTY: Math.round(Number(it.QTY) || 0), UNIT: it.UNIT || '',
        Duration: tanpaDurasi ? null : (Number(it.Duration) || null), DurUnit: tanpaDurasi ? '' : (it.DurUnit || ''),
        Purpose: h.purpose || '', ExpectedDate: /^\d{4}-\d{2}-\d{2}$/.test(h.expectedDate || '') ? h.expectedDate : null,
        CostType: h.costType || null, CostFunction: h.costFunction || null, Status: 'Menunggu Review', RequestBy: a.nama, PemohonId: a.id,
        RefNo: ref, created_at: now };
    });
    await L.persist('request_approval', [{ RefNo: ref, ProjectID: proj, Area: area, CurrentLevel: 'Review', CreatedAt: now }], 'buat request ' + ref);
    await L.persist('request', rows, 'buat request ' + ref + ' (' + rows.length + ' item)');
    return { status: 'OK', refNo: ref, items: rows.length, requestBy: a.nama };
  };
  // PDF report request: disimpan di browser ini saja (blob URL), tidak ke Drive / Sheet.
  const REPORT = {};
  const pasangReport = () => T.request.forEach((r) => { if (REPORT[r.RefNo]) r.ReportURL = REPORT[r.RefNo]; });
  RPC.request_set_report = (p) => {
    const u = (window.__latihanFiles || {})[p.p_file_id];
    if (u) { REPORT[p.p_refno] = u; pasangReport(); }
    return { status: 'OK' };
  };
  L.afterReload = pasangReport;
  RPC.request_sinkron_status = { status: 'OK' };

  // ---------- Review / Approval (meniru public.request_proses) ----------
  function bolehProses(a, level, proj, area) {
    const tokens = [...String(a.author || '').split(','), ...String(a.pic || '').split(',')].map((s) => s.trim().toUpperCase()).filter(Boolean);
    const p = String(proj || '').trim(), targets = area ? [p + area] : [p];
    const kode = level === 'Review' ? 'RR' : 'AR';
    return tokens.includes(kode) || tokens.includes('ALL') || targets.some((tg) => tokens.includes(kode + '-' + tg));
  }
  RPC.request_proses = async (p) => {
    const a = akunDariToken(p.p_token);
    if (!a) return { status: 'SESSION_EXPIRED', message: 'Sesi habis, silakan login lagi.' };
    const dec = String(p.p_decision || '').trim().toLowerCase();
    if (dec !== 'approve' && dec !== 'reject') return { status: 'INVALID', message: 'Keputusan harus Approve atau Reject.' };
    await L.reload(true);
    const appr = T.request_approval.find((x) => x.RefNo === p.p_refno);
    if (!appr) return { status: 'NOT_FOUND', message: 'Data approval request tidak ditemukan.' };
    if (!['Review', 'Approval'].includes(appr.CurrentLevel)) return { status: 'DONE', message: `Request ini sudah selesai diproses (${appr.CurrentLevel}).` };
    if (a.peserta && String(appr.Latihan_Untuk || '') !== String(a.resultId))
      return { status: 'NO_ACCESS', message: 'Request ini bukan bagian tugas review Anda.' };
    if (!bolehProses(a, appr.CurrentLevel, appr.ProjectID, appr.Area))
      return { status: 'NO_ACCESS', message: `Anda tidak punya wewenang ${appr.CurrentLevel} request proyek ${appr.ProjectID || '-'}.` };
    const now = new Date().toISOString();
    let level, status, upd;
    if (dec === 'reject') { level = 'Rejected'; status = 'Ditolak'; upd = { RejectedBy: a.nama, RejectedAt: now, RejectReason: String(p.p_reason || '').slice(0, 1000) }; }
    else if (appr.CurrentLevel === 'Review') { level = 'Approval'; status = 'Menunggu Approval Direktur'; upd = { ReviewedBy: a.nama, ReviewedAt: now }; }
    else { level = 'Approved'; status = 'Disetujui'; upd = { ApprovedBy: a.nama, ApprovedAt: now }; }
    const wasReview = appr.CurrentLevel === 'Review';
    await L.persist('request_approval', [Object.assign({ RefNo: appr.RefNo, CurrentLevel: level }, upd)], `${dec === 'reject' ? 'tolak' : 'setujui'} ${appr.RefNo} → ${status}`);
    const rows = T.request.filter((r) => r.RefNo === appr.RefNo).map((r) => ({ ID: r.ID, Status: status }));
    if (rows.length) await L.persist('request', rows, 'status ' + appr.RefNo + ' → ' + status);
    return { status: 'OK', currentLevel: level, statusRequest: status, wasReview };
  };

  // ---------- Master Resources (meniru public.resource_simpan / resource_hapus) ----------
  // Perubahan katalog disimpan sebagai lapisan per akun di tabel "resource_latihan" (Google Sheet),
  // jadi katalog asli & peserta lain tidak ikut berubah.
  const KAT_TABLE = { Material: 'material', Consumables: 'consumables', HeavyEquipment: 'heavyEquipment', Tools: 'tools', ServiceOrder: 'serviceOrder' };
  const TABLE_KAT = Object.fromEntries(Object.entries(KAT_TABLE).map(([k, v]) => [v, k]));
  function lapisanKatalog(table, rows, owner) {
    const kat = TABLE_KAT[table];
    const ov = (T.resource_latihan || []).filter((x) => String(x.Pemilik) === String(owner) && x.Kategori === kat);
    const byId = {}; ov.forEach((x) => { byId[String(x.ID)] = x; });
    const out = rows.filter((r) => !(byId[String(r.ID)] && byId[String(r.ID)].Hapus)).map((r) => {
      const o = byId[String(r.ID)];
      return o && o.Asal === 'BASE' ? Object.assign({}, r, { Group: o.Group, Specification: o.Specification, Size: o.Size, Unit: o.Unit }) : r;
    });
    ov.filter((x) => x.Asal !== 'BASE' && !x.Hapus).forEach((x) => out.push({ ID: Number(x.ID), Group: x.Group, Specification: x.Specification,
      Size: x.Size, Unit: x.Unit, created_at: x.Waktu }));
    return out.sort((a, b) => Number(a.ID) - Number(b.ID));
  }
  function cekMaster(p) {
    const a = akunDariToken(p.p_token);
    if (!a) return { err: { status: 'SESSION_EXPIRED', message: 'Sesi habis, silakan login lagi.' } };
    const tokens = String(a.pic || '').split(',').map((x) => x.trim().toUpperCase());
    if (!tokens.includes('MR')) return { err: { status: 'NO_ACCESS', message: 'Anda tidak memiliki hak akses Input Master Resources (tag MR).' } };
    const table = KAT_TABLE[p.p_kategori];
    if (!table) return { err: { status: 'INVALID', message: 'Kategori tidak dikenal.' } };
    return { a, table, kat: p.p_kategori };
  }
  const potong = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  RPC.resource_simpan = async (p) => {
    const c = cekMaster(p); if (c.err) return c.err;
    if (!potong(p.p_spec, 500)) return { status: 'INVALID', message: 'Spesifikasi wajib diisi.' };
    await L.reload(true);
    const owner = c.a.id, view = lapisanKatalog(c.table, T[c.table] || [], owner), now = new Date().toISOString();
    const nilai = { Group: potong(p.p_group, 200), Specification: potong(p.p_spec, 500), Size: potong(p.p_size, 200), Unit: potong(p.p_unit, 50) };
    let row;
    if (p.p_id == null) {
      const id = view.reduce((m, x) => Math.max(m, Number(x.ID) || 0), 0) + 1;
      row = Object.assign({ KEY: `${owner}|${c.kat}|${id}`, Pemilik: String(owner), Latihan_Untuk: String(c.a.resultId || ''), Kategori: c.kat, ID: id,
        Asal: 'BARU', Hapus: false, Waktu: now, DiubahOleh: c.a.nama }, nilai);
    } else {
      if (!view.some((x) => String(x.ID) === String(p.p_id))) return { status: 'NOT_FOUND', message: 'Data tidak ditemukan.' };
      const key = `${owner}|${c.kat}|${p.p_id}`, lama = (T.resource_latihan || []).find((x) => x.KEY === key);
      row = Object.assign({ KEY: key, Pemilik: String(owner), Latihan_Untuk: String(c.a.resultId || ''), Kategori: c.kat, ID: Number(p.p_id),
        Asal: lama ? lama.Asal : 'BASE', Hapus: false }, nilai, { Waktu: now, DiubahOleh: c.a.nama });
    }
    await L.persist('resource_latihan', [row], `${p.p_id == null ? 'tambah' : 'ubah'} ${c.kat} ID ${row.ID}: ${nilai.Group} / ${nilai.Specification}`);
    return { status: 'OK', id: row.ID };
  };
  RPC.resource_hapus = async (p) => {
    const c = cekMaster(p); if (c.err) return c.err;
    await L.reload(true);
    const owner = c.a.id, view = lapisanKatalog(c.table, T[c.table] || [], owner);
    const item = view.find((x) => String(x.ID) === String(p.p_id));
    if (!item) return { status: 'NOT_FOUND', message: 'Data tidak ditemukan.' };
    const key = `${owner}|${c.kat}|${p.p_id}`, lama = (T.resource_latihan || []).find((x) => x.KEY === key);
    const row = { KEY: key, Pemilik: String(owner), Latihan_Untuk: String(c.a.resultId || ''), Kategori: c.kat, ID: Number(p.p_id), Asal: lama ? lama.Asal : 'BASE',
      Group: item.Group, Specification: item.Specification, Size: item.Size, Unit: item.Unit, Hapus: true, Waktu: new Date().toISOString(), DiubahOleh: c.a.nama };
    await L.persist('resource_latihan', [row], `hapus ${c.kat} ID ${p.p_id}: ${item.Group} / ${item.Specification}`);
    return { status: 'OK' };
  };

  // ---------- Tampilan per peserta ----------
  // Peserta: menu Request hanya menampilkan request miliknya + 4 request review untuknya;
  // antrean Approval hanya berisi 4 request review itu (request sendiri tidak bisa disetujui sendiri).
  // Trainer Latihan melihat semuanya.
  L.akunById = akunById; L.akunDariToken = akunDariToken;
  L.akunAktif = () => { try { const u = JSON.parse(sessionStorage.getItem('bima_user') || 'null'); return u ? akunById(u.id) : null; } catch (e) { return null; } };
  L.viewFilter = (table, rows) => {
    const a = L.akunAktif();
    if (a && TABLE_KAT[table]) return lapisanKatalog(table, rows, a.id);   // katalog + perubahan milik akun ini
    if (!a || !a.peserta) return rows;
    const rid = String(a.resultId), me = String(a.id);
    if (table === 'request') return rows.filter((r) => String(r.PemohonId || '') === me || String(r.Latihan_Untuk || '') === rid);
    if (table === 'request_approval') return rows.filter((r) => String(r.Latihan_Untuk || '') === rid);
    return rows;
  };

  window.LATIHAN_AKUN = AKUN;
})();
