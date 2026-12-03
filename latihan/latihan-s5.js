// =====================================================================================
// SMMS-BIMA — MODE LATIHAN: Modul SMMS 5 (Gudang, Delivery to Site & Serah Terima)
// Server tiruan untuk terima_dari_vendor, kirim_barang, terima_di_site, serah_terima_barang,
// retur_material, po_sinkron_status, laporan_terima_set_report + data pendukung halaman HP.
// Halaman HP (delivery-to-site.html & end-user-receiving.html versi latihan) dibuka di dalam
// aplikasi latihan; scan wajah/QR, PIN Badge & GPS diganti pilihan manual (lihat bagian bawah).
// Data disimpan di Google Sheet latihan (tab vendorReceiving, delivery, siteReceiving,
// endUserReceiving, materialReturn). Nama orang di bawah FIKTIF.
// =====================================================================================
(function () {
  const L = window.LATIHAN, T = L.T, RPC = L.RPC;
  const S5 = ['vendorReceiving', 'delivery', 'siteReceiving', 'endUserReceiving', 'materialReturn'];
  Object.assign(L.SYNC, { vendorReceiving: 'ReceivingID', delivery: 'DeliveryID', siteReceiving: 'ReceivingID',
    endUserReceiving: 'ConfirmationID', materialReturn: 'ReturnID' });
  S5.forEach((t) => { T[t] = T[t] || []; });
  L.snapshotSeed();

  // Orang simulasi untuk serah terima (end user) & retur (petugas gudang).
  const ORANG = [
    { id: 89000001, nama: 'Andi Saputra', kualifikasi: 'Welder', jenis: 'enduser' },
    { id: 89000002, nama: 'Budi Santoso', kualifikasi: 'Fitter', jenis: 'enduser' },
    { id: 89000003, nama: 'Rahmat Hidayat', kualifikasi: 'Rigger', jenis: 'enduser' },
    { id: 89000004, nama: 'Yogi Pratama', kualifikasi: 'Helper', jenis: 'enduser' },
    { id: 89000011, nama: 'Sutrisno', kualifikasi: 'Petugas Gudang', jenis: 'gudang' },
    { id: 89000012, nama: 'Hendra Gunawan', kualifikasi: 'Petugas Gudang', jenis: 'gudang' },
  ];
  L.ORANG_S5 = ORANG;
  const LOKASI = ['Jetty Somber', 'Kantor Workshop Handil BIMA', 'KP19 ROW Handil 5', 'PHM Laydown area', 'PHM Senipah Warehouse', 'PTK Tanjung Batu'];

  // ---------- util ----------
  const teks = (x) => (x === null || x === undefined ? '' : String(x)).trim();
  const kosongNull = (x, n) => teks(x).slice(0, n) || null;
  const nowIso = () => new Date().toISOString();
  const ymd = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
  let lastId = 0;
  const nid = () => { let x = Date.now() * 100 + Math.floor(Math.random() * 100); if (x <= lastId) x = lastId + 1; lastId = x; return x; };
  const habis = { status: 'SESSION_EXPIRED', message: 'Sesi habis. Login lagi di aplikasi latihan.' };
  const milik = (a) => (a && a.peserta ? String(a.resultId) : 'TRAINER');
  const terlihat = (table) => (L.viewFilter ? L.viewFilter(table, T[table] || []) : (T[table] || []));
  const sum = (rows, k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const sama = (a, b) => String(a) === String(b);
  const akunTok = (p) => L.akunDariToken(p.p_token);
  const namaOrang = (id) => { const a = L.akunById(id); if (a) return a.nama; const o = ORANG.find((x) => sama(x.id, id)); return o ? o.nama : null; };
  const tokens = (...xs) => xs.join(',').split(',').map((t) => t.trim().toUpperCase()).filter(Boolean);
  const bolehTv = (a) => { const t = tokens(a.pic || '', a.author || ''); return t.some((x) => ['TV', 'TRV', 'TERIMA VENDOR', 'ALL', '*'].includes(x)); };
  const bolehS5 = (a) => !!a && (!a.peserta || Number(a.moduleNo) === 15);
  // items [{<kunci>: id, qty}] -> [{id, qty}] dijumlah per id (meniru operational.s5_items)
  const items = (arr, k) => {
    const m = {};
    (Array.isArray(arr) ? arr : []).forEach((e) => { const id = String(e[k]); m[id] = (m[id] || 0) + Number(e.qty); });
    return Object.keys(m).map((id) => ({ id, qty: m[id] }));
  };
  const noUnik = (prefix, table, kol) => { for (;;) { const no = prefix + String(Math.floor(1000 + Math.random() * 9000)); if (!(T[table] || []).some((r) => r[kol] === no)) return no; } };
  // qty yang sudah dikembalikan ke gudang (meniru operational.qty_retur_ho)
  const qtyReturHo = (podetailId) => (T.materialReturn || []).reduce((s, m) => {
    const e = (T.endUserReceiving || []).find((x) => sama(x.ConfirmationID, m.ConfirmationID));
    const sr = e && (T.siteReceiving || []).find((x) => sama(x.ReceivingID, e.ReceivingID));
    const d = sr && (T.delivery || []).find((x) => sama(x.DeliveryID, sr.DeliveryID));
    return s + (d && sama(d.PODetailID, podetailId) ? Number(m.QtyReturned) || 0 : 0);
  }, 0);

  // ---------- Terima dari Vendor (menu desktop, tag TV) ----------
  RPC.terima_dari_vendor = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    if (!bolehTv(a)) return { status: 'NO_ACCESS', message: 'Anda tidak punya wewenang Terima dari Vendor (tag TV).' };
    await L.reload(true);
    const po = terlihat('purchaseOrder').find((x) => sama(x.POID, p.p_poid) && x.ManagementApproval === 'Approved');
    if (!po) return { status: 'INVALID', message: 'PO/SO belum disetujui management.' };
    const it = items(p.p_items, 'podetailId');
    if (!it.length) return { status: 'INVALID', message: 'Isi minimal 1 qty yang diterima.' };
    for (const i of it) {
      const d = (T.purchaseOrderDetail || []).find((x) => sama(x.PODetailID, i.id) && sama(x.POID, po.POID));
      if (!d) return { status: 'INVALID', message: 'Item bukan bagian dari PO ini.' };
      if (!(i.qty > 0)) return { status: 'INVALID', message: 'Qty diterima harus lebih dari 0.' };
      const sisa = Number(d.Qty) - sum((T.vendorReceiving || []).filter((x) => sama(x.PODetailID, i.id)), 'QtyReceived');
      if (i.qty > sisa) return { status: 'INVALID', message: `Qty diterima melebihi sisa PO (${sisa}).` };
    }
    const rows = it.map((i) => ({ ReceivingID: nid(), POID: po.POID, PODetailID: Number(i.id), QtyReceived: i.qty, ReceivedDate: nowIso(), ReceivedBy: a.nama,
      VendorDocNumber: kosongNull(p.p_vendor_doc, 100), Notes: kosongNull(p.p_notes, 1000), Latihan_Untuk: milik(a) }));
    await L.persist('vendorReceiving', rows, `terima dari vendor ${po.DocNumber}: ${rows.length} item`);
    return { status: 'OK', jumlah: rows.length };
  };

  // ---------- Kirim barang ke site (halaman HP, Pengirim) ----------
  RPC.kirim_barang = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    if (!bolehS5(a)) return { status: 'NO_ACCESS', message: 'Anda tidak terdaftar sebagai Pengirim barang untuk proyek PO ini.' };
    if (!teks(p.p_tujuan)) return { status: 'INVALID', message: 'Pilih tujuan site dulu.' };
    await L.reload(true);
    const po = terlihat('purchaseOrder').find((x) => sama(x.POID, p.p_poid));
    if (!po) return { status: 'INVALID', message: 'Item bukan bagian dari PO ini.' };
    const it = items(p.p_items, 'podetailId');
    if (!it.length) return { status: 'INVALID', message: 'Isi minimal 1 qty yang dikirim.' };
    for (const i of it) {
      if (!(i.qty > 0)) return { status: 'INVALID', message: 'Qty kirim harus lebih dari 0.' };
      if (!(T.purchaseOrderDetail || []).some((x) => sama(x.PODetailID, i.id) && sama(x.POID, po.POID))) return { status: 'INVALID', message: 'Item bukan bagian dari PO ini.' };
      const sisa = sum((T.vendorReceiving || []).filter((x) => sama(x.PODetailID, i.id)), 'QtyReceived') + qtyReturHo(i.id)
        - sum((T.delivery || []).filter((x) => sama(x.PODetailID, i.id)), 'QtyDelivered');
      if (i.qty > sisa) return { status: 'INVALID', message: `Qty kirim melebihi sisa siap kirim (${sisa}).` };
    }
    const sj = noUnik('SJ/BIMA/' + ymd() + '/', 'delivery', 'SuratJalanNo');
    const rows = it.map((i) => ({ DeliveryID: nid(), POID: po.POID, PODetailID: Number(i.id), QtyDelivered: i.qty, DeliveryDate: nowIso(), PengirimBy: a.id,
      DeliveredBy: null, DestinationSite: teks(p.p_tujuan).slice(0, 200), SuratJalanNo: sj, Notes: kosongNull(p.p_notes, 1000), ReceivedDate: null, Latihan_Untuk: milik(a) }));
    await L.persist('delivery', rows, `kirim ${sj} (${po.DocNumber}) ke ${teks(p.p_tujuan)}`);
    return { status: 'OK', suratJalanNo: sj, jumlah: rows.length };
  };

  // ---------- Terima di site (halaman HP, Penerima) ----------
  RPC.terima_di_site = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    const it = items(p.p_items, 'deliveryId');
    if (!it.length) return { status: 'INVALID', message: 'Isi minimal 1 qty yang diterima.' };
    await L.reload(true);
    for (const i of it) {
      const d = terlihat('delivery').find((x) => sama(x.DeliveryID, i.id));
      if (!d) return { status: 'INVALID', message: 'Data kiriman tidak ditemukan.' };
      if (!bolehS5(a)) return { status: 'NO_ACCESS', message: 'Anda tidak terdaftar sebagai Penerima barang untuk proyek kiriman ini.' };
      if (!(i.qty > 0)) return { status: 'INVALID', message: 'Qty diterima harus lebih dari 0.' };
      const sisa = Number(d.QtyDelivered) - sum((T.siteReceiving || []).filter((x) => sama(x.DeliveryID, i.id)), 'QtyReceived');
      if (i.qty > sisa) return { status: 'INVALID', message: `Qty diterima melebihi sisa kiriman (${sisa}).` };
    }
    const trx = noUnik('SR-' + ymd() + '-', 'siteReceiving', 'NoTransaksi');
    const rows = it.map((i) => ({ ReceivingID: nid(), DeliveryID: Number(i.id), QtyReceived: i.qty, ReceivedDate: nowIso(), ReceivedBy: a.id,
      Notes: kosongNull(p.p_notes, 1000), NoTransaksi: trx, LokasiNama: kosongNull(p.p_lokasi, 200), Latitude: p.p_lat || null, Longitude: p.p_lng || null, Latihan_Untuk: milik(a) }));
    const semuaSr = (T.siteReceiving || []).concat(rows);
    const del = it.map((i) => (T.delivery || []).find((x) => sama(x.DeliveryID, i.id)))
      .filter((d) => d && Number(d.QtyDelivered) <= sum(semuaSr.filter((x) => sama(x.DeliveryID, d.DeliveryID)), 'QtyReceived'))
      .map((d) => ({ DeliveryID: d.DeliveryID, DeliveredBy: a.id, ReceivedDate: nowIso() }));
    await L.persistMany([['siteReceiving', rows], ['delivery', del]], `terima di site ${trx}: ${rows.length} item`);
    return { status: 'OK', noTransaksi: trx };
  };
  RPC.po_sinkron_status = async (p) => {
    const ids = (p.p_poids || null);
    const upd = terlihat('purchaseOrder').filter((po) => (!ids || ids.map(String).includes(String(po.POID))) && po.Status === 'Approved' &&
      (T.delivery || []).some((d) => sama(d.POID, po.POID) && (T.siteReceiving || []).some((s) => sama(s.DeliveryID, d.DeliveryID))))
      .map((po) => ({ POID: po.POID, Status: 'Barang Tiba di Site' }));
    if (upd.length) await L.persist('purchaseOrder', upd, 'PO barang tiba di site: ' + upd.length);
    return { status: 'OK', diperbarui: upd.length };
  };

  // ---------- Serah terima ke end user & retur (halaman HP Storeman) ----------
  RPC.serah_terima_barang = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    if (!p.p_wo_id) return { status: 'INVALID', message: 'Pilih No. WO dulu.' };
    if (!namaOrang(p.p_penerima_id)) return { status: 'INVALID', message: 'Penerima barang tidak dikenal / tidak aktif.' };
    const it = items(p.p_items, 'receivingId');
    if (!it.length) return { status: 'INVALID', message: 'Tidak ada item yang valid buat diserahkan.' };
    await L.reload(true);
    for (const i of it) {
      const sr = terlihat('siteReceiving').find((x) => sama(x.ReceivingID, i.id));
      if (!sr) return { status: 'INVALID', message: 'Stok penerimaan site tidak ditemukan.' };
      if (!bolehS5(a)) return { status: 'NO_ACCESS', message: 'Anda tidak terdaftar sebagai Storeman (Penerima / Serah Terima barang) untuk proyek ini.' };
      if (!(i.qty > 0)) return { status: 'INVALID', message: 'Qty diserahkan harus lebih dari 0.' };
      const sisa = Number(sr.QtyReceived) - sum((T.endUserReceiving || []).filter((x) => sama(x.ReceivingID, i.id)), 'QtyConfirmed');
      if (i.qty > sisa) return { status: 'INVALID', message: `Sisa stok tidak cukup (${sisa}). Muat ulang halaman, kemungkinan sudah diambil orang lain.` };
    }
    const trx = noUnik('EUR-' + ymd() + '-', 'endUserReceiving', 'NoTransaksi');
    const rows = it.map((i) => ({ ConfirmationID: nid(), ReceivingID: Number(i.id), QtyConfirmed: i.qty, ConfirmedBy: Number(p.p_penerima_id), ConfirmedDate: nowIso(),
      IssuedBy: a.id, Notes: kosongNull(p.p_notes, 1000), woID: p.p_wo_id, NoTransaksi: trx, LokasiNama: kosongNull(p.p_lokasi, 200), Latihan_Untuk: milik(a) }));
    await L.persist('endUserReceiving', rows, `serah terima ${trx} ke ${namaOrang(p.p_penerima_id)}: ${rows.length} item`);
    return { status: 'OK', noTransaksi: trx };
  };
  RPC.retur_material = async (p) => {
    const a = akunTok(p);
    if (!a) return habis;
    if (!namaOrang(p.p_gudang_id)) return { status: 'INVALID', message: 'Petugas gudang tidak dikenal / tidak aktif.' };
    const it = items(p.p_items, 'confirmationId');
    if (!it.length) return { status: 'INVALID', message: 'Isi minimal 1 qty yang mau dikembalikan.' };
    await L.reload(true);
    for (const i of it) {
      const e = terlihat('endUserReceiving').find((x) => sama(x.ConfirmationID, i.id));
      if (!e) return { status: 'INVALID', message: 'Data serah terima tidak ditemukan.' };
      if (!bolehS5(a)) return { status: 'NO_ACCESS', message: 'Anda tidak terdaftar sebagai Storeman untuk proyek ini.' };
      if (!(i.qty > 0)) return { status: 'INVALID', message: 'Qty dikembalikan harus lebih dari 0.' };
      const sisa = Number(e.QtyConfirmed) - sum((T.materialReturn || []).filter((x) => sama(x.ConfirmationID, i.id)), 'QtyReturned');
      if (i.qty > sisa) return { status: 'INVALID', message: `Qty kembali melebihi sisa (${sisa}).` };
    }
    const rows = it.map((i) => ({ ReturnID: nid(), ConfirmationID: Number(i.id), QtyReturned: i.qty, ReturnedBy: a.id, ReceivedBy: Number(p.p_gudang_id),
      ReturnDate: nowIso(), Notes: kosongNull(p.p_notes, 1000), Latihan_Untuk: milik(a) }));
    await L.persist('materialReturn', rows, `retur material ${rows.length} item, diterima ${namaOrang(p.p_gudang_id)}`);
    return { status: 'OK', jumlah: rows.length };
  };
  RPC.op_list_outstanding_material = async (p) => {
    await L.reload(false);
    return terlihat('endUserReceiving').filter((e) => sama(e.woID, p.p_wo_id)).map((e) => {
      const sr = (T.siteReceiving || []).find((x) => sama(x.ReceivingID, e.ReceivingID)) || {};
      const d = (T.delivery || []).find((x) => sama(x.DeliveryID, sr.DeliveryID)) || {};
      const pod = (T.purchaseOrderDetail || []).find((x) => sama(x.PODetailID, d.PODetailID)) || {};
      const ret = sum((T.materialReturn || []).filter((x) => sama(x.ConfirmationID, e.ConfirmationID)), 'QtyReturned');
      return { confirmationId: Number(e.ConfirmationID), itemDescription: pod.ItemDescription, unit: pod.Unit, qtyConfirmed: Number(e.QtyConfirmed),
        qtyReturned: ret, balance: Number(e.QtyConfirmed) - ret, confirmedByName: namaOrang(e.ConfirmedBy), confirmedAt: e.ConfirmedDate };
    }).filter((x) => x.balance > 0);
  };

  // PDF laporan terima site / serah terima: disimpan di browser ini saja (blob URL).
  RPC.laporan_terima_set_report = async (p) => {
    const tbl = p.p_jenis === 'sr' ? 'siteReceiving' : (p.p_jenis === 'eur' ? 'endUserReceiving' : null);
    if (!tbl) return { status: 'INVALID', message: 'Jenis laporan tidak dikenal.' };
    const rows = (T[tbl] || []).filter((x) => x.NoTransaksi === p.p_notrx);
    if (!rows.length) return { status: 'NOT_FOUND', message: 'No. Transaksi tidak ditemukan.' };
    const u = (window.__latihanFiles || {})[p.p_file_id];
    if (u) rows.forEach((r) => { r.ReportURL = u; });
    return { status: 'OK' };
  };
  RPC.list_lokasi = LOKASI.map((n, i) => ({ id: 700 + i, namalokasi: n }));
  RPC.get_author_by_karyawan_id = async (p) => { const a = L.akunById(p.p_id); return bolehS5(a) ? 'Pengirim barang 15, Penerima barang 15, Serah Terima Barang 15' : ''; };
  RPC.get_karyawan_name = async (p) => namaOrang(p.p_id) || '-';
  RPC.get_all_face_data = [];
  RPC.get_person_face_data = null;
  RPC.get_karyawan_by_qrcode = null;
  RPC.find_nearest_location = [];

  // ---------- Tampilan per peserta ----------
  const vf0 = L.viewFilter;
  L.viewFilter = (table, rows) => {
    rows = vf0 ? vf0(table, rows) : rows;
    const a = L.akunAktif();
    if (!a || !a.peserta || !S5.includes(table)) return rows;
    return rows.filter((r) => String(r.Latihan_Untuk || '') === String(a.resultId));
  };

  // =====================================================================================
  // Halaman HP versi latihan (delivery-to-site.html & end-user-receiving.html di folder latihan)
  // =====================================================================================
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tokenLatihan = () => { try { return (JSON.parse(sessionStorage.getItem('bima_user') || 'null') || {}).sessionToken || ''; } catch (e) { return ''; } };
  function halamanHp() {
    const card = document.getElementById('entryCard');
    if (!card) return;
    // Ganti PIN Badge & GPS
    window.pastikanSesiBadge = async () => true;
    window.sesiBadgeToken = tokenLatihan;
    window.initGPS = pilihLokasi;
    // Panel pengganti scan wajah / QR
    Array.from(card.children).forEach((el) => { if (el.id !== 'entryCardLabel') el.style.display = 'none'; });
    const box = document.createElement('div');
    box.id = 'ltPilihOrang';
    box.innerHTML = '<div style="background:#FFF1EA;border:1px solid #F5C9B3;color:#7C2D12;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.5;margin:6px 0 10px">' +
      '<b>Mode latihan:</b> scan wajah / QR diganti pilihan nama di bawah.</div>' +
      '<select id="ltOrang" style="width:100%;padding:11px;border:1.5px solid #DEE2E7;border-radius:10px;font-size:15px;margin-bottom:10px"></select>' +
      '<button type="button" id="ltOrangOk" class="btn-block btn-primary">Lanjut</button><div id="ltOrangMsg" style="color:#b91c1c;font-size:13px;margin-top:6px"></div>';
    card.appendChild(box);
    const tujuan = () => { try { return typeof scanPurpose !== 'undefined' ? scanPurpose : 'self'; } catch (e) { return 'self'; } }; // eslint-disable-line no-undef
    const render = () => {
      const a = L.akunAktif(), t = tujuan(), sel = document.getElementById('ltOrang');
      let opsi;
      if (t === 'self') opsi = a ? [{ id: a.id, nama: a.nama, kualifikasi: a.kualifikasi || '' }] : [];
      else opsi = ORANG.filter((o) => o.jenis === (t === 'gudang' ? 'gudang' : 'enduser'));
      sel.innerHTML = (t === 'self' ? '' : `<option value="">— Pilih ${t === 'gudang' ? 'petugas gudang' : 'penerima barang (end user)'} —</option>`) +
        opsi.map((o) => `<option value="${o.id}">${esc(o.nama)}${o.kualifikasi ? ' · ' + esc(o.kualifikasi) : ''}</option>`).join('');
      document.getElementById('ltOrangMsg').textContent = !a ? 'Belum login. Buka halaman ini dari aplikasi latihan (menu Delivery / Serah Terima HP).' : '';
    };
    render();
    L.reload(false).then(render);   // daftar peserta baru tersedia setelah data Sheet dimuat
    new MutationObserver(() => { if (card.style.display !== 'none') render(); }).observe(card, { attributes: true, attributeFilter: ['style'] });
    document.getElementById('ltOrangOk').addEventListener('click', () => {
      const id = document.getElementById('ltOrang').value, msg = document.getElementById('ltOrangMsg');
      if (!id) { msg.textContent = 'Pilih nama dulu.'; return; }
      const a = L.akunById(id), o = ORANG.find((x) => sama(x.id, id));
      pendingKarId = Number(id);                                                           // eslint-disable-line no-undef
      pendingKarNama = a ? a.nama : o.nama;                                                // eslint-disable-line no-undef
      pendingKarKualifikasi = a ? (a.kualifikasi || '') : o.kualifikasi;                    // eslint-disable-line no-undef
      if (tujuan() === 'self') qrCodeId = 'LAT' + id;                                      // eslint-disable-line no-undef
      card.style.display = 'none';
      finalizeVerification();                                                              // eslint-disable-line no-undef
    });
  }
  // Pengganti GPS: peserta memilih lokasinya sekarang.
  function pilihLokasi() {
    const ban = document.getElementById('locBanner');
    ban.style.display = 'block'; ban.className = 'banner-info';
    ban.innerHTML = '<b>Mode latihan:</b> GPS diganti pilihan lokasi. Anda sekarang berada di:<br>' +
      '<select id="ltLokasi" style="width:100%;padding:10px;margin:8px 0;border:1.5px solid #DEE2E7;border-radius:10px;font-size:15px"><option value="">— Pilih lokasi —</option>' +
      LOKASI.map((n) => `<option>${esc(n)}</option>`).join('') + '</select><button type="button" id="ltLokasiOk" class="btn-block btn-primary">Pakai lokasi ini</button>';
    document.getElementById('ltLokasiOk').onclick = () => {
      const v = document.getElementById('ltLokasi').value;
      if (!v) return;
      matchedLocation = { namalokasi: v, NamaLokasi: v }; matchedLat = null; matchedLng = null; // eslint-disable-line no-undef
      ban.className = 'banner-ok'; ban.innerHTML = `🟢 Lokasi: ${esc(v)} (mode latihan)`;
      if (typeof window.showModeChoice === 'function') window.showModeChoice();
      else window.showPendingDeliveries(projectCode);                                       // eslint-disable-line no-undef
    };
  }

  // Menu "HP" di aplikasi latihan desktop: halaman HP dibuka di bingkai ponsel (iframe).
  function menuHp() {
    const tv = document.querySelector('.sidebar-nav-btn[onclick*="sec-vendor-receiving"]'), first = document.querySelector('.app-section');
    if (!tv || !first) return;
    if (!document.getElementById('ltNavHp1')) {
      const mk = (id, sec, icon, label, src, judul, sub) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'sidebar-nav-btn'; b.id = id; b.style.display = 'none';
        b.innerHTML = `<span class="nav-icon" style="display:inline-flex;align-items:center;justify-content:center;font-size:16px">${icon}</span><span>${label}</span>`;
        const s = document.createElement('section'); s.id = sec; s.className = 'app-section'; s.style.display = 'none';
        s.innerHTML = `<div class="page-title-section"><span class="category-tag">MODE LATIHAN · HALAMAN HP</span><h2>${judul}</h2><p>${sub}</p></div>
          <div style="display:flex;gap:24px;align-items:flex-start;flex-wrap:wrap">
            <iframe title="${judul}" style="width:400px;height:780px;border:12px solid #1f2430;border-radius:32px;background:#ECEEF1;box-shadow:0 10px 30px rgba(0,0,0,.18)"></iframe>
            <div style="max-width:360px;font-size:13.5px;line-height:1.6;color:#4b5563">
              <p>Di lapangan halaman ini dibuka di HP petugas. Di mode latihan:</p>
              <ul style="padding-left:18px"><li>Scan wajah / QR diganti <b>pilih nama</b>.</li><li>PIN Badge dilewati.</li><li>GPS diganti <b>pilih lokasi</b>.</li></ul>
              <button type="button" class="lt-btn" data-hp-reload style="margin-top:8px;padding:8px 14px;border:1px solid #e3d9cf;background:#fff;border-radius:8px;cursor:pointer;font-weight:700">↻ Mulai ulang halaman HP</button>
            </div></div>`;
        first.parentNode.appendChild(s);
        const fr = s.querySelector('iframe'), buka = () => { fr.src = src + '?v=' + Date.now(); };
        s.querySelector('[data-hp-reload]').addEventListener('click', buka);
        b.addEventListener('click', () => { window.switchMainSection(sec, b); if (!fr.src) buka(); });
        return b;
      };
      const b2 = mk('ltNavHp2', 'sec-lt-hp2', '🤝', 'Serah Terima (HP)', 'end-user-receiving.html', 'Serah Terima ke End User',
        'Halaman HP Storeman: serahkan barang dari stok site ke pekerja (end user) per WO, atau terima pengembalian barang (retur).');
      const b1 = mk('ltNavHp1', 'sec-lt-hp1', '🚚', 'Delivery to Site (HP)', 'delivery-to-site.html', 'Delivery to Site',
        'Halaman HP Pengirim (kirim barang dari gudang ke site) dan Penerima di site (terima kiriman).');
      tv.parentNode.insertBefore(b2, tv.nextSibling); tv.parentNode.insertBefore(b1, tv.nextSibling);
    }
    const a = L.akunAktif(), show = bolehS5(a) && !!a;
    ['ltNavHp1', 'ltNavHp2'].forEach((id) => { const b = document.getElementById(id); if (b) b.style.display = show ? 'flex' : 'none'; });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('entryCard')) halamanHp();
    else setInterval(menuHp, 1000);
  });
})();
