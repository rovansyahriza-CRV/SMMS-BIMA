// =====================================================================================
// SMMS-BIMA — MODE LATIHAN: data awal & logika server tiruan (Modul SMMS 2: Request & Approval)
// Semua nama, project, dan angka di sini FIKTIF.
// =====================================================================================
(function () {
  const L = window.LATIHAN, T = L.T, RPC = L.RPC;
  const ts = (d) => `2026-11-${String(d).padStart(2, '0')}T08:00:00+08:00`;
  const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // WITA

  // ---------- Akun latihan (password: LATIHAN_PASSWORD) ----------
  // Peran: Pemohon (PIC REQ), Reviewer (Author RR-101), Direktur (Author AR-101).
  const AKUN = [];
  for (let i = 1; i <= 12; i++) {
    const n = String(i).padStart(2, '0');
    AKUN.push({ id: 7100 + i, nama: `Pemohon Latihan ${n}`, kualifikasi: 'Site Engineer', dept: 'Mechanical Construction', pic: 'REQ', author: '', type: '101' });
  }
  for (let i = 1; i <= 6; i++) {
    const n = String(i).padStart(2, '0');
    AKUN.push({ id: 7200 + i, nama: `Reviewer Latihan ${n}`, kualifikasi: 'Project Control', dept: 'Project Control', pic: '', author: 'RR-101', type: '101' });
  }
  for (let i = 1; i <= 3; i++) {
    const n = String(i).padStart(2, '0');
    AKUN.push({ id: 7300 + i, nama: `Direktur Latihan ${n}`, kualifikasi: 'Direktur', dept: 'Direksi', pic: '', author: 'AR-101', type: '' });
  }
  AKUN.push({ id: 7399, nama: 'Trainer Latihan', kualifikasi: 'Trainer', dept: 'IT', pic: 'REQ', author: 'RR-101, AR-101', type: '101' });

  T.karyawanTbl = AKUN.map((a) => ({ Id: a.id, NamaPersonnel: a.nama, Kualifikasi: a.kualifikasi, Departemen: a.dept,
    Type: a.type, IsActive: true, QrCodeId: 'LAT' + a.id }));

  // ---------- Katalog Master Resources ----------
  T.material = [
    { ID: 101, Group: 'Pipa', Specification: 'Pipa Carbon Steel SCH 40 ASTM A106 Gr.B', Size: '2"', Unit: 'Batang', created_at: ts(2) },
    { ID: 102, Group: 'Pipa', Specification: 'Pipa Carbon Steel SCH 40 ASTM A106 Gr.B', Size: '4"', Unit: 'Batang', created_at: ts(2) },
    { ID: 103, Group: 'Pipa', Specification: 'Pipa Galvanis Medium', Size: '1"', Unit: 'Batang', created_at: ts(3) },
    { ID: 104, Group: 'Fitting', Specification: 'Elbow 90° LR Butt Weld A234 WPB', Size: '2"', Unit: 'Pcs', created_at: ts(3) },
    { ID: 105, Group: 'Fitting', Specification: 'Flange WN RF 150# A105', Size: '4"', Unit: 'Pcs', created_at: ts(4) },
    { ID: 106, Group: 'Plat', Specification: 'Plat Besi Hitam SS400', Size: '6 mm x 4\' x 8\'', Unit: 'Lembar', created_at: ts(4) },
    { ID: 107, Group: 'Kabel', Specification: 'Kabel NYY 4 Core', Size: '4 x 16 mm²', Unit: 'Meter', created_at: ts(5) },
    { ID: 108, Group: 'Besi Beton', Specification: 'Besi Beton Ulir BJTS 420', Size: 'D16', Unit: 'Batang', created_at: ts(6) },
  ];
  T.consumables = [
    { ID: 201, Group: 'Elektroda', Specification: 'Elektroda Las E7018', Size: '3.2 mm', Unit: 'Kg', created_at: ts(2) },
    { ID: 202, Group: 'Elektroda', Specification: 'Elektroda Las E6013', Size: '2.6 mm', Unit: 'Kg', created_at: ts(2) },
    { ID: 203, Group: 'Gas', Specification: 'Gas Oksigen', Size: '6 m³', Unit: 'Tabung', created_at: ts(3) },
    { ID: 204, Group: 'APD', Specification: 'Sarung Tangan Las Kulit', Size: 'All size', Unit: 'Pasang', created_at: ts(3) },
    { ID: 205, Group: 'APD', Specification: 'Masker Respirator N95', Size: '-', Unit: 'Box', created_at: ts(4) },
    { ID: 206, Group: 'Batu Gerinda', Specification: 'Batu Gerinda Potong', Size: '4"', Unit: 'Pcs', created_at: ts(5) },
  ];
  T.heavyEquipment = [
    { ID: 301, Group: 'Excavator', Specification: 'Standard Crawler (Pekerjaan Tanah/Civil)', Size: '20 Ton', Unit: 'Hari', created_at: ts(2) },
    { ID: 302, Group: 'Crane', Specification: 'Mobile Crane', Size: '25 Ton', Unit: 'Hari', created_at: ts(3) },
    { ID: 303, Group: 'Dump Truck', Specification: 'Dump Truck 6 Roda', Size: '8 m³', Unit: 'Hari', created_at: ts(4) },
  ];
  T.tools = [
    { ID: 401, Group: 'Gerinda', Specification: 'Gerinda Tangan Listrik', Size: '4"', Unit: 'Unit', created_at: ts(2) },
    { ID: 402, Group: 'Mesin Las', Specification: 'Mesin Las Inverter', Size: '200 A', Unit: 'Unit', created_at: ts(3) },
    { ID: 403, Group: 'Genset', Specification: 'Genset Silent', Size: '20 kVA', Unit: 'Unit', created_at: ts(4) },
    { ID: 404, Group: 'Scaffolding', Specification: 'Scaffolding Frame Set', Size: '1.7 m', Unit: 'Set', created_at: ts(5) },
  ];
  T.serviceOrder = [
    { ID: 501, Group: 'Jasa NDT', Specification: 'Radiography Test (RT) Sambungan Las', Size: '-', Unit: 'Joint', created_at: ts(2) },
    { ID: 502, Group: 'Sewa Alat + Operator', Specification: 'Sewa Crane 25 Ton termasuk Operator', Size: '25 Ton', Unit: 'Hari', created_at: ts(3) },
    { ID: 503, Group: 'Jasa Kalibrasi', Specification: 'Kalibrasi Pressure Gauge', Size: '-', Unit: 'Unit', created_at: ts(4) },
  ];

  // ---------- Project & Work Order ----------
  RPC.op_list_projects_public = [
    { id: 1, code: '101', name: 'PT Contoh Energi — Piping Maintenance (LATIHAN)', status: 'ACTIVE', projectType: 'CLIENT' },
    { id: 2, code: '102', name: 'PT Contoh Mineral — Civil Works (LATIHAN)', status: 'ACTIVE', projectType: 'CLIENT' },
    { id: 9, code: '905', name: 'Operation', status: 'ACTIVE', projectType: 'INTERNAL', divisi: 'Operation' },
  ];
  RPC.op_list_work_orders_public = [
    { id: 11, number: 'WO-001', title: 'Penggantian Line Pipa 4" Area A', projectId: 1, projectName: '101 — PT Contoh Energi', projectCode: '101', status: 'APPROVED', woKind: 'DIRECT', departemen: 'Mechanical Construction' },
    { id: 12, number: 'WO-002', title: 'Pondasi Pipe Rack', projectId: 1, projectName: '101 — PT Contoh Energi', projectCode: '101', status: 'APPROVED', woKind: 'DIRECT', departemen: 'Civil Construction' },
    { id: 13, number: 'WO-101-IND', title: 'Indirect Project 101 (tim, site office, mob-demob)', projectId: 1, projectName: '101 — PT Contoh Energi', projectCode: '101', status: 'APPROVED', woKind: 'INDIRECT' },
    { id: 21, number: 'WO-905-LOG', title: 'Overhead Logistik', projectId: 9, projectName: '905 — Operation', projectCode: '905', status: 'APPROVED', woKind: 'OVERHEAD', departemen: 'Logistik' },
  ];
  RPC.op_generate_dept_ref = (p) => (p.p_project_code ? 'WO-' + p.p_project_code + '-IND' : 'WO-905-LOG');

  // ---------- Contoh transaksi awal (sama untuk semua peserta) ----------
  const req = (id, ref, wo, desc, grp, qty, unit, st, by, d, purpose) => ({ ID: id, RefNo: ref, PROJECTID: 101, WO_NO: wo, ItemGroup: grp,
    ItemDescription: desc, QTY: qty, UNIT: unit, ExpectedDate: '2026-12-15', Status: st, RequestBy: by, DATE_REQUEST: d, Purpose: purpose,
    created_at: d + 'T09:00:00+08:00' });
  T.request = [
    req(1, 'BIMA/REQ/20261127-0001', 'WO-001', '[Pipa] Pipa Carbon Steel SCH 40 ASTM A106 Gr.B (4")', 'Material', 20, 'Batang', 'Disetujui', 'Pemohon Latihan 01', '2026-11-27', 'CONTOH — Penggantian line pipa Area A'),
    req(2, 'BIMA/REQ/20261128-0002', 'WO-002', '[Besi Beton] Besi Beton Ulir BJTS 420 (D16)', 'Material', 150, 'Batang', 'Menunggu Review', 'Pemohon Latihan 02', '2026-11-28', 'CONTOH — Pondasi pipe rack'),
  ];
  T.request_approval = [
    { RefNo: 'BIMA/REQ/20261127-0001', ProjectID: '101', Area: null, CurrentLevel: 'Approved', CreatedAt: '2026-11-27T09:00:00+08:00' },
    { RefNo: 'BIMA/REQ/20261128-0002', ProjectID: '101', Area: null, CurrentLevel: 'Review', CreatedAt: '2026-11-28T09:00:00+08:00' },
  ];
  // Tabel modul lain dikosongkan supaya menu lain tidak error.
  ['vendor', 'rfq', 'rfqDetail', 'rfqVendor', 'rfqQuote', 'rfqVendorTerm', 'purchaseOrder', 'purchaseOrderDetail',
   'vendorReceiving', 'delivery', 'siteReceiving', 'endUserReceiving', 'materialReturn'].forEach((t) => { T[t] = T[t] || []; });
  L.snapshotSeed();

  // ---------- Login & sesi ----------
  const akunById = (id) => AKUN.find((a) => String(a.id) === String(id));
  const akunDariToken = (tok) => { const m = /^lat-(\d+)-/.exec(String(tok || '')); return m ? akunById(m[1]) : null; };
  RPC.search_active_karyawan = (p) => {
    const q = String(p.p_query || '').toLowerCase();
    return AKUN.filter((a) => a.nama.toLowerCase().includes(q)).slice(0, 12).map((a) => ({ id: a.id, nama: a.nama }));
  };
  RPC.fusion_login = (p) => {
    const a = akunById(p.p_id);
    if (!a || String(p.p_password) !== String(window.LATIHAN_PASSWORD)) return { error: `ID atau password salah (password latihan: ${window.LATIHAN_PASSWORD}).` };
    return { token: `lat-${a.id}-${Math.random().toString(36).slice(2, 10)}`, expiresAt: new Date(Date.now() + 8 * 3600e3).toISOString(),
      user: { id: a.id, nama: a.nama, kualifikasi: a.kualifikasi, author: a.author, pic: a.pic } };
  };
  RPC.fusion_session_info = (p) => {
    const a = akunDariToken(p.p_token);
    if (!a) return { status: 'SESSION_EXPIRED', message: 'Sesi latihan habis, silakan login lagi.' };
    return { status: 'OK', expiresAt: new Date(Date.now() + 8 * 3600e3).toISOString(),
      user: { id: a.id, nama: a.nama, kualifikasi: a.kualifikasi, author: a.author, pic: a.pic } };
  };
  RPC.fusion_logout = { status: 'OK' };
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
        CostType: h.costType || null, CostFunction: h.costFunction || null, Status: 'Menunggu Review', RequestBy: a.nama,
        RefNo: ref, created_at: now };
    });
    await L.persist('request_approval', [{ RefNo: ref, ProjectID: proj, Area: area, CurrentLevel: 'Review', CreatedAt: now }], 'buat request ' + ref);
    await L.persist('request', rows, 'buat request ' + ref + ' (' + rows.length + ' item)');
    return { status: 'OK', refNo: ref, items: rows.length, requestBy: a.nama };
  };
  RPC.request_set_report = { status: 'OK' };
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

  window.LATIHAN_AKUN = AKUN;
})();
