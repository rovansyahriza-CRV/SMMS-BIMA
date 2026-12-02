// =====================================================================================
// SMMS-BIMA — MODE LATIHAN: Modul SMMS 3 (Vendor, RFQ & Seleksi Vendor) + Modul SMMS 4 (PO/SO)
// Server tiruan untuk vendor_daftar, vendor_proses, get_pending_vendor_approvals, rfq_buat,
// rfq_admin_penawaran, rfq_usulkan_pemenang, rfq_proses_seleksi, rfq_set_report.
// Logika & pesan meniru fungsi database SMMS asli. Data disimpan di Google Sheet latihan
// (tab vendor, rfq, rfqDetail, rfqVendor, rfqQuote, rfqVendorTerm). Vendor contoh di bawah FIKTIF.
// Peserta hanya melihat vendor contoh + vendor & RFQ miliknya sendiri (kolom Latihan_Untuk).
// =====================================================================================
(function () {
  const L = window.LATIHAN, T = L.T, RPC = L.RPC;
  const RFQ_TABEL = ['rfq', 'rfqDetail', 'rfqVendor', 'rfqQuote', 'rfqVendorTerm', 'purchaseOrder', 'purchaseOrderDetail'];
  Object.assign(L.SYNC, { vendor: 'VendorID', rfq: 'RFQID', rfqDetail: 'RFQDetailID', rfqVendor: 'RFQVendorID',
    rfqQuote: 'RFQQuoteID', rfqVendorTerm: 'RFQVendorID', purchaseOrder: 'POID', purchaseOrderDetail: 'PODetailID' });

  // ---------- Vendor contoh (sudah Approved, dipakai semua peserta) ----------
  const v = (id, nama, kat, spes, email, npwp, kontak, alamat, pj, bank, rek) => ({ VendorID: id, VendorName: nama, Catagory: kat,
    Specialist: spes, Email: email, NPWP: npwp, ContactNo: kontak, Address: alamat, AuthorizeName: pj, AuthorizeID: 'Direktur',
    Bank: bank, RekeningNo: rek, Status: 'Approved', VendorListDate: '2026-10-01T08:00:00+08:00', ApprovedBy: 'Contoh' });
  T.vendor = [
    v(701, 'PT Sinar Teknik Mandiri', 'Consumables', 'Consumables las & gerinda', 'sales@sinarteknik-latihan.id', '01.234.567.8-721.000', '0541-731100', 'Jl. Juanda No. 12, Samarinda', 'Hendra Wijaya', 'Bank Mandiri', '1480011223344'),
    v(702, 'CV Borneo Safety Supply', 'Consumables', 'APD & perlengkapan K3', 'order@borneosafety-latihan.id', '02.345.678.9-722.000', '0542-871200', 'Jl. MT Haryono No. 88, Balikpapan', 'Lina Marlina', 'BRI', '0023010004567'),
    v(703, 'PT Mahakam Mitra Abadi', 'Multi Kategori', 'General supplier', 'rfq@mahakammitra-latihan.id', '03.456.789.0-723.000', '0541-742300', 'Jl. Pahlawan No. 5, Samarinda', 'Agus Salim', 'BNI', '0098765432'),
    v(704, 'PT Kaltim Baja Perkasa', 'Material', 'Baja profil, pipa & plat', 'sales@kaltimbaja-latihan.id', '04.567.890.1-724.000', '0542-761400', 'Jl. Soekarno Hatta Km 6, Balikpapan', 'Robert Tan', 'BCA', '7850123456'),
    v(705, 'CV Delta Pratama Teknik', 'Tools', 'Mesin las, kompresor & power tools', 'info@deltapratama-latihan.id', '05.678.901.2-725.000', '0541-753500', 'Jl. Gatot Subroto No. 21, Samarinda', 'Dewi Kartika', 'Bank Mandiri', '1480099887766'),
    v(706, 'PT Samarinda Alat Berat', 'HeavyEquipment', 'Sewa alat berat & crane', 'rental@smdalatberat-latihan.id', '06.789.012.3-726.000', '0541-764600', 'Jl. Cipto Mangunkusumo No. 3, Samarinda', 'Yusuf Rahman', 'BRI', '0023019998877'),
  ];
  RFQ_TABEL.forEach((t) => { T[t] = []; });
  L.snapshotSeed();

  // ---------- util ----------
  const teks = (x) => (x === null || x === undefined ? '' : String(x)).trim();
  const potong = (x, n) => teks(x).slice(0, n);
  const kosongNull = (x, n) => potong(x, n) || null;
  const angka = (x) => (/^[0-9]+(\.[0-9]+)?$/.test(teks(x)) ? Number(x) : 0);
  const nowIso = () => new Date().toISOString();
  const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  let lastId = 0;
  const nid = () => { let x = Date.now() * 100 + Math.floor(Math.random() * 100); if (x <= lastId) x = lastId + 1; lastId = x; return x; };
  const akunTok = (p) => L.akunDariToken(p.p_token);
  const tokens = (...xs) => xs.join(',').split(',').map((t) => t.trim().toUpperCase()).filter(Boolean);
  const semua = (a) => tokens(a.pic || '', a.author || '').some((t) => t === 'ALL' || t === '*');
  // meniru operational.staf_boleh & public.vendor_author_can
  function boleh(a, jenis) {
    if (!a) return false;
    if (semua(a)) return true;
    const pic = tokens(a.pic || ''), aut = tokens(a.author || ''), ada = (arr, k) => arr.some((t) => t === k || t.startsWith(k + '-') || t.startsWith(k + ' '));
    if (jenis === 'rfq') return pic.includes('RFQ') || pic.includes('CREATE RFQ') || ada(aut, 'RFQ');
    if (jenis === 'svr') return ['SVR', 'SRFQ', 'CREATE RFQ'].some((k) => pic.includes(k));
    if (jenis === 'spo') return ['PO', 'APO', 'CREATE RFQ'].some((k) => pic.includes(k)) || pic.some((t) => t.startsWith('PO-'));
    if (jenis === 'apo') return ada(aut.concat(pic), 'APO') || aut.concat(pic).some((t) => t.startsWith('APPROVAL PO/SO'));
    if (jenis === 'asv') return ada(aut.concat(pic), 'ASV') || ada(aut.concat(pic), 'APPROVAL SELEKSI VENDOR');
    if (jenis === 'Review') return ada(aut, 'RV') || ada(aut, 'REVIEW VENDOR');
    if (jenis === 'Approval') return ada(aut, 'AV') || ada(aut, 'APPROVAL VENDOR');
    return false;
  }
  const milik = (a) => (a && a.peserta ? String(a.resultId) : 'TRAINER');   // data trainer tidak terlihat peserta
  // baris yang boleh dilihat/diubah akun ini (peserta: miliknya sendiri; vendor: + vendor contoh)
  const terlihat = (a, table) => (L.viewFilter ? L.viewFilter(table, T[table] || []) : (T[table] || []));
  const habis = { status: 'SESSION_EXPIRED', message: 'Sesi habis, silakan login lagi.' };

  // ---------- Vendor ----------
  RPC.get_pending_vendor_approvals = async (p) => {
    await L.reload(true);
    const a = L.akunById(p.p_karyawan_id);
    return terlihat(a, 'vendor').filter((x) => ['Review', 'Approval'].includes(x.Status) && boleh(a, x.Status)).map((x) => ({
      vendorid: x.VendorID, vendorname: x.VendorName, catagory: x.Catagory, contactno: x.ContactNo, email: x.Email, status: x.Status, vendorlistdate: x.VendorListDate }));
  };
  RPC.vendor_daftar = async (p) => {
    const d = p.p_data || {}, a = L.akunAktif();
    const nama = potong(d.VendorName, 200), email = potong(d.Email, 200).toLowerCase(), npwp = potong(d.NPWP, 40);
    if (!nama) return { status: 'INVALID', message: 'Nama vendor wajib diisi.' };
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { status: 'INVALID', message: 'Format email tidak valid.' };
    await L.reload(true);
    const dup = terlihat(a, 'vendor').find((x) => (npwp && teks(x.NPWP) === npwp) || (email && teks(x.Email).toLowerCase() === email));
    if (dup) return { status: 'DUPLIKAT', vendorname: dup.VendorName, vendorstatus: dup.Status,
      message: `Vendor "${dup.VendorName}" dengan NPWP/Email ini sudah terdaftar (status: ${dup.Status || '-'}).` };
    const id = nid();
    const row = { VendorID: id, VendorName: nama, AuthorizeName: kosongNull(d.AuthorizeName, 200), AuthorizeID: kosongNull(d.AuthorizeID, 100),
      Specialist: kosongNull(d.Specialist, 300), Catagory: kosongNull(d.Catagory, 100), Address: kosongNull(d.Address, 500),
      ContactNo: kosongNull(d.ContactNo, 60), Email: teks(d.Email) || null, NPWP: npwp || null, RekeningNo: kosongNull(d.RekeningNo, 60),
      Bank: kosongNull(d.Bank, 100), Status: 'Review', VendorListDate: nowIso(),
      Latihan_Untuk: milik(a), DidaftarkanOleh: a ? a.nama : '', PendaftarId: a ? a.id : null };
    await L.persist('vendor', [row], 'daftar vendor ' + nama);
    return { status: 'OK', vendorId: id };
  };
  RPC.vendor_proses = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    const dec = teks(p.p_decision).toLowerCase(), reject = dec === 'reject';
    if (!reject && dec !== 'approve') return { status: 'INVALID', message: 'Keputusan harus Approve atau Reject.' };
    await L.reload(true);
    const x = terlihat(a, 'vendor').find((r) => String(r.VendorID) === String(p.p_vendor_id));
    if (!x) return { status: 'NOT_FOUND', message: 'Vendor tidak ditemukan.' };
    if (!['Review', 'Approval'].includes(x.Status)) return { status: 'DONE', message: `Vendor ini sudah selesai diproses (status: ${x.Status || '-'}).` };
    if (!boleh(a, x.Status)) return { status: 'NO_ACCESS', message: `Anda tidak punya wewenang ${x.Status} vendor (tag ${x.Status === 'Review' ? 'RV' : 'AV'}).` };
    let upd;
    if (reject) upd = { Status: 'Rejected', RejectedBy: a.nama, RejectedAt: nowIso(), RejectReason: kosongNull(p.p_reason, 1000) };
    else if (x.Status === 'Review') upd = { Status: 'Approval', ReviewedBy: a.nama, ReviewedAt: nowIso() };
    else upd = { Status: 'Approved', ApprovedBy: a.nama, ApprovedAt: nowIso() };
    await L.persist('vendor', [Object.assign({ VendorID: x.VendorID }, upd)], `${reject ? 'tolak' : 'setujui'} vendor ${x.VendorName} → ${upd.Status}`);
    return { status: 'OK', statusVendor: upd.Status };
  };

  // ---------- RFQ ----------
  function noRfqBaru() {
    const d = today().replace(/-/g, ''), prefix = 'RFQ-' + d + '-';
    for (;;) {
      const no = prefix + String(Math.floor(1000 + Math.random() * 9000));
      if (!T.rfq.some((r) => r.NoRFQ === no)) return no;
    }
  }
  RPC.rfq_buat = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    if (!boleh(a, 'rfq')) return { status: 'NO_ACCESS', message: 'Anda tidak punya hak membuat RFQ (PIC RFQ).' };
    const reqIds = (p.p_request_ids || []).map(String), venIds = (p.p_vendor_ids || []).map(String);
    if (!reqIds.length || !venIds.length) return { status: 'INVALID', message: 'Pilih minimal 1 item request dan 1 vendor.' };
    await L.reload(true);
    const own = milik(a), rfqid = nid(), noRfq = noRfqBaru(), now = nowIso();
    const rfq = { RFQID: rfqid, NoRFQ: noRfq, RFQDate: now, CreatedBy: a.nama, Status: 'Menunggu Konfirmasi Vendor',
      Notes: kosongNull(p.p_notes, 2000), DeliveryPoint: kosongNull(p.p_delivery_point, 300), Latihan_Untuk: own, PembuatId: a.id };
    const reqs = terlihat(a, 'request').filter((r) => reqIds.includes(String(r.ID)));
    const det = reqs.map((r) => ({ RFQDetailID: nid(), RFQID: rfqid, RequestID: r.ID, ItemID: Number(r.ItemID) || 0,
      ItemDescription: r.ItemDescription || '', Unit: r.UNIT || 'ea', Qty: Number(r.QTY) || 1, Latihan_Untuk: own }));
    const vens = terlihat(a, 'vendor').filter((x) => venIds.includes(String(x.VendorID)));
    const rv = vens.map((x) => ({ RFQVendorID: nid(), RFQID: rfqid, VendorID: x.VendorID, SentDate: now, Status: 'Sent',
      PIN: Math.floor(10000 + Math.random() * 90000), ConfirmationStatus: 'Pending', ManagementApproval: null, Latihan_Untuk: own }));
    // meniru request_sinkron_status: item yang masuk RFQ -> "Dalam Proses RFQ"
    const st = reqs.filter((r) => ['Disetujui', 'Approved'].includes(r.Status)).map((r) => ({ ID: r.ID, Status: 'Dalam Proses RFQ' }));
    await L.persistMany([['rfq', [rfq]], ['rfqDetail', det], ['rfqVendor', rv], ['request', st]],
      `buat ${noRfq}: ${det.length} item, ${rv.length} vendor`);
    return { status: 'OK', undangan: rv.map((x) => {
      const vd = vens.find((y) => String(y.VendorID) === String(x.VendorID)) || {};
      return { rfqid, norfq: noRfq, vendorid: x.VendorID, vendorname: vd.VendorName || 'Vendor', email: vd.Email || '', pin: x.PIN };
    }) };
  };

  // PDF report RFQ / seleksi: disimpan di browser ini saja (blob URL).
  const REPORT = {};
  function pasangReport() {
    (T.rfq || []).forEach((r) => {
      const x = REPORT[r.RFQID];
      if (x && x.rfq) r.ReportURL = x.rfq;
      if (x && x.seleksi) r.SelectionReportURL = x.seleksi;
    });
  }
  const after0 = L.afterReload;
  L.afterReload = function () { if (typeof after0 === 'function') after0(); pasangReport(); };
  RPC.rfq_set_report = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    const r = (T.rfq || []).find((x) => String(x.RFQID) === String(p.p_rfqid));
    if (!r) return { status: 'NOT_FOUND', message: 'RFQ tidak ditemukan.' };
    if (!['rfq', 'seleksi'].includes(p.p_jenis)) return { status: 'INVALID', message: 'Jenis laporan tidak dikenal.' };
    const u = (window.__latihanFiles || {})[p.p_file_id];
    if (u) { REPORT[r.RFQID] = Object.assign(REPORT[r.RFQID] || {}, { [p.p_jenis]: u }); pasangReport(); }
    if (p.p_jenis === 'rfq' && r.Status === 'Menunggu Konfirmasi Vendor')
      await L.persist('rfq', [{ RFQID: r.RFQID, Status: 'Menunggu Penawaran Vendor' }], r.NoRFQ + ' → Menunggu Penawaran Vendor');
    return { status: 'OK' };
  };
  RPC.rfq_sinkron_status = { status: 'OK' };

  // Input penawaran vendor oleh admin (meniru rfq_admin_penawaran + operational.rfq_simpan_penawaran)
  RPC.rfq_admin_penawaran = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    if (!boleh(a, 'rfq')) return { status: 'NO_ACCESS', message: 'Anda tidak punya hak input penawaran (PIC RFQ).' };
    await L.reload(true);
    const rv = terlihat(a, 'rfqVendor').find((x) => String(x.RFQVendorID) === String(p.p_rfqvendor_id));
    if (!rv) return { status: 'NOT_FOUND', message: 'Undangan vendor tidak ditemukan.' };
    if (rv.ManagementApproval === 'Approved') return { status: 'LOCKED', message: 'Penawaran ini sudah dikunci -- RFQ sudah ada pemenang.' };
    if (!Array.isArray(p.p_items)) return { status: 'INVALID', message: 'Data harga tidak valid.' };
    const own = rv.Latihan_Untuk || '', quotes = [];
    let sub = 0, ada = false;
    terlihat(a, 'rfqDetail').filter((d) => String(d.RFQID) === String(rv.RFQID)).sort((x, y) => x.RFQDetailID - y.RFQDetailID).forEach((d) => {
      const it = p.p_items.find((e) => String(e.RFQDetailID) === String(d.RFQDetailID)) || {};
      const harga = angka(it.UnitPrice), kirim = /^\d{4}-\d{2}-\d{2}$/.test(teks(it.VendorDeliveryDate)) ? teks(it.VendorDeliveryDate) : null;
      if (harga > 0) ada = true;
      sub += harga * (Number(d.Qty) || 0);
      const lama = (T.rfqQuote || []).find((q) => String(q.RFQDetailID) === String(d.RFQDetailID) && String(q.VendorID) === String(rv.VendorID));
      quotes.push({ RFQQuoteID: lama ? lama.RFQQuoteID : String(nid()), RFQDetailID: d.RFQDetailID, VendorID: rv.VendorID, UnitPrice: harga,
        Qty: d.Qty, VendorDeliveryDate: kirim, IsSelected: lama ? lama.IsSelected : 'No', Latihan_Untuk: own });
    });
    if (!ada) return { status: 'INVALID', message: 'Harap isi harga satuan minimal 1 item.' };
    const t = p.p_term || {}, mob = angka(t.mobilisasi), other = angka(t.otherCost);
    const ppn = t.ppnType === '11' ? Math.round((sub + mob + other) * 0.11) : (t.ppnType === 'custom' ? angka(t.ppnAmount) : 0);
    const pay = potong(teks(t.paymentTerm) || 'Net 30', 60);
    const dp = pay === 'DP + Pelunasan' && /^[0-9]+(\.[0-9]+)?$/.test(teks(t.dpPercent)) ? Math.min(Math.max(Number(t.dpPercent), 0), 100) : null;
    const term = { RFQVendorID: rv.RFQVendorID, RFQVendorTermID: nid(), MobilisasiCost: mob, OtherServiceCost: other,
      OtherServiceDescription: kosongNull(t.otherDesc, 500), PPNAmount: ppn, PaymentTermType: pay, DPPercentage: dp, SubmitDate: nowIso(), Latihan_Untuk: own };
    const rvUpd = { RFQVendorID: rv.RFQVendorID, ConfirmationStatus: 'Submitted', ConfirmationDate: nowIso(), Notes: kosongNull(p.p_notes, 2000) };
    const vd = (T.vendor || []).find((x) => String(x.VendorID) === String(rv.VendorID)) || {};
    await L.persistMany([['rfqQuote', quotes], ['rfqVendorTerm', [term]], ['rfqVendor', [rvUpd]]],
      `penawaran ${vd.VendorName || rv.VendorID}: total Rp ${(sub + mob + other + ppn).toLocaleString('id-ID')}`);
    return { status: 'OK', grandTotal: sub + mob + other + ppn, ppn };
  };

  // Usulan pemenang (meniru rfq_usulkan_pemenang)
  RPC.rfq_usulkan_pemenang = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    if (!boleh(a, 'svr')) return { status: 'NO_ACCESS', message: 'Anda tidak punya hak seleksi vendor (PIC SVR).' };
    await L.reload(true);
    const ikut = terlihat(a, 'rfqVendor').filter((x) => String(x.RFQID) === String(p.p_rfqid) && x.ConfirmationStatus === 'Submitted' && x.ManagementApproval == null);
    if (!ikut.length) return { status: 'INVALID', message: 'Tidak ada vendor yang bisa diseleksi untuk RFQ ini.' };
    const pilih = (p.p_vendor_terpilih || []).map(String), ikutV = ikut.map((x) => String(x.VendorID));
    if (!pilih.length || pilih.some((x) => !ikutV.includes(x))) return { status: 'INVALID', message: 'Vendor yang dipilih tidak valid untuk RFQ ini.' };
    const quotes = [];
    terlihat(a, 'rfqDetail').filter((d) => String(d.RFQID) === String(p.p_rfqid)).forEach((d) => {
      const e = (p.p_pilihan || []).find((x) => String(x.RFQDetailID) === String(d.RFQDetailID) && /^[0-9]+$/.test(teks(x.VendorID)));
      let menang = e ? String(e.VendorID) : null;
      if (menang && !pilih.includes(menang)) menang = null;
      (T.rfqQuote || []).filter((q) => String(q.RFQDetailID) === String(d.RFQDetailID) && ikutV.includes(String(q.VendorID)))
        .forEach((q) => quotes.push({ RFQQuoteID: q.RFQQuoteID, IsSelected: String(q.VendorID) === menang ? 'Yes' : 'No' }));
    });
    const notes = kosongNull(p.p_notes, 2000);
    const rvs = ikut.map((x) => ({ RFQVendorID: x.RFQVendorID, Status: pilih.includes(String(x.VendorID)) ? 'Diusulkan' : 'Tidak Terpilih',
      Notes: pilih.includes(String(x.VendorID)) ? notes : null, UsulanOleh: a.nama, UsulanAt: nowIso() }));
    const r = (T.rfq || []).find((x) => String(x.RFQID) === String(p.p_rfqid)) || {};
    await L.persistMany([['rfqQuote', quotes], ['rfqVendor', rvs]], `usulkan pemenang ${r.NoRFQ || p.p_rfqid}`);
    return { status: 'OK', vendorDiproses: rvs.length };
  };

  // Approval seleksi vendor (meniru rfq_proses_seleksi). Draft PO/SO dibuat di Modul SMMS 4.
  RPC.rfq_proses_seleksi = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    const dec = teks(p.p_decision).toLowerCase(), reject = dec === 'reject';
    if (!reject && dec !== 'approve') return { status: 'INVALID', message: 'Keputusan harus Approve atau Reject.' };
    if (!boleh(a, 'asv')) return { status: 'NO_ACCESS', message: 'Anda tidak punya wewenang approval seleksi vendor (ASV).' };
    await L.reload(true);
    const rv = terlihat(a, 'rfqVendor').find((x) => String(x.RFQVendorID) === String(p.p_rfqvendor_id));
    if (!rv) return { status: 'NOT_FOUND', message: 'Data seleksi vendor tidak ditemukan.' };
    if (rv.Status !== 'Diusulkan' || rv.ManagementApproval != null) return { status: 'DONE', message: 'Seleksi vendor ini sudah diproses sebelumnya.' };
    const tgl = nowIso(), r = (T.rfq || []).find((x) => String(x.RFQID) === String(rv.RFQID)) || {};
    const vd = (T.vendor || []).find((x) => String(x.VendorID) === String(rv.VendorID)) || {};
    if (reject) {
      await L.persist('rfqVendor', [{ RFQVendorID: rv.RFQVendorID, Status: 'Ditolak Management', ManagementApproval: 'Rejected',
        ManagementApprovalBy: a.nama, ManagementApprovalDate: tgl, Notes: kosongNull(p.p_reason, 2000) }], `tolak seleksi ${vd.VendorName} (${r.NoRFQ})`);
      return { status: 'OK', keputusan: 'Rejected' };
    }
    const lain = (T.rfqVendor || []).filter((x) => String(x.RFQID) === String(rv.RFQID) && String(x.RFQVendorID) !== String(rv.RFQVendorID))
      .map((x) => ({ RFQVendorID: x.RFQVendorID, Status: 'Tidak Terpilih' }));
    await L.persistMany([
      ['rfqVendor', [{ RFQVendorID: rv.RFQVendorID, Status: 'Approved', ManagementApproval: 'Approved', ManagementApprovalBy: a.nama, ManagementApprovalDate: tgl }].concat(lain)],
      ['rfq', [{ RFQID: rv.RFQID, Status: 'Seleksi Vendor Disetujui' }]]], `setujui pemenang ${vd.VendorName} (${r.NoRFQ})`);
    return { status: 'OK', keputusan: 'Approved', poid: null, approver: a.nama,
      email: { rfqid: rv.RFQID, vendorid: rv.VendorID, pin: rv.PIN, norfq: r.NoRFQ, vendorname: vd.VendorName, vendoremail: vd.Email } };
  };

  // ---------- Modul SMMS 4: PO/SO (meniru po_ajukan, po_proses, po_set_report) ----------
  RPC.po_ajukan = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    if (!boleh(a, 'spo')) return { status: 'NO_ACCESS', message: 'Anda tidak punya wewenang mengajukan PO/SO (tag PO / APO / CREATE RFQ).' };
    const ids = (p.p_poids || []).map(String);
    if (!ids.length) return { status: 'INVALID', message: 'Pilih minimal 1 PO/SO.' };
    await L.reload(true);
    const rows = terlihat(a, 'purchaseOrder').filter((x) => ids.includes(String(x.POID)) && x.Status === 'Draft');
    if (!rows.length) return { status: 'NOT_FOUND', message: 'Tidak ada PO/SO berstatus Draft yang dipilih.' };
    await L.persist('purchaseOrder', rows.map((x) => ({ POID: x.POID, Status: 'Menunggu Approval', SubmittedBy: a.nama, SubmittedDate: nowIso() })),
      'ajukan ' + rows.map((x) => x.DocNumber).join(', '));
    return { status: 'OK', diajukan: rows.length };
  };
  RPC.po_proses = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    const dec = teks(p.p_decision).toLowerCase(), reject = dec === 'reject';
    if (!reject && dec !== 'approve') return { status: 'INVALID', message: 'Keputusan harus Approve atau Reject.' };
    if (!boleh(a, 'apo')) return { status: 'NO_ACCESS', message: 'Anda tidak punya wewenang approval PO/SO (tag APO).' };
    await L.reload(true);
    const po = terlihat(a, 'purchaseOrder').find((x) => String(x.POID) === String(p.p_poid));
    if (!po) return { status: 'NOT_FOUND', message: 'PO/SO tidak ditemukan.' };
    if (po.Status !== 'Menunggu Approval' || po.ManagementApproval != null)
      return { status: 'DONE', message: `PO/SO ini sudah diproses sebelumnya (status: ${po.Status || '-'}).` };
    const st = reject ? 'Ditolak Management' : 'Approved';
    const upd = { POID: po.POID, Status: st, ManagementApproval: reject ? 'Rejected' : 'Approved', ManagementApprovalBy: a.nama, ManagementApprovalDate: nowIso() };
    if (reject) upd.Notes = kosongNull(p.p_reason, 1000);
    await L.persist('purchaseOrder', [upd], `${reject ? 'tolak' : 'setujui'} ${po.DocNumber} → ${st}`);
    return { status: 'OK', statusPo: st, rfqId: po.RFQID };
  };
  const PO_REPORT = {};
  const pasangPoReport = () => (T.purchaseOrder || []).forEach((r) => { if (PO_REPORT[r.POID]) r.ReportURL = PO_REPORT[r.POID]; });
  const after1 = L.afterReload;
  L.afterReload = function () { if (typeof after1 === 'function') after1(); pasangPoReport(); };
  RPC.po_set_report = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    const po = (T.purchaseOrder || []).find((x) => String(x.POID) === String(p.p_poid));
    if (!po) return { status: 'NOT_FOUND', message: 'PO/SO tidak ditemukan.' };
    const u = (window.__latihanFiles || {})[p.p_file_id];
    if (u) { PO_REPORT[po.POID] = u; pasangPoReport(); }
    return { status: 'OK' };
  };

  // Detail PO/SO (item, harga vs penawaran pemenang, qty request, status seleksi & konfirmasi vendor).
  // Halaman asli Ajukan / Approval PO/SO hanya menampilkan ringkasan; di mode latihan ditambah tombol "Detail".
  const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const esc = (x) => String(x == null || x === '' ? '—' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const by = (t, k, v) => (T[t] || []).find((x) => String(x[k]) === String(v));
  function htmlDetailPo(poid) {
    const po = by('purchaseOrder', 'POID', poid);
    if (!po) return '<i>Data PO tidak ditemukan.</i>';
    const ven = by('vendor', 'VendorID', po.VendorID) || {}, rfq = by('rfq', 'RFQID', po.RFQID) || {};
    const rv = by('rfqVendor', 'RFQVendorID', po.RFQVendorID) || {};
    const term = by('rfqVendorTerm', 'RFQVendorID', po.RFQVendorID) || {};
    const pemenang = (T.rfqVendor || []).filter((x) => String(x.RFQID) === String(po.RFQID) && x.ManagementApproval === 'Approved')
      .map((x) => (by('vendor', 'VendorID', x.VendorID) || {}).VendorName || x.VendorID);
    const lain = (T.purchaseOrder || []).filter((x) => String(x.POID) !== String(po.POID) && String(x.RFQID) === String(po.RFQID) && String(x.VendorID) === String(po.VendorID));
    let sub = 0;
    const baris = (T.purchaseOrderDetail || []).filter((x) => String(x.POID) === String(po.POID)).map((d) => {
      const det = by('rfqDetail', 'RFQDetailID', d.RFQDetailID) || {}, req = by('request', 'ID', det.RequestID) || {};
      const q = (T.rfqQuote || []).find((x) => String(x.RFQDetailID) === String(d.RFQDetailID) && String(x.VendorID) === String(po.VendorID)) || {};
      sub += Number(d.Qty) * Number(d.UnitPrice);
      return `<tr><td>${esc(d.ItemDescription)}<div style="color:#7a7571;font-size:11.5px">${esc(req.RefNo)} · ${esc(d.ItemGroup)}</div></td>
        <td style="text-align:center">${esc(d.Qty)} ${esc(d.Unit)}</td><td style="text-align:center">${esc(req.QTY)} ${esc(req.UNIT)}</td>
        <td style="text-align:right">${rp(d.UnitPrice)}</td><td style="text-align:right">${q.UnitPrice != null ? rp(q.UnitPrice) : '—'}</td>
        <td style="text-align:right">${rp(Number(d.Qty) * Number(d.UnitPrice))}</td><td style="text-align:center">${esc(String(d.VendorDeliveryDate || '').slice(0, 10))}</td></tr>`;
    }).join('');
    const konf = { Confirmed: 'Bersedia (Confirmed)', Rejected: 'MENOLAK jadi pemenang', Submitted: 'Belum konfirmasi', Pending: 'Belum konfirmasi' }[rv.ConfirmationStatus] || esc(rv.ConfirmationStatus);
    return `<div style="font-size:12.5px;line-height:1.6">
      <div><b>Vendor:</b> ${esc(ven.VendorName)} · <b>RFQ:</b> ${esc(rfq.NoRFQ)} · <b>Delivery point:</b> ${esc(po.DeliveryPoint)}</div>
      <div><b>Status seleksi vendor ini:</b> ${esc(rv.Status)}${rv.ManagementApproval ? ' (ASV: ' + esc(rv.ManagementApproval) + ')' : ''} · <b>Pemenang RFQ:</b> ${esc(pemenang.join(', '))}</div>
      <div><b>Konfirmasi vendor:</b> ${konf}${rv.ConfirmationStatus === 'Rejected' && rv.Notes ? ' — "' + esc(rv.Notes) + '"' : ''}</div>
      ${lain.length ? `<div style="color:#b91c1c"><b>PO/SO lain untuk RFQ & vendor yang sama:</b> ${lain.map((x) => esc(x.DocNumber) + ' (' + esc(x.Status) + ')').join(', ')}</div>` : ''}
      <table class="data-table" style="margin:8px 0;width:100%"><thead><tr><th>Item</th><th>Qty PO</th><th>Qty request</th><th>Harga PO</th><th>Harga penawaran</th><th>Subtotal PO</th><th>Kirim</th></tr></thead><tbody>${baris}</tbody></table>
      <div><b>Subtotal item:</b> ${rp(sub)} · <b>Mobilisasi:</b> ${rp(term.MobilisasiCost)} · <b>Biaya lain:</b> ${rp(term.OtherServiceCost)} · <b>PPN:</b> ${rp(term.PPNAmount)} · <b>Termin:</b> ${esc(term.PaymentTermType)}${term.DPPercentage ? ' (DP ' + esc(term.DPPercentage) + '%)' : ''} · <b>Total PO:</b> ${rp(po.TotalAmount)}</div></div>`;
  }
  function hiasPo(tbodyId, pola, kol) {
    const tb = document.getElementById(tbodyId);
    if (!tb) return;
    tb.querySelectorAll('tr').forEach((tr) => {
      if (tr.dataset.ltDetail || tr.classList.contains('lt-podet')) return;
      const el = tr.querySelector(pola.sel);
      if (!el) return;
      const id = pola.id(el);
      if (!id) return;
      tr.dataset.ltDetail = '1';
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = '▸ Detail';
      b.style.cssText = 'margin-left:8px;border:1px solid #e3d9cf;background:#fff;border-radius:6px;padding:2px 8px;font-size:11.5px;cursor:pointer;color:#9A3412';
      tr.cells[kol].appendChild(b);
      b.addEventListener('click', () => {
        const nx = tr.nextElementSibling;
        if (nx && nx.classList.contains('lt-podet')) { nx.remove(); b.textContent = '▸ Detail'; return; }
        const d = document.createElement('tr'); d.className = 'lt-podet';
        d.innerHTML = `<td colspan="${tr.cells.length}" style="background:#faf8f5;padding:10px 16px">${htmlDetailPo(id)}</td>`;
        tr.after(d); b.textContent = '▾ Detail';
      });
    });
  }

  // ---------- Tampilan per peserta ----------
  const vf0 = L.viewFilter;
  L.viewFilter = (table, rows) => {
    rows = vf0 ? vf0(table, rows) : rows;
    const a = L.akunAktif();
    if (!a || !a.peserta) return rows;
    const rid = String(a.resultId);
    if (table === 'vendor') return rows.filter((r) => !teks(r.Latihan_Untuk) || String(r.Latihan_Untuk) === rid);
    if (RFQ_TABEL.includes(table)) return rows.filter((r) => String(r.Latihan_Untuk || '') === rid);
    return rows;
  };

  // ---------- Detail vendor di antrean Approval Vendor ----------
  // Halaman asli hanya menampilkan nama, kategori, kontak, email. Di mode latihan ditambah tombol
  // "Detail" (NPWP, alamat, bank, penanggung jawab) supaya peserta bisa memeriksa data vendor.
  function hiasVendor() {
    const tb = document.getElementById('vendorTableBody');
    if (!tb) return;
    tb.querySelectorAll('tr').forEach((tr) => {
      const btn = tr.querySelector('button[onclick^="approveVendor("]');
      if (!btn || tr.dataset.ltDetail) return;
      const id = (/approveVendor\((\d+)\)/.exec(btn.getAttribute('onclick')) || [])[1];
      const x = (T.vendor || []).find((r) => String(r.VendorID) === String(id));
      if (!x) return;
      tr.dataset.ltDetail = '1';
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = '▸ Detail'; b.title = 'Lihat data lengkap vendor';
      b.style.cssText = 'margin-left:8px;border:1px solid #e3d9cf;background:#fff;border-radius:6px;padding:2px 8px;font-size:11.5px;cursor:pointer;color:#9A3412';
      tr.cells[0].appendChild(b);
      b.addEventListener('click', () => {
        const nx = tr.nextElementSibling;
        if (nx && nx.classList.contains('lt-vdet')) { nx.remove(); b.textContent = '▸ Detail'; return; }
        const e = (s) => String(s == null || s === '' ? '—' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const d = document.createElement('tr'); d.className = 'lt-vdet';
        d.innerHTML = `<td colspan="6" style="background:#faf8f5;padding:10px 18px;font-size:13px;line-height:1.7">
          <b>NPWP:</b> ${e(x.NPWP)} &nbsp;·&nbsp; <b>Spesialisasi:</b> ${e(x.Specialist)}<br>
          <b>Alamat:</b> ${e(x.Address)}<br>
          <b>Penanggung jawab:</b> ${e(x.AuthorizeName)} (${e(x.AuthorizeID)}) &nbsp;·&nbsp; <b>Bank:</b> ${e(x.Bank)} ${e(x.RekeningNo)}<br>
          <b>Tanggal daftar:</b> ${e(String(x.VendorListDate || '').slice(0, 10))}</td>`;
        tr.after(d); b.textContent = '▾ Detail';
      });
    });
  }
  document.addEventListener('DOMContentLoaded', () => {
    const bungkus = (nama, hias) => {
      if (typeof window[nama] !== 'function') return;
      const asli = window[nama];
      window[nama] = async function () { const r = await asli.apply(this, arguments); hias(); return r; };
    };
    bungkus('loadPoSubmitPage', () => hiasPo('poSubmitTableBody', { sel: '.chkPoSubmit', id: (el) => el.value }, 1));
    bungkus('loadApprovalPoPage', () => hiasPo('approvalPoTableBody', { sel: 'button[onclick^="approvePo("]', id: (el) => (/approvePo\((\d+)\)/.exec(el.getAttribute('onclick')) || [])[1] }, 0));
    if (typeof window.loadVendorList === 'function') {
      const asli = window.loadVendorList;
      window.loadVendorList = async function () { const r = await asli.apply(this, arguments); hiasVendor(); return r; };
    }
  });
})();
