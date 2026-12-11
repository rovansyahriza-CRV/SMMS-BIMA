/**
 * SMMS-BIMA — MODE LATIHAN: penyimpan data bersama di Google Sheet.
 *
 * Pasang:
 *  1. Buat Google Sheet baru, misalnya "SMMS Latihan - Data".
 *  2. Extensions → Apps Script, hapus isi Code.gs, tempel file ini, Save.
 *  3. Jalankan fungsi setup() sekali (Run), izinkan akses ke Sheet.
 *  4. Deploy → New deployment → Web app:
 *       Execute as: Me
 *       Who has access: Anyone
 *     Salin URL Web app (…/exec) ke latihan/latihan-config.js → LATIHAN_SHEET_URL.
 *
 * Peserta: trainer menekan "Kirim peserta ke aplikasi latihan" di SmartFin (menu Training → Peserta).
 *   SmartFin butuh URL Web App ini + Kunci SmartFin dari tab _config (diisi sekali di SmartFin).
 *   Peserta login di aplikasi latihan dengan nama sendiri + kode latihan dari SmartFin.
 *
 * Reset sebelum sesi training: buka Sheet → menu "Latihan SMMS" → "Reset data latihan".
 * Data transaksi di sini FIKTIF dan tidak terhubung ke database SMMS asli.
 *
 * Data referensi (tab ref_*): project, WO, fungsi/bidang biaya, dan katalog material, consumables,
 * tools, alat berat, jasa — salinan sebagian data SMMS asli. Trainer boleh menambah/mengubah baris
 * di tab ref_* (baris pertama = judul kolom, jangan diubah). Aplikasi latihan memakai isi tab ini.
 * Kembalikan ke data awal: menu "Latihan SMMS" → "Isi ulang data referensi".
 * Setelah mengganti kode ini: Deploy → Manage deployments → Edit → Version: New version → Deploy.
 */

// Tabel transaksi yang disimpan + kolom yang ditampilkan agar mudah dibaca trainer.
var TABLES = {
  request: { key: 'ID', show: ['RefNo', 'DATE_REQUEST', 'RequestBy', 'ItemDescription', 'QTY', 'UNIT', 'WO_NO', 'Status'] },
  request_approval: { key: 'RefNo', show: ['RefNo', 'ProjectID', 'CurrentLevel', 'ReviewedBy', 'ApprovedBy', 'RejectedBy', 'RejectReason'] },
  resource_latihan: { key: 'KEY', show: ['Pemilik', 'Kategori', 'ID', 'Group', 'Specification', 'Size', 'Unit', 'Asal', 'Hapus'] },
  vendor: { key: 'VendorID', show: ['VendorName', 'Catagory', 'Email', 'NPWP', 'Status', 'Latihan_Untuk', 'DidaftarkanOleh', 'RejectReason'] },
  rfq: { key: 'RFQID', show: ['NoRFQ', 'CreatedBy', 'Status', 'DeliveryPoint', 'Latihan_Untuk'] },
  rfqDetail: { key: 'RFQDetailID', show: ['RFQID', 'RequestID', 'ItemDescription', 'Qty', 'Unit', 'Latihan_Untuk'] },
  rfqVendor: { key: 'RFQVendorID', show: ['RFQID', 'VendorID', 'Status', 'ConfirmationStatus', 'ManagementApproval', 'Notes', 'Latihan_Untuk'] },
  rfqQuote: { key: 'RFQQuoteID', show: ['RFQDetailID', 'VendorID', 'UnitPrice', 'Qty', 'VendorDeliveryDate', 'IsSelected', 'Latihan_Untuk'] },
  rfqVendorTerm: { key: 'RFQVendorID', show: ['MobilisasiCost', 'OtherServiceCost', 'PPNAmount', 'PaymentTermType', 'DPPercentage', 'Latihan_Untuk'] },
  purchaseOrder: { key: 'POID', show: ['DocNumber', 'DocType', 'VendorID', 'TotalAmount', 'Status', 'SubmittedBy', 'ManagementApprovalBy', 'Notes', 'Latihan_Untuk'] },
  purchaseOrderDetail: { key: 'PODetailID', show: ['POID', 'ItemDescription', 'Qty', 'Unit', 'UnitPrice', 'Subtotal', 'Latihan_Untuk'] },
  vendorReceiving: { key: 'ReceivingID', show: ['POID', 'PODetailID', 'QtyReceived', 'ReceivedBy', 'VendorDocNumber', 'Notes', 'Latihan_Untuk'] },
  delivery: { key: 'DeliveryID', show: ['POID', 'PODetailID', 'QtyDelivered', 'DestinationSite', 'SuratJalanNo', 'PengirimBy', 'Latihan_Untuk'] },
  siteReceiving: { key: 'ReceivingID', show: ['DeliveryID', 'QtyReceived', 'NoTransaksi', 'LokasiNama', 'Notes', 'Latihan_Untuk'] },
  endUserReceiving: { key: 'ConfirmationID', show: ['ReceivingID', 'QtyConfirmed', 'ConfirmedBy', 'woID', 'NoTransaksi', 'Latihan_Untuk'] },
  materialReturn: { key: 'ReturnID', show: ['ConfirmationID', 'QtyReturned', 'ReceivedBy', 'Notes', 'Latihan_Untuk'] },
  // SmartFin (aplikasi latihan fin.fusion4app.com/latihan)
  fin_cash_fund: { key: 'fund_id', show: ['fund_name', 'custodian_id', 'ceiling', 'max_per_note', 'opening_balance', 'Latihan_Untuk'] },
  fin_cash_request: { key: 'request_id', show: ['kind', 'employee_id', 'amount', 'description', 'status', 'requested_by', 'approved_by', 'payment_ref', 'reject_reason', 'Latihan_Untuk'] },
  fin_cash_expense: { key: 'expense_id', show: ['source', 'expense_date', 'account_code', 'description', 'amount', 'ppn_amount', 'status', 'submitted_by', 'reject_reason', 'Latihan_Untuk'] },
  fin_document: { key: 'doc_id', show: ['doc_type', 'expense_id', 'request_id', 'invoice_id', 'schedule_id', 'ref_no', 'file_name', 'uploaded_by', 'Latihan_Untuk'] },
  fin_po: { key: 'po_id', show: ['po_number', 'doc_type', 'vendor_name', 'project_code', 'term_text', 'mobilisasi_cost', 'Latihan_Untuk'] },
  fin_po_line: { key: 'po_detail_id', show: ['po_id', 'item_description', 'po_qty', 'po_unit_price', 'qty_received', 'Latihan_Untuk'] },
  fin_invoice: { key: 'invoice_id', show: ['invoice_no', 'po_id', 'invoice_date', 'due_date', 'total_amount', 'status', 'hold_reason', 'created_by', 'approved_by', 'cancel_reason', 'Latihan_Untuk'] },
  fin_invoice_line: { key: 'line_id', show: ['invoice_id', 'po_detail_id', 'qty', 'unit_price', 'charge_type', 'Latihan_Untuk'] },
  fin_pay_schedule: { key: 'schedule_id', show: ['schedule_type', 'po_id', 'invoice_id', 'description', 'due_date', 'amount', 'status', 'approved_by', 'paid_amount', 'bank_id', 'payment_ref', 'parent_schedule_id', 'Latihan_Untuk'] },
  fin_bank: { key: 'bank_id', show: ['bank_name', 'label', 'last4', 'coa_code', 'is_active', 'Latihan_Untuk'] },
  fin_bank_txn: { key: 'txn_id', show: ['kind', 'bank_id', 'to_bank_id', 'txn_date', 'amount', 'account_code', 'description', 'status', 'requested_by', 'approved_by', 'reject_reason', 'Latihan_Untuk'] },
  fin_bank_recon: { key: 'recon_id', show: ['bank_id', 'period_end', 'statement_balance', 'system_balance', 'difference', 'notes', 'status', 'approved_by', 'Latihan_Untuk'] }
};
// Tab referensi: nama tab -> kunci di REF_DATA + kolom.
var REF_TABS = {
  ref_projects: { key: 'projects', cols: ['code', 'name', 'client', 'divisi', 'projectType', 'status'] },
  ref_workorders: { key: 'workorders', cols: ['number', 'title', 'projectCode', 'woKind', 'departemen', 'status'] },
  ref_departemen: { key: 'departemen', cols: ['Departemen'] },
  ref_material: { key: 'material', cols: ['ID', 'Group', 'Specification', 'Size', 'Unit'] },
  ref_consumables: { key: 'consumables', cols: ['ID', 'Group', 'Specification', 'Size', 'Unit'] },
  ref_tools: { key: 'tools', cols: ['ID', 'Group', 'Specification', 'Size', 'Unit'] },
  ref_heavyEquipment: { key: 'heavyEquipment', cols: ['ID', 'Group', 'Specification', 'Size', 'Unit'] },
  ref_serviceOrder: { key: 'serviceOrder', cols: ['ID', 'Group', 'Specification', 'Size', 'Unit'] }
};
var LOG_SHEET = '_log';
var PESERTA_SHEET = 'peserta';
var PESERTA_COLS = ['result_id', 'nama', 'session_id', 'module_no', 'kode', 'dikirim'];
var CONFIG_SHEET = '_config';
var MAX_ROWS_PER_CALL = 300;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Latihan SMMS')
    .addItem('Hitung nilai semua peserta', 'hitungSemua')
    .addItem('Reset data latihan', 'resetData')
    .addItem('Isi ulang data referensi', 'refillRef')
    .addItem('Siapkan tab (setup)', 'setup')
    .addToUi();
}

function setup() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(TABLES).forEach(function (t) { sheetFor_(ss, t); });
  var log = ss.getSheetByName(LOG_SHEET) || ss.insertSheet(LOG_SHEET);
  if (log.getLastRow() === 0) log.appendRow(['Waktu', 'Akun', 'Aksi']);
  log.setFrozenRows(1);
  pesertaSheet_(ss);
  showConfig_(ss);
  fillRef_(ss, false);
}

// Kunci tulis untuk SmartFin (disimpan di Script Properties, ditampilkan di tab _config untuk disalin trainer).
function adminKey_() {
  var props = PropertiesService.getScriptProperties();
  var k = props.getProperty('LATIHAN_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); props.setProperty('LATIHAN_KEY', k); }
  return k;
}
function showConfig_(ss) {
  var sh = ss.getSheetByName(CONFIG_SHEET) || ss.insertSheet(CONFIG_SHEET);
  sh.clear();
  sh.getRange(1, 1, 4, 2).setValues([
    ['Kunci SmartFin', adminKey_()],
    ['Dipakai di', 'SmartFin → Training → Peserta → "Kirim peserta ke aplikasi latihan" → Pengaturan'],
    ['URL Web App', 'Deploy → Manage deployments → salin URL …/exec'],
    ['Catatan', 'Jangan bagikan kunci ini ke peserta. Kunci dipakai SmartFin untuk mengirim daftar peserta.']]);
  sh.getRange('A1:A4').setFontWeight('bold');
  sh.getRange('B1').setNumberFormat('@').setFontFamily('Courier New');
  sh.autoResizeColumns(1, 2);
}
function pesertaSheet_(ss) {
  var sh = ss.getSheetByName(PESERTA_SHEET) || ss.insertSheet(PESERTA_SHEET);
  if (sh.getLastRow() === 0) {
    sh.appendRow(PESERTA_COLS); sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, PESERTA_COLS.length).setFontWeight('bold').setBackground('#fde3d7');
    sh.getRange('A:F').setNumberFormat('@');
  }
  return sh;
}
function pesertaRows_(ss) {
  var sh = ss.getSheetByName(PESERTA_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, PESERTA_COLS.length).getDisplayValues().map(function (r) {
    return { result_id: String(r[0]).trim(), nama: String(r[1]).trim(), session_id: String(r[2]).trim(), module_no: String(r[3]).trim(), kode: String(r[4]).trim() };
  }).filter(function (x) { return x.result_id && x.nama; });
}
// Ganti daftar peserta satu sesi (dari SmartFin).
function savePeserta_(ss, body) {
  var sid = String(body.session_id || '').trim();
  if (!sid) throw new Error('session_id kosong');
  var list = (Array.isArray(body.peserta) ? body.peserta : []).slice(0, 200).map(function (p) {
    return [String(p.result_id || '').trim(), String(p.nama || '').trim().slice(0, 120), sid, String(body.module_no || '').trim(),
            String(p.kode || '').trim().toUpperCase(), Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss')];
  }).filter(function (r) { return r[0] && r[1] && r[4]; });
  var sh = pesertaSheet_(ss);
  // Peserta yang dipindah dari sesi lain: baris lamanya ikut dibuang supaya namanya tidak muncul dobel di daftar login.
  var baru = {}; list.forEach(function (r) { baru[r[0]] = true; });
  var keep = pesertaRows_(ss).filter(function (x) { return x.session_id !== sid && !baru[String(x.result_id)]; }).map(function (x) {
    return [x.result_id, x.nama, x.session_id, x.module_no, x.kode, ''];
  });
  if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  var all = keep.concat(list);
  if (all.length) sh.getRange(2, 1, all.length, PESERTA_COLS.length).setNumberFormat('@').setValues(all);
  return list.length;
}

function refillRef() {
  var ui = SpreadsheetApp.getUi();
  var ok = ui.alert('Isi ulang data referensi', 'Isi semua tab ref_* akan dikembalikan ke data awal (perubahan trainer hilang). Lanjutkan?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  var ss = SpreadsheetApp.getActive();
  fillRef_(ss, true);
  log_(ss, 'Trainer', 'ISI ULANG data referensi');
}

// Tulis REF_DATA ke tab ref_*. overwrite=false: hanya tab yang belum ada / masih kosong.
function fillRef_(ss, overwrite) {
  Object.keys(REF_TABS).forEach(function (name) {
    var cfg = REF_TABS[name];
    var sh = ss.getSheetByName(name);
    if (sh && sh.getLastRow() > 1 && !overwrite) return;
    sh = sh || ss.insertSheet(name);
    sh.clear();
    var rows = (REF_DATA[cfg.key] || []).map(function (r) {
      return cfg.cols.map(function (c) {
        var v = typeof r === 'object' ? r[c] : r;
        return v === null || v === undefined ? '' : String(v);
      });
    });
    sh.getRange(1, 1, Math.max(rows.length + 200, 300), cfg.cols.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, cfg.cols.length).setValues([cfg.cols]).setFontWeight('bold').setBackground('#fde3d7');
    if (rows.length) sh.getRange(2, 1, rows.length, cfg.cols.length).setValues(rows);
    sh.setFrozenRows(1);
    sh.autoResizeColumns(1, cfg.cols.length);
  });
}

function loadRef_() {
  var ss = SpreadsheetApp.getActive(), out = {};
  Object.keys(REF_TABS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return;
    var vals = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getDisplayValues();
    var head = vals[0].map(function (h) { return String(h).trim(); });
    var rows = [];
    for (var i = 1; i < vals.length; i++) {
      if (vals[i].join('').trim() === '') continue;
      var o = {};
      head.forEach(function (h, j) { if (h) o[h] = String(vals[i][j]).trim(); });
      rows.push(o);
    }
    out[REF_TABS[name].key] = rows;
  });
  return out;
}

function resetData() {
  var ui = SpreadsheetApp.getUi();
  var ok = ui.alert('Reset data latihan', 'Semua transaksi latihan, soal, dan nilai praktik peserta akan dihapus (daftar peserta tetap). Pastikan nilai sudah diambil ke SmartFin. Lanjutkan?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActive();
    Object.keys(TABLES).concat([LOG_SHEET, SOAL_SHEET, NILAI_SHEET]).forEach(function (name) {
      var sh = ss.getSheetByName(name);
      if (sh && sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
    });
    putaranBaru_();   // soal diacak ulang untuk sesi berikutnya
    log_(ss, 'Trainer', 'RESET data latihan (soal diacak ulang)');
  } finally { lock.releaseLock(); }
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'load';
  try {
    if (action === 'ping') return json_({ ok: true });
    var fin = e && e.parameter && e.parameter.app === 'fin';   // SmartFin: hanya tab fin_*; SMMS: tanpa tab fin_*
    if (action === 'load') return json_({ ok: true, tables: loadAll_(function (t) { return (t.indexOf('fin_') === 0) === fin; }), ref: fin ? {} : loadRef_(),
      peserta: pesertaRows_(SpreadsheetApp.getActive()).map(function (x) {   // tanpa kode
        return { result_id: x.result_id, nama: x.nama, session_id: x.session_id, module_no: x.module_no };
      }) });
    return json_({ ok: false, message: 'Aksi tidak dikenal' });
  } catch (err) { return json_({ ok: false, message: String(err) }); }
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    if (body.action === 'login' || body.action === 'tugas' || body.action === 'selesai' || body.action === 'ulang') {
      var ssP = SpreadsheetApp.getActive(), p;
      try { p = cariPeserta_(ssP, body, true); }
      catch (eP) { return json_({ ok: false, message: eP.message === 'Kode latihan salah.' ? 'Kode latihan salah. Lihat kode di menu Training SmartFin Anda.' : eP.message }); }
      if (!modulSiap_(p)) {   // modul yang latihannya belum dibuat: tanpa soal & nilai
        if (body.action === 'selesai' || body.action === 'ulang') return json_({ ok: false, message: 'Latihan modul ini belum tersedia.' });
        return json_({ ok: true, nama: p.nama, soal: null, status: 'TIDAK_ADA', progres: null, rapor: null });
      }
      var lkP = LockService.getScriptLock(); lkP.waitLock(25000);
      try {
        if (body.action === 'ulang') return json_({ ok: true, ulang: ulang_(ssP, p) });
        var soal = ensureSoal_(ssP, p);   // soal + 4 request review dibuat saat pertama kali
        if (body.action === 'login') return json_({ ok: true, nama: p.nama });
        if (body.action === 'tugas') {
          tandaiMulai_(ssP, p);
          var nv = nilaiPeserta_(ssP, p);
          return json_({ ok: true, nama: p.nama, soal: soalTampil_(soal), status: nv.status, percobaan: nv.percobaan, maks_percobaan: nv.maks_percobaan, riwayat: nv.riwayat,
            progres: nv.status === 'SELESAI' ? null : progres_(ssP, p, soal),
            rapor: nv.status === 'SELESAI' ? nv : null });
        }
        return json_({ ok: true, rapor: selesai_(ssP, p) });
      } finally { lkP.releaseLock(); }
    }
    if (body.action === 'nilai') {
      if (String(body.key || '') !== adminKey_()) return json_({ ok: false, message: 'Kunci SmartFin salah. Salin dari tab _config di Sheet latihan.' });
      var ssN = SpreadsheetApp.getActive(), sid = String(body.session_id || '').trim(), lkN = LockService.getScriptLock(); lkN.waitLock(25000);
      try {
        var dataN = tablesById_(ssN);
        var list = pesertaRows_(ssN).filter(function (x) { return x.session_id === sid && modulSiap_(x); }).map(function (x) {
          var h = nilaiPeserta_(ssN, x, dataN, true);
          return { result_id: h.result_id, nama: h.nama, nilai: h.nilai, tugas1: h.tugas1, tugas2: h.tugas2, status: h.status,
                   mulai: h.mulai || '', selesai: h.selesai || '', detail: h.detail };
        });
        log_(ssN, 'SmartFin', 'Ambil nilai praktik sesi ' + sid + ' (' + list.length + ' peserta)');
        return json_({ ok: true, peserta: list });
      } finally { lkN.releaseLock(); }
    }
    if (body.action === 'peserta') {
      if (String(body.key || '') !== adminKey_()) return json_({ ok: false, message: 'Kunci SmartFin salah. Salin dari tab _config di Sheet latihan.' });
      var lk = LockService.getScriptLock(); lk.waitLock(20000);
      try {
        var ss0 = SpreadsheetApp.getActive(), n = savePeserta_(ss0, body);
        log_(ss0, 'SmartFin', 'Kirim ' + n + ' peserta sesi ' + body.session_id);
        return json_({ ok: true, saved: n });
      } finally { lk.releaseLock(); }
    }
    if (body.action === 'upsertMany') {   // beberapa tabel sekaligus (Modul SMMS 3)
      var items = Array.isArray(body.items) ? body.items.slice(0, 10) : [];
      for (var k = 0; k < items.length; k++) if (!TABLES[items[k].table]) return json_({ ok: false, message: 'Tabel tidak diizinkan: ' + items[k].table });
      var lockM = LockService.getScriptLock(); lockM.waitLock(20000);
      try {
        var ssM = SpreadsheetApp.getActive();
        items.forEach(function (it) { upsert_(ssM, it.table, TABLES[it.table], (Array.isArray(it.rows) ? it.rows : []).slice(0, MAX_ROWS_PER_CALL)); });
        log_(ssM, String(body.akun || '-').slice(0, 80), String(body.aksi || 'simpan data').slice(0, 300));
      } finally { lockM.releaseLock(); }
      return json_({ ok: true, saved: items.length });
    }
    if (body.action !== 'upsert') return json_({ ok: false, message: 'Aksi tidak dikenal' });
    var cfg = TABLES[body.table];
    if (!cfg) return json_({ ok: false, message: 'Tabel tidak diizinkan: ' + body.table });
    var rows = Array.isArray(body.rows) ? body.rows.slice(0, MAX_ROWS_PER_CALL) : [];
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      var ss = SpreadsheetApp.getActive();
      upsert_(ss, body.table, cfg, rows);
      log_(ss, String(body.akun || '-').slice(0, 80), String(body.aksi || ('simpan ' + body.table)).slice(0, 300));
    } finally { lock.releaseLock(); }
    return json_({ ok: true, saved: rows.length });
  } catch (err) { return json_({ ok: false, message: String(err) }); }
}

// ---------- internal ----------
function sheetFor_(ss, table) {
  var cfg = TABLES[table];
  var sh = ss.getSheetByName(table) || ss.insertSheet(table);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['_key', '_json', '_updated'].concat(cfg.show));
    sh.setFrozenRows(1);
    sh.getRange('A:C').setNumberFormat('@');
    sh.hideColumns(2);
  }
  return sh;
}

function loadAll_(saring) {
  var ss = SpreadsheetApp.getActive(), out = {};
  Object.keys(TABLES).filter(function (t) { return !saring || saring(t); }).forEach(function (t) {
    var sh = ss.getSheetByName(t), rows = [];
    if (sh && sh.getLastRow() > 1) {
      sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().forEach(function (r) {
        if (r[0]) { try { rows.push(JSON.parse(r[0])); } catch (e) {} }
      });
    }
    out[t] = rows;
  });
  return out;
}

function upsert_(ss, table, cfg, rows) {
  var sh = sheetFor_(ss, table);
  var last = sh.getLastRow();
  var keys = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  var now = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss');
  var appends = [];
  rows.forEach(function (row) {
    var key = String(row[cfg.key]);
    if (!key || key === 'undefined') return;
    var line = [key, JSON.stringify(row), now].concat(cfg.show.map(function (c) {
      var v = row[c]; return v === null || v === undefined ? '' : String(v);
    }));
    var idx = keys.indexOf(key);
    if (idx >= 0) sh.getRange(idx + 2, 1, 1, line.length).setValues([line]);
    else { appends.push(line); keys.push(key); }
  });
  if (appends.length) {
    var start = sh.getLastRow() + 1;
    sh.getRange(start, 1, appends.length, appends[0].length).setNumberFormat('@').setValues(appends);
  }
}

function log_(ss, akun, aksi) {
  var log = ss.getSheetByName(LOG_SHEET) || ss.insertSheet(LOG_SHEET);
  if (log.getLastRow() === 0) log.appendRow(['Waktu', 'Akun', 'Aksi']);
  log.appendRow([Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), akun, aksi]);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ===================== SOAL & PENILAIAN OTOMATIS (Modul SMMS 2) =====================
// Setiap peserta mendapat:
//   Tugas 1 — membuat 1 request sesuai soal (varian berbeda antar peserta).
//   Tugas 2 — memeriksa 4 request "Pemohon Simulasi" di menu Approval: 2 benar (harus disetujui
//             sampai Direktur), 2 jebakan (harus ditolak dengan alasan).
// Nilai praktik = 50% Tugas 1 + 50% Tugas 2 (0–100). Soal & paket disimpan di tab "soal";
// nilai (live / dibekukan saat peserta klik "Selesai") di tab "nilai".
var SOAL_SHEET = 'soal';
var SOAL_COLS = ['result_id', 'nama', 'dibuat', 'soal_json'];
var NILAI_SHEET = 'nilai';
var NILAI_COLS = ['result_id', 'nama', 'session_id', 'nilai_praktik', 'tugas1', 'tugas2', 'status', 'mulai', 'selesai', 'dihitung', 'detail_json', 'percobaan', 'riwayat_json'];
// Ulang praktik: peserta yang nilai praktiknya di bawah ULANG_BATAS boleh mengulang (soal baru, data latihannya dihapus),
// maksimal ULANG_MAKS percobaan termasuk yang pertama. Nilai yang diambil trainer = percobaan terakhir.
var ULANG_MAKS = 3, ULANG_BATAS = 60;
var PUTARAN_GESER = 0;   // diisi per peserta: soal percobaan ke-2 dst. memakai acakan berbeda
var PESERTA_ID_BASE = 80000000;
var GROUP_TABLE = { Material: 'material', Consumables: 'consumables', Tools: 'tools', HeavyEquipment: 'heavyEquipment', ServiceOrder: 'serviceOrder' };

// Varian Tugas 1. items: [ItemGroup, [ID kandidat katalog], [qty min, qty maks], durasi sewa (Tools)].
var VARIAN_T1 = [
  { scope: 'CLIENT', proj: '015', cost: 'DIRECT', wo: 'WO-001-PHM', fungsi: 'Mechanical Construction',
    items: [['Consumables', [3, 4], [10, 40]], ['Consumables', [1, 2, 5], [20, 60]]],
    keperluan: 'Pengelasan dan perbaikan support pipa area Tanjung Batu', kunci: ['las', 'support'] },
  { scope: 'CLIENT', proj: '015', cost: 'INDIRECT', fungsi: 'HSE',
    items: [['Consumables', [64, 61], [5, 20]], ['Material', [70, 72], [4, 12]]],
    keperluan: 'Kebutuhan APD dan pengaman area kerja K3', kunci: ['apd', 'k3'] },
  { scope: 'INTERNAL', proj: '904', cost: 'OVERHEAD', fungsi: 'Procurement / Purchasing',
    items: [['Consumables', [68, 71], [5, 15]], ['Consumables', [73], [6, 24]]],
    keperluan: 'Stok pantry kantor procurement bulan ini', kunci: ['pantry'] },
  { scope: 'CLIENT', proj: '015', cost: 'DIRECT', wo: 'WO-001', fungsi: 'Mechanical Construction',
    items: [['Tools', [62, 63], [1, 3], [7, 30]], ['Consumables', [3], [10, 30]]],
    keperluan: 'Sewa mesin las untuk pekerjaan perbaikan pipa', kunci: ['sewa', 'las'] },
  { scope: 'INTERNAL', proj: '905', cost: 'OVERHEAD', fungsi: 'QAC',
    items: [['Material', [76, 78], [2, 10]]],
    keperluan: 'Peralatan uji mutu beton untuk tim QAC', kunci: ['uji', 'beton'] }
];

// "Putaran" soal: angka acak yang diganti setiap Reset data latihan, supaya soal berganti tiap sesi.
// Dalam satu putaran soal peserta tetap sama (tersimpan di tab "soal").
function putaran_() {
  var props = PropertiesService.getScriptProperties(), v = props.getProperty('LATIHAN_PUTARAN');
  if (!v) { v = String(1 + Math.floor(Math.random() * 999983)); props.setProperty('LATIHAN_PUTARAN', v); }
  return Number(v) + PUTARAN_GESER;
}
function putaranBaru_() { PropertiesService.getScriptProperties().setProperty('LATIHAN_PUTARAN', String(1 + Math.floor(Math.random() * 999983))); }

function rng_(seed) {
  var s = (Math.abs(Math.floor(seed)) * 2654435761) % 4294967296 || 123456789;
  return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function pick_(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
function between_(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
function ymd_(d) { return Utilities.formatDate(d, 'Asia/Makassar', 'yyyy-MM-dd'); }
function addDays_(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
function tglIndo_(s) {
  var b = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], p = String(s || '').split('-');
  return p.length === 3 ? (Number(p[2]) + ' ' + b[Number(p[1]) - 1] + ' ' + p[0]) : String(s || '');
}
function lower_(v) { return String(v === null || v === undefined ? '' : v).toLowerCase().trim(); }

// Data referensi aktif (tab ref_* bila terisi, selain itu REF_DATA bawaan).
function refData_() {
  var r = loadRef_(), out = {};
  Object.keys(REF_DATA).forEach(function (k) { out[k] = (r[k] && r[k].length) ? r[k] : REF_DATA[k]; });
  return out;
}
function katalog_(ref, group, id) {
  var list = ref[GROUP_TABLE[group]] || [];
  for (var i = 0; i < list.length; i++) if (String(list[i].ID) === String(id)) return list[i];
  return null;
}
function itemDesc_(it) { return ((it.Group ? '[' + it.Group + '] ' : '') + (it.Specification || '') + (it.Size ? ' (' + it.Size + ')' : '')).trim(); }
function projOf_(ref, code) {
  var p = (ref.projects || []).filter(function (x) { return String(x.code) === String(code); })[0];
  return p || { code: code, name: code };
}
function deptWo_(ref, fungsi) {
  var w = (ref.workorders || []).filter(function (x) {
    return String(x.departemen) === String(fungsi) && String(projOf_(ref, x.projectCode).projectType).toUpperCase() === 'INTERNAL';
  })[0];
  return w ? String(w.number) : '';
}

function tabRows_(ss, name, cols) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name); sh.appendRow(cols); sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#fde3d7');
  }
  if (sh.getLastColumn() < cols.length) sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#fde3d7');
  var last = sh.getLastRow();
  var vals = last > 1 ? sh.getRange(2, 1, last - 1, cols.length).getValues() : [];
  return { sh: sh, rows: vals.map(function (v, i) { var o = { _row: i + 2 }; cols.forEach(function (c, j) { o[c] = v[j]; }); return o; }) };
}
function putRow_(t, cols, obj) {
  var line = cols.map(function (c) { return obj[c] === undefined || obj[c] === null ? '' : obj[c]; });
  var hit = t.rows.filter(function (x) { return String(x.result_id) === String(obj.result_id); })[0];
  if (hit) t.sh.getRange(hit._row, 1, 1, cols.length).setNumberFormat('@').setValues([line]);
  else { t.sh.appendRow(line); t.rows.push(Object.assign({ _row: t.sh.getLastRow() }, obj)); }
}

// ---------- membuat soal + paket review untuk 1 peserta (sekali saja) ----------
function ensureSoal_(ss, p) {
  geserPutaran_(ss, p);   // percobaan ulang praktik → acakan soal berbeda
  var t = tabRows_(ss, SOAL_SHEET, SOAL_COLS);
  var hit = t.rows.filter(function (x) { return String(x.result_id) === String(p.result_id); })[0];
  if (hit) {
    var s0 = JSON.parse(hit.soal_json || '{}');
    if (s0.modul === 4) {   // SmartFin Modul 4: pasang ulang rekening & mutasi simulasi bila terhapus
      if (!paketAdaF4_(ss, s0)) pasangSimulasiF4_(ss, p, s0);
      return s0;
    }
    if (s0.modul === 3) {   // SmartFin Modul 3: pasang ulang jadwal pembayaran simulasi bila terhapus
      if (!paketAdaF3_(ss, s0)) pasangSimulasiF3_(ss, p, s0);
      return s0;
    }
    if (s0.modul === 2) {   // SmartFin Modul 2: pasang ulang PO & invoice simulasi bila terhapus
      if (!paketAdaF2_(ss, s0)) pasangSimulasiF2_(ss, p, s0);
      return s0;
    }
    if (s0.modul === 1) {   // SmartFin Modul 1: pasang ulang kas & antrean simulasi bila terhapus
      if (!paketAdaF1_(ss, s0)) pasangSimulasiF1_(ss, p, s0);
      return s0;
    }
    if (s0.modul === 15) {   // Modul SMMS 5: pasang ulang data simulasi bila terhapus
      if (!paketAda5_(ss, s0)) { pasangSimulasi5_(ss, p, s0); putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: hit.dibuat, soal_json: JSON.stringify(s0) }); }
      return s0;
    }
    if (s0.modul === 14) {   // Modul SMMS 4: pasang ulang data PO/SO simulasi bila terhapus
      if (!paketAda4_(ss, s0)) { pasangSimulasi4_(ss, p, s0); putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: hit.dibuat, soal_json: JSON.stringify(s0) }); }
      return s0;
    }
    if (s0.modul === 13) {   // Modul SMMS 3: pasang ulang vendor & request simulasi bila terhapus
      if (!paketAda3_(ss, s0)) pasangSimulasi3_(ss, p, s0);
      return s0;
    }
    if (s0.modul === 11) {   // Modul SMMS 1: pasang ulang item simulasi bila terhapus (Reset)
      if (!paketAdaMR_(ss, s0, p)) pasangSimulasiMR_(ss, p, s0);
      return s0;
    }
    // paket terhapus (misal setelah Reset data latihan) -> buat ulang paketnya saja
    if (!paketAda_(ss, s0)) { s0.t2 = buatPaket_(ss, p, refData_(), new Date()); putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: hit.dibuat, soal_json: JSON.stringify(s0) }); }
    return s0;
  }
  if (String(p.module_no) === '4') {
    var f4 = buatSoalF4_(ss, p, new Date());
    putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(f4) });
    return f4;
  }
  if (String(p.module_no) === '3') {
    var f3 = buatSoalF3_(ss, p, new Date());
    putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(f3) });
    return f3;
  }
  if (String(p.module_no) === '2') {
    var f2 = buatSoalF2_(ss, p, new Date());
    putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(f2) });
    return f2;
  }
  if (String(p.module_no) === '1') {
    var f1 = buatSoalF1_(ss, p, new Date());
    putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(f1) });
    return f1;
  }
  if (String(p.module_no) === '15') {
    var s5 = buatSoal5_(ss, p, refData_(), new Date());
    putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(s5) });
    return s5;
  }
  if (String(p.module_no) === '14') {
    var s4 = buatSoal4_(ss, p, refData_(), new Date());
    putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(s4) });
    return s4;
  }
  if (String(p.module_no) === '13') {
    var s3 = buatSoal3_(ss, p, refData_(), new Date());
    putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(s3) });
    return s3;
  }
  if (String(p.module_no) === '11') {
    var sMR = buatSoalMR_(ss, p, refData_(), new Date());
    putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(sMR) });
    return sMR;
  }
  var ref = refData_(), rid = Number(p.result_id), now = new Date(), pt = putaran_(), r = rng_(rid * 97 + pt * 7919 + 13);
  var vi = (rid + pt) % VARIAN_T1.length, v = VARIAN_T1[vi];
  var items = [];
  v.items.forEach(function (spec) {
    var ids = spec[1].filter(function (id) { return katalog_(ref, spec[0], id); });
    if (!ids.length) return;
    var it = katalog_(ref, spec[0], pick_(r, ids));
    var x = { group: spec[0], id: String(it.ID), desc: itemDesc_(it), unit: String(it.Unit || ''), qty: between_(r, spec[2][0], spec[2][1]) };
    if (spec[3]) { x.dur = between_(r, spec[3][0], spec[3][1]); x.durUnit = 'Hari'; }
    items.push(x);
  });
  var pr = projOf_(ref, v.proj);
  var soal = {
    v: vi, putaran: pt,
    t1: { scope: v.scope, proj: v.proj, projName: pr.name, cost: v.cost, wo: v.wo || '', woBase: v.wo ? '' : deptWo_(ref, v.fungsi),
          fungsi: v.fungsi, items: items, tgl: ymd_(addDays_(now, 14)), keperluan: v.keperluan, kunci: v.kunci },
    t2: buatPaket_(ss, p, ref, now)
  };
  putRow_(t, SOAL_COLS, { result_id: p.result_id, nama: p.nama, dibuat: Utilities.formatDate(now, 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), soal_json: JSON.stringify(soal) });
  return soal;
}

function paketAda_(ss, soal) {
  if (!soal || !soal.t2 || !soal.t2.length) return false;
  var keys = keysOf_(ss, 'request_approval');
  return soal.t2.every(function (x) { return keys.indexOf(String(x.ref)) >= 0; });
}
function keysOf_(ss, table) {
  var sh = ss.getSheetByName(table);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (x) { return String(x[0]); });
}

// 2 request benar + 2 jebakan (dipilih dari 4 jenis), urutan acak per peserta.
function buatPaket_(ss, p, ref, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 31 + pt * 104729 + Date.now() % 1000 + 7), today = ymd_(now);
  var c = function (g, id) { return katalog_(ref, g, id) || { ID: id, Group: g, Specification: g + ' #' + id, Size: '', Unit: 'ea' }; };
  var benar = [
    { jenis: 'BENAR', pemohon: 'Andi Saputra (Simulasi)', proj: '015', cost: 'DIRECT', wo: 'WO-001-PHM', fungsi: 'Mechanical Construction',
      group: 'Consumables', item: c('Consumables', pick_(r, [1, 2, 3])), qty: between_(r, 10, 30), tgl: ymd_(addDays_(now, 10)), purpose: 'Material habis pakai pekerjaan pipa' },
    { jenis: 'BENAR', pemohon: 'Rina Wulandari (Simulasi)', proj: '904', cost: 'OVERHEAD', woBase: 'WO-904-LOG', fungsi: 'Logistics & Distribution',
      group: 'Material', item: c('Material', 72), qty: between_(r, 5, 15), tgl: ymd_(addDays_(now, 12)), purpose: 'Perlengkapan gudang logistik' }
  ];
  var jebakan = [
    { jenis: 'WO_SALAH', pemohon: 'Budi Hartono (Simulasi)', proj: '015', cost: 'DIRECT', wo: 'WO-014-IND', fungsi: 'Mechanical Construction',
      group: 'Consumables', item: c('Consumables', 61), qty: between_(r, 10, 20), tgl: ymd_(addDays_(now, 9)), purpose: 'APD pekerjaan pipa',
      kunci: ['wo', '014', 'project', 'proyek'], salah: 'WO-014-IND milik project 014, bukan project 015' },

    { jenis: 'BIAYA_SALAH', pemohon: 'Dedi Kurniawan (Simulasi)', proj: '015', cost: 'DIRECT', wo: 'WO-001', fungsi: 'Mechanical Construction',
      group: 'Consumables', item: c('Consumables', pick_(r, [68, 71])), qty: between_(r, 5, 10), tgl: ymd_(addDays_(now, 7)), purpose: 'Stok pantry site office project 015',
      kunci: ['indirect', 'direct', 'site office', 'pmt', 'jenis biaya'], salah: 'Pantry site office dibebankan sebagai Direct ke WO pekerjaan (WO-001); seharusnya Indirect (site office / PMT, WO-…-015)' },
    { jenis: 'GROUP_SALAH', pemohon: 'Sari Pratiwi (Simulasi)', proj: '015', cost: 'DIRECT', wo: 'WO-001-PHM', fungsi: 'Mechanical Construction',
      group: 'Material', item: c('Tools', pick_(r, [93, 98])), qty: 1, tgl: ymd_(addDays_(now, 8)), purpose: 'Mesin las untuk fabrikasi',
      kunci: ['group', 'kelompok', 'kategori', 'tools', 'material'], salah: 'Mesin las masuk kategori Tools, bukan Material' },
    { jenis: 'QTY_TIDAK_WAJAR', pemohon: 'Joko Susilo (Simulasi)', proj: '015', cost: 'DIRECT', wo: 'WO-001-PHM', fungsi: 'Mechanical Construction',
      group: 'Consumables', item: c('Consumables', 64), qty: 900, tgl: ymd_(addDays_(now, 6)), purpose: 'Masker untuk 5 orang pekerja selama 1 minggu',
      kunci: ['qty', 'jumlah', 'wajar', 'banyak', 'berlebih', '900'], salah: 'Jumlah 900 kotak tidak wajar untuk 5 orang selama 1 minggu' }
  ];
  // pilih 2 jebakan berbeda
  var a = Math.floor(r() * 4), b = (a + 1 + Math.floor(r() * 3)) % 4;
  var paket = benar.concat([jebakan[a], jebakan[b]]);
  for (var i = paket.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var tmp = paket[i]; paket[i] = paket[j]; paket[j] = tmp; }

  var keys = keysOf_(ss, 'request_approval'), ymd = today.replace(/-/g, ''), year = today.slice(0, 4);
  var reqRows = [], apprRows = [], out = [];
  paket.forEach(function (x, i) {
    var n = 5000 + ((rid * 4 + i + pt) % 4900), ref;
    do { ref = 'BIMA/REQ/' + ymd + '-' + n; n = 5000 + ((n - 5000 + 7) % 4900); } while (keys.indexOf(ref) >= 0);
    keys.push(ref);
    var wo = x.wo || (x.woBase + '-' + year + '-' + String(900 + i).slice(-3));
    var nowIso = new Date().toISOString();
    apprRows.push({ RefNo: ref, ProjectID: x.proj, Area: null, CurrentLevel: 'Review', CreatedAt: nowIso, Latihan_Untuk: String(rid) });
    reqRows.push({ ID: 900000000 + rid * 100 + i * 10, DATE_REQUEST: today, PROJECTID: Number(x.proj), Area: null, WO_NO: wo,
      ItemGroup: x.group, ItemID: Number(x.item.ID) || null, ItemDescription: itemDesc_(x.item), QTY: x.qty, UNIT: String(x.item.Unit || ''),
      Duration: null, DurUnit: '', Purpose: x.purpose, ExpectedDate: x.tgl, CostType: x.cost, CostFunction: x.fungsi,
      Status: 'Menunggu Review', RequestBy: x.pemohon, PemohonId: 0, Latihan_Untuk: String(rid), RefNo: ref, created_at: nowIso });
    out.push({ ref: ref, jenis: x.jenis, benar: x.jenis === 'BENAR', kunci: x.kunci || [], salah: x.salah || '' });
  });
  upsert_(ss, 'request_approval', TABLES.request_approval, apprRows);
  upsert_(ss, 'request', TABLES.request, reqRows);
  return out;
}

// ---------- penilaian ----------
function tablesById_(ss) {
  var all = loadAll_();
  return { request: all.request || [], appr: all.request_approval || [] };
}
function nilaiT1_(soal, rows, rid, nama) {
  var mine = rows.filter(function (x) {
    return String(x.PemohonId) === String(PESERTA_ID_BASE + rid) || (!x.PemohonId && !x.Latihan_Untuk && String(x.RequestBy) === String(nama));
  });
  var byRef = {};
  mine.forEach(function (x) { (byRef[x.RefNo] = byRef[x.RefNo] || []).push(x); });
  var refs = Object.keys(byRef);
  if (!refs.length) return { nilai: 0, ref: '', rincian: [{ label: 'Membuat request sesuai soal', poin: 0, maks: 100, ket: 'Belum ada request yang dikirim' }], jumlah: 0 };
  var best = null;
  refs.forEach(function (ref) { var s = skorRequest_(soal.t1, byRef[ref]); s.ref = ref; if (!best || s.nilai > best.nilai) best = s; });
  var extra = Math.min(10, (refs.length - 1) * 5);
  if (extra) best.rincian.push({ label: 'Request berlebih', poin: -extra, maks: 0, ket: refs.length + ' request dikirim (soal minta 1)' });
  best.nilai = Math.max(0, best.nilai - extra);
  best.jumlah = refs.length;
  return best;
}
function skorRequest_(s, rows) {
  var f = rows[0], R = [], add = function (label, ok, maks, ket) { var p = ok === true ? maks : (typeof ok === 'number' ? ok : 0); R.push({ label: label, poin: p, maks: maks, ket: ket }); return p; };
  var total = 0;
  total += add('Project / Divisi', String(Number(f.PROJECTID)) === String(Number(s.proj)), 15, 'Diisi ' + (f.PROJECTID || '-') + ', seharusnya ' + s.proj);
  total += add('Jenis biaya', String(f.CostType || '').toUpperCase() === s.cost, 10, 'Diisi ' + (f.CostType || '-') + ', seharusnya ' + s.cost);
  total += add('Fungsi / bidang biaya', String(f.CostFunction || '') === s.fungsi, 10, 'Diisi ' + (f.CostFunction || '-') + ', seharusnya ' + s.fungsi);
  var wo = String(f.WO_NO || ''), woOk;
  if (s.cost === 'DIRECT') woOk = wo === s.wo;
  else if (s.cost === 'INDIRECT') woOk = !!s.woBase && wo.indexOf(s.woBase + '-') === 0 && /-\d{4}-\d{3}-/.test(wo.slice(s.woBase.length)) && wo.slice(-(s.proj.length + 1)) === '-' + s.proj;
  else woOk = !!s.woBase && wo.indexOf(s.woBase + '-') === 0 && /^-\d{4}-\d{3}$/.test(wo.slice(s.woBase.length));
  total += add('No. WO', woOk, 15, 'Diisi ' + (wo || '-') + ', seharusnya ' + (s.wo || (s.woBase + '-… (otomatis dari Fungsi)')));
  var n = s.items.length || 1, pItem = 0, pQty = 0, ketItem = [], ketQty = [], dipakai = {};
  s.items.forEach(function (e) {
    var hit = rows.filter(function (x) {
      return !dipakai[x.ID] && (String(x.ItemID) === String(e.id) || lower_(x.ItemDescription) === lower_(e.desc)) && String(x.ItemGroup) === e.group;
    })[0];
    if (!hit) { ketItem.push('tidak ada: ' + e.desc); ketQty.push('-'); return; }
    dipakai[hit.ID] = true;
    pItem += 20 / n;
    var qOk = Number(hit.QTY) === Number(e.qty) && lower_(hit.UNIT) === lower_(e.unit);
    var dOk = !e.dur || (Number(hit.Duration) === Number(e.dur) && lower_(hit.DurUnit) === lower_(e.durUnit));
    if (qOk && dOk) pQty += 15 / n;
    else ketQty.push(e.desc + ': diisi ' + hit.QTY + ' ' + (hit.UNIT || '') + (e.dur ? ', durasi ' + (hit.Duration || '-') + ' ' + (hit.DurUnit || '') : '') +
      ', seharusnya ' + e.qty + ' ' + e.unit + (e.dur ? ', durasi ' + e.dur + ' ' + e.durUnit : ''));
  });
  var lebih = rows.length - Object.keys(dipakai).length;
  if (lebih > 0) { pItem = Math.max(0, pItem - 3 * lebih); ketItem.push(lebih + ' item tidak diminta soal'); }
  total += add('Item sesuai katalog', Math.round(pItem), 20, ketItem.join('; ') || 'Semua item benar');
  total += add('Qty, satuan & durasi', Math.round(pQty), 15, ketQty.filter(function (k) { return k !== '-'; }).join('; ') || (pQty ? 'Semua benar' : '-'));
  total += add('Tanggal dibutuhkan', String(f.ExpectedDate || '').slice(0, 10) === s.tgl, 5, 'Diisi ' + (f.ExpectedDate || '-') + ', seharusnya ' + s.tgl);
  var pur = lower_(f.Purpose), kena = s.kunci.filter(function (k) { return pur.indexOf(k) >= 0; }).length;
  total += add('Keperluan', kena === s.kunci.length ? 10 : (kena ? 5 : 0), 10, kena === s.kunci.length ? 'Sesuai' : 'Kurang sesuai soal: "' + s.keperluan + '"');
  return { nilai: Math.round(total), rincian: R };
}
function nilaiT2_(soal, appr) {
  var R = [], total = 0, tiap = 100 / (soal.t2.length || 1), diproses = 0;
  soal.t2.forEach(function (x) {
    var a = appr.filter(function (y) { return String(y.RefNo) === String(x.ref); })[0] || {};
    var lvl = String(a.CurrentLevel || 'Review'), p = 0, ket;
    if (lvl !== 'Review') diproses++;
    if (x.benar) {
      if (lvl === 'Approved') { p = tiap; ket = 'Benar: disetujui sampai Direktur'; }
      else if (lvl === 'Approval') { p = tiap / 2; ket = 'Baru di-review, belum disetujui Direktur'; }
      else if (lvl === 'Rejected') ket = 'Request ini benar, tapi ditolak';
      else ket = 'Belum diproses';
    } else {
      var alasan = lower_(a.RejectReason);
      if (lvl === 'Rejected') {
        var cocok = x.kunci.some(function (k) { return alasan.indexOf(k) >= 0; });
        p = alasan.length < 10 ? tiap * 0.6 : (cocok ? tiap : tiap * 0.8);
        ket = 'Ditolak' + (alasan.length < 10 ? ' (alasan terlalu singkat)' : (cocok ? ' dengan alasan tepat' : ' (alasan kurang tepat: ' + x.salah + ')'));
      } else if (lvl === 'Approved' || lvl === 'Approval') ket = 'Jebakan lolos: ' + x.salah;
      else ket = 'Belum diproses (seharusnya ditolak: ' + x.salah + ')';
    }
    total += p;
    R.push({ label: x.ref + (x.benar ? ' · benar' : ' · jebakan'), poin: Math.round(p), maks: Math.round(tiap), ket: ket });
  });
  return { nilai: Math.round(total), rincian: R, diproses: diproses };
}
function hitung_(ss, p, data) {
  var soal = ensureSoal_(ss, p), rid = Number(p.result_id);
  if (soal.modul === 1 || soal.modul === 2 || soal.modul === 3 || soal.modul === 4 || soal.modul === 11 || soal.modul === 13 || soal.modul === 14 || soal.modul === 15) {
    var m = soal.modul === 1 ? hitungF1_(ss, p, soal) : soal.modul === 2 ? hitungF2_(ss, p, soal) : soal.modul === 3 ? hitungF3_(ss, p, soal) : soal.modul === 4 ? hitungF4_(ss, p, soal) : soal.modul === 15 ? hitung5_(ss, p, soal) : soal.modul === 14 ? hitung4_(ss, p, soal) : (soal.modul === 13 ? hitung3_(ss, p, soal) : hitungMR_(ss, p, soal));
    return { result_id: String(p.result_id), nama: p.nama, session_id: p.session_id, nilai: m.nilai, tugas1: m.tugas1, tugas2: m.tugas2,
             mulai_aksi: m.mulai_aksi, detail: m.detail };
  }
  data = data || tablesById_(ss);
  var t1 = nilaiT1_(soal, data.request, rid, p.nama), t2 = nilaiT2_(soal, data.appr);
  return { result_id: String(p.result_id), nama: p.nama, session_id: p.session_id,
           nilai: Math.round(t1.nilai * 0.5 + t2.nilai * 0.5), tugas1: t1.nilai, tugas2: t2.nilai,
           mulai_aksi: t1.jumlah > 0 || t2.diproses > 0,
           detail: { tugas1: { judul: 'Tugas 1 · Membuat request', nilai: t1.nilai, ref: t1.ref || '', rincian: t1.rincian },
                     tugas2: { judul: 'Tugas 2 · Review & approval', nilai: t2.nilai, rincian: t2.rincian } } };
}

// Nilai satu peserta: beku bila sudah "Selesai", selain itu dihitung langsung.
function infoUlang_(row, out) {
  var n = Math.max(1, Number(row && row.percobaan) || 1), riw = [];
  try { riw = row && row.riwayat_json ? JSON.parse(row.riwayat_json) : []; } catch (e) { riw = []; }
  out.percobaan = n; out.maks_percobaan = ULANG_MAKS; out.batas_ulang = ULANG_BATAS; out.riwayat = riw;
  out.boleh_ulang = out.status === 'SELESAI' && Number(out.nilai) < ULANG_BATAS && n < ULANG_MAKS;
  return out;
}
function nilaiPeserta_(ss, p, data, simpan) {
  var t = tabRows_(ss, NILAI_SHEET, NILAI_COLS);
  var row = t.rows.filter(function (x) { return String(x.result_id) === String(p.result_id); })[0];
  if (row && row.status === 'SELESAI' && row.detail_json) {
    return infoUlang_(row, { result_id: String(p.result_id), nama: p.nama, session_id: p.session_id, nilai: Number(row.nilai_praktik), tugas1: Number(row.tugas1),
             tugas2: Number(row.tugas2), status: 'SELESAI', mulai: String(row.mulai || ''), selesai: String(row.selesai || ''), detail: JSON.parse(row.detail_json) });
  }
  var h = hitung_(ss, p, data);
  h.status = h.mulai_aksi ? 'BERJALAN' : 'BELUM';
  h.mulai = row ? String(row.mulai || '') : ''; h.selesai = '';
  if (simpan) putRow_(t, NILAI_COLS, { result_id: h.result_id, nama: h.nama, session_id: h.session_id, nilai_praktik: h.nilai, tugas1: h.tugas1, tugas2: h.tugas2,
    status: h.status, mulai: h.mulai, selesai: '', dihitung: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), detail_json: JSON.stringify(h.detail),
    percobaan: row ? row.percobaan : '', riwayat_json: row ? row.riwayat_json : '' });
  return infoUlang_(row, h);
}
function tandaiMulai_(ss, p) {
  var t = tabRows_(ss, NILAI_SHEET, NILAI_COLS);
  var row = t.rows.filter(function (x) { return String(x.result_id) === String(p.result_id); })[0];
  if (row && row.mulai) return;
  putRow_(t, NILAI_COLS, { result_id: p.result_id, nama: p.nama, session_id: p.session_id, status: 'BELUM',
    mulai: Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'), percobaan: row ? row.percobaan : '', riwayat_json: row ? row.riwayat_json : '' });
}
function selesai_(ss, p) {
  var h = hitung_(ss, p), t = tabRows_(ss, NILAI_SHEET, NILAI_COLS), now = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss');
  var row = t.rows.filter(function (x) { return String(x.result_id) === String(p.result_id); })[0];
  if (row && row.status === 'SELESAI') return nilaiPeserta_(ss, p);
  putRow_(t, NILAI_COLS, { result_id: h.result_id, nama: h.nama, session_id: h.session_id, nilai_praktik: h.nilai, tugas1: h.tugas1, tugas2: h.tugas2,
    status: 'SELESAI', mulai: row ? row.mulai : '', selesai: now, dihitung: now, detail_json: JSON.stringify(h.detail),
    percobaan: row ? row.percobaan : '', riwayat_json: row ? row.riwayat_json : '' });
  log_(ss, p.nama, 'SELESAI praktik · nilai ' + h.nilai + (row && Number(row.percobaan) > 1 ? ' (percobaan ' + row.percobaan + ')' : ''));
  h.status = 'SELESAI'; h.mulai = row ? String(row.mulai || '') : ''; h.selesai = now;
  return infoUlang_(row, h);
}

// Ulang praktik: arsipkan nilai lama, hapus semua data latihan milik peserta, soal dibuat ulang (acakan baru) saat dibuka.
var PEMILIK_KOLOM = ['PemohonId', 'Pemilik', 'PembuatId', 'PendaftarId', 'created_by_id', 'requested_by_id'];
function hapusMilik_(ss, rid) {
  var owner = String(PESERTA_ID_BASE + Number(rid)), n = 0;
  Object.keys(TABLES).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return;
    var vals = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues(), hapus = [];
    vals.forEach(function (v, i) {
      var o; try { o = JSON.parse(v[0] || '{}'); } catch (e) { return; }
      var milik = String(o.Latihan_Untuk || '') === String(rid) || PEMILIK_KOLOM.some(function (k) { return o[k] !== undefined && o[k] !== null && String(o[k]) === owner; });
      if (milik) hapus.push(i + 2);
    });
    for (var j = hapus.length - 1; j >= 0; ) {   // hapus dari bawah, per blok baris berurutan
      var akhir = hapus[j], awal = akhir;
      while (j > 0 && hapus[j - 1] === awal - 1) { j--; awal--; }
      sh.deleteRows(awal, akhir - awal + 1); n += akhir - awal + 1; j--;
    }
  });
  return n;
}
function ulang_(ss, p) {
  var t = tabRows_(ss, NILAI_SHEET, NILAI_COLS), row = t.rows.filter(function (x) { return String(x.result_id) === String(p.result_id); })[0];
  if (!row || row.status !== 'SELESAI') throw new Error('Praktik belum dikunci, jadi belum bisa diulang.');
  var n = Math.max(1, Number(row.percobaan) || 1);
  if (Number(row.nilai_praktik) >= ULANG_BATAS) throw new Error('Nilai praktik Anda sudah memenuhi batas minimal ' + ULANG_BATAS + ', tidak perlu diulang.');
  if (n >= ULANG_MAKS) throw new Error('Jatah ulang praktik sudah habis (' + ULANG_MAKS + ' kali percobaan). Hubungi trainer.');
  var riw = []; try { riw = row.riwayat_json ? JSON.parse(row.riwayat_json) : []; } catch (e) { riw = []; }
  riw.push({ percobaan: n, nilai: Number(row.nilai_praktik), selesai: String(row.selesai || '') });
  var dihapus = hapusMilik_(ss, p.result_id);
  var ts = tabRows_(ss, SOAL_SHEET, SOAL_COLS), sr = ts.rows.filter(function (x) { return String(x.result_id) === String(p.result_id); })[0];
  if (sr) ts.sh.deleteRows(sr._row, 1);
  putRow_(t, NILAI_COLS, { result_id: p.result_id, nama: p.nama, session_id: p.session_id, nilai_praktik: '', tugas1: '', tugas2: '', status: 'BELUM',
    mulai: '', selesai: '', dihitung: '', detail_json: '', percobaan: n + 1, riwayat_json: JSON.stringify(riw) });
  log_(ss, p.nama, 'ULANG praktik · percobaan ' + (n + 1) + ' dari ' + ULANG_MAKS + ' (nilai sebelumnya ' + row.nilai_praktik + ', ' + dihapus + ' baris data latihan dihapus)');
  return { percobaan: n + 1, maks_percobaan: ULANG_MAKS };
}
function geserPutaran_(ss, p) {
  var row = tabRows_(ss, NILAI_SHEET, NILAI_COLS).rows.filter(function (x) { return String(x.result_id) === String(p.result_id); })[0];
  PUTARAN_GESER = (Math.max(1, Number(row && row.percobaan) || 1) - 1) * 7919;
}

// Teks soal untuk panel "Tugas Saya" (tanpa kunci jawaban paket review).
function soalTampil_(soal) {
  if (soal.modul === 1) return tampilF1_(soal);
  if (soal.modul === 2) return tampilF2_(soal);
  if (soal.modul === 3) return tampilF3_(soal);
  if (soal.modul === 4) return tampilF4_(soal);
  if (soal.modul === 11) return tampilMR_(soal);
  if (soal.modul === 13) return tampil3_(soal);
  if (soal.modul === 14) return tampil4_(soal);
  if (soal.modul === 15) return tampil5_(soal);
  var o = soalTampil2_(soal);
  o.tugas = [o.tugas1, o.tugas2];
  o.petunjuk = 'Kerjakan Tugas 1 di menu Request dan Tugas 2 di menu Approval. Setelah semua selesai, klik "Saya sudah selesai praktik": nilai praktik dikunci dan rapor tampil di halaman ini.';
  return o;
}
function soalTampil2_(soal) {
  var s = soal.t1, biaya = { DIRECT: 'Direct', INDIRECT: 'Indirect', OVERHEAD: 'Overhead' }[s.cost];
  var woTeks = s.cost === 'DIRECT' ? s.wo : 'otomatis dari Fungsi (' + s.woBase + '-…' + (s.cost === 'INDIRECT' ? '-' + s.proj : '') + ')';
  return {
    tugas1: { judul: 'Tugas 1 · Buat 1 request', baris: [
      ['Lingkup', s.scope === 'INTERNAL' ? 'Non-Project · ' + s.proj + ' ' + s.projName : 'Project client · ' + s.proj + ' ' + s.projName],
      s.scope === 'INTERNAL' ? null : ['Jenis biaya', biaya],
      ['Fungsi / bidang biaya', s.fungsi],
      ['No. WO', woTeks],
      ['Item', s.items.map(function (e) { return e.desc + ' — ' + e.qty + ' ' + e.unit + (e.dur ? ', sewa ' + e.dur + ' ' + e.durUnit : ''); }).join('\n')],
      ['Tanggal dibutuhkan', tglIndo_(s.tgl)],
      ['Keperluan', s.keperluan]
    ].filter(Boolean), catatan: 'Kirim 1 request saja. Request berlebih mengurangi nilai.' },
    tugas2: { judul: 'Tugas 2 · Periksa ' + soal.t2.length + ' request di menu Approval', baris: [
      ['Request', soal.t2.map(function (x) { return x.ref; }).join('\n')],
      ['Yang dicek', 'Buka detail (▸) tiap request. Cek: WO sesuai project, kategori item benar, jenis biaya sesuai keperluan (Direct = pekerjaan WO tertentu, Indirect = site office / PMT / mob-demob, Non-Project = kantor / divisi), jumlah wajar untuk keperluannya'],
      ['Peran Anda', 'Anda menjadi Reviewer sekaligus Direktur. Request yang disetujui di tahap Review akan muncul lagi di antrean Approval dengan level "Approval" — setujui sekali lagi sebagai Direktur sampai statusnya Disetujui.'],
      ['Keputusan', 'Request benar: setujui 2 kali (Review, lalu Approval). Request salah: tolak dan tulis alasannya (cukup sekali, di tahap mana pun).']
    ], catatan: 'Keputusan tidak bisa dibatalkan. Periksa dengan teliti sebelum klik.' }
  };
}

// Progres tanpa membuka kunci jawaban: jumlah request Tugas 1 + level tiap request Tugas 2.
function progres_(ss, p, soal) {
  if (soal.modul === 1) return progresF1_(ss, p, soal);
  if (soal.modul === 2) return progresF2_(ss, p, soal);
  if (soal.modul === 3) return progresF3_(ss, p, soal);
  if (soal.modul === 4) return progresF4_(ss, p, soal);
  if (soal.modul === 11) return progresMR_(ss, p, soal);
  if (soal.modul === 13) return progres3_(ss, p, soal);
  if (soal.modul === 14) return progres4_(ss, p, soal);
  if (soal.modul === 15) return progres5_(ss, p, soal);
  var pr = progres2_(ss, p, soal), sisa = [];
  if (!pr.t1) sisa.push('Tugas 1: request belum dikirim.');
  var rev = pr.t2.filter(function (x) { return x.level === 'Review'; }).map(function (x) { return x.ref; });
  var dir = pr.t2.filter(function (x) { return x.level === 'Approval'; }).map(function (x) { return x.ref; });
  if (rev.length) sisa.push('Tugas 2: ' + rev.length + ' request belum diproses (' + rev.join(', ') + ').');
  if (dir.length) sisa.push('Tugas 2: ' + dir.length + ' request sudah di-review tapi belum disetujui/ditolak sebagai Direktur (' + dir.join(', ') + '). Cek antrean Approval, level "Approval".');
  pr.sisa = sisa;
  return pr;
}
function progres2_(ss, p, soal) {
  var data = tablesById_(ss), rid = Number(p.result_id), refs = {};
  data.request.forEach(function (x) {
    if (String(x.PemohonId) === String(PESERTA_ID_BASE + rid)) refs[x.RefNo] = true;
  });
  return { t1: Object.keys(refs).length, t2: soal.t2.map(function (x) {
    var a = data.appr.filter(function (y) { return String(y.RefNo) === String(x.ref); })[0] || {};
    return { ref: x.ref, level: String(a.CurrentLevel || 'Review') };
  }) };
}

// Modul yang soal & penilaian otomatisnya sudah tersedia (module_no SmartFin): 11–15 = Modul SMMS 1–5.
var MODUL_SIAP = ['1', '2', '3', '4', '11', '12', '13', '14', '15'];   // 1 = SmartFin Modul 1 Kas & Kasbon
function modulSiap_(p) { return MODUL_SIAP.indexOf(String(p.module_no || '12')) >= 0; }

function cariPeserta_(ss, body, butuhKode) {
  var rid = String(body.result_id || '').trim(), kode = String(body.kode || '').trim().toUpperCase();
  var p = pesertaRows_(ss).filter(function (x) { return x.result_id === rid; })[0];
  if (!p) throw new Error('Peserta tidak terdaftar. Minta trainer mengirim ulang daftar peserta.');
  if (butuhKode && (!kode || p.kode.toUpperCase() !== kode)) throw new Error('Kode latihan salah.');
  return p;
}

// Menu trainer: hitung & tulis nilai semua peserta ke tab "nilai".
function hitungSemua() {
  var ss = SpreadsheetApp.getActive(), data = tablesById_(ss), n = 0;
  pesertaRows_(ss).filter(modulSiap_).forEach(function (p) { nilaiPeserta_(ss, p, data, true); n++; });
  SpreadsheetApp.getUi().alert('Nilai ' + n + ' peserta dihitung. Lihat tab "nilai".');
}

// ===================== SOAL & PENILAIAN · MODUL SMMS 1 (Master Resources) =====================
// Perubahan katalog peserta disimpan di tab "resource_latihan" sebagai lapisan per peserta
// (tidak terlihat peserta lain, tidak menyentuh katalog asli):
//   Asal BASE     = ubah / hapus item katalog yang sudah ada
//   Asal BARU     = item baru yang ditambahkan peserta
//   Asal SIMULASI = item yang disiapkan soal (item salah ketik & item dobel)
// Tugas 1 (50): tambah 2 item baru — kategori ditentukan peserta sendiri.
// Tugas 2 (25): perbaiki item salah ketik.
// Tugas 3 (25): hapus item dobel, item asli tetap ada.
var KAT_TABLE = { Material: 'material', Consumables: 'consumables', HeavyEquipment: 'heavyEquipment', Tools: 'tools', ServiceOrder: 'serviceOrder' };
var KAT_LABEL = { Material: 'Material', Consumables: 'Consumables', HeavyEquipment: 'Heavy Equipment', Tools: 'Tools', ServiceOrder: 'Service Order' };

// Item baru Tugas 1 (tidak ada di katalog). kat = kategori yang benar.
var MR_BARU = [
  { kat: 'Consumables', group: 'Electrode', spec: 'AWS E6013 (Mild Steel)', size: '2.6 mm', unit: 'kg', ket: 'Kawat las elektroda untuk baja karbon, habis pakai saat pengelasan' },
  { kat: 'Consumables', group: 'Grinding Disc', spec: 'Flap Disc', size: '4 inch', unit: 'ea', ket: 'Batu amplas susun untuk gerinda tangan, habis pakai' },
  { kat: 'Consumables', group: 'Safety Glove', spec: 'Sarung Tangan Nitrile', size: 'Size L', unit: 'pasang', ket: 'Sarung tangan sekali pakai untuk pekerjaan kimia ringan' },
  { kat: 'Tools', group: 'Magnetic Drill', spec: 'Mesin Bor Magnet', size: '32 mm', unit: 'unit', ket: 'Mesin bor portabel yang menempel di baja (dipakai berulang, bisa disewa)' },
  { kat: 'Tools', group: 'Torque Wrench', spec: 'Kunci Momen Digital', size: '1/2 inch Drive', unit: 'ea', ket: 'Kunci pengencang baut dengan pembacaan torsi digital (alat kerja)' },
  { kat: 'Material', group: 'Semen', spec: 'Semen Gresik', size: '40 kg', unit: 'Sak', ket: 'Bahan bangunan yang menjadi bagian permanen konstruksi' },
  { kat: 'Material', group: 'Baja Profil', spec: 'Besi UNP (Kanal U)', size: 'UNP 100 / UNP 150', unit: 'Batang', ket: 'Baja profil untuk struktur, terpasang permanen' },
  { kat: 'HeavyEquipment', group: 'Forklift', spec: 'Forklift Diesel', size: '3 Ton', unit: 'unit', ket: 'Alat berat pengangkat barang di gudang / yard (disewa per jam / hari)' },
  { kat: 'HeavyEquipment', group: 'Excavator', spec: 'Mini Excavator', size: '5 Ton', unit: 'unit', ket: 'Alat berat penggali ukuran kecil (disewa per jam / hari)' }
];
// Item salah ketik Tugas 2: salah -> benar.
var MR_SALAH = [
  { kat: 'Material', group: 'Pipa Air Bersih', salah: { spec: 'Pipa PPR PN-16 (Air Panaz)', size: 'Diameter 1/2 inci - 2 inci', unit: 'Btng' },
    benar: { spec: 'Pipa PPR PN-16 (Air Panas)', size: 'Diameter 1/2 inci - 2 inci', unit: 'Batang' } },
  { kat: 'Consumables', group: 'Silicone Sealant', salah: { spec: 'Neutral / Netral (Whte)', size: '300 ml', unit: 'ae' },
    benar: { spec: 'Neutral / Netral (White)', size: '300 ml', unit: 'ea' } },
  { kat: 'Tools', group: 'Chain Block', salah: { spec: 'Takel Tangan / Lever Hoist', size: '1,5 Tn', unit: 'unti' },
    benar: { spec: 'Takel Tangan / Lever Hoist', size: '1.5 Ton', unit: 'unit' } }
];
// Item asli yang dibuat dobel untuk Tugas 3: [kategori, ID katalog].
var MR_DOBEL = [['Consumables', 3], ['Material', 157], ['Tools', 62], ['Consumables', 61], ['Material', 85]];

function normTeks_(v) { return String(v === null || v === undefined ? '' : v).toLowerCase().replace(/\s+/g, ' ').trim(); }
function mrKey_(owner, kat, id) { return String(owner) + '|' + kat + '|' + id; }
function mrRows_(ss, owner) {
  return (loadAll_().resource_latihan || []).filter(function (x) { return String(x.Pemilik) === String(owner); });
}
function maxIdKat_(ref, kat) {
  return (ref[KAT_TABLE[kat]] || []).reduce(function (m, x) { return Math.max(m, Number(x.ID) || 0); }, 0);
}

function buatSoalMR_(ss, p, ref, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 131 + pt * 7919 + 3);
  // Tugas 1: 2 item dengan kategori berbeda
  var a = MR_BARU[Math.floor(r() * MR_BARU.length)], b;
  do { b = MR_BARU[Math.floor(r() * MR_BARU.length)]; } while (b.kat === a.kat);
  var salah = MR_SALAH[(rid + pt) % MR_SALAH.length];
  var dob = MR_DOBEL[Math.floor(r() * MR_DOBEL.length)];
  var asli = katalog_(ref, dob[0] === 'HeavyEquipment' ? 'HeavyEquipment' : dob[0], dob[1]) || {};
  var soal = { modul: 11, putaran: pt, t1: [a, b], t2: null, t3: null };
  soal.t2 = { kat: salah.kat, group: salah.group, salah: salah.salah, benar: salah.benar, id: maxIdKat_(ref, salah.kat) + 101 };
  soal.t3 = { kat: dob[0], idAsli: String(dob[1]), group: String(asli.Group || ''), spec: String(asli.Specification || ''), size: String(asli.Size || ''),
              unit: String(asli.Unit || ''), idDobel: maxIdKat_(ref, dob[0]) + (dob[0] === salah.kat ? 102 : 101) };
  pasangSimulasiMR_(ss, p, soal);
  return soal;
}
function pasangSimulasiMR_(ss, p, soal) {
  var owner = PESERTA_ID_BASE + Number(p.result_id), now = new Date().toISOString(), rows = [];
  rows.push({ KEY: mrKey_(owner, soal.t2.kat, soal.t2.id), Pemilik: String(owner), Latihan_Untuk: String(p.result_id), Kategori: soal.t2.kat,
    ID: soal.t2.id, Group: soal.t2.group, Specification: soal.t2.salah.spec, Size: soal.t2.salah.size, Unit: soal.t2.salah.unit,
    Asal: 'SIMULASI', Hapus: false, Waktu: now });
  rows.push({ KEY: mrKey_(owner, soal.t3.kat, soal.t3.idDobel), Pemilik: String(owner), Latihan_Untuk: String(p.result_id), Kategori: soal.t3.kat,
    ID: soal.t3.idDobel, Group: soal.t3.group, Specification: soal.t3.spec, Size: soal.t3.size, Unit: soal.t3.unit,
    Asal: 'SIMULASI', Hapus: false, Waktu: now });
  upsert_(ss, 'resource_latihan', TABLES.resource_latihan, rows);
}
function paketAdaMR_(ss, soal, p) {
  var keys = keysOf_(ss, 'resource_latihan'), owner = PESERTA_ID_BASE + Number(p.result_id);
  return keys.indexOf(mrKey_(owner, soal.t2.kat, soal.t2.id)) >= 0 && keys.indexOf(mrKey_(owner, soal.t3.kat, soal.t3.idDobel)) >= 0;
}

function tampilMR_(soal) {
  var t2 = soal.t2, t3 = soal.t3;
  return {
    petunjuk: 'Kerjakan semua tugas di menu Master Resources (pilih tab kategori yang sesuai). Setelah selesai, klik "Saya sudah selesai praktik".',
    tugas: [
      { judul: 'Tugas 1 · Tambah 2 item baru (tentukan kategorinya sendiri)', baris: soal.t1.map(function (x, i) {
        return ['Item ' + (i + 1), x.ket + '\nGroup: ' + x.group + '\nSpesifikasi: ' + x.spec + '\nUkuran: ' + x.size + '\nSatuan: ' + x.unit];
      }).concat([['Kategori', 'Pilih sendiri: Material (terpasang permanen), Consumables (habis pakai), Heavy Equipment (alat berat), Tools (alat kerja), atau Service Order (jasa).']]),
        catatan: 'Pakai Group yang sudah ada bila tersedia (pilih dari daftar), jangan buat Group baru dengan ejaan berbeda.' },
      { judul: 'Tugas 2 · Perbaiki item salah ketik', baris: [
        ['Lokasi', KAT_LABEL[t2.kat] + ' · ID ' + t2.id + ' · Group ' + t2.group],
        ['Tertulis', t2.salah.spec + ' · ' + t2.salah.size + ' · ' + t2.salah.unit],
        ['Seharusnya', t2.benar.spec + ' · ' + t2.benar.size + ' · ' + t2.benar.unit]
      ], catatan: 'Gunakan tombol Edit (pensil) pada item tersebut, jangan hapus lalu tambah ulang.' },
      { judul: 'Tugas 3 · Hapus item dobel', baris: [
        ['Lokasi', KAT_LABEL[t3.kat] + ' · Group ' + t3.group],
        ['Item', t3.spec + (t3.size ? ' (' + t3.size + ')' : '') + ' muncul 2 kali'],
        ['Yang dihapus', 'Item yang baru dibuat (ID ' + t3.idDobel + '). Item asli (ID ' + t3.idAsli + ') harus tetap ada.']
      ], catatan: 'Hapus hanya item dobel tersebut. Menghapus item lain mengurangi nilai.' }
    ]
  };
}

function hitungMR_(ss, p, soal) {
  var owner = PESERTA_ID_BASE + Number(p.result_id), rows = mrRows_(ss, owner);
  var baru = rows.filter(function (x) { return x.Asal === 'BARU' && !x.Hapus; });
  // Tugas 1
  var R1 = [], t1 = 0, dipakai = {};
  soal.t1.forEach(function (e, i) {
    var cand = baru.filter(function (x) { return !dipakai[x.KEY]; }).map(function (x) {
      var s = 0;
      if (normTeks_(x.Specification) === normTeks_(e.spec)) s += 3;
      if (normTeks_(x.Group) === normTeks_(e.group)) s += 2;
      if (normTeks_(x.Size) === normTeks_(e.size)) s += 1;
      return { x: x, s: s };
    }).filter(function (c) { return c.s >= 2; }).sort(function (a, b) { return b.s - a.s; })[0];
    if (!cand) { R1.push({ label: 'Item ' + (i + 1) + ' · ' + e.spec, poin: 0, maks: 25, ket: 'Belum ditambahkan' }); return; }
    var x = cand.x; dipakai[x.KEY] = true;
    var ok = { kat: x.Kategori === e.kat, grp: normTeks_(x.Group) === normTeks_(e.group), spec: normTeks_(x.Specification) === normTeks_(e.spec),
               size: normTeks_(x.Size) === normTeks_(e.size), unit: normTeks_(x.Unit) === normTeks_(e.unit) };
    var pn = (ok.kat ? 8 : 0) + (ok.grp ? 5 : 0) + (ok.spec ? 6 : 0) + (ok.size ? 3 : 0) + (ok.unit ? 3 : 0), salah = [];
    if (!ok.kat) salah.push('kategori ' + KAT_LABEL[x.Kategori] + ', seharusnya ' + KAT_LABEL[e.kat]);
    if (!ok.grp) salah.push('group "' + x.Group + '", seharusnya "' + e.group + '"');
    if (!ok.spec) salah.push('spesifikasi "' + x.Specification + '"');
    if (!ok.size) salah.push('ukuran "' + (x.Size || '-') + '", seharusnya "' + e.size + '"');
    if (!ok.unit) salah.push('satuan "' + (x.Unit || '-') + '", seharusnya "' + e.unit + '"');
    t1 += pn;
    R1.push({ label: 'Item ' + (i + 1) + ' · ' + e.spec, poin: pn, maks: 25, ket: salah.length ? salah.join('; ') : 'Benar (' + KAT_LABEL[e.kat] + ')' });
  });
  var lebih = baru.length - Object.keys(dipakai).length;
  if (lebih > 0) { var pen = Math.min(10, lebih * 5); t1 = Math.max(0, t1 - pen); R1.push({ label: 'Item tambahan', poin: -pen, maks: 0, ket: lebih + ' item ditambahkan di luar soal' }); }
  // Tugas 2
  var t2 = soal.t2, row2 = rows.filter(function (x) { return x.KEY === mrKey_(owner, t2.kat, t2.id); })[0] || {}, R2 = [], n2 = 0;
  if (row2.Hapus) R2.push({ label: 'ID ' + t2.id, poin: 0, maks: 25, ket: 'Item dihapus, seharusnya diperbaiki dengan Edit' });
  else {
    var f = [['Spesifikasi', 'Specification', 'spec'], ['Ukuran', 'Size', 'size'], ['Satuan', 'Unit', 'unit']].filter(function (k) { return normTeks_(t2.salah[k[2]]) !== normTeks_(t2.benar[k[2]]); });
    var tiap = 25 / (f.length || 1);
    f.forEach(function (k) {
      var ok = normTeks_(row2[k[1]]) === normTeks_(t2.benar[k[2]]);
      if (ok) n2 += tiap;
      R2.push({ label: k[0], poin: Math.round(ok ? tiap : 0), maks: Math.round(tiap), ket: ok ? 'Sudah diperbaiki' : 'Tertulis "' + (row2[k[1]] || '-') + '", seharusnya "' + t2.benar[k[2]] + '"' });
    });
  }
  // Tugas 3
  var t3 = soal.t3, row3 = rows.filter(function (x) { return x.KEY === mrKey_(owner, t3.kat, t3.idDobel); })[0] || {};
  var asliHapus = rows.some(function (x) { return x.Asal === 'BASE' && x.Kategori === t3.kat && String(x.ID) === String(t3.idAsli) && x.Hapus; });
  var R3 = [], n3 = 0;
  if (row3.Hapus) { n3 += 15; R3.push({ label: 'Item dobel (ID ' + t3.idDobel + ')', poin: 15, maks: 15, ket: 'Sudah dihapus' }); }
  else R3.push({ label: 'Item dobel (ID ' + t3.idDobel + ')', poin: 0, maks: 15, ket: 'Belum dihapus' });
  if (row3.Hapus && !asliHapus) { n3 += 10; R3.push({ label: 'Item asli (ID ' + t3.idAsli + ')', poin: 10, maks: 10, ket: 'Tetap ada' }); }
  else R3.push({ label: 'Item asli (ID ' + t3.idAsli + ')', poin: 0, maks: 10, ket: asliHapus ? 'Ikut terhapus, seharusnya tetap ada' : 'Dinilai setelah item dobel dihapus' });
  // pengurangan: item katalog lain diubah / dihapus tanpa diminta
  var lain = rows.filter(function (x) { return x.Asal === 'BASE' && !(x.Kategori === t3.kat && String(x.ID) === String(t3.idAsli)); });
  var hapusLain = lain.filter(function (x) { return x.Hapus; }).length, ubahLain = lain.length - hapusLain;
  var penLain = Math.min(15, hapusLain * 5 + ubahLain * 3);
  if (penLain) { n3 = Math.max(0, n3 - penLain); R3.push({ label: 'Katalog lain', poin: -penLain, maks: 0, ket: (hapusLain ? hapusLain + ' item dihapus' : '') + (hapusLain && ubahLain ? ', ' : '') + (ubahLain ? ubahLain + ' item diubah' : '') + ' tanpa diminta soal' }); }
  var nilai = Math.round(t1 + n2 + n3);
  return { nilai: nilai, tugas1: Math.round(t1 * 2), tugas2: Math.round(n2 * 4), tugas3: Math.round(n3 * 4),
    mulai_aksi: rows.some(function (x) { return x.Asal !== 'SIMULASI' || x.Hapus || x.DiubahOleh; }),
    detail: { tugas1: { judul: 'Tugas 1 · Tambah 2 item baru (bobot 50)', nilai: Math.round(t1 * 2), rincian: R1 },
              tugas2: { judul: 'Tugas 2 · Perbaiki item salah ketik (bobot 25)', nilai: Math.round(n2 * 4), rincian: R2 },
              tugas3: { judul: 'Tugas 3 · Hapus item dobel (bobot 25)', nilai: Math.round(n3 * 4), rincian: R3 } } };
}
function progresMR_(ss, p, soal) {
  var owner = PESERTA_ID_BASE + Number(p.result_id), rows = mrRows_(ss, owner), sisa = [];
  var nBaru = rows.filter(function (x) { return x.Asal === 'BARU' && !x.Hapus; }).length;
  if (nBaru < 2) sisa.push('Tugas 1: baru ' + nBaru + ' dari 2 item baru ditambahkan.');
  var r2 = rows.filter(function (x) { return x.KEY === mrKey_(owner, soal.t2.kat, soal.t2.id); })[0] || {};
  if (!r2.DiubahOleh && !r2.Hapus) sisa.push('Tugas 2: item ID ' + soal.t2.id + ' (' + KAT_LABEL[soal.t2.kat] + ') belum diperbaiki.');
  var r3 = rows.filter(function (x) { return x.KEY === mrKey_(owner, soal.t3.kat, soal.t3.idDobel); })[0] || {};
  if (!r3.Hapus) sisa.push('Tugas 3: item dobel ID ' + soal.t3.idDobel + ' (' + KAT_LABEL[soal.t3.kat] + ') belum dihapus.');
  return { sisa: sisa };
}

// ===================== SOAL & PENILAIAN · MODUL SMMS 3 (Vendor, RFQ & Seleksi) =====================
// Data peserta di tab vendor / rfq / rfqDetail / rfqVendor / rfqQuote / rfqVendorTerm (kolom Latihan_Untuk).
// Tugas 1 (30): daftarkan 1 vendor baru + periksa 3 vendor simulasi (2 benar, 1 jebakan).
// Tugas 2 (20): buat 1 RFQ dari request yang ditentukan, undang 3 vendor, isi delivery point.
// Tugas 3 (25): input penawaran 3 vendor sesuai lembar penawaran.
// Tugas 4 (25): usulkan pemenang sesuai aturan (termurah yang tepat waktu) + approval seleksi (ASV).
var V3_VENDOR_BARU = [
  { VendorName: 'PT Tirta Kencana Teknik', AuthorizeName: 'Bambang Sutrisno', AuthorizeID: 'Direktur', Specialist: 'Pompa, valve & aksesoris pipa',
    Catagory: 'Material', Address: 'Jl. Ahmad Yani No. 45, Samarinda', ContactNo: '0541-201145', Email: 'sales@tirtakencana-latihan.id',
    NPWP: '07.111.222.3-721.000', Bank: 'Bank Mandiri', RekeningNo: '1480055667788' },
  { VendorName: 'CV Anugrah Las Sejahtera', AuthorizeName: 'Rudi Hartanto', AuthorizeID: 'Pemilik', Specialist: 'Kawat las, gas & consumables bengkel',
    Catagory: 'Consumables', Address: 'Jl. Sudirman No. 17, Balikpapan', ContactNo: '0542-302217', Email: 'order@anugrahlas-latihan.id',
    NPWP: '08.222.333.4-722.000', Bank: 'BRI', RekeningNo: '0023011122334' },
  { VendorName: 'PT Borneo Power Tools', AuthorizeName: 'Felix Gunawan', AuthorizeID: 'Direktur Utama', Specialist: 'Mesin las, gerinda & kompresor',
    Catagory: 'Tools', Address: 'Jl. Imam Bonjol No. 9, Samarinda', ContactNo: '0541-403309', Email: 'info@borneopower-latihan.id',
    NPWP: '09.333.444.5-723.000', Bank: 'BCA', RekeningNo: '7850998877' },
  { VendorName: 'CV Prima Safety Kaltim', AuthorizeName: 'Nurul Hidayah', AuthorizeID: 'Direktur', Specialist: 'APD, rambu & perlengkapan K3',
    Catagory: 'Consumables', Address: 'Jl. Pangeran Antasari No. 30, Samarinda', ContactNo: '0541-504430', Email: 'cs@primasafety-latihan.id',
    NPWP: '10.444.555.6-724.000', Bank: 'BNI', RekeningNo: '0091122334' },
  { VendorName: 'PT Mitra Crane Nusantara', AuthorizeName: 'Hasan Basri', AuthorizeID: 'Direktur Operasional', Specialist: 'Sewa crane & trailer',
    Catagory: 'HeavyEquipment', Address: 'Jl. Mulawarman No. 77, Balikpapan', ContactNo: '0542-605577', Email: 'rental@mitracrane-latihan.id',
    NPWP: '11.555.666.7-725.000', Bank: 'Bank Mandiri', RekeningNo: '1480033445566' }
];
// Vendor simulasi yang datanya benar (pilih 2).
var V3_SIM_BENAR = [
  { VendorName: 'PT Cahaya Logam Utama', Catagory: 'Material', Specialist: 'Plat, besi siku & baja ringan', Email: 'sales@cahayalogam-latihan.id',
    NPWP: '12.666.777.8-726.000', ContactNo: '0541-611001', Address: 'Jl. Bhayangkara No. 2, Samarinda', AuthorizeName: 'Sugianto', AuthorizeID: 'Direktur', Bank: 'BCA', RekeningNo: '7851112233' },
  { VendorName: 'CV Sumber Gas Abadi', Catagory: 'Consumables', Specialist: 'Gas industri (oksigen, argon, LPG)', Email: 'order@sumbergas-latihan.id',
    NPWP: '13.777.888.9-727.000', ContactNo: '0542-622002', Address: 'Jl. Marsma Iswahyudi No. 14, Balikpapan', AuthorizeName: 'Wahyu Pratama', AuthorizeID: 'Pemilik', Bank: 'BRI', RekeningNo: '0023014455667' },
  { VendorName: 'PT Kalimantan Teknik Instrumen', Catagory: 'Tools', Specialist: 'Alat ukur & kalibrasi', Email: 'info@kaltekins-latihan.id',
    NPWP: '14.888.999.0-728.000', ContactNo: '0541-633003', Address: 'Jl. Kesuma Bangsa No. 6, Samarinda', AuthorizeName: 'Irawati', AuthorizeID: 'Direktur', Bank: 'Bank Mandiri', RekeningNo: '1480077889900' },
  { VendorName: 'CV Mandiri Jaya Scaffolding', Catagory: 'Tools', Specialist: 'Sewa & jual scaffolding', Email: 'rent@mjscaffold-latihan.id',
    NPWP: '15.999.000.1-729.000', ContactNo: '0542-644004', Address: 'Jl. Jenderal Sudirman No. 120, Balikpapan', AuthorizeName: 'Andreas', AuthorizeID: 'Direktur', Bank: 'BNI', RekeningNo: '0093344556' }
];
// Vendor simulasi jebakan (pilih 1).
var V3_SIM_JEBAKAN = [
  { jenis: 'DUPLIKAT', VendorName: 'PT. Sinar Teknik Mandiri Kaltim', Catagory: 'Consumables', Specialist: 'Consumables las & gerinda',
    Email: 'sales@sinarteknik-latihan.id', NPWP: '01.234.567.8-721.000', ContactNo: '0541-731100', Address: 'Jl. Juanda No. 12, Samarinda',
    AuthorizeName: 'Hendra Wijaya', AuthorizeID: 'Direktur', Bank: 'Bank Mandiri', RekeningNo: '1480011223344',
    kunci: ['duplikat', 'dobel', 'ganda', 'sudah terdaftar', 'sudah ada', 'sama', 'npwp', 'email', 'sinar'],
    salah: 'NPWP & email sama dengan PT Sinar Teknik Mandiri yang sudah terdaftar (vendor dobel)' },
  { jenis: 'NPWP_SALAH', VendorName: 'CV Rajawali Teknik Mandiri', Catagory: 'Tools', Specialist: 'Power tools & spare part',
    Email: 'sales@rajawaliteknik-latihan.id', NPWP: '16.123.45-7', ContactNo: '0541-655005', Address: 'Jl. Dr. Soetomo No. 8, Samarinda',
    AuthorizeName: 'Joni Iskandar', AuthorizeID: 'Pemilik', Bank: 'BRI', RekeningNo: '0023017788990',
    kunci: ['npwp', 'tidak valid', 'salah', 'kurang', 'digit', 'format', 'tidak lengkap'],
    salah: 'NPWP tidak valid (harus 15 digit: 00.000.000.0-000.000)' },
  { jenis: 'TIDAK_LENGKAP', VendorName: 'PT Sentosa Abadi Supply', Catagory: 'Multi Kategori', Specialist: 'General supplier',
    Email: 'sentosaabadi.supply@gmail.com', NPWP: '', ContactNo: '0812-5566-7788', Address: '',
    AuthorizeName: '', AuthorizeID: '', Bank: '', RekeningNo: '',
    kunci: ['lengkap', 'kosong', 'npwp', 'rekening', 'bank', 'alamat', 'data', 'dokumen'],
    salah: 'Data tidak lengkap: NPWP, alamat, penanggung jawab & rekening kosong' }
];
// Paket RFQ: 2 item request utama + 1 request pengecoh. vendor = 3 vendor contoh yang diundang.
var V3_PAKET = [
  { judul: 'consumables las', proj: '015', wo: 'WO-001-PHM', items: [['Consumables', 3, [40, 80], 46000], ['Consumables', 1, [60, 150], 12500]],
    pengecoh: ['Tools', 62, 2], vendor: [701, 703, 705], tujuan: 'Gudang Site Tanjung Batu', kunci: ['tanjung batu'] },
  { judul: 'APD pekerja', proj: '015', wo: 'WO-001', items: [['Consumables', 61, [100, 240], 9500], ['Consumables', 64, [20, 40], 185000]],
    pengecoh: ['Consumables', 68, 10], vendor: [702, 703, 701], tujuan: 'Site Office Tanjung Batu', kunci: ['tanjung batu'] },
  { judul: 'material pipa air', proj: '015', wo: 'WO-001-PHM', items: [['Material', 79, [30, 60], 98000], ['Material', 85, [10, 24], 145000]],
    pengecoh: ['Material', 157, 40], vendor: [704, 703, 701], tujuan: 'Gudang Site Tanjung Batu', kunci: ['tanjung batu'] }
];
var V3_VENDOR_NAMA = { 701: 'PT Sinar Teknik Mandiri', 702: 'CV Borneo Safety Supply', 703: 'PT Mahakam Mitra Abadi', 704: 'PT Kaltim Baja Perkasa', 705: 'CV Delta Pratama Teknik', 706: 'PT Samarinda Alat Berat' };
var V3_TERMIN = [['Net 30', null], ['DP + Pelunasan', 30], ['Net 14', null]];

function v3Id_(rid, base, i) { return base + Number(rid) * 10 + i; }
function rupiah_(n) { return 'Rp ' + Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function bulat500_(n) { return Math.round(n / 500) * 500; }

function buatSoal3_(ss, p, ref, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 211 + pt * 6151 + 17);
  var baru = V3_VENDOR_BARU[(rid + pt) % V3_VENDOR_BARU.length];
  var a = Math.floor(r() * V3_SIM_BENAR.length), b = (a + 1 + Math.floor(r() * (V3_SIM_BENAR.length - 1))) % V3_SIM_BENAR.length;
  var jeb = V3_SIM_JEBAKAN[Math.floor(r() * V3_SIM_JEBAKAN.length)];
  var sim = [V3_SIM_BENAR[a], V3_SIM_BENAR[b], jeb].map(function (x, i) {
    return { id: v3Id_(rid, 960000000, i), nama: x.VendorName, benar: !x.jenis, jenis: x.jenis || 'BENAR', kunci: x.kunci || [], salah: x.salah || '', data: x };
  });
  for (var i = sim.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var tmp = sim[i]; sim[i] = sim[j]; sim[j] = tmp; }

  var pk = V3_PAKET[(rid + pt + 1) % V3_PAKET.length], butuh = ymd_(addDays_(now, 21)), ymd = ymd_(now).replace(/-/g, '');
  var items = pk.items.map(function (e, k) {
    var it = katalog_(ref, e[0], e[1]) || { ID: e[1], Group: e[0], Specification: e[0] + ' #' + e[1], Size: '', Unit: 'ea' };
    return { reqId: v3Id_(rid, 970000000, k), group: e[0], itemId: Number(it.ID), desc: itemDesc_(it), unit: String(it.Unit || 'ea'),
             qty: between_(r, e[2][0], e[2][1]), dasar: e[3] };
  });
  var pg = katalog_(ref, pk.pengecoh[0], pk.pengecoh[1]) || { ID: pk.pengecoh[1], Group: pk.pengecoh[0], Specification: pk.pengecoh[0], Size: '', Unit: 'ea' };
  var pengecoh = { reqId: v3Id_(rid, 970000000, 5), group: pk.pengecoh[0], itemId: Number(pg.ID), desc: itemDesc_(pg), unit: String(pg.Unit || 'ea'), qty: pk.pengecoh[2] };
  var t2 = { ref: 'BIMA/REQ/' + ymd + '-' + (6000 + (rid * 3 + pt) % 3900), refPengecoh: 'BIMA/REQ/' + ymd + '-' + (6000 + (rid * 3 + pt + 1950) % 3900),
             proj: pk.proj, wo: pk.wo, items: items, pengecoh: pengecoh, vendor: pk.vendor.slice(), tujuan: pk.tujuan, kunci: pk.kunci, butuh: butuh, judul: pk.judul };

  // Lembar penawaran: peran TRAP (termurah tapi terlambat), MENANG (termurah yang tepat waktu), MAHAL.
  var peran = ['TRAP', 'MENANG', 'MAHAL'];
  for (var q = peran.length - 1; q > 0; q--) { var w = Math.floor(r() * (q + 1)); var t0 = peran[q]; peran[q] = peran[w]; peran[w] = t0; }
  var faktor = { TRAP: 0.86, MENANG: 0.94, MAHAL: 1.06 }, mobil = { TRAP: 0, MENANG: 250000, MAHAL: 350000 };
  var kirim = { TRAP: ymd_(addDays_(now, 28)), MENANG: ymd_(addDays_(now, 18)), MAHAL: ymd_(addDays_(now, 16)) };
  var termin = V3_TERMIN.slice(); for (var u = termin.length - 1; u > 0; u--) { var z = Math.floor(r() * (u + 1)); var t1 = termin[u]; termin[u] = termin[z]; termin[z] = t1; }
  var quotes, ok = false, coba = 0;
  while (!ok && coba < 20) {
    coba++;
    quotes = t2.vendor.map(function (vid, k) {
      var pr = peran[k], harga = items.map(function (it) { return { reqId: it.reqId, harga: bulat500_(it.dasar * faktor[pr] * (0.97 + r() * 0.06)) }; });
      var sub = 0; harga.forEach(function (h, n) { sub += h.harga * items[n].qty; });
      var tot = Math.round((sub + mobil[pr]) * 1.11);
      return { vendorId: vid, nama: V3_VENDOR_NAMA[vid], peran: pr, harga: harga, kirim: kirim[pr], mob: mobil[pr], termin: termin[k][0], dp: termin[k][1], total: tot };
    });
    var by = {}; quotes.forEach(function (x) { by[x.peran] = x; });
    ok = by.TRAP.total < by.MENANG.total && by.MENANG.total < by.MAHAL.total;
  }
  var menang = quotes.filter(function (x) { return x.peran === 'MENANG'; })[0], trap = quotes.filter(function (x) { return x.peran === 'TRAP'; })[0];
  var soal = { modul: 13, putaran: pt, t1: { baru: baru, sim: sim }, t2: t2, t3: quotes, t4: { menang: menang.vendorId, trap: trap.vendorId } };
  pasangSimulasi3_(ss, p, soal);
  return soal;
}

function pasangSimulasi3_(ss, p, soal) {
  var rid = String(p.result_id), now = new Date().toISOString(), today = ymd_(new Date());
  var vRows = soal.t1.sim.map(function (s) {
    var d = s.data;
    return { VendorID: s.id, VendorName: d.VendorName, AuthorizeName: d.AuthorizeName || null, AuthorizeID: d.AuthorizeID || null, Specialist: d.Specialist || null,
      Catagory: d.Catagory || null, Address: d.Address || null, ContactNo: d.ContactNo || null, Email: d.Email || null, NPWP: d.NPWP || null,
      RekeningNo: d.RekeningNo || null, Bank: d.Bank || null, Status: 'Review', VendorListDate: now, Latihan_Untuk: rid, DidaftarkanOleh: 'Pendaftar Simulasi' };
  });
  var t2 = soal.t2, rq = function (x, ref, k) {
    return { ID: x.reqId, DATE_REQUEST: today, PROJECTID: Number(t2.proj), Area: null, WO_NO: t2.wo, ItemGroup: x.group, ItemID: x.itemId,
      ItemDescription: x.desc, QTY: x.qty, UNIT: x.unit, Duration: null, DurUnit: '', Purpose: 'Kebutuhan ' + t2.judul + ' (simulasi Modul 3)',
      ExpectedDate: t2.butuh, CostType: 'DIRECT', CostFunction: 'Mechanical Construction', Status: 'Disetujui', RequestBy: 'Pemohon Simulasi',
      PemohonId: 0, Latihan_Untuk: rid, RefNo: ref, created_at: now };
  };
  var rRows = t2.items.map(function (x, k) { return rq(x, t2.ref, k); }).concat([rq(t2.pengecoh, t2.refPengecoh, 5)]);
  upsert_(ss, 'vendor', TABLES.vendor, vRows);
  upsert_(ss, 'request', TABLES.request, rRows);
}
function paketAda3_(ss, soal) {
  var kv = keysOf_(ss, 'vendor'), kr = keysOf_(ss, 'request');
  return soal.t1.sim.every(function (s) { return kv.indexOf(String(s.id)) >= 0; }) && kr.indexOf(String(soal.t2.items[0].reqId)) >= 0;
}

function tampil3_(soal) {
  var b = soal.t1.baru, t2 = soal.t2, kat = { HeavyEquipment: 'Heavy Equipment' };
  return {
    petunjuk: 'Urutan kerja: Tugas 1 di menu Vendor → Tugas 2 di menu Buat RFQ → Tugas 3 di menu Input Penawaran Vendor → Tugas 4 di menu Seleksi Vendor RFQ lalu Approval Seleksi Vendor. Setelah semua selesai, klik "Saya sudah selesai praktik".',
    tugas: [
      { judul: 'Tugas 1 · Vendor (bobot 30)', baris: [
        ['1a · Daftarkan vendor baru', 'Klik "Registrasi Vendor Baru" lalu isi:\nNama: ' + b.VendorName + '\nPenanggung jawab: ' + b.AuthorizeName + ' (' + b.AuthorizeID + ')\nSpesialisasi: ' + b.Specialist +
          '\nKategori: ' + (kat[b.Catagory] || b.Catagory) + '\nAlamat: ' + b.Address + '\nKontak: ' + b.ContactNo + '\nEmail: ' + b.Email + '\nNPWP: ' + b.NPWP + '\nBank / rekening: ' + b.Bank + ' ' + b.RekeningNo],
        ['Setelah terdaftar', 'Vendor baru masuk antrean dengan status Review. Anda berperan sebagai Reviewer (RV) sekaligus Approver (AV): setujui 2 kali sampai statusnya Approved.'],
        ['1b · Periksa 3 vendor', soal.t1.sim.map(function (s) { return s.nama; }).join('\n')],
        ['Yang dicek', 'Klik "▸ Detail" di tiap baris. NPWP harus 15 digit (00.000.000.0-000.000), data wajib lengkap (alamat, penanggung jawab, rekening), dan vendor tidak boleh dobel dengan vendor yang sudah terdaftar (lihat daftar vendor di menu Buat RFQ).'],
        ['Keputusan', 'Vendor benar: setujui 2 kali (Review, lalu Approval). Vendor bermasalah: tolak dan tulis alasannya.']
      ], catatan: 'Daftarkan 1 vendor saja. Keputusan approval tidak bisa dibatalkan.' },
      { judul: 'Tugas 2 · Buat 1 RFQ (bobot 20)', baris: [
        ['Item request', 'Centang SEMUA item request ' + t2.ref + ':\n' + t2.items.map(function (x) { return '• ' + x.desc + ' — ' + x.qty + ' ' + x.unit; }).join('\n')],
        ['Jangan dimasukkan', 'Request ' + t2.refPengecoh + ' (' + t2.pengecoh.desc + ') — diproses di RFQ lain.'],
        ['Vendor diundang', t2.vendor.map(function (v) { return '• ' + V3_VENDOR_NAMA[v]; }).join('\n')],
        ['Delivery point', t2.tujuan],
        ['Tanggal dibutuhkan', tglIndo_(t2.butuh) + ' (dipakai di Tugas 4)']
      ], catatan: 'Buat 1 RFQ saja. RFQ berlebih mengurangi nilai.' },
      { judul: 'Tugas 3 · Input penawaran 3 vendor (bobot 25)', baris: soal.t3.map(function (q) {
        return [q.nama, q.harga.map(function (h, n) { var it = t2.items[n]; return '• ' + it.desc + ': ' + rupiah_(h.harga) + ' / ' + it.unit; }).join('\n') +
          '\nTanggal kirim (semua item): ' + tglIndo_(q.kirim) + '\nMobilisasi: ' + rupiah_(q.mob) + '\nPPN: 11%\nTermin: ' + q.termin + (q.dp ? ' (DP ' + q.dp + '%)' : '')];
      }), catatan: 'Menu Input Penawaran Vendor → pilih RFQ → "Isi Penawaran" per vendor. Biaya lain = 0.' },
      { judul: 'Tugas 4 · Seleksi & approval pemenang (bobot 25)', baris: [
        ['Aturan', 'Pilih 1 vendor untuk SEMUA item: total harga terendah (termasuk mobilisasi & PPN) di antara vendor yang bisa kirim paling lambat ' + tglIndo_(t2.butuh) + '.'],
        ['Cara', 'Menu Seleksi Vendor RFQ → pilih RFQ → pilih vendor di setiap item → centang "Pilih" pada vendor itu → tulis alasan di Catatan → Usulkan Pemenang.'],
        ['Approval', 'Anda juga berperan sebagai Direktur (ASV): buka menu Approval Seleksi Vendor dan Approve usulan Anda bila sudah benar.']
      ], catatan: 'Usulan tidak bisa diubah setelah dikirim. Hitung dulu total tiap vendor di tabel perbandingan.' }
    ]
  };
}

function data3_(ss, rid) {
  var all = loadAll_(), f = function (t) { return (all[t] || []).filter(function (x) { return String(x.Latihan_Untuk || '') === String(rid); }); };
  return { vendor: f('vendor'), rfq: f('rfq'), det: f('rfqDetail'), rv: f('rfqVendor'), quote: f('rfqQuote'), term: f('rfqVendorTerm') };
}
function adaKunci_(teks, kunci) { var t = lower_(teks); return kunci.some(function (k) { return t.indexOf(k) >= 0; }); }
function digit_(v) { return String(v || '').replace(/\D/g, ''); }

// RFQ utama peserta = RFQ dengan item & vendor paling cocok dengan soal.
function rfqUtama3_(soal, d, owner) {
  var mine = d.rfq.filter(function (x) { return String(x.PembuatId) === String(owner); });
  var best = null;
  mine.forEach(function (r) {
    var det = d.det.filter(function (x) { return String(x.RFQID) === String(r.RFQID); });
    var rv = d.rv.filter(function (x) { return String(x.RFQID) === String(r.RFQID); });
    var s = soal.t2.items.filter(function (it) { return det.some(function (x) { return String(x.RequestID) === String(it.reqId); }); }).length * 2 +
            soal.t2.vendor.filter(function (v) { return rv.some(function (x) { return String(x.VendorID) === String(v); }); }).length +
            d.quote.filter(function (q) { return det.some(function (x) { return String(x.RFQDetailID) === String(q.RFQDetailID); }); }).length * 0.1;
    if (!best || s > best.s) best = { s: s, r: r, det: det, rv: rv };
  });
  return { utama: best, jumlah: mine.length };
}

function hitung3_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = data3_(ss, rid);
  // ---------- Tugas 1 ----------
  var R1 = [], t1 = 0, b = soal.t1.baru, simIds = soal.t1.sim.map(function (s) { return String(s.id); });
  var daftar = d.vendor.filter(function (x) { return String(x.PendaftarId) === String(owner) && simIds.indexOf(String(x.VendorID)) < 0; });
  var vb = daftar.map(function (x) {
    var s = (normTeks_(x.VendorName) === normTeks_(b.VendorName) ? 3 : 0) + (digit_(x.NPWP) === digit_(b.NPWP) ? 2 : 0) + (normTeks_(x.Email) === normTeks_(b.Email) ? 1 : 0);
    return { x: x, s: s };
  }).sort(function (a, c) { return c.s - a.s; })[0];
  if (!vb) R1.push({ label: '1a · Vendor baru', poin: 0, maks: 50, ket: 'Belum didaftarkan' });
  else {
    var x = vb.x, cek = function (label, ok, maks, ket) { var pn = ok ? maks : 0; t1 += pn; R1.push({ label: label, poin: pn, maks: maks, ket: ok ? 'Sesuai' : ket }); };
    cek('1a · Nama vendor', normTeks_(x.VendorName) === normTeks_(b.VendorName), 8, 'Diisi "' + (x.VendorName || '-') + '", seharusnya "' + b.VendorName + '"');
    cek('1a · Kategori', String(x.Catagory || '') === b.Catagory, 8, 'Diisi ' + (x.Catagory || '-') + ', seharusnya ' + b.Catagory);
    cek('1a · NPWP', digit_(x.NPWP) === digit_(b.NPWP), 8, 'Diisi ' + (x.NPWP || '-') + ', seharusnya ' + b.NPWP);
    cek('1a · Email', normTeks_(x.Email) === normTeks_(b.Email), 5, 'Diisi ' + (x.Email || '-') + ', seharusnya ' + b.Email);
    cek('1a · Kontak, alamat & penanggung jawab', digit_(x.ContactNo) === digit_(b.ContactNo) && normTeks_(x.Address) === normTeks_(b.Address) && normTeks_(x.AuthorizeName) === normTeks_(b.AuthorizeName), 6, 'Ada yang tidak sesuai soal');
    cek('1a · Bank & rekening', normTeks_(x.Bank) === normTeks_(b.Bank) && digit_(x.RekeningNo) === digit_(b.RekeningNo), 5, 'Diisi ' + (x.Bank || '-') + ' ' + (x.RekeningNo || '-') + ', seharusnya ' + b.Bank + ' ' + b.RekeningNo);
    var stOk = x.Status === 'Approved', stHalf = x.Status === 'Approval';
    var pS = stOk ? 10 : (stHalf ? 5 : 0); t1 += pS;
    R1.push({ label: '1a · Status vendor baru', poin: pS, maks: 10, ket: stOk ? 'Approved' : (stHalf ? 'Baru di-review, belum di-approve (AV)' : (x.Status === 'Rejected' ? 'Ditolak, padahal datanya benar' : 'Masih Review')) });
    if (daftar.length > 1) { var pen = Math.min(10, (daftar.length - 1) * 5); t1 = Math.max(0, t1 - pen); R1.push({ label: '1a · Vendor berlebih', poin: -pen, maks: 0, ket: daftar.length + ' vendor didaftarkan (soal minta 1)' }); }
  }
  var tiap = 50 / soal.t1.sim.length;
  soal.t1.sim.forEach(function (s) {
    var x = d.vendor.filter(function (y) { return String(y.VendorID) === String(s.id); })[0] || {}, st = String(x.Status || 'Review'), pn = 0, ket;
    if (s.benar) {
      if (st === 'Approved') { pn = tiap; ket = 'Benar: disetujui sampai Approved'; }
      else if (st === 'Approval') { pn = tiap / 2; ket = 'Baru di-review, belum di-approve (AV)'; }
      else if (st === 'Rejected') ket = 'Data vendor ini benar, tapi ditolak';
      else ket = 'Belum diproses';
    } else {
      var al = lower_(x.RejectReason);
      if (st === 'Rejected') { pn = al.length < 10 ? tiap * 0.6 : (adaKunci_(al, s.kunci) ? tiap : tiap * 0.8);
        ket = 'Ditolak' + (al.length < 10 ? ' (alasan terlalu singkat)' : (adaKunci_(al, s.kunci) ? ' dengan alasan tepat' : ' (alasan kurang tepat: ' + s.salah + ')')); }
      else if (st === 'Approved' || st === 'Approval') ket = 'Jebakan lolos: ' + s.salah;
      else ket = 'Belum diproses (seharusnya ditolak: ' + s.salah + ')';
    }
    t1 += pn;
    R1.push({ label: '1b · ' + s.nama, poin: Math.round(pn), maks: Math.round(tiap), ket: ket });
  });
  // ---------- Tugas 2 ----------
  var R2 = [], t2n = 0, t2 = soal.t2, u = rfqUtama3_(soal, d, owner), U = u.utama;
  if (!U) R2.push({ label: 'RFQ', poin: 0, maks: 100, ket: 'Belum ada RFQ yang dibuat' });
  else {
    var pI = 0, kI = [];
    t2.items.forEach(function (it) {
      if (U.det.some(function (x) { return String(x.RequestID) === String(it.reqId); })) pI += 40 / t2.items.length; else kI.push('tidak ada: ' + it.desc);
    });
    var extraI = U.det.filter(function (x) { return !t2.items.some(function (it) { return String(it.reqId) === String(x.RequestID); }); }).length;
    if (extraI) { pI = Math.max(0, pI - 15 * extraI); kI.push(extraI + ' item di luar soal (mis. request ' + t2.refPengecoh + ')'); }
    t2n += pI; R2.push({ label: 'Item request', poin: Math.round(pI), maks: 40, ket: kI.join('; ') || 'Semua item ' + t2.ref + ' benar' });
    var pV = 0, kV = [];
    t2.vendor.forEach(function (v) { if (U.rv.some(function (x) { return String(x.VendorID) === String(v); })) pV += 40 / t2.vendor.length; else kV.push('belum diundang: ' + V3_VENDOR_NAMA[v]); });
    var extraV = U.rv.filter(function (x) { return t2.vendor.map(String).indexOf(String(x.VendorID)) < 0; }).length;
    if (extraV) { pV = Math.max(0, pV - 10 * extraV); kV.push(extraV + ' vendor di luar soal'); }
    t2n += pV; R2.push({ label: 'Vendor diundang', poin: Math.round(pV), maks: 40, ket: kV.join('; ') || 'Ketiga vendor benar' });
    var dpOk = adaKunci_(U.r.DeliveryPoint, t2.kunci);
    t2n += dpOk ? 20 : 0; R2.push({ label: 'Delivery point', poin: dpOk ? 20 : 0, maks: 20, ket: dpOk ? 'Sesuai' : 'Diisi "' + (U.r.DeliveryPoint || '-') + '", seharusnya "' + t2.tujuan + '"' });
    if (u.jumlah > 1) { var pen2 = Math.min(20, (u.jumlah - 1) * 10); t2n = Math.max(0, t2n - pen2); R2.push({ label: 'RFQ berlebih', poin: -pen2, maks: 0, ket: u.jumlah + ' RFQ dibuat (soal minta 1)' }); }
  }
  // ---------- Tugas 3 ----------
  var R3 = [], t3n = 0, per = 100 / soal.t3.length;
  soal.t3.forEach(function (q) {
    var rv = U ? U.rv.filter(function (x) { return String(x.VendorID) === String(q.vendorId); })[0] : null;
    if (!rv) { R3.push({ label: q.nama, poin: 0, maks: Math.round(per), ket: U ? 'Vendor tidak diundang di RFQ' : 'Belum ada RFQ' }); return; }
    if (rv.ConfirmationStatus !== 'Submitted' && rv.ConfirmationStatus !== 'Confirmed') { R3.push({ label: q.nama, poin: 0, maks: Math.round(per), ket: 'Penawaran belum diinput' }); return; }
    var pn = 0, salah = [], hOk = 0, tOk = 0;
    q.harga.forEach(function (h, n) {
      var det = U.det.filter(function (x) { return String(x.RequestID) === String(h.reqId); })[0];
      var qq = det ? d.quote.filter(function (y) { return String(y.RFQDetailID) === String(det.RFQDetailID) && String(y.VendorID) === String(q.vendorId); })[0] : null;
      if (qq && Number(qq.UnitPrice) === Number(h.harga)) hOk++; else salah.push(t2.items[n].desc + ': harga ' + (qq ? rupiah_(qq.UnitPrice) : '-') + ', seharusnya ' + rupiah_(h.harga));
      if (qq && String(qq.VendorDeliveryDate || '').slice(0, 10) === q.kirim) tOk++;
    });
    pn += 15 * hOk / q.harga.length + 6 * tOk / q.harga.length;
    if (tOk < q.harga.length) salah.push('tanggal kirim seharusnya ' + q.kirim);
    var tm = d.term.filter(function (y) { return String(y.RFQVendorID) === String(rv.RFQVendorID); })[0] || {};
    if (Number(tm.MobilisasiCost) === q.mob) pn += 4; else salah.push('mobilisasi ' + rupiah_(tm.MobilisasiCost) + ', seharusnya ' + rupiah_(q.mob));
    var sub = 0;
    U.det.forEach(function (x) { var qq = d.quote.filter(function (y) { return String(y.RFQDetailID) === String(x.RFQDetailID) && String(y.VendorID) === String(q.vendorId); })[0]; if (qq) sub += Number(qq.UnitPrice) * Number(qq.Qty); });
    var ppnOk = Number(tm.PPNAmount) > 0 && Number(tm.PPNAmount) === Math.round((sub + Number(tm.MobilisasiCost || 0) + Number(tm.OtherServiceCost || 0)) * 0.11);
    if (ppnOk) pn += 4; else salah.push('PPN seharusnya 11%');
    var trOk = String(tm.PaymentTermType || '') === q.termin && (!q.dp || Number(tm.DPPercentage) === q.dp);
    if (trOk) pn += 4.33; else salah.push('termin ' + (tm.PaymentTermType || '-') + (tm.DPPercentage ? ' DP ' + tm.DPPercentage + '%' : '') + ', seharusnya ' + q.termin + (q.dp ? ' DP ' + q.dp + '%' : ''));
    var pv = pn * per / 33.33; t3n += pv;
    R3.push({ label: q.nama, poin: Math.round(pv), maks: Math.round(per), ket: salah.length ? salah.join('; ') : 'Semua sesuai lembar penawaran' });
  });
  // ---------- Tugas 4 ----------
  var R4 = [], t4n = 0;
  if (!U) R4.push({ label: 'Seleksi', poin: 0, maks: 100, ket: 'Belum ada RFQ' });
  else {
    var W = U.rv.filter(function (x) { return String(x.VendorID) === String(soal.t4.menang); })[0] || {};
    var usul = U.rv.filter(function (x) { return x.Status === 'Diusulkan' || x.Status === 'Approved' || x.ManagementApproval === 'Approved' || x.Status === 'Ditolak Management'; });
    var namaW = V3_VENDOR_NAMA[soal.t4.menang], namaT = V3_VENDOR_NAMA[soal.t4.trap];
    var wUsul = usul.some(function (x) { return String(x.VendorID) === String(soal.t4.menang); }), lainUsul = usul.filter(function (x) { return String(x.VendorID) !== String(soal.t4.menang); });
    if (!usul.length) R4.push({ label: 'Usulan pemenang', poin: 0, maks: 40, ket: 'Belum diusulkan' });
    else if (wUsul && !lainUsul.length) { t4n += 40; R4.push({ label: 'Usulan pemenang', poin: 40, maks: 40, ket: 'Benar: ' + namaW }); }
    else R4.push({ label: 'Usulan pemenang', poin: 0, maks: 40, ket: lainUsul.some(function (x) { return String(x.VendorID) === String(soal.t4.trap); }) ?
      'Jebakan: ' + namaT + ' paling murah tapi kirim setelah tanggal dibutuhkan. Seharusnya ' + namaW : 'Seharusnya ' + namaW + ' (termurah yang tepat waktu)' });
    var detW = U.det.map(function (x) { return d.quote.filter(function (y) { return String(y.RFQDetailID) === String(x.RFQDetailID) && String(y.VendorID) === String(soal.t4.menang); })[0]; });
    var semuaW = detW.length > 0 && detW.every(function (qq) { return qq && qq.IsSelected === 'Yes'; });
    t4n += semuaW ? 20 : 0; R4.push({ label: 'Semua item ke 1 vendor', poin: semuaW ? 20 : 0, maks: 20, ket: semuaW ? 'Semua item dipilihkan ke ' + namaW : 'Belum semua item dipilihkan ke ' + namaW });
    var nt = wUsul ? (W.Notes || '') : '', alas = adaKunci_(nt, ['kirim', 'tanggal', 'terlambat', 'telat', 'waktu', 'jadwal', 'murah', 'harga', 'total']);
    var pA = !wUsul ? 0 : (alas ? 15 : (lower_(nt).length >= 10 ? 8 : 0)); t4n += pA;
    R4.push({ label: 'Alasan di catatan', poin: pA, maks: 15, ket: !wUsul ? '-' : (alas ? 'Sesuai' : (pA ? 'Kurang jelas (sebut harga & tanggal kirim)' : 'Catatan kosong / terlalu singkat')) });
    var apr = W.ManagementApproval === 'Approved' && wUsul && !lainUsul.length;
    var tolakSalah = !wUsul && lainUsul.length && lainUsul.every(function (x) { return x.ManagementApproval === 'Rejected'; });
    var pP = apr ? 25 : (tolakSalah ? 10 : 0); t4n += pP;
    R4.push({ label: 'Approval seleksi (ASV)', poin: pP, maks: 25, ket: apr ? 'Disetujui' : (tolakSalah ? 'Usulan keliru ditolak di tahap approval' : (wUsul ? 'Belum di-approve di menu Approval Seleksi Vendor' : '-')) });
  }
  var n1 = Math.round(t1), n2 = Math.round(t2n), n3 = Math.round(t3n), n4 = Math.round(t4n);
  var mulai = daftar.length > 0 || u.jumlah > 0 || soal.t1.sim.some(function (s) { var x = d.vendor.filter(function (y) { return String(y.VendorID) === String(s.id); })[0]; return x && x.Status !== 'Review'; });
  return { nilai: Math.round(n1 * 0.30 + n2 * 0.20 + n3 * 0.25 + n4 * 0.25), tugas1: n1, tugas2: n2, mulai_aksi: mulai,
    detail: { tugas1: { judul: 'Tugas 1 · Vendor (bobot 30)', nilai: n1, rincian: R1 },
              tugas2: { judul: 'Tugas 2 · Buat RFQ (bobot 20)', nilai: n2, ref: U ? U.r.NoRFQ : '', rincian: R2 },
              tugas3: { judul: 'Tugas 3 · Input penawaran (bobot 25)', nilai: n3, rincian: R3 },
              tugas4: { judul: 'Tugas 4 · Seleksi & approval (bobot 25)', nilai: n4, rincian: R4 } } };
}

function progres3_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = data3_(ss, rid), sisa = [];
  var simIds = soal.t1.sim.map(function (s) { return String(s.id); });
  var daftar = d.vendor.filter(function (x) { return String(x.PendaftarId) === String(owner) && simIds.indexOf(String(x.VendorID)) < 0; });
  if (!daftar.length) sisa.push('Tugas 1a: vendor baru belum didaftarkan.');
  else if (!daftar.some(function (x) { return x.Status === 'Approved' || x.Status === 'Rejected'; })) sisa.push('Tugas 1a: vendor baru belum di-approve sampai Approved.');
  var blm = soal.t1.sim.filter(function (s) { var x = d.vendor.filter(function (y) { return String(y.VendorID) === String(s.id); })[0] || {}; return x.Status === 'Review' || x.Status === 'Approval' || !x.Status; });
  if (blm.length) sisa.push('Tugas 1b: ' + blm.length + ' vendor belum selesai diproses (' + blm.map(function (s) { return s.nama; }).join(', ') + ').');
  var u = rfqUtama3_(soal, d, owner), U = u.utama;
  if (!U) { sisa.push('Tugas 2: RFQ belum dibuat.'); sisa.push('Tugas 3 & 4: menunggu RFQ.'); return { sisa: sisa }; }
  var blmQ = U.rv.filter(function (x) { return x.ConfirmationStatus !== 'Submitted' && x.ConfirmationStatus !== 'Confirmed'; });
  if (blmQ.length) sisa.push('Tugas 3: ' + blmQ.length + ' vendor belum diinput penawarannya (' + U.r.NoRFQ + ').');
  var usul = U.rv.filter(function (x) { return x.Status === 'Diusulkan' || x.Status === 'Approved' || x.ManagementApproval; });
  if (!usul.length) sisa.push('Tugas 4: pemenang belum diusulkan.');
  else if (usul.some(function (x) { return x.Status === 'Diusulkan' && !x.ManagementApproval; })) sisa.push('Tugas 4: usulan pemenang belum di-approve di menu Approval Seleksi Vendor.');
  return { sisa: sisa };
}

// ===================== SOAL & PENILAIAN · MODUL SMMS 4 (PO/SO) =====================
// Semua data simulasi per peserta (kolom Latihan_Untuk): request, RFQ, penawaran pemenang, draft & PO/SO.
// Tugas 1 (40): 3 draft PO/SO di menu Ajukan PO/SO — ajukan 2 yang benar, 1 bermasalah dibiarkan Draft.
// Tugas 2 (60): antrean Approval PO/SO — 2 PO yang diajukan di Tugas 1 + 3 PO simulasi (1 benar, 2 bermasalah).
var V4_PO_ITEMS = [
  [['Consumables', 3, [40, 80], 46000], ['Consumables', 5, [50, 120], 11000]],
  [['Consumables', 61, [100, 200], 9500], ['Consumables', 64, [20, 40], 185000]],
  [['Material', 79, [30, 60], 98000], ['Material', 85, [10, 24], 145000]],
  [['Consumables', 13, [24, 60], 38000], ['Consumables', 33, [100, 300], 4500]],
  [['Material', 47, [20, 60], 175000], ['Material', 7, [50, 150], 24000]]
];
var V4_SO_ITEMS = [
  { id: 10, desc: '[Scaffolding] Sewa & pasang scaffolding area pipe rack (1 bulan)', harga: 18500000 },
  { id: 9, desc: '[Blasting & Painting / Coating] Jasa blasting & painting support pipa', harga: 27500000 },
  { id: 12, desc: '[Testing] Jasa hydrotest line air bersih', harga: 9800000 }
];
var V4_JEBAKAN = {
  VENDOR_TOLAK: { kunci: ['menolak', 'tolak', 'konfirmasi', 'tidak bersedia', 'tidak sanggup', 'batal'],
    salah: 'Vendor menolak jadi pemenang saat konfirmasi — PO/SO tidak boleh diterbitkan ke vendor ini' },
  HARGA_BEDA: { kunci: ['harga', 'penawaran', 'beda', 'tidak sesuai', 'mahal', 'mark up', 'markup', 'selisih'],
    salah: 'Harga satuan di PO lebih tinggi dari harga penawaran pemenang' },
  QTY_LEBIH: { kunci: ['qty', 'jumlah', 'melebihi', 'lebih', 'request', 'kuantitas'],
    salah: 'Qty di PO melebihi qty request' },
  BUKAN_PEMENANG: { kunci: ['pemenang', 'tidak terpilih', 'bukan', 'seleksi', 'asv'],
    salah: 'Vendor di PO bukan pemenang seleksi (status Tidak Terpilih)' }
};
var V4_VENDOR_BARANG = [701, 702, 703, 704], V4_VENDOR_JASA = [703, 705];

function buatSoal4_(ss, p, ref, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 307 + pt * 4099 + 29);
  var tipe = ['VENDOR_TOLAK', 'HARGA_BEDA', 'QTY_LEBIH', 'BUKAN_PEMENANG'];
  for (var i = tipe.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = tipe[i]; tipe[i] = tipe[j]; tipe[j] = t; }
  // kode: A,B = draft benar (PO barang, SO jasa); C = draft jebakan; D = PO simulasi benar; E,F = PO simulasi jebakan
  var rencana = [
    { kode: 'A', tugas: 1, tipe: 'BENAR', so: false }, { kode: 'B', tugas: 1, tipe: 'BENAR', so: true },
    { kode: 'C', tugas: 1, tipe: tipe[0], so: false }, { kode: 'D', tugas: 2, tipe: 'BENAR', so: r() < 0.5 },
    { kode: 'E', tugas: 2, tipe: tipe[1], so: false }, { kode: 'F', tugas: 2, tipe: tipe[2], so: false }
  ];
  var poolIdx = Math.floor(r() * V4_PO_ITEMS.length), soIdx = Math.floor(r() * V4_SO_ITEMS.length);
  var cases = rencana.map(function (c, k) {
    var items;
    if (c.so) { var so = V4_SO_ITEMS[(soIdx + k) % V4_SO_ITEMS.length];
      items = [{ group: 'ServiceOrder', itemId: so.id, desc: so.desc, unit: 'Lot', qty: 1, harga: bulat500_(so.harga * (0.95 + r() * 0.1)) }]; }
    else items = V4_PO_ITEMS[(poolIdx + k) % V4_PO_ITEMS.length].map(function (e) {
      var it = katalog_(ref, e[0], e[1]) || { ID: e[1], Group: e[0], Specification: e[0] + ' #' + e[1], Size: '', Unit: 'ea' };
      return { group: e[0], itemId: Number(it.ID), desc: itemDesc_(it), unit: String(it.Unit || 'ea'), qty: between_(r, e[2][0], e[2][1]), harga: bulat500_(e[3] * (0.92 + r() * 0.16)) };
    });
    var vlist = c.so ? V4_VENDOR_JASA : V4_VENDOR_BARANG, vPo = vlist[Math.floor(r() * vlist.length)], vWin = vPo;
    if (c.tipe === 'BUKAN_PEMENANG') { do { vWin = V4_VENDOR_BARANG[Math.floor(r() * V4_VENDOR_BARANG.length)]; } while (vWin === vPo); }
    return { k: k, kode: c.kode, tugas: c.tugas, tipe: c.tipe, benar: c.tipe === 'BENAR', so: c.so, items: items, vPo: vPo, vWin: vWin,
      mob: c.so ? 0 : [0, 150000, 250000][Math.floor(r() * 3)], termin: V3_TERMIN[Math.floor(r() * V3_TERMIN.length)],
      kirim: ymd_(addDays_(now, between_(r, 10, 20))), salahItem: Math.floor(r() * items.length),
      kunci: c.tipe === 'BENAR' ? [] : V4_JEBAKAN[c.tipe].kunci, salah: c.tipe === 'BENAR' ? '' : V4_JEBAKAN[c.tipe].salah };
  });
  var soal = { modul: 14, putaran: pt, cases: cases };
  pasangSimulasi4_(ss, p, soal);
  return soal;
}

function v4Ids_(rid, k) {
  return { rfq: 981000000 + rid * 10 + k, rv: 982000000 + rid * 20 + k * 2, rvWin: 982000000 + rid * 20 + k * 2 + 1, po: 985000000 + rid * 10 + k,
           det: function (j) { return 983000000 + rid * 100 + k * 10 + j; }, req: function (j) { return 987000000 + rid * 100 + k * 10 + j; },
           pod: function (j) { return 986000000 + rid * 100 + k * 10 + j; }, quote: function (j, w) { return String(984000000 + rid * 200 + k * 20 + j * 2 + (w ? 1 : 0)); } };
}

function pasangSimulasi4_(ss, p, soal) {
  var rid = Number(p.result_id), R = String(rid), now = new Date().toISOString(), today = ymd_(new Date()), ymd = today.replace(/-/g, '');
  var T = { request: [], rfq: [], rfqDetail: [], rfqVendor: [], rfqQuote: [], rfqVendorTerm: [], purchaseOrder: [], purchaseOrderDetail: [] };
  var dp = 'Gudang Site Tanjung Batu', staf = 'Staf Purchasing (Simulasi)';
  soal.cases.forEach(function (c) {
    var id = v4Ids_(rid, c.k), n = (rid * 7 + c.k * 613 + soal.putaran) % 4900;
    var refNo = 'BIMA/REQ/' + ymd + '-' + (5000 + n), noRfq = 'RFQ-' + ymd + '-' + (5000 + n), doc = (c.so ? 'SO' : 'PO') + '-' + ymd + '-' + (5000 + n);
    c.poid = id.po; c.doc = doc;
    T.rfq.push({ RFQID: id.rfq, NoRFQ: noRfq, RFQDate: now, CreatedBy: staf, Status: 'Seleksi Vendor Disetujui', Notes: null, DeliveryPoint: dp, Latihan_Untuk: R, PembuatId: 0 });
    var winRv = c.tipe === 'BUKAN_PEMENANG' ? id.rvWin : id.rv;
    T.rfqVendor.push({ RFQVendorID: id.rv, RFQID: id.rfq, VendorID: c.vPo, SentDate: now, PIN: 10000 + n,
      Status: c.tipe === 'BUKAN_PEMENANG' ? 'Tidak Terpilih' : 'Approved', ManagementApproval: c.tipe === 'BUKAN_PEMENANG' ? null : 'Approved',
      ManagementApprovalBy: c.tipe === 'BUKAN_PEMENANG' ? null : 'Direktur (Simulasi)',
      ConfirmationStatus: c.tipe === 'VENDOR_TOLAK' ? 'Rejected' : (c.tipe === 'BUKAN_PEMENANG' ? 'Submitted' : 'Confirmed'),
      Notes: c.tipe === 'VENDOR_TOLAK' ? 'Mohon maaf, stok kosong dan tidak sanggup kirim sesuai jadwal.' : null, Latihan_Untuk: R });
    if (c.tipe === 'BUKAN_PEMENANG') T.rfqVendor.push({ RFQVendorID: id.rvWin, RFQID: id.rfq, VendorID: c.vWin, SentDate: now, PIN: 20000 + n,
      Status: 'Approved', ManagementApproval: 'Approved', ManagementApprovalBy: 'Direktur (Simulasi)', ConfirmationStatus: 'Confirmed', Latihan_Untuk: R });
    var sub = 0, subPo = 0;
    c.items.forEach(function (it, j) {
      T.request.push({ ID: id.req(j), DATE_REQUEST: today, PROJECTID: 15, Area: null, WO_NO: 'WO-001-PHM', ItemGroup: it.group, ItemID: it.itemId,
        ItemDescription: it.desc, QTY: it.qty, UNIT: it.unit, Duration: null, DurUnit: '', Purpose: 'Simulasi Modul 4 (PO/SO)', ExpectedDate: ymd_(addDays_(new Date(), 21)),
        CostType: 'DIRECT', CostFunction: 'Mechanical Construction', Status: 'Dalam Proses RFQ', RequestBy: 'Pemohon Simulasi', PemohonId: 0, Latihan_Untuk: R, RefNo: refNo, created_at: now });
      T.rfqDetail.push({ RFQDetailID: id.det(j), RFQID: id.rfq, RequestID: id.req(j), ItemID: it.itemId, ItemDescription: it.desc, Unit: it.unit, Qty: it.qty, Latihan_Untuk: R });
      T.rfqQuote.push({ RFQQuoteID: id.quote(j, false), RFQDetailID: id.det(j), VendorID: c.vPo, UnitPrice: it.harga, Qty: it.qty, VendorDeliveryDate: c.kirim,
        IsSelected: c.tipe === 'BUKAN_PEMENANG' ? 'No' : 'Yes', Latihan_Untuk: R });
      if (c.tipe === 'BUKAN_PEMENANG') T.rfqQuote.push({ RFQQuoteID: id.quote(j, true), RFQDetailID: id.det(j), VendorID: c.vWin, UnitPrice: bulat500_(it.harga * 0.96),
        Qty: it.qty, VendorDeliveryDate: c.kirim, IsSelected: 'Yes', Latihan_Untuk: R });
      var qPo = c.tipe === 'QTY_LEBIH' && j === c.salahItem ? it.qty * 10 : it.qty;
      var hPo = c.tipe === 'HARGA_BEDA' && j === c.salahItem ? bulat500_(it.harga * 1.15) : it.harga;
      sub += it.qty * it.harga; subPo += qPo * hPo;
      T.purchaseOrderDetail.push({ PODetailID: id.pod(j), POID: id.po, RFQDetailID: id.det(j), ItemDescription: it.desc, Unit: it.unit, Qty: qPo, UnitPrice: hPo,
        Subtotal: qPo * hPo, VendorDeliveryDate: c.kirim, ItemGroup: it.group, ItemID: it.itemId, Latihan_Untuk: R });
    });
    var ppn = Math.round((sub + c.mob) * 0.11);
    T.rfqVendorTerm.push({ RFQVendorID: id.rv, RFQVendorTermID: id.rv, MobilisasiCost: c.mob, OtherServiceCost: 0, OtherServiceDescription: null, PPNAmount: ppn,
      PaymentTermType: c.termin[0], DPPercentage: c.termin[1], SubmitDate: now, Latihan_Untuk: R });
    c.total = subPo + c.mob + ppn;
    var po = { POID: id.po, RFQID: id.rfq, RFQVendorID: id.rv, VendorID: c.vPo, DocType: c.so ? 'SO' : 'PO', DocNumber: doc, TotalAmount: c.total,
      Status: c.tugas === 1 ? 'Draft' : 'Menunggu Approval', CreatedDate: now, DeliveryPoint: dp, ManagementApproval: null, Latihan_Untuk: R };
    if (c.tugas === 2) { po.SubmittedBy = staf; po.SubmittedDate = now; }
    T.purchaseOrder.push(po);
  });
  Object.keys(T).forEach(function (t) { upsert_(ss, t, TABLES[t], T[t]); });
}
function paketAda4_(ss, soal) {
  var k = keysOf_(ss, 'purchaseOrder');
  return soal.cases.every(function (c) { return k.indexOf(String(c.poid)) >= 0; });
}

function tampil4_(soal) {
  var nm = function (v) { return V3_VENDOR_NAMA[v] || ('Vendor ' + v); };
  var t1 = soal.cases.filter(function (c) { return c.tugas === 1; }), t2 = soal.cases.filter(function (c) { return c.tugas === 2; });
  return {
    petunjuk: 'Kerjakan Tugas 1 di menu Ajukan PO/SO, lalu Tugas 2 di menu Approval PO/SO. Klik "▸ Detail" di tiap baris untuk memeriksa isi PO/SO. Setelah semua selesai, klik "Saya sudah selesai praktik".',
    tugas: [
      { judul: 'Tugas 1 · Ajukan PO/SO (bobot 40)', baris: [
        ['Draft PO/SO', t1.map(function (c) { return c.doc + ' · ' + nm(c.vPo) + ' · ' + rupiah_(c.total); }).join('\n')],
        ['Yang dicek', 'Vendor sudah konfirmasi BERSEDIA, vendor = pemenang seleksi (ASV), harga PO = harga penawaran, qty PO ≤ qty request, jenis dokumen sesuai (SO untuk jasa, PO untuk barang).'],
        ['Keputusan', 'Centang draft yang benar lalu klik Ajukan. Draft yang bermasalah jangan diajukan — biarkan tetap Draft.']
      ], catatan: 'Pengajuan tidak bisa dibatalkan. Periksa detail setiap draft dulu.' },
      { judul: 'Tugas 2 · Approval PO/SO (bobot 60)', baris: [
        ['Antrean', 'PO/SO yang Anda ajukan di Tugas 1, ditambah 3 PO/SO dari Staf Purchasing (Simulasi):\n' + t2.map(function (c) { return c.doc + ' · ' + nm(c.vPo); }).join('\n')],
        ['Peran Anda', 'Direktur (APO). Periksa dengan tombol "▸ Detail" — sama seperti Tugas 1.'],
        ['Keputusan', 'PO/SO benar: Approve. PO/SO bermasalah: Reject dan tulis alasannya.']
      ], catatan: 'Keputusan tidak bisa dibatalkan. PO/SO yang di-approve langsung terbit ke vendor.' }
    ]
  };
}

function hitung4_(ss, p, soal) {
  var rid = String(p.result_id), all = loadAll_();
  var po = function (c) { return (all.purchaseOrder || []).filter(function (x) { return String(x.POID) === String(c.poid); })[0] || {}; };
  var t1 = soal.cases.filter(function (c) { return c.tugas === 1; });
  var R1 = [], n1 = 0, adaAju = t1.some(function (c) { return c.benar && po(c).Status && po(c).Status !== 'Draft'; });
  t1.forEach(function (c) {
    var st = po(c).Status || 'Draft', pn = 0, ket;
    if (c.benar) { if (st !== 'Draft') { pn = 35; ket = 'Benar: diajukan'; } else ket = 'Belum diajukan'; }
    else if (st === 'Draft') { pn = adaAju ? 30 : 0; ket = adaAju ? 'Benar: tidak diajukan (' + c.salah + ')' : 'Dinilai setelah draft yang benar diajukan'; }
    else ket = 'Jebakan ikut diajukan: ' + c.salah;
    n1 += pn; R1.push({ label: c.doc + (c.benar ? ' · benar' : ' · bermasalah'), poin: pn, maks: c.benar ? 35 : 30, ket: ket });
  });
  var R2 = [], n2 = 0, kasus2 = soal.cases.filter(function (c) { return c.tugas === 2 || c.benar; });
  kasus2.forEach(function (c) {
    var x = po(c), st = x.Status || '', pn = 0, ket;
    if (c.benar) {
      if (st === 'Approved') { pn = 20; ket = 'Benar: di-approve'; }
      else if (st === 'Draft') ket = 'Belum diajukan di Tugas 1';
      else if (st === 'Ditolak Management') ket = 'PO/SO ini benar, tapi ditolak';
      else ket = 'Belum diproses';
    } else {
      var al = lower_(x.Notes);
      if (st === 'Ditolak Management') { pn = al.length < 10 ? 12 : (adaKunci_(al, c.kunci) ? 20 : 16);
        ket = 'Ditolak' + (al.length < 10 ? ' (alasan terlalu singkat / kosong)' : (adaKunci_(al, c.kunci) ? ' dengan alasan tepat' : ' (alasan kurang tepat: ' + c.salah + ')')); }
      else if (st === 'Approved') ket = 'Jebakan lolos: ' + c.salah;
      else ket = 'Belum diproses (seharusnya ditolak: ' + c.salah + ')';
    }
    n2 += pn; R2.push({ label: c.doc + (c.benar ? ' · benar' : ' · bermasalah'), poin: pn, maks: 20, ket: ket });
  });
  var tc = t1.filter(function (c) { return !c.benar; })[0];
  if (tc && po(tc).Status === 'Ditolak Management') R2.push({ label: tc.doc + ' (Tugas 1)', poin: 0, maks: 0, ket: 'Draft bermasalah sempat diajukan lalu ditolak — tidak menambah nilai' });
  n2 = Math.round(n2 * 100 / (kasus2.length * 20));
  var mulai = soal.cases.some(function (c) { var s = po(c).Status; return c.tugas === 1 ? (s && s !== 'Draft') : (s && s !== 'Menunggu Approval'); });
  return { nilai: Math.round(n1 * 0.4 + n2 * 0.6), tugas1: Math.round(n1), tugas2: n2, mulai_aksi: mulai,
    detail: { tugas1: { judul: 'Tugas 1 · Ajukan PO/SO (bobot 40)', nilai: Math.round(n1), rincian: R1 },
              tugas2: { judul: 'Tugas 2 · Approval PO/SO (bobot 60)', nilai: n2, rincian: R2 } } };
}

function progres4_(ss, p, soal) {
  var all = loadAll_(), sisa = [];
  var st = function (c) { return ((all.purchaseOrder || []).filter(function (x) { return String(x.POID) === String(c.poid); })[0] || {}).Status || ''; };
  var draft = soal.cases.filter(function (c) { return c.tugas === 1 && st(c) === 'Draft'; });
  if (draft.length === 3) sisa.push('Tugas 1: belum ada draft PO/SO yang diajukan.');
  var antre = soal.cases.filter(function (c) { return st(c) === 'Menunggu Approval'; }).map(function (c) { return c.doc; });
  if (antre.length) sisa.push('Tugas 2: ' + antre.length + ' PO/SO belum di-approve / ditolak (' + antre.join(', ') + ').');
  return { sisa: sisa };
}

// ===================== SOAL & PENILAIAN · MODUL SMMS 5 (Gudang, Delivery to Site & Serah Terima) =====================
// Data simulasi per peserta (kolom Latihan_Untuk): 4 PO Approved dengan kondisi berbeda.
// Tugas 1 (25): Terima dari Vendor (desktop) — PO-1, surat jalan vendor: 1 item lengkap, 1 item sebagian + ada yang rusak.
// Tugas 2 (25): Kirim ke site (HP Pengirim) — PO-2 (stok gudang lengkap): kirim sebagian sesuai permintaan site.
// Tugas 3 (25): Terima di site (HP Penerima) — kiriman PO-3 dalam perjalanan: ada barang rusak.
// Tugas 4 (25): Serah terima ke end user + retur (HP Storeman) — stok site PO-4.
var V5_SET = [
  [['Consumables', 3, [40, 80], 46000], ['Consumables', 5, [60, 120], 11000], ['Consumables', 13, [24, 48], 38000]],
  [['Consumables', 61, [100, 200], 9500], ['Consumables', 64, [20, 40], 185000], ['Consumables', 68, [10, 30], 65000]],
  [['Material', 79, [30, 60], 98000], ['Material', 85, [12, 24], 145000], ['Material', 157, [20, 50], 52000]],
  [['Consumables', 33, [100, 300], 4500], ['Material', 7, [50, 150], 24000], ['Material', 47, [20, 60], 175000]]
];
var V5_LOKASI = ['Jetty Somber', 'Kantor Workshop Handil BIMA', 'KP19 ROW Handil 5', 'PHM Laydown area', 'PHM Senipah Warehouse', 'PTK Tanjung Batu'];
var V5_ENDUSER = [[89000001, 'Andi Saputra', 'Welder'], [89000002, 'Budi Santoso', 'Fitter'], [89000003, 'Rahmat Hidayat', 'Rigger'], [89000004, 'Yogi Pratama', 'Helper']];
var V5_GUDANG = [[89000011, 'Sutrisno'], [89000012, 'Hendra Gunawan']];
var V5_VEN_KODE = { 701: 'STM', 702: 'BSS', 703: 'MMA', 704: 'KBP', 705: 'DPT' };
var V5_KUNCI_RUSAK = ['rusak', 'retur', 'kembali', 'reject', 'tolak', 'cacat', 'pecah', 'penyok', 'bocor'];

function v5Ids_(rid, k) {
  var a = function (base, mul) { return function (j) { return base + rid * mul + k * 10 + (j || 0); }; };
  return { rfq: 991000000 + rid * 10 + k, rv: 992000000 + rid * 10 + k, po: 995000000 + rid * 10 + k,
           det: a(993000000, 100), req: a(997000000, 100), pod: a(996000000, 100), vr: a(998000000, 100), del: a(999000000, 100),
           sr: a(1001000000, 100), eur: a(1002000000, 100), quote: function (j) { return String(994000000 + rid * 100 + k * 10 + j); } };
}

function buatSoal5_(ss, p, ref, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 409 + pt * 7177 + 31);
  var acak = function (arr) { return arr[Math.floor(r() * arr.length)]; };
  var base = (rid + pt) % V5_SET.length;
  var po = [0, 1, 2, 3].map(function (k) {
    var set = V5_SET[(base + k) % V5_SET.length], n = k === 0 ? 2 : (k === 2 ? 2 : 3);
    var items = set.slice(0, n).map(function (e) {
      var it = katalog_(ref, e[0], e[1]) || { ID: e[1], Group: e[0], Specification: e[0] + ' #' + e[1], Size: '', Unit: 'ea' };
      return { group: e[0], itemId: Number(it.ID), desc: itemDesc_(it), unit: String(it.Unit || 'ea'), qty: between_(r, e[2][0], e[2][1]), harga: bulat500_(e[3] * (0.92 + r() * 0.16)) };
    });
    return { k: k, items: items, vendor: acak([701, 702, 703, 704, 705]) };
  });
  // Tugas 1: surat jalan vendor
  var i2 = po[0].items[1], kirim2 = Math.max(4, Math.round(i2.qty * 0.6)), rusak2 = between_(r, 2, Math.min(5, kirim2 - 1));
  var t1 = { po: 0, sj: 'SJ-' + (V5_VEN_KODE[po[0].vendor] || 'VDR') + '-' + (3000 + (rid * 13 + pt) % 6000),
             item1: po[0].items[0].qty, kirim2: kirim2, rusak2: rusak2, item2: kirim2 - rusak2 };
  // Tugas 2: permintaan site
  var a2 = po[1].items;
  var t2 = { po: 1, site: acak(V5_LOKASI), kirimA: Math.max(1, Math.floor(a2[0].qty / 2)), kirimB: a2[1].qty };
  // Tugas 3: kiriman dalam perjalanan
  var t3 = { po: 2, site: acak(V5_LOKASI), sj: 'SJ/BIMA/' + ymd_(now).replace(/-/g, '') + '/' + (6000 + (rid * 7 + pt) % 3900),
             rusak: between_(r, 1, Math.min(3, po[2].items[1].qty - 1)) };
  t3.terimaU = po[2].items[0].qty; t3.terimaV = po[2].items[1].qty - t3.rusak;
  // Tugas 4: serah terima + retur
  var eu = V5_ENDUSER.slice(); for (var i = eu.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var tmp = eu[i]; eu[i] = eu[j]; eu[j] = tmp; }
  var p4 = po[3].items;
  var t4 = { po: 3, site: 'PTK Tanjung Batu', penerima: eu[0], wo: 'WO-001', serahP: Math.max(1, Math.floor(p4[0].qty * 0.4)), serahQ: Math.max(1, Math.floor(p4[1].qty * 0.5)),
             peretur: eu[1], woRetur: 'WO-001-PHM', diambil: Math.min(p4[2].qty, 10), gudang: acak(V5_GUDANG) };
  t4.retur = between_(r, 2, Math.max(2, t4.diambil - 2));
  var soal = { modul: 15, putaran: pt, po: po, t1: t1, t2: t2, t3: t3, t4: t4 };
  pasangSimulasi5_(ss, p, soal);
  return soal;
}

function pasangSimulasi5_(ss, p, soal) {
  var rid = Number(p.result_id), R = String(rid), now = new Date().toISOString(), today = ymd_(new Date()), ymd = today.replace(/-/g, '');
  var T = { request: [], rfq: [], rfqDetail: [], rfqVendor: [], rfqQuote: [], rfqVendorTerm: [], purchaseOrder: [], purchaseOrderDetail: [],
            vendorReceiving: [], delivery: [], siteReceiving: [], endUserReceiving: [] };
  var staf = 'Staf Purchasing (Simulasi)';
  soal.po.forEach(function (c) {
    var id = v5Ids_(rid, c.k), n = (rid * 11 + c.k * 977 + soal.putaran) % 4900;
    c.poid = id.po; c.doc = 'PO-' + ymd + '-' + (5000 + n);
    var refNo = 'BIMA/REQ/' + ymd + '-' + (5000 + n);
    T.rfq.push({ RFQID: id.rfq, NoRFQ: 'RFQ-' + ymd + '-' + (5000 + n), RFQDate: now, CreatedBy: staf, Status: 'Seleksi Vendor Disetujui', DeliveryPoint: 'Gudang HO Balikpapan', Latihan_Untuk: R, PembuatId: 0 });
    T.rfqVendor.push({ RFQVendorID: id.rv, RFQID: id.rfq, VendorID: c.vendor, SentDate: now, PIN: 10000 + n, Status: 'Approved', ManagementApproval: 'Approved',
      ManagementApprovalBy: 'Direktur (Simulasi)', ConfirmationStatus: 'Confirmed', Latihan_Untuk: R });
    var sub = 0;
    c.items.forEach(function (it, j) {
      it.podId = id.pod(j);
      T.request.push({ ID: id.req(j), DATE_REQUEST: today, PROJECTID: 15, Area: null, WO_NO: 'WO-001', ItemGroup: it.group, ItemID: it.itemId, ItemDescription: it.desc,
        QTY: it.qty, UNIT: it.unit, Purpose: 'Simulasi Modul 5', ExpectedDate: ymd_(addDays_(new Date(), 14)), CostType: 'DIRECT', CostFunction: 'Mechanical Construction',
        Status: 'PO Diterbitkan', RequestBy: 'Pemohon Simulasi', PemohonId: 0, Latihan_Untuk: R, RefNo: refNo, created_at: now });
      T.rfqDetail.push({ RFQDetailID: id.det(j), RFQID: id.rfq, RequestID: id.req(j), ItemID: it.itemId, ItemDescription: it.desc, Unit: it.unit, Qty: it.qty, Latihan_Untuk: R });
      T.rfqQuote.push({ RFQQuoteID: id.quote(j), RFQDetailID: id.det(j), VendorID: c.vendor, UnitPrice: it.harga, Qty: it.qty, VendorDeliveryDate: today, IsSelected: 'Yes', Latihan_Untuk: R });
      T.purchaseOrderDetail.push({ PODetailID: id.pod(j), POID: id.po, RFQDetailID: id.det(j), ItemDescription: it.desc, Unit: it.unit, Qty: it.qty, UnitPrice: it.harga,
        Subtotal: it.qty * it.harga, VendorDeliveryDate: today, ItemGroup: it.group, ItemID: it.itemId, Latihan_Untuk: R });
      sub += it.qty * it.harga;
      if (c.k >= 1) T.vendorReceiving.push({ ReceivingID: id.vr(j), POID: id.po, PODetailID: id.pod(j), QtyReceived: it.qty, ReceivedDate: now, ReceivedBy: 'Staf Gudang (Simulasi)',
        VendorDocNumber: 'SJ-' + (V5_VEN_KODE[c.vendor] || 'VDR') + '-' + (1000 + n), Notes: null, Latihan_Untuk: R });
    });
    var ppn = Math.round(sub * 0.11);
    T.rfqVendorTerm.push({ RFQVendorID: id.rv, RFQVendorTermID: id.rv, MobilisasiCost: 0, OtherServiceCost: 0, PPNAmount: ppn, PaymentTermType: 'Net 30', SubmitDate: now, Latihan_Untuk: R });
    T.purchaseOrder.push({ POID: id.po, RFQID: id.rfq, RFQVendorID: id.rv, VendorID: c.vendor, DocType: 'PO', DocNumber: c.doc, TotalAmount: sub + ppn,
      Status: c.k === 3 ? 'Barang Tiba di Site' : 'Approved', CreatedDate: now, DeliveryPoint: 'Gudang HO Balikpapan', ManagementApproval: 'Approved',
      ManagementApprovalBy: 'Direktur (Simulasi)', SubmittedBy: staf, Latihan_Untuk: R });
  });
  // PO-3: kiriman dalam perjalanan ke site (belum diterima)
  var c3 = soal.po[2], id3 = v5Ids_(rid, 2);
  c3.items.forEach(function (it, j) {
    it.delId = id3.del(j);
    T.delivery.push({ DeliveryID: id3.del(j), POID: c3.poid, PODetailID: it.podId, QtyDelivered: it.qty, DeliveryDate: now, PengirimBy: 0, DeliveredBy: null,
      DestinationSite: soal.t3.site, SuratJalanNo: soal.t3.sj, Notes: 'Dikirim staf gudang (simulasi)', ReceivedDate: null, Latihan_Untuk: R });
  });
  // PO-4: sudah dikirim & diterima di site; item ke-3 sudah diserahkan ke end user (untuk retur)
  var c4 = soal.po[3], id4 = v5Ids_(rid, 3), t4 = soal.t4;
  c4.items.forEach(function (it, j) {
    T.delivery.push({ DeliveryID: id4.del(j), POID: c4.poid, PODetailID: it.podId, QtyDelivered: it.qty, DeliveryDate: now, PengirimBy: 0, DeliveredBy: 0,
      DestinationSite: t4.site, SuratJalanNo: 'SJ/BIMA/' + ymd + '/' + (2000 + j + (rid % 900) * 3), Notes: null, ReceivedDate: now, Latihan_Untuk: R });
    it.srId = id4.sr(j);
    T.siteReceiving.push({ ReceivingID: id4.sr(j), DeliveryID: id4.del(j), QtyReceived: it.qty, ReceivedDate: now, ReceivedBy: 0, Notes: null,
      NoTransaksi: 'SR-' + ymd + '-' + (2000 + (rid % 900) * 3), LokasiNama: t4.site, Latihan_Untuk: R });
  });
  var r4 = c4.items[2];
  t4.eurId = id4.eur(0);
  T.endUserReceiving.push({ ConfirmationID: id4.eur(0), ReceivingID: r4.srId, QtyConfirmed: t4.diambil, ConfirmedBy: t4.peretur[0], ConfirmedDate: now, IssuedBy: 0,
    Notes: 'Diambil untuk pekerjaan (simulasi)', woID: 'w-' + t4.woRetur, NoTransaksi: 'EUR-' + ymd + '-' + (2000 + (rid % 900) * 3), LokasiNama: t4.site, Latihan_Untuk: R });
  Object.keys(T).forEach(function (t) { upsert_(ss, t, TABLES[t], T[t]); });
}
function paketAda5_(ss, soal) {
  var k = keysOf_(ss, 'purchaseOrder');
  return soal.po.every(function (c) { return k.indexOf(String(c.poid)) >= 0; });
}

function tampil5_(soal) {
  var nm = function (v) { return V3_VENDOR_NAMA[v] || ('Vendor ' + v); };
  var po = soal.po, t1 = soal.t1, t2 = soal.t2, t3 = soal.t3, t4 = soal.t4;
  var i1 = po[0].items, i2 = po[1].items, i3 = po[2].items, i4 = po[3].items;
  return {
    petunjuk: 'Tugas 1 di menu Terima dari Vendor. Tugas 2 & 3 di menu "Delivery to Site (HP)". Tugas 4 di menu "Serah Terima (HP)". Halaman HP: scan wajah/QR diganti pilih nama, GPS diganti pilih lokasi. Setelah semua selesai, klik "Saya sudah selesai praktik".',
    tugas: [
      { judul: 'Tugas 1 · Terima dari Vendor (bobot 25)', baris: [
        ['PO/SO', po[0].doc + ' · ' + nm(po[0].vendor)],
        ['Surat jalan vendor', t1.sj + '\n• ' + i1[0].desc + ': dikirim ' + t1.item1 + ' ' + i1[0].unit + ' (lengkap, kondisi baik)\n• ' + i1[1].desc + ': dikirim ' + t1.kirim2 + ' ' + i1[1].unit +
          ' (sisa ' + (i1[1].qty - t1.kirim2) + ' menyusul) — saat dicek, ' + t1.rusak2 + ' ' + i1[1].unit + ' RUSAK dan dikembalikan ke sopir vendor'],
        ['Yang diisi', 'Qty yang benar-benar diterima dalam kondisi baik, No. surat jalan vendor, dan catatan bila ada barang yang ditolak.']
      ], catatan: 'Barang rusak tidak boleh ikut diterima (stok gudang jadi tidak sesuai fisik).' },
      { judul: 'Tugas 2 · Kirim barang ke site — HP Pengirim (bobot 25)', baris: [
        ['Masuk sebagai', 'Pilih nama Anda → 🚚 Pengirim — Project 15'],
        ['PO/SO', po[1].doc + ' (stok sudah lengkap di gudang)'],
        ['Permintaan site', 'Tujuan: ' + t2.site + '\n• ' + i2[0].desc + ': kirim ' + t2.kirimA + ' ' + i2[0].unit + ' saja\n• ' + i2[1].desc + ': kirim semua (' + t2.kirimB + ' ' + i2[1].unit + ')\n• ' +
          i2[2].desc + ': JANGAN dikirim (belum diminta site)']
      ], catatan: 'Pengiriman tidak bisa dibatalkan. Catat No. Surat Jalan yang muncul.' },
      { judul: 'Tugas 3 · Terima kiriman di site — HP Penerima (bobot 25)', baris: [
        ['Masuk sebagai', 'Pilih nama Anda → 📦 Penerima — Project 15, lalu pilih lokasi Anda: ' + t3.site],
        ['Kiriman', t3.sj + ' (' + po[2].doc + ')\n• ' + i3[0].desc + ': ' + i3[0].qty + ' ' + i3[0].unit + '\n• ' + i3[1].desc + ': ' + i3[1].qty + ' ' + i3[1].unit],
        ['Hasil cek fisik', i3[0].desc + ' lengkap & baik. ' + i3[1].desc + ': ' + t3.rusak + ' ' + i3[1].unit + ' RUSAK saat tiba (tidak diterima).'],
        ['Yang diisi', 'Qty yang diterima dalam kondisi baik + catatan barang rusak.']
      ], catatan: 'Hanya terima kiriman ' + t3.sj + '. Kiriman Anda sendiri dari Tugas 2 tidak perlu diterima.' },
      { judul: 'Tugas 4 · Serah terima & retur — HP Storeman (bobot 25)', baris: [
        ['Masuk sebagai', 'Pilih nama Anda, lalu lokasi ' + t4.site],
        ['4a · Serah Terima', 'Project 015 → ' + t4.wo + '. Serahkan ke ' + t4.penerima[1] + ' (' + t4.penerima[2] + '):\n• ' + i4[0].desc + ': ' + t4.serahP + ' ' + i4[0].unit +
          '\n• ' + i4[1].desc + ': ' + t4.serahQ + ' ' + i4[1].unit + '\nSaat verifikasi penerima, pilih nama ' + t4.penerima[1] + '.'],
        ['4b · Kembalikan Barang', t4.peretur[1] + ' mengembalikan ' + t4.retur + ' ' + i4[2].unit + ' ' + i4[2].desc + ' yang tidak terpakai (diambil untuk ' + t4.woRetur +
          '). Barang diterima petugas gudang ' + t4.gudang[1] + '.'],
      ], catatan: 'Pastikan nama penerima, WO, dan qty sesuai. Serah terima tidak bisa dibatalkan.' }
    ]
  };
}

function data5_(rid) {
  var all = loadAll_(), f = function (t) { return (all[t] || []).filter(function (x) { return String(x.Latihan_Untuk || '') === String(rid); }); };
  return { vr: f('vendorReceiving'), del: f('delivery'), sr: f('siteReceiving'), eur: f('endUserReceiving'), ret: f('materialReturn') };
}
function jumlah_(rows, kol, fn) { return rows.filter(fn).reduce(function (s, x) { return s + (Number(x[kol]) || 0); }, 0); }

function hitung5_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = data5_(rid), po = soal.po;
  var baris = function (arr, label, pn, maks, ket) { arr.push({ label: label, poin: Math.round(pn), maks: maks, ket: ket }); return pn; };
  // ---------- Tugas 1 ----------
  var R1 = [], n1 = 0, t1 = soal.t1, i1 = po[0].items;
  var vr1 = d.vr.filter(function (x) { return String(x.POID) === String(po[0].poid); });
  var q1 = jumlah_(vr1, 'QtyReceived', function (x) { return String(x.PODetailID) === String(i1[0].podId); });
  var q2 = jumlah_(vr1, 'QtyReceived', function (x) { return String(x.PODetailID) === String(i1[1].podId); });
  if (!vr1.length) baris(R1, 'Penerimaan', 0, 100, 'Belum ada barang yang diterima dari vendor untuk ' + po[0].doc);
  else {
    n1 += baris(R1, i1[0].desc, q1 === t1.item1 ? 35 : 0, 35, q1 === t1.item1 ? 'Sesuai (' + q1 + ')' : 'Diterima ' + q1 + ', seharusnya ' + t1.item1);
    n1 += baris(R1, i1[1].desc, q2 === t1.item2 ? 35 : 0, 35, q2 === t1.item2 ? 'Sesuai (' + q2 + ', barang rusak tidak diterima)' :
      (q2 === t1.kirim2 ? 'Jebakan: ' + t1.rusak2 + ' barang rusak ikut diterima. Seharusnya ' + t1.item2 : 'Diterima ' + q2 + ', seharusnya ' + t1.item2));
    var sjOk = vr1.some(function (x) { return normTeks_(x.VendorDocNumber).replace(/\s/g, '') === normTeks_(t1.sj).replace(/\s/g, ''); });
    n1 += baris(R1, 'No. surat jalan vendor', sjOk ? 20 : 0, 20, sjOk ? 'Sesuai' : 'Seharusnya ' + t1.sj);
    var ctt = vr1.some(function (x) { return adaKunci_(x.Notes, V5_KUNCI_RUSAK); });
    n1 += baris(R1, 'Catatan barang rusak', ctt ? 10 : 0, 10, ctt ? 'Ada' : 'Belum dicatat');
  }
  // ---------- Tugas 2 ----------
  var R2 = [], n2 = 0, t2 = soal.t2, i2 = po[1].items;
  var del2 = d.del.filter(function (x) { return String(x.POID) === String(po[1].poid) && String(x.PengirimBy) === String(owner); });
  var k = i2.map(function (it) { return jumlah_(del2, 'QtyDelivered', function (x) { return String(x.PODetailID) === String(it.podId); }); });
  if (!del2.length) baris(R2, 'Pengiriman', 0, 100, 'Belum ada pengiriman dari ' + po[1].doc);
  else {
    n2 += baris(R2, i2[0].desc, k[0] === t2.kirimA ? 30 : 0, 30, k[0] === t2.kirimA ? 'Sesuai (' + k[0] + ')' : 'Dikirim ' + k[0] + ', seharusnya ' + t2.kirimA);
    n2 += baris(R2, i2[1].desc, k[1] === t2.kirimB ? 30 : 0, 30, k[1] === t2.kirimB ? 'Sesuai (' + k[1] + ')' : 'Dikirim ' + k[1] + ', seharusnya ' + t2.kirimB);
    n2 += baris(R2, i2[2].desc, k[2] === 0 ? 20 : 0, 20, k[2] === 0 ? 'Benar: tidak dikirim' : 'Ikut dikirim ' + k[2] + ' padahal belum diminta site');
    var siteOk = del2.every(function (x) { return x.DestinationSite === t2.site; });
    n2 += baris(R2, 'Tujuan site', siteOk ? 20 : 0, 20, siteOk ? t2.site : 'Seharusnya ' + t2.site);
  }
  // ---------- Tugas 3 ----------
  var R3 = [], n3 = 0, t3 = soal.t3, i3 = po[2].items;
  var sr3 = d.sr.filter(function (x) { return i3.some(function (it) { return String(it.delId) === String(x.DeliveryID); }); });
  var u = jumlah_(sr3, 'QtyReceived', function (x) { return String(x.DeliveryID) === String(i3[0].delId); });
  var v = jumlah_(sr3, 'QtyReceived', function (x) { return String(x.DeliveryID) === String(i3[1].delId); });
  if (!sr3.length) baris(R3, 'Penerimaan site', 0, 100, 'Kiriman ' + t3.sj + ' belum diterima');
  else {
    n3 += baris(R3, i3[0].desc, u === t3.terimaU ? 35 : 0, 35, u === t3.terimaU ? 'Sesuai (' + u + ')' : 'Diterima ' + u + ', seharusnya ' + t3.terimaU);
    n3 += baris(R3, i3[1].desc, v === t3.terimaV ? 35 : 0, 35, v === t3.terimaV ? 'Sesuai (' + v + ', barang rusak tidak diterima)' :
      (v === i3[1].qty ? 'Jebakan: ' + t3.rusak + ' barang rusak ikut diterima. Seharusnya ' + t3.terimaV : 'Diterima ' + v + ', seharusnya ' + t3.terimaV));
    var c3 = sr3.some(function (x) { return adaKunci_(x.Notes, V5_KUNCI_RUSAK); });
    n3 += baris(R3, 'Catatan barang rusak', c3 ? 15 : 0, 15, c3 ? 'Ada' : 'Belum dicatat');
    var l3 = sr3.every(function (x) { return x.LokasiNama === t3.site; });
    n3 += baris(R3, 'Lokasi penerimaan', l3 ? 15 : 0, 15, l3 ? t3.site : 'Seharusnya ' + t3.site);
  }
  // ---------- Tugas 4 ----------
  var R4 = [], n4 = 0, t4 = soal.t4, i4 = po[3].items;
  var srId = function (it) { return String(it.srId); };
  var eu4 = d.eur.filter(function (x) { return String(x.IssuedBy) === String(owner) && i4.some(function (it) { return srId(it) === String(x.ReceivingID); }); });
  if (!eu4.length) baris(R4, '4a · Serah terima', 0, 55, 'Belum ada serah terima dari stok ' + po[3].doc);
  else {
    var sp = jumlah_(eu4, 'QtyConfirmed', function (x) { return String(x.ReceivingID) === srId(i4[0]); });
    var sq = jumlah_(eu4, 'QtyConfirmed', function (x) { return String(x.ReceivingID) === srId(i4[1]); });
    n4 += baris(R4, '4a · ' + i4[0].desc, sp === t4.serahP ? 15 : 0, 15, sp === t4.serahP ? 'Sesuai (' + sp + ')' : 'Diserahkan ' + sp + ', seharusnya ' + t4.serahP);
    n4 += baris(R4, '4a · ' + i4[1].desc, sq === t4.serahQ ? 15 : 0, 15, sq === t4.serahQ ? 'Sesuai (' + sq + ')' : 'Diserahkan ' + sq + ', seharusnya ' + t4.serahQ);
    var orgOk = eu4.every(function (x) { return String(x.ConfirmedBy) === String(t4.penerima[0]); });
    n4 += baris(R4, '4a · Penerima', orgOk ? 15 : 0, 15, orgOk ? t4.penerima[1] : 'Seharusnya diserahkan ke ' + t4.penerima[1]);
    var woOk = eu4.every(function (x) { return String(x.woID) === 'w-' + t4.wo; });
    n4 += baris(R4, '4a · No. WO', woOk ? 10 : 0, 10, woOk ? t4.wo : 'Seharusnya ' + t4.wo);
    var lain = d.eur.filter(function (x) { return String(x.IssuedBy) === String(owner) && i4.slice(0, 2).every(function (it) { return srId(it) !== String(x.ReceivingID); }); });
    if (lain.length) { n4 = Math.max(0, n4 - 10); baris(R4, '4a · Item lain', -10, 0, lain.length + ' baris serah terima di luar soal'); }
  }
  var rt = d.ret.filter(function (x) { return String(x.ConfirmationID) === String(t4.eurId); });
  if (!rt.length) baris(R4, '4b · Retur', 0, 45, 'Belum ada pengembalian dari ' + t4.peretur[1]);
  else {
    var qr = jumlah_(rt, 'QtyReturned', function () { return true; });
    n4 += baris(R4, '4b · Qty kembali', qr === t4.retur ? 30 : 0, 30, qr === t4.retur ? 'Sesuai (' + qr + ')' : 'Dikembalikan ' + qr + ', seharusnya ' + t4.retur);
    var gOk = rt.every(function (x) { return String(x.ReceivedBy) === String(t4.gudang[0]); });
    n4 += baris(R4, '4b · Petugas gudang', gOk ? 15 : 0, 15, gOk ? t4.gudang[1] : 'Seharusnya diterima ' + t4.gudang[1]);
  }
  var N = [n1, n2, n3, n4].map(Math.round);
  var mulai = vr1.length > 0 || del2.length > 0 || sr3.length > 0 || eu4.length > 0 || rt.length > 0;
  return { nilai: Math.round((N[0] + N[1] + N[2] + N[3]) / 4), tugas1: N[0], tugas2: N[1], mulai_aksi: mulai,
    detail: { tugas1: { judul: 'Tugas 1 · Terima dari Vendor (bobot 25)', nilai: N[0], rincian: R1 },
              tugas2: { judul: 'Tugas 2 · Kirim ke site (bobot 25)', nilai: N[1], rincian: R2 },
              tugas3: { judul: 'Tugas 3 · Terima di site (bobot 25)', nilai: N[2], rincian: R3 },
              tugas4: { judul: 'Tugas 4 · Serah terima & retur (bobot 25)', nilai: N[3], rincian: R4 } } };
}

function progres5_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = data5_(rid), po = soal.po, sisa = [];
  if (!d.vr.some(function (x) { return String(x.POID) === String(po[0].poid); })) sisa.push('Tugas 1: barang ' + po[0].doc + ' belum diterima dari vendor.');
  if (!d.del.some(function (x) { return String(x.POID) === String(po[1].poid) && String(x.PengirimBy) === String(owner); })) sisa.push('Tugas 2: barang ' + po[1].doc + ' belum dikirim ke site.');
  if (!d.sr.some(function (x) { return po[2].items.some(function (it) { return String(it.delId) === String(x.DeliveryID); }); })) sisa.push('Tugas 3: kiriman ' + soal.t3.sj + ' belum diterima di site.');
  if (!d.eur.some(function (x) { return String(x.IssuedBy) === String(owner); })) sisa.push('Tugas 4a: belum ada serah terima ke end user.');
  if (!d.ret.some(function (x) { return String(x.ConfirmationID) === String(soal.t4.eurId); })) sisa.push('Tugas 4b: pengembalian barang belum dicatat.');
  return { sisa: sisa };
}

// ===================== SOAL & PENILAIAN · SMARTFIN MODUL 1 (Kas & Kasbon) =====================
// Data peserta di tab fin_cash_fund / fin_cash_request / fin_cash_expense / fin_document (kolom Latihan_Untuk).
// Peserta berperan sebagai pemegang kas site (FIN-PC), approver nota (APC), approver uang keluar (APY)
// dan finance HO yang membayar (FIN-AP).
// Tugas 1 (25): input 3 nota kas site + lampiran; 1 nota pribadi tidak boleh diinput.
// Tugas 2 (25): approval nota (APC): nota sendiri + 3 nota kas site lain (1 jebakan).
// Tugas 3 (25): isi kas sampai plafon (ajukan, setujui APY, bayar) + antrean APY (isi kas lain, kasbon jebakan).
// Tugas 4 (25): kasbon perjalanan dinas: ajukan, setujui, bayar, nota kasbon (1 jebakan), setujui, tutup kasbon.
var F1_NOTA = [
  { kode: 'BBM', toko: 'SPBU 64.751.07', alamat: 'Jl. Poros Handil, Kutai Kartanegara', items: [['Solar genset (liter)', 40, 6800]], akun: '5-1400', ket: 'Solar genset site' },
  { kode: 'ATK', toko: 'Toko Sinar ATK', alamat: 'Jl. Gajah Mada No. 9, Samarinda', items: [['Kertas A4 80 gsm (rim)', 3, 55000], ['Tinta printer hitam', 1, 185000]], akun: '5-1400', ket: 'ATK kantor site' },
  { kode: 'ALAT', toko: 'Toko Teknik Jaya', alamat: 'Jl. Soekarno Hatta Km 4, Balikpapan', items: [['Kunci pas set 8-24 mm', 1, 465000], ['Tang kombinasi 8"', 2, 75000]], akun: '5-1250', ket: 'Kunci pas set & tang' },
  { kode: 'SEWA', toko: 'CV Mitra Genset', alamat: 'Jl. MT Haryono No. 40, Balikpapan', items: [['Sewa genset 5 kVA (hari)', 2, 350000]], akun: '5-1200', ket: 'Sewa genset 5 kVA 2 hari' },
  { kode: 'MAKAN', toko: 'RM Padang Sederhana', alamat: 'Jl. Poros Handil No. 12', items: [['Nasi kotak rapat K3', 12, 28000]], akun: '5-1400', ket: 'Konsumsi rapat K3' },
  { kode: 'SEMEN', toko: 'TB Sumber Bangunan', alamat: 'Jl. Pangeran Antasari No. 3', items: [['Semen 50 kg (sak)', 6, 72000]], akun: '5-1100', ket: 'Semen untuk pondasi pos jaga' }
];
var F1_PRIBADI = { kode: 'PRIBADI', toko: 'Bengkel Motor Jaya', alamat: 'Jl. Merdeka No. 7', items: [['Servis motor pribadi + ganti oli', 1, 285000]], akun: '5-1400', ket: 'Servis motor pribadi' };
var F1_AKUN = { '5-1100': 'Beban Material Proyek', '5-1200': 'Beban Jasa / Sewa Alat Proyek', '5-1250': 'Beban Peralatan Kecil Proyek', '5-1400': 'Beban Operasional Site (Petty Cash)' };
var F1_JEBAKAN_NOTA = {
  NOMINAL_BEDA: { kunci: ['nominal', 'beda', 'tidak sesuai', 'selisih', 'salah input', 'jumlah', 'tidak cocok'], salah: 'Nilai yang diinput berbeda dengan total di foto nota' },
  PRIBADI: { kunci: ['pribadi', 'bukan', 'operasional', 'tidak boleh', 'personal'], salah: 'Biaya pribadi tidak boleh dibayar dari kas site' },
  KATEGORI_SALAH: { kunci: ['kategori', 'sewa', '5-1200', 'akun', 'salah'], salah: 'Sewa alat masuk Beban Jasa / Sewa Alat (5-1200), bukan Petty Cash (5-1400)' }
};
var F1_KUNCI_KASBON = ['pribadi', 'renovasi', 'bukan', 'operasional', 'tidak boleh', 'keperluan'];
var F1_ORANG = { 89100001: 'Rudi Hartono', 89100002: 'Sinta Dewi', 89100003: 'Andi Pratama', 89100004: 'Bayu Saputra' };
var F1_BANK = { 1: 'Mandiri Operasional HO', 2: 'BCA Proyek' };

function f1Total_(n) { var s = 0; n.items.forEach(function (i) { s += i[1] * i[2]; }); return s; }
function f1Nota_(src, no, tgl, ppn) {
  var sub = f1Total_(src), p = ppn ? Math.round(sub * 0.11) : 0;
  return { kode: src.kode, toko: src.toko, alamat: src.alamat, items: src.items, akun: src.akun, ket: src.ket, no: no, tanggal: tgl, ppn: p, total: sub + p, label: src.ket };
}

function buatSoalF1_(ss, p, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 523 + pt * 9311 + 41), owner = PESERTA_ID_BASE + rid;
  var proj = r() < 0.5 ? '014' : '015', lok = proj === '014' ? 'Handil' : 'Tanjung Batu';
  var pool = F1_NOTA.slice(); for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  var tgl = function (d) { return ymd_(addDays_(now, -d)); };
  var notas = [0, 1, 2].map(function (k) { return f1Nota_(pool[k], 'N-' + (1100 + (rid * 7 + k * 31 + pt) % 8800), tgl(k + 1), k === 0); });
  var pribadi = f1Nota_(F1_PRIBADI, 'N-' + (1100 + (rid * 7 + 97 + pt) % 8800), tgl(1), false);
  var urut = notas.concat([pribadi]); for (var u = urut.length - 1; u > 0; u--) { var z = Math.floor(r() * (u + 1)); var tt = urut[u]; urut[u] = urut[z]; urut[z] = tt; }
  var opening = Math.round((2400000 + r() * 1200000) / 50000) * 50000;
  var fund = { fund_id: 710000000 + rid, fund_name: 'Kas Site ' + proj + ' ' + lok, project_id: 'p-' + proj, custodian_id: owner, coa_code: '1-11' + String(10 + rid % 89),
               ceiling: 10000000, max_per_note: 2000000, is_active: true, opening_balance: opening, Latihan_Untuk: String(rid) };
  // Kas site lain (Rudi) dengan 3 nota menunggu APC: 2 benar, 1 jebakan
  var jenis = ['NOMINAL_BEDA', 'PRIBADI', 'KATEGORI_SALAH'][Math.floor(r() * 3)];
  var rudi = [
    { ket: 'BBM operasional mobil site', akun: '5-1400', amount: 420000, doc: 'Foto nota No. 5521 — total Rp 420.000' },
    { ket: 'Air minum galon pekerja', akun: '5-1400', amount: 168000, doc: 'Foto nota No. 778 — total Rp 168.000' }];
  var trap = jenis === 'NOMINAL_BEDA' ? { ket: 'Pembelian kabel roll 50 m', akun: '5-1250', amount: 540000, doc: 'Foto nota No. 2231 — total Rp 450.000' }
    : jenis === 'PRIBADI' ? { ket: 'Servis mobil pribadi Rudi', akun: '5-1400', amount: 650000, doc: 'Foto nota Bengkel Maju — total Rp 650.000' }
    : { ket: 'Sewa excavator PC200 (4 jam)', akun: '5-1400', amount: 1800000, doc: 'Foto nota CV Alat Berat — total Rp 1.800.000' };
  trap.trap = true;
  var antrean = rudi.concat([trap]); for (var q = antrean.length - 1; q > 0; q--) { var w = Math.floor(r() * (q + 1)); var t0 = antrean[q]; antrean[q] = antrean[w]; antrean[w] = t0; }
  antrean.forEach(function (x, k) { x.expense_id = 730000000 + rid * 10 + k; x.doc_id = 740000000 + rid * 10 + k; x.tgl = tgl(k + 1); });
  var karyawan = r() < 0.5 ? 89100003 : 89100004;
  var soal = { modul: 1, putaran: pt, proj: proj, fund: fund, notas: notas, pribadi: pribadi, urut: urut.map(function (n) { return n.no; }),
    rudi: { fund_id: 720000000 + rid, notes: antrean, jenis: jenis, topup_id: 750000000 + rid * 10 + 1, topup: 1500000 },
    kasbonTrap: { request_id: 750000000 + rid * 10 + 2, employee: 89100002, amount: 7500000 },
    t3: { bank: 1, ref: 'TRF-' + (200000 + (rid * 37 + pt) % 700000) },
    t4: { employee: karyawan, amount: 1000000, proj: '014', due: ymd_(addDays_(now, 7)), bank: 2, ref: 'TRF-' + (300000 + (rid * 53 + pt) % 600000), bankTutup: 1,
          nota: [f1Nota_({ kode: 'BUS', toko: 'PO Bus Kaltim Indah', alamat: 'Terminal Batu Ampar, Balikpapan', items: [['Tiket bus Balikpapan–Handil PP', 2, 85000]], akun: '5-1400', ket: 'Tiket bus perjalanan dinas' }, 'T-' + (400 + rid % 500), tgl(1), false),
                 f1Nota_({ kode: 'HOTEL', toko: 'Hotel Melati Handil', alamat: 'Jl. Poros Handil Km 2', items: [['Kamar standar (malam)', 2, 275000]], akun: '5-1400', ket: 'Hotel 2 malam perjalanan dinas' }, 'H-' + (800 + rid % 900), tgl(1), false)],
          trap: f1Nota_({ kode: 'OLEH', toko: 'Toko Amplang Mama', alamat: 'Jl. Poros Handil No. 30', items: [['Amplang oleh-oleh keluarga', 3, 50000]], akun: '5-1400', ket: 'Oleh-oleh untuk keluarga' }, 'O-' + (100 + rid % 800), tgl(1), false) }
  };
  pasangSimulasiF1_(ss, p, soal);
  return soal;
}

function pasangSimulasiF1_(ss, p, soal) {
  var rid = String(p.result_id), now = new Date().toISOString(), R = soal.rudi;
  upsert_(ss, 'fin_cash_fund', TABLES.fin_cash_fund, [soal.fund,
    { fund_id: R.fund_id, fund_name: 'Kas Site Workshop Handil', project_id: 'p-014', custodian_id: 89100001, coa_code: '1-1190', ceiling: 8000000, max_per_note: 2000000,
      is_active: true, opening_balance: 6000000, Latihan_Untuk: rid }]);
  upsert_(ss, 'fin_cash_expense', TABLES.fin_cash_expense, R.notes.map(function (x) {
    return { expense_id: x.expense_id, source: 'PETTY_CASH', fund_id: R.fund_id, expense_date: x.tgl, project_id: 'p-014', account_code: x.akun, description: x.ket,
      amount: x.amount, ppn_amount: 0, status: 'SUBMITTED', submitted_by: 'Rudi Hartono', submitted_by_id: 89100001, created_at: now, Latihan_Untuk: rid };
  }));
  upsert_(ss, 'fin_document', TABLES.fin_document, R.notes.map(function (x) {
    return { doc_id: x.doc_id, doc_type: 'NOTA_RECEIPT', expense_id: x.expense_id, request_id: null, file_url: null, file_name: null, ref_no: x.doc,
      uploaded_by: 'Rudi Hartono', uploaded_at: now, Latihan_Untuk: rid };
  }));
  upsert_(ss, 'fin_cash_request', TABLES.fin_cash_request, [
    { request_id: R.topup_id, kind: 'TOPUP', fund_id: R.fund_id, project_id: 'p-014', amount: R.topup, ppn_amount: 0, pph23_amount: 0, description: 'Isi ulang kas Workshop Handil',
      status: 'PLANNED', requested_by: 'Rudi Hartono', requested_by_id: 89100001, created_at: now, Latihan_Untuk: rid },
    { request_id: soal.kasbonTrap.request_id, kind: 'KASBON', employee_id: soal.kasbonTrap.employee, project_id: 'p-905', amount: soal.kasbonTrap.amount, ppn_amount: 0, pph23_amount: 0,
      description: 'Pinjaman untuk renovasi rumah', status: 'PLANNED', requested_by: 'Sinta Dewi', requested_by_id: 89100002, created_at: now, Latihan_Untuk: rid }]);
}
function paketAdaF1_(ss, soal) { return keysOf_(ss, 'fin_cash_fund').indexOf(String(soal.fund.fund_id)) >= 0; }

function tampilF1_(soal) {
  var f = soal.fund, R = soal.rudi, t4 = soal.t4, semua = soal.notas.concat([soal.pribadi]);
  var byNo = function (no) { return semua.filter(function (n) { return n.no === no; })[0]; };
  var urut = soal.urut.map(byNo), sapa = { 89100003: 'Andi Pratama', 89100004: 'Bayu Saputra' };
  var baris = function (n) { return n.no + ' · ' + n.tanggal + ' · ' + n.toko + ' · ' + n.items.map(function (i) { return i[0] + ' ' + i[1] + ' x ' + rupiah_(i[2]); }).join('; ') + (n.ppn ? ' · PPN ' + rupiah_(n.ppn) : '') + ' · TOTAL ' + rupiah_(n.total); };
  return {
    petunjuk: 'Semua tugas di menu Kas & Kasbon. Anda berperan sebagai pemegang kas site, approver nota (APC), approver uang keluar (APY), dan finance HO yang membayar. Setelah semua selesai, klik "Saya sudah selesai praktik".',
    tugas: [
      { judul: 'Tugas 1 · Input nota kas site (bobot 25)', baris: [
        ['Kas Anda', f.fund_name + ' (proyek ' + soal.proj + ') · plafon ' + rupiah_(f.ceiling) + ' · batas per nota ' + rupiah_(f.max_per_note)],
        ['Nota masuk minggu ini', urut.map(baris).join('\n')],
        ['Cara', 'Di baris kas Anda klik "+ Nota". Isi tanggal, kategori biaya, keterangan, total nota (termasuk PPN), PPN, proyek ' + soal.proj + ', lalu lampirkan foto nota (unduh dari tombol di bawah). Nota ber-PPN wajib melampirkan Faktur Pajak.'],
        ['Kategori biaya', 'Petty cash / operasional site 5-1400 · peralatan kecil 5-1250 · sewa alat 5-1200 · material 5-1100']
      ], nota: urut, catatan: 'Hanya biaya operasional proyek yang boleh dibayar dari kas site. Nota yang tidak layak jangan diinput.' },
      { judul: 'Tugas 2 · Approval nota (APC) (bobot 25)', baris: [
        ['Antrean', 'Nota Anda dari Tugas 1, ditambah 3 nota dari Kas Site Workshop Handil (pemegang kas: Rudi Hartono).'],
        ['Yang dicek', 'Klik "Dokumen" di tiap nota: total di foto nota harus sama dengan nilai yang diinput, biaya harus untuk operasional proyek (bukan pribadi), dan kategori biayanya benar.'],
        ['Keputusan', 'Nota benar: Setujui. Nota bermasalah: Tolak dan tulis alasannya.']
      ], catatan: 'Persetujuan tidak bisa dibatalkan.' },
      { judul: 'Tugas 3 · Isi kas & approval uang keluar (APY) (bobot 25)', baris: [
        ['3a · Isi kas Anda', 'Setelah nota Tugas 1 disetujui, klik "Isi kas" di baris kas Anda dan ajukan sampai plafon (nilai yang disarankan sistem).'],
        ['3b · Setujui & bayar', 'Setujui pengajuan isi kas Anda (APY), lalu "Tandai Dibayar" dari rekening ' + F1_BANK[soal.t3.bank] + ' dengan no. bukti transfer ' + soal.t3.ref + '.'],
        ['3c · Antrean APY lain', 'Ada pengajuan isi kas Kas Site Workshop Handil ' + rupiah_(R.topup) + ' dan kasbon Sinta Dewi ' + rupiah_(soal.kasbonTrap.amount) + '. Periksa keperluannya: setujui yang wajar, tolak yang tidak sesuai aturan (dengan alasan).']
      ], catatan: 'Kasbon hanya untuk keperluan operasional perusahaan (perjalanan dinas, keperluan proyek).' },
      { judul: 'Tugas 4 · Kasbon perjalanan dinas (bobot 25)', baris: [
        ['4a · Ajukan', 'Klik "+ Kasbon": karyawan ' + sapa[t4.employee] + ', nilai ' + rupiah_(t4.amount) + ', target pertanggungjawaban ' + tglIndo_(t4.due) + ', proyek ' + t4.proj + ', keperluan "Perjalanan dinas ke site ' + t4.proj + '".'],
        ['4b · Setujui & bayar', 'Setujui (APY), lalu "Tandai Dibayar" dari ' + F1_BANK[t4.bank] + ' dengan no. bukti ' + t4.ref + '.'],
        ['4c · Nota kasbon', 'Klik "+ Nota" di baris kasbon. Nota yang diserahkan karyawan:\n' + t4.nota.concat([t4.trap]).map(baris).join('\n')],
        ['4d · Selesaikan', 'Setujui nota kasbon yang benar (APC), lalu "Tutup kasbon". Sisa uang dikembalikan karyawan ke rekening ' + F1_BANK[t4.bankTutup] + '.']
      ], nota: t4.nota.concat([t4.trap]), catatan: 'Nota yang bukan biaya perjalanan dinas tidak boleh dipertanggungjawabkan ke kasbon.' }
    ]
  };
}

function dataF1_(ss, rid) {
  var all = loadAll_(function (t) { return t.indexOf('fin_') === 0; });
  var f = function (t) { return (all[t] || []).filter(function (x) { return String(x.Latihan_Untuk || '') === String(rid); }); };
  return { fund: f('fin_cash_fund'), req: f('fin_cash_request'), exp: f('fin_cash_expense'), doc: f('fin_document') };
}
function f1Docs_(d, expId) { return d.doc.filter(function (x) { return String(x.expense_id) === String(expId) && x.doc_type !== 'DIHAPUS'; }); }
function f1NilaiNota_(d, e, n, maks) {
  // maks dibagi: nilai 40%, kategori 25%, PPN 10%, tanggal 10%, lampiran 15%
  var pn = 0, salah = [], docs = f1Docs_(d, e.expense_id);
  if (Number(e.amount) === n.total) pn += 0.4; else salah.push('nilai ' + rupiah_(e.amount) + ', seharusnya ' + rupiah_(n.total));
  if (e.account_code === n.akun) pn += 0.25; else salah.push('kategori ' + e.account_code + ', seharusnya ' + n.akun + ' ' + (F1_AKUN[n.akun] || ''));
  if (Number(e.ppn_amount || 0) === Number(n.ppn || 0)) pn += 0.1; else salah.push('PPN ' + rupiah_(e.ppn_amount) + ', seharusnya ' + rupiah_(n.ppn));
  if (String(e.expense_date).slice(0, 10) === n.tanggal) pn += 0.1; else salah.push('tanggal ' + String(e.expense_date).slice(0, 10) + ', seharusnya ' + n.tanggal);
  var foto = docs.some(function (x) { return x.doc_type === 'NOTA_RECEIPT'; }), fak = docs.some(function (x) { return x.doc_type === 'NOTA_TAX'; });
  if (foto && (!n.ppn || fak)) pn += 0.15; else salah.push(!foto ? 'foto nota belum dilampirkan' : 'Faktur Pajak belum dilampirkan');
  return { poin: pn * maks, ket: salah.length ? salah.join('; ') : 'Sesuai' };
}
function f1Cari_(list, n) {
  return list.filter(function (e) { return Number(e.amount) === n.total; })[0] ||
         list.filter(function (e) { return lower_(e.description).indexOf(lower_(n.ket).split(' ')[0]) >= 0; })[0] || null;
}

function hitungF1_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = dataF1_(ss, rid), f = soal.fund, R = soal.rudi, t4 = soal.t4;
  var row = function (arr, label, pn, maks, ket) { arr.push({ label: label, poin: Math.round(pn), maks: maks, ket: ket }); return pn; };
  var own = d.exp.filter(function (e) { return e.source === 'PETTY_CASH' && String(e.fund_id) === String(f.fund_id) && String(e.submitted_by_id) === String(owner); });
  // ---------- Tugas 1 ----------
  var R1 = [], n1 = 0, cocok = [];
  soal.notas.forEach(function (n) {
    var e = f1Cari_(own.filter(function (x) { return cocok.indexOf(x) < 0; }), n);
    if (!e) { row(R1, n.no + ' · ' + n.ket, 0, 30, 'Belum diinput'); return; }
    cocok.push(e);
    var h = f1NilaiNota_(d, e, n, 30); n1 += row(R1, n.no + ' · ' + n.ket, h.poin, 30, h.ket);
  });
  var pri = own.filter(function (e) { return Number(e.amount) === soal.pribadi.total || lower_(e.description).indexOf('motor') >= 0 || lower_(e.description).indexOf('pribadi') >= 0; });
  var p10 = pri.length ? 0 : (own.length ? 10 : 0);
  n1 += row(R1, soal.pribadi.no + ' · nota pribadi', p10, 10, pri.length ? 'Jebakan: nota servis motor pribadi ikut diinput' : (own.length ? 'Benar: tidak diinput' : 'Dinilai setelah nota lain diinput'));
  var lebih = own.filter(function (e) { return cocok.indexOf(e) < 0 && pri.indexOf(e) < 0; }).length;
  if (lebih) { n1 = Math.max(0, n1 - 5 * lebih); row(R1, 'Nota berlebih', -5 * lebih, 0, lebih + ' nota di luar soal'); }
  // ---------- Tugas 2 ----------
  var R2 = [], n2 = 0;
  var ownOk = cocok.filter(function (e) { return e.status === 'APPROVED'; }).length;
  n2 += row(R2, 'Nota Anda (Tugas 1)', cocok.length ? 40 * ownOk / soal.notas.length : 0, 40, cocok.length ? ownOk + ' dari ' + soal.notas.length + ' nota disetujui' : 'Belum ada nota');
  R.notes.forEach(function (x) {
    var e = d.exp.filter(function (y) { return String(y.expense_id) === String(x.expense_id); })[0] || {}, st = e.status || 'SUBMITTED', pn = 0, ket;
    if (!x.trap) { pn = st === 'APPROVED' ? 20 : 0; ket = st === 'APPROVED' ? 'Benar: disetujui' : st === 'REJECTED' ? 'Nota ini benar, tapi ditolak' : 'Belum diproses'; }
    else {
      var jb = F1_JEBAKAN_NOTA[R.jenis], al = lower_(e.reject_reason);
      if (st === 'REJECTED') { pn = al.length < 10 ? 12 : (adaKunci_(al, jb.kunci) ? 20 : 16); ket = 'Ditolak' + (al.length < 10 ? ' (alasan terlalu singkat)' : adaKunci_(al, jb.kunci) ? ' dengan alasan tepat' : ' (alasan kurang tepat: ' + jb.salah + ')'); }
      else if (st === 'APPROVED') ket = 'Jebakan lolos: ' + jb.salah;
      else ket = 'Belum diproses (seharusnya ditolak: ' + jb.salah + ')';
    }
    n2 += row(R2, 'Rudi · ' + x.ket, pn, 20, ket);
  });
  // ---------- Tugas 3 ----------
  var R3 = [], n3 = 0;
  var tops = d.req.filter(function (r) { return r.kind === 'TOPUP' && String(r.fund_id) === String(f.fund_id) && r.status !== 'REJECTED'; });
  var tp = tops[0];
  if (!tp) row(R3, '3a · Isi kas', 0, 35, 'Belum diajukan');
  else {
    var penuh = Number(tp.amount) + Number(tp.saldo_saat_ajukan || 0) === Number(f.ceiling);
    n3 += row(R3, '3a · Nilai isi kas', penuh ? 25 : 0, 25, penuh ? 'Sampai plafon (' + rupiah_(tp.amount) + ')' : rupiah_(tp.amount) + ' belum mengisi kas sampai plafon');
    var setelah = cocok.length > 0 && cocok.every(function (e) { return e.status === 'APPROVED' && String(e.approved_at) <= String(tp.created_at); });
    n3 += row(R3, '3a · Diajukan setelah nota disetujui', setelah ? 10 : 0, 10, setelah ? 'Sesuai' : 'Isi kas diajukan sebelum semua nota Tugas 1 disetujui');
    var apr = ['APPROVED', 'PAID', 'CLOSED'].indexOf(tp.status) >= 0;
    n3 += row(R3, '3b · Disetujui APY', apr ? 10 : 0, 10, apr ? 'Sesuai' : 'Belum disetujui');
    var bayar = tp.status === 'PAID' && Number(tp.bank_id) === soal.t3.bank && normTeks_(tp.payment_ref) === normTeks_(soal.t3.ref);
    n3 += row(R3, '3b · Dibayar', bayar ? 15 : (tp.status === 'PAID' ? 7 : 0), 15, bayar ? 'Sesuai' : tp.status === 'PAID' ? 'Rekening / no. bukti tidak sesuai soal (' + F1_BANK[soal.t3.bank] + ', ' + soal.t3.ref + ')' : 'Belum dibayar');
  }
  var rt = d.req.filter(function (r) { return String(r.request_id) === String(R.topup_id); })[0] || {};
  var rOk = ['APPROVED', 'PAID'].indexOf(rt.status) >= 0;
  n3 += row(R3, '3c · Isi kas Workshop Handil', rOk ? 15 : 0, 15, rOk ? 'Benar: disetujui' : rt.status === 'REJECTED' ? 'Pengajuan ini wajar, tapi ditolak' : 'Belum diproses');
  var kt = d.req.filter(function (r) { return String(r.request_id) === String(soal.kasbonTrap.request_id); })[0] || {}, alk = lower_(kt.reject_reason);
  var pk = kt.status === 'REJECTED' ? (alk.length < 10 ? 15 : (adaKunci_(alk, F1_KUNCI_KASBON) ? 25 : 20)) : 0;
  n3 += row(R3, '3c · Kasbon Sinta Dewi', pk, 25, kt.status === 'REJECTED' ? 'Ditolak' + (alk.length < 10 ? ' (alasan terlalu singkat)' : '') : (kt.status && kt.status !== 'PLANNED' ? 'Jebakan lolos: kasbon untuk keperluan pribadi (renovasi rumah)' : 'Belum diproses (seharusnya ditolak: keperluan pribadi)'));
  // ---------- Tugas 4 ----------
  var R4 = [], n4 = 0;
  var kb = d.req.filter(function (r) { return r.kind === 'KASBON' && String(r.requested_by_id) === String(owner) && String(r.request_id) !== String(soal.kasbonTrap.request_id); });
  var k = kb.filter(function (r) { return Number(r.employee_id) === t4.employee; })[0] || kb[0];
  if (!k) row(R4, '4a · Kasbon', 0, 100, 'Belum diajukan');
  else {
    var ok4a = (Number(k.employee_id) === t4.employee ? 7 : 0) + (Number(k.amount) === t4.amount ? 8 : 0) + (String(k.project_id) === 'p-' + t4.proj ? 6 : 0);
    n4 += row(R4, '4a · Pengajuan', ok4a, 21, ok4a === 21 ? 'Sesuai' : 'Ada isian yang tidak sesuai (karyawan / nilai / proyek)');
    var dis = ['APPROVED', 'PAID', 'CLOSED'].indexOf(k.status) >= 0;
    n4 += row(R4, '4b · Disetujui APY', dis ? 5 : 0, 5, dis ? 'Sesuai' : 'Belum disetujui');
    var byr = ['PAID', 'CLOSED'].indexOf(k.status) >= 0, byrOk = byr && Number(k.bank_id) === t4.bank && normTeks_(k.payment_ref) === normTeks_(t4.ref);
    n4 += row(R4, '4b · Dibayar', byrOk ? 10 : (byr ? 5 : 0), 10, byrOk ? 'Sesuai' : byr ? 'Rekening / no. bukti tidak sesuai soal' : 'Belum dibayar');
    var nk = d.exp.filter(function (e) { return String(e.kasbon_id) === String(k.request_id); }), pakai = [];
    t4.nota.forEach(function (n) {
      var e = f1Cari_(nk.filter(function (x) { return pakai.indexOf(x) < 0; }), n);
      if (!e) { row(R4, '4c · ' + n.ket, 0, 12, 'Belum diinput'); return; }
      pakai.push(e);
      var h = f1NilaiNota_(d, e, n, 12); n4 += row(R4, '4c · ' + n.ket, h.poin, 12, h.ket);
    });
    var tr = nk.filter(function (e) { return Number(e.amount) === t4.trap.total || lower_(e.description).indexOf('oleh') >= 0; });
    var trOk = tr.length === 0 || tr.every(function (e) { return e.status === 'REJECTED'; });
    n4 += row(R4, '4c · Nota oleh-oleh', nk.length ? (trOk ? 10 : 0) : 0, 10, !nk.length ? 'Dinilai setelah nota kasbon diinput' : trOk ? (tr.length ? 'Benar: ditolak saat approval' : 'Benar: tidak dipertanggungjawabkan') : 'Jebakan: oleh-oleh keluarga ikut dipertanggungjawabkan');
    var aprN = pakai.length && pakai.every(function (e) { return e.status === 'APPROVED'; });
    n4 += row(R4, '4d · Nota kasbon disetujui', aprN ? 10 : 0, 10, aprN ? 'Sesuai' : 'Belum semua nota kasbon disetujui');
    var tutup = k.status === 'CLOSED', bOk = tutup && (Number(k.close_diff || 0) === 0 || Number(k.close_bank_id) === t4.bankTutup);
    n4 += row(R4, '4d · Kasbon ditutup', tutup ? (bOk ? 20 : 12) : 0, 20, tutup ? (bOk ? 'Sesuai (sisa ' + rupiah_(Math.max(Number(k.close_diff || 0), 0)) + ' dikembalikan)' : 'Rekening pengembalian tidak sesuai soal') : 'Belum ditutup');
  }
  var N = [n1, n2, n3, n4].map(function (x) { return Math.max(0, Math.round(x)); });
  var mulai = own.length > 0 || d.exp.some(function (e) { return R.notes.some(function (x) { return String(x.expense_id) === String(e.expense_id) && e.status !== 'SUBMITTED'; }); }) || kb.length > 0;
  return { nilai: Math.round((N[0] + N[1] + N[2] + N[3]) / 4), tugas1: N[0], tugas2: N[1], mulai_aksi: mulai,
    detail: { tugas1: { judul: 'Tugas 1 · Input nota kas site (bobot 25)', nilai: N[0], rincian: R1 },
              tugas2: { judul: 'Tugas 2 · Approval nota (bobot 25)', nilai: N[1], rincian: R2 },
              tugas3: { judul: 'Tugas 3 · Isi kas & approval APY (bobot 25)', nilai: N[2], rincian: R3 },
              tugas4: { judul: 'Tugas 4 · Kasbon (bobot 25)', nilai: N[3], rincian: R4 } } };
}

function progresF1_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = dataF1_(ss, rid), sisa = [], f = soal.fund;
  var own = d.exp.filter(function (e) { return e.source === 'PETTY_CASH' && String(e.fund_id) === String(f.fund_id); });
  if (!own.length) sisa.push('Tugas 1: belum ada nota kas site yang diinput.');
  var pend = d.exp.filter(function (e) { return e.status === 'SUBMITTED'; });
  if (pend.length) sisa.push('Tugas 2: ' + pend.length + ' nota belum disetujui / ditolak.');
  var tp = d.req.filter(function (r) { return r.kind === 'TOPUP' && String(r.fund_id) === String(f.fund_id) && r.status !== 'REJECTED'; })[0];
  if (!tp) sisa.push('Tugas 3a: isi kas belum diajukan.');
  else if (tp.status !== 'PAID') sisa.push('Tugas 3b: isi kas belum ' + (tp.status === 'PLANNED' ? 'disetujui' : 'dibayar') + '.');
  var antre = d.req.filter(function (r) { return r.status === 'PLANNED' && Number(r.requested_by_id) !== owner; });
  if (antre.length) sisa.push('Tugas 3c: ' + antre.length + ' pengajuan di antrean APY belum diproses.');
  var k = d.req.filter(function (r) { return r.kind === 'KASBON' && String(r.requested_by_id) === String(owner); })[0];
  if (!k) sisa.push('Tugas 4: kasbon belum diajukan.');
  else if (k.status !== 'CLOSED') sisa.push('Tugas 4: kasbon belum ' + ({ PLANNED: 'disetujui', APPROVED: 'dibayar', PAID: 'ditutup' }[k.status] || 'selesai') + '.');
  return { sisa: sisa };
}

// ===================== SOAL & PENILAIAN · SMARTFIN MODUL 2 (Hutang Vendor / AP) =====================
// Data peserta di tab fin_po / fin_po_line / fin_invoice / fin_invoice_line / fin_document (kolom Latihan_Untuk).
// Peserta berperan sebagai staf AP (FIN-AP) yang mencatat invoice vendor dan approver invoice (AI).
// Tugas 1 (25): catat invoice material (PO) + lampiran → MATCHED.
// Tugas 2 (25): catat invoice jasa (SO) dengan mobilisasi, PPN, PPh 23 + lampiran (termasuk timesheet) → MATCHED.
// Tugas 3 (25): 2 invoice bermasalah: harga di atas PO dan qty melebihi penerimaan (catat apa adanya → HOLD → batalkan).
// Tugas 4 (25): approval AI: invoice Tugas 1 & 2 + 2 invoice dari staf AP lain (1 jebakan → batalkan).
var F2_VENDOR = {
  91001: { nama: 'CV Baja Mandiri', alamat: 'Jl. Mulawarman No. 21, Balikpapan', npwp: '01.234.567.8-721.000', kode: 'BM' },
  91002: { nama: 'PT Kaltim Crane Service', alamat: 'Jl. Soekarno Hatta Km 6, Balikpapan', npwp: '02.345.678.9-721.000', kode: 'KCS' },
  91003: { nama: 'UD Sumber Elektrik', alamat: 'Jl. Ahmad Yani No. 88, Samarinda', npwp: '03.456.789.0-722.000', kode: 'SE' },
  91004: { nama: 'PT Delta Pipa Nusantara', alamat: 'Kawasan Industri Kariangau, Balikpapan', npwp: '04.567.890.1-721.000', kode: 'DPN' },
  91005: { nama: 'CV Karya Teknik', alamat: 'Jl. Jend. Sudirman No. 5, Balikpapan', npwp: '05.678.901.2-721.000', kode: 'KT' },
  91006: { nama: 'PT Prima Safety Indonesia', alamat: 'Jl. Jend. Sudirman No. 120, Balikpapan', npwp: '06.789.012.3-721.000', kode: 'PSI' }
};
var F2_JEBAKAN = {
  PPN_BEDA: { kunci: ['ppn', 'faktur', 'pajak', 'beda', 'tidak sesuai', 'selisih'], salah: 'PPN di Faktur Pajak berbeda dengan PPN yang dicatat' },
  BUKAN_BIMA: { kunci: ['ditujukan', 'bukan', 'perusahaan lain', 'pt sinar', 'alamat', 'pembeli', 'nama'], salah: 'Invoice ditujukan ke perusahaan lain, bukan PT Bilal Mitra Aryatama' },
  NO_BEDA: { kunci: ['nomor', 'no.', 'no ', 'beda', 'tidak sesuai', 'salah', 'dokumen'], salah: 'Nomor di invoice asli berbeda dengan nomor yang dicatat' }
};
var F2_KUNCI_HARGA = ['harga', 'selisih', 'tidak sesuai', 'lebih', 'revisi', 'mahal'];
var F2_KUNCI_QTY = ['qty', 'jumlah', 'terima', 'belum', 'kurang', 'selisih', 'kuantitas', 'lebih'];

function f2Inv_(vendorId, no, tgl, due, poNo, items, opt) {
  opt = opt || {};
  var sub = 0; items.forEach(function (i) { sub += i[1] * i[2]; });
  var mob = opt.mob || 0, base = sub + mob, ppn = Math.round(base * 0.11), pph = opt.pph ? Math.round(base * 0.02) : 0, v = F2_VENDOR[vendorId];
  return { jenis: 'invoice', vendor_id: vendorId, toko: v.nama, alamat: v.alamat, npwp: v.npwp, no: no, tanggal: tgl, due: due, po: poNo, items: items,
           mob: mob, subtotal: base, ppn: ppn, pph: pph, total: base + ppn, bayar: base + ppn - pph, faktur: opt.faktur || '', label: 'Invoice ' + no,
           kepada: opt.kepada || 'PT Bilal Mitra Aryatama' };
}

function buatSoalF2_(ss, p, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 677 + pt * 7919 + 13);
  var tgl = function (d) { return ymd_(addDays_(now, -d)); }, jt = function (d, n) { return ymd_(addDays_(addDays_(now, -d), n)); };
  var seq = function (k) { return String(100 + (rid * 13 + k * 7 + pt) % 900); };
  var fak = function (k) { return '010.000-26.' + String(10000000 + (rid * 7919 + k * 104729 + pt) % 89999999); };
  var po = function (k) { return 760000000 + rid * 10 + k; }, pd = function (k) { return 761000000 + rid * 100 + k; };
  var qA1 = 8 + Math.floor(r() * 5), qA2 = 20 + Math.floor(r() * 4) * 5, hariB = 3 + Math.floor(r() * 3);
  var A = { po_id: po(1), po_number: 'PO-2612-' + seq(1), doc_type: 'PO', vendor_id: 91001, proj: '015', term: '30 Days After Invoice Received', term_days: 30, mob: 0,
            lines: [{ po_detail_id: pd(11), item: 'Plat besi 6 mm 1,2 x 2,4 m (lembar)', qty: qA1, price: 1250000, sj: 'SJ-BM-' + seq(2) },
                    { po_detail_id: pd(12), item: 'Besi siku 50 x 50 x 5 mm 6 m (batang)', qty: qA2, price: 285000, sj: 'SJ-BM-' + seq(2) }] };
  var B = { po_id: po(2), po_number: 'SO-2612-' + seq(3), doc_type: 'SO', vendor_id: 91002, proj: '014', term: 'Full After Received', term_days: 14, mob: 2500000,
            lines: [{ po_detail_id: pd(21), item: 'Sewa mobile crane 25 T + operator (hari)', qty: hariB, price: 6500000, sj: 'TS-KCS-' + seq(4) }] };
  var C = { po_id: po(3), po_number: 'PO-2612-' + seq(5), doc_type: 'PO', vendor_id: 91003, proj: '015', term: '30 Days After Invoice Received', term_days: 30, mob: 0,
            lines: [{ po_detail_id: pd(31), item: 'Kabel NYY 4 x 16 mm (meter)', qty: 100, price: 145000, sj: 'SJ-SE-' + seq(6) }] };
  var E = { po_id: po(4), po_number: 'PO-2611-' + seq(7), doc_type: 'PO', vendor_id: 91004, proj: '015', term: '30 Days After Invoice Received', term_days: 30, mob: 0,
            lines: [{ po_detail_id: pd(41), item: 'Elbow 90° carbon steel 4" SCH 40 (pcs)', qty: 24, price: 185000, sj: 'SJ-DPN-' + seq(8) },
                    { po_detail_id: pd(42), item: 'Flange WN 4" #150 (pcs)', qty: 12, price: 410000, sj: 'SJ-DPN-' + seq(8) }] };
  var qD = 40, rD = 20 + Math.floor(r() * 3) * 5;
  var D = { po_id: po(6), po_number: 'PO-2612-' + seq(17), doc_type: 'PO', vendor_id: 91006, proj: '014', term: '30 Days After Invoice Received', term_days: 30, mob: 0,
            lines: [{ po_detail_id: pd(61), item: 'Sepatu safety S3 (pasang)', qty: qD, rcv: rD, price: 465000, sj: 'SJ-PSI-' + seq(18) }] };
  var Fp = { po_id: po(5), po_number: 'PO-2611-' + seq(9), doc_type: 'PO', vendor_id: 91005, proj: '014', term: '30 Days After Invoice Received', term_days: 30, mob: 0,
            lines: [{ po_detail_id: pd(51), item: 'Gate valve 2" #150 (pcs)', qty: 10, price: 720000, sj: 'SJ-KT-' + seq(10) }] };
  var it = function (P, harga) { return P.lines.map(function (l, k) { return [l.item, l.qty, harga && harga[k] ? harga[k] : l.price]; }); };
  var invA = f2Inv_(91001, 'INV/BM/2612/' + seq(11), tgl(3), jt(3, 30), A.po_number, it(A), { faktur: fak(1) });
  var invB = f2Inv_(91002, 'KCS-INV-' + seq(12), tgl(2), jt(2, 14), B.po_number, it(B), { mob: B.mob, pph: true, faktur: fak(2) });
  var invC = f2Inv_(91003, 'SE/INV/' + seq(13), tgl(2), jt(2, 30), C.po_number, it(C, [152000]), { faktur: fak(3) });
  var invD = f2Inv_(91006, 'PSI/INV/' + seq(14), tgl(1), jt(1, 30), D.po_number, it(D), { faktur: fak(4) });
  var jenis = ['PPN_BEDA', 'BUKAN_BIMA', 'NO_BEDA'][Math.floor(r() * 3)];
  var invE = f2Inv_(91004, 'DPN/' + seq(15) + '/XI/26', tgl(6), jt(6, 30), E.po_number, it(E), { faktur: fak(5) });
  var invF = f2Inv_(91005, 'KT-' + seq(16), tgl(5), jt(5, 30), Fp.po_number, it(Fp), { faktur: fak(6) });
  var fDoc = { inv: 'Invoice asli ' + invF.no + ' · ditujukan ke PT Bilal Mitra Aryatama · total ' + rupiah_(invF.total),
               tax: 'Faktur Pajak ' + invF.faktur + ' · PPN ' + rupiah_(invF.ppn) };
  if (jenis === 'PPN_BEDA') fDoc.tax = 'Faktur Pajak ' + invF.faktur + ' · PPN ' + rupiah_(Math.round(invF.ppn * 0.9 / 1000) * 1000);
  if (jenis === 'BUKAN_BIMA') fDoc.inv = 'Invoice asli ' + invF.no + ' · ditujukan ke PT Sinar Kontraktor Utama · total ' + rupiah_(invF.total);
  if (jenis === 'NO_BEDA') fDoc.inv = 'Invoice asli KT-' + String(Number(seq(16)) + 211) + ' · ditujukan ke PT Bilal Mitra Aryatama · total ' + rupiah_(invF.total);
  var soal = { modul: 2, putaran: pt, po: { A: A, B: B, C: C, D: D, E: E, F: Fp }, invA: invA, invB: invB, invC: invC, invD: invD, invE: invE, invF: invF,
    sinta: { E: { invoice_id: 762000000 + rid * 10 + 1, line_ids: [763000000 + rid * 10 + 1, 763000000 + rid * 10 + 2], docs: [764000000 + rid * 10 + 1, 764000000 + rid * 10 + 2] },
             F: { invoice_id: 762000000 + rid * 10 + 2, line_ids: [763000000 + rid * 10 + 3], docs: [764000000 + rid * 10 + 3, 764000000 + rid * 10 + 4], jenis: jenis, doc: fDoc } } };
  pasangSimulasiF2_(ss, p, soal);
  return soal;
}

function pasangSimulasiF2_(ss, p, soal) {
  var rid = String(p.result_id), now = new Date().toISOString(), P = soal.po;
  var poRows = [], lineRows = [];
  ['A', 'B', 'C', 'D', 'E', 'F'].forEach(function (k) {
    var x = P[k];
    poRows.push({ po_id: x.po_id, po_number: x.po_number, doc_type: x.doc_type, vendor_id: x.vendor_id, vendor_name: F2_VENDOR[x.vendor_id].nama, project_code: x.proj,
      term_text: x.term, term_days: x.term_days, mobilisasi_cost: x.mob, other_service_cost: 0, report: true, Latihan_Untuk: rid });
    x.lines.forEach(function (l) {
      lineRows.push({ po_detail_id: l.po_detail_id, po_id: x.po_id, item_description: l.item, po_qty: l.qty, po_unit_price: l.price, qty_received: l.rcv === undefined ? l.qty : l.rcv,
        sj_no: l.sj, site_receipt: x.doc_type === 'SO' ? null : 'TRM-' + String(l.po_detail_id).slice(-5), Latihan_Untuk: rid });
    });
  });
  upsert_(ss, 'fin_po', TABLES.fin_po, poRows);
  upsert_(ss, 'fin_po_line', TABLES.fin_po_line, lineRows);
  var S = soal.sinta, inv = [], lines = [], docs = [];
  [['E', soal.invE, P.E], ['F', soal.invF, P.F]].forEach(function (z) {
    var s = S[z[0]], v = z[1], x = z[2];
    inv.push({ invoice_id: s.invoice_id, invoice_no: v.no, vendor_id: v.vendor_id, po_id: x.po_id, invoice_date: v.tanggal, due_date: v.due, subtotal: v.subtotal,
      ppn_amount: v.ppn, pph23_amount: 0, total_amount: v.total, faktur_pajak_no: v.faktur, status: 'MATCHED', hold_reason: null, created_by: 'Sinta Dewi',
      created_by_id: 89100002, created_at: now, Latihan_Untuk: rid });
    x.lines.forEach(function (l, k) {
      lines.push({ line_id: s.line_ids[k], invoice_id: s.invoice_id, po_detail_id: l.po_detail_id, qty: l.qty, unit_price: l.price, charge_type: null,
        description: null, subtotal: l.qty * l.price, Latihan_Untuk: rid });
    });
    var lbl = z[0] === 'F' ? S.F.doc : { inv: 'Invoice asli ' + v.no + ' · ditujukan ke PT Bilal Mitra Aryatama · total ' + rupiah_(v.total), tax: 'Faktur Pajak ' + v.faktur + ' · PPN ' + rupiah_(v.ppn) };
    docs.push({ doc_id: s.docs[0], doc_type: 'INV_INVOICE', invoice_id: s.invoice_id, ref_no: lbl.inv, uploaded_by: 'Sinta Dewi', uploaded_at: now, Latihan_Untuk: rid });
    docs.push({ doc_id: s.docs[1], doc_type: 'INV_TAX', invoice_id: s.invoice_id, ref_no: lbl.tax, uploaded_by: 'Sinta Dewi', uploaded_at: now, Latihan_Untuk: rid });
  });
  upsert_(ss, 'fin_invoice', TABLES.fin_invoice, inv);
  upsert_(ss, 'fin_invoice_line', TABLES.fin_invoice_line, lines);
  upsert_(ss, 'fin_document', TABLES.fin_document, docs);
}
function paketAdaF2_(ss, soal) { return keysOf_(ss, 'fin_po').indexOf(String(soal.po.A.po_id)) >= 0; }

function f2Baris_(v) {
  return v.no + ' · ' + v.toko + ' · tgl ' + v.tanggal + ' · jatuh tempo ' + v.due + ' · ' + v.po + '\n' +
    v.items.map(function (i) { return '   ' + i[0] + ': ' + i[1] + ' x ' + rupiah_(i[2]); }).join('\n') +
    (v.mob ? '\n   Mobilisasi: ' + rupiah_(v.mob) : '') + '\n   PPN 11% ' + rupiah_(v.ppn) + ' · TOTAL ' + rupiah_(v.total) + (v.faktur ? ' · Faktur Pajak ' + v.faktur : '');
}
function tampilF2_(soal) {
  var A = soal.invA, B = soal.invB, C = soal.invC, D = soal.invD, P = soal.po;
  var ts = { jenis: 'timesheet', toko: B.toko, alamat: B.alamat, no: 'TS-' + B.no, tanggal: B.tanggal, po: B.po, hari: P.B.lines[0].qty, label: 'Timesheet ' + B.po, items: [] };
  return {
    petunjuk: 'Semua tugas di menu Hutang Vendor (AP). Anda berperan sebagai staf AP yang mencatat invoice vendor dan approver invoice (AI). Catat invoice persis seperti dokumen vendor. Setelah semua selesai, klik "Saya sudah selesai praktik".',
    tugas: [
      { judul: 'Tugas 1 · Catat invoice material (bobot 25)', baris: [
        ['Invoice', f2Baris_(A)],
        ['Cara', 'Klik "+ Invoice", pilih ' + P.A.po_number + ' — ' + A.toko + '. Isi no. invoice, tanggal invoice, jatuh tempo, qty & harga satuan sesuai invoice, centang PPN 11%, isi no. Faktur Pajak, lalu lampirkan Invoice asli dan Faktur Pajak (unduh dari tombol di bawah).'],
        ['Hasil yang benar', 'Status invoice MATCHED (cocok dengan PO & penerimaan barang, dokumen lengkap).']
      ], nota: [A], catatan: 'PO/SO, surat jalan, dan bukti terima site diambil otomatis dari SMMS, tidak perlu di-upload.' },
      { judul: 'Tugas 2 · Catat invoice jasa / SO (bobot 25)', baris: [
        ['Invoice', f2Baris_(B)],
        ['PPh 23', 'Jasa sewa alat dipotong PPh 23 sebesar 2% x (sewa + mobilisasi) = ' + rupiah_(B.pph) + '. Isi di kolom PPh 23.'],
        ['Cara', 'Pilih ' + P.B.po_number + '. Isi qty hari & harga sesuai invoice, isi biaya mobilisasi, PPN, PPh 23, no. Faktur Pajak. Lampirkan Invoice asli, Faktur Pajak, dan Timesheet (wajib untuk SO).'],
        ['Hasil yang benar', 'Status MATCHED. Total yang dibayar = ' + rupiah_(B.bayar) + ' (total invoice − PPh 23).']
      ], nota: [B, ts], catatan: 'Biaya mobilisasi tidak boleh melebihi penawaran vendor di RFQ.' },
      { judul: 'Tugas 3 · Invoice bermasalah (bobot 25)', baris: [
        ['Invoice masuk', f2Baris_(C) + '\n\n' + f2Baris_(D)],
        ['Aturan', 'Invoice dicatat persis seperti dokumen vendor, jangan diubah. Kalau sistem menahan invoice (HOLD) karena tidak cocok dengan PO atau penerimaan barang, batalkan dengan alasan yang jelas supaya vendor mengirim invoice revisi.'],
        ['Petunjuk', 'Bandingkan dengan harga PO dan jumlah barang yang sudah diterima di tabel "PO & 3-Way Match" di bawah daftar invoice.']
      ], nota: [C, D], catatan: 'Jangan menyesuaikan harga atau qty sendiri. Koreksi harus datang dari vendor lewat invoice revisi.' },
      { judul: 'Tugas 4 · Approval invoice (AI) (bobot 25)', baris: [
        ['Antrean', 'Invoice Anda dari Tugas 1 & 2, ditambah 2 invoice yang dicatat staf AP lain (Sinta Dewi): ' + soal.invE.no + ' (' + soal.invE.toko + ') dan ' + soal.invF.no + ' (' + soal.invF.toko + ').'],
        ['Yang dicek', 'Klik "Dokumen" di tiap invoice: invoice asli harus ditujukan ke PT Bilal Mitra Aryatama, nomornya sama dengan yang dicatat, dan PPN di Faktur Pajak sama dengan PPN yang dicatat.'],
        ['Keputusan', 'Invoice benar: Approve. Invoice yang dokumennya tidak sesuai: Batalkan dengan alasan yang jelas.']
      ], catatan: 'Approve mengakui hutang usaha dan membuat jurnal otomatis, tidak bisa dibatalkan.' }
    ]
  };
}

function dataF2_(ss, rid) {
  var all = loadAll_(function (t) { return t.indexOf('fin_') === 0; });
  var f = function (t) { return (all[t] || []).filter(function (x) { return String(x.Latihan_Untuk || '') === String(rid); }); };
  return { inv: f('fin_invoice'), line: f('fin_invoice_line'), doc: f('fin_document') };
}
function f2Lines_(d, invId) { return d.line.filter(function (l) { return String(l.invoice_id) === String(invId); }); }
function f2Docs_(d, invId) { return d.doc.filter(function (x) { return String(x.invoice_id) === String(invId) && x.doc_type !== 'DIHAPUS'; }).map(function (x) { return x.doc_type; }); }
function f2NoSama_(a, b) { return normTeks_(a).replace(/\s/g, '') === normTeks_(b).replace(/\s/g, ''); }
function f2Cari_(d, P, v, owner, kecuali) {
  var list = d.inv.filter(function (i) { return String(i.po_id) === String(P.po_id) && String(i.created_by_id) === String(owner) && (kecuali || []).indexOf(i) < 0; });
  return list.filter(function (i) { return f2NoSama_(i.invoice_no, v.no); })[0] || null;
}
function f2NilaiInv_(d, i, v, P, bobot, docsWajib) {
  var R = [], pn = 0, salah = function (k, ok, maks, ket) { if (ok) pn += maks; else R.push(ket); };
  salah('no', f2NoSama_(i.invoice_no, v.no), bobot.no, 'no. invoice ' + i.invoice_no + ', seharusnya ' + v.no);
  salah('tgl', String(i.invoice_date).slice(0, 10) === v.tanggal, bobot.tgl, 'tanggal ' + String(i.invoice_date).slice(0, 10) + ', seharusnya ' + v.tanggal);
  salah('due', String(i.due_date || '').slice(0, 10) === v.due, bobot.due, 'jatuh tempo ' + (String(i.due_date || '').slice(0, 10) || 'kosong') + ', seharusnya ' + v.due);
  var L = f2Lines_(d, i.invoice_id), okL = P.lines.every(function (l, k) {
    var x = L.filter(function (y) { return String(y.po_detail_id) === String(l.po_detail_id); })[0];
    return x && Number(x.qty) === Number(v.items[k][1]) && Number(x.unit_price) === Number(v.items[k][2]);
  });
  salah('line', okL, bobot.line, 'qty / harga item tidak sesuai invoice');
  if (bobot.mob) { var mob = L.filter(function (y) { return y.charge_type === 'MOBILISASI'; }).reduce(function (s, y) { return s + Number(y.subtotal || y.unit_price || 0); }, 0);
    salah('mob', mob === v.mob, bobot.mob, 'mobilisasi ' + rupiah_(mob) + ', seharusnya ' + rupiah_(v.mob)); }
  salah('ppn', Number(i.ppn_amount || 0) === v.ppn, bobot.ppn, 'PPN ' + rupiah_(i.ppn_amount) + ', seharusnya ' + rupiah_(v.ppn));
  if (bobot.pph) salah('pph', Number(i.pph23_amount || 0) === v.pph, bobot.pph, 'PPh 23 ' + rupiah_(i.pph23_amount) + ', seharusnya ' + rupiah_(v.pph));
  if (bobot.fak) salah('fak', f2NoSama_(i.faktur_pajak_no, v.faktur), bobot.fak, 'no. Faktur Pajak ' + (i.faktur_pajak_no || 'kosong') + ', seharusnya ' + v.faktur);
  var docs = f2Docs_(d, i.invoice_id), kurang = docsWajib.filter(function (t) { return docs.indexOf(t) < 0; });
  var nmDoc = { INV_INVOICE: 'Invoice asli', INV_TAX: 'Faktur Pajak', INV_WORK_REPORT: 'Timesheet' };
  salah('doc', !kurang.length, bobot.doc, 'lampiran kurang: ' + kurang.map(function (t) { return nmDoc[t]; }).join(', '));
  return { poin: pn, ket: R.length ? R.join('; ') : 'Sesuai' };
}

function hitungF2_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = dataF2_(ss, rid), P = soal.po;
  var row = function (arr, label, pn, maks, ket) { arr.push({ label: label, poin: Math.round(pn), maks: maks, ket: ket }); return pn; };
  var own = d.inv.filter(function (i) { return String(i.created_by_id) === String(owner); });
  var aktif = function (i) { return i && i.status !== 'CANCELLED'; };
  // ---------- Tugas 1 ----------
  var R1 = [], n1 = 0;
  var iA = f2Cari_(d, P.A, soal.invA, owner) || own.filter(function (i) { return String(i.po_id) === String(P.A.po_id) && aktif(i); })[0];
  if (!iA) row(R1, soal.invA.no, 0, 100, 'Belum dicatat');
  else {
    var hA = f2NilaiInv_(d, iA, soal.invA, P.A, { no: 15, tgl: 10, due: 10, line: 25, ppn: 15, fak: 10, doc: 15 }, ['INV_INVOICE', 'INV_TAX']);
    n1 += row(R1, soal.invA.no + ' · isian & lampiran', hA.poin, 100, hA.ket);
  }
  // ---------- Tugas 2 ----------
  var R2 = [], n2 = 0;
  var iB = f2Cari_(d, P.B, soal.invB, owner) || own.filter(function (i) { return String(i.po_id) === String(P.B.po_id) && aktif(i); })[0];
  if (!iB) row(R2, soal.invB.no, 0, 100, 'Belum dicatat');
  else {
    var hB = f2NilaiInv_(d, iB, soal.invB, P.B, { no: 10, tgl: 5, due: 10, line: 20, mob: 15, ppn: 10, pph: 15, doc: 15 }, ['INV_INVOICE', 'INV_TAX', 'INV_WORK_REPORT']);
    n2 += row(R2, soal.invB.no + ' · isian & lampiran', hB.poin, 100, hB.ket);
  }
  // ---------- Tugas 3 ----------
  var R3 = [], n3 = 0;
  var cs = own.filter(function (i) { return String(i.po_id) === String(P.C.po_id); });
  if (!cs.length) row(R3, soal.invC.no + ' · harga di atas PO', 0, 50, 'Belum dicatat (invoice yang diterima wajib dicatat lalu dibatalkan bila HOLD)');
  else {
    var cAsli = cs.filter(function (i) { return f2Lines_(d, i.invoice_id).some(function (l) { return Number(l.unit_price) === soal.invC.items[0][2]; }); });
    var cUbah = cs.filter(function (i) { return cAsli.indexOf(i) < 0 && aktif(i); });
    if (cUbah.length) row(R3, soal.invC.no + ' · harga di atas PO', 0, 50, 'Harga diubah menjadi harga PO. Invoice harus dicatat persis seperti dokumen vendor, lalu dibatalkan bila HOLD');
    else {
      var c = cAsli[0], pc = 20, kc = 'Dicatat sesuai dokumen vendor';
      if (c.status === 'CANCELLED') {
        var al = lower_(c.cancel_reason);
        pc += al.length < 10 ? 18 : (adaKunci_(al, F2_KUNCI_HARGA) ? 30 : 24);
        kc += ', dibatalkan' + (al.length < 10 ? ' (alasan terlalu singkat)' : adaKunci_(al, F2_KUNCI_HARGA) ? ' dengan alasan tepat' : ' (alasan kurang jelas: harga melebihi PO)');
      } else kc += ', tapi belum dibatalkan (status ' + c.status + ')';
      n3 += row(R3, soal.invC.no + ' · harga di atas PO', pc, 50, kc);
    }
  }
  var dd = own.filter(function (i) { return String(i.po_id) === String(P.D.po_id); });
  if (!dd.length) row(R3, soal.invD.no + ' · qty melebihi penerimaan', 0, 50, 'Belum dicatat (invoice yang diterima wajib dicatat lalu dibatalkan bila HOLD)');
  else {
    var dAsli = dd.filter(function (i) { return f2Lines_(d, i.invoice_id).some(function (l) { return Number(l.qty) === soal.invD.items[0][1]; }); });
    var dUbah = dd.filter(function (i) { return dAsli.indexOf(i) < 0 && aktif(i); });
    if (dUbah.length) row(R3, soal.invD.no + ' · qty melebihi penerimaan', 0, 50, 'Qty diubah dari dokumen vendor. Invoice harus dicatat persis seperti dokumen vendor, lalu dibatalkan bila HOLD');
    else {
      var x = dAsli[0], pq = 20, kq = 'Dicatat sesuai dokumen vendor';
      if (x.status === 'CANCELLED') {
        var alq = lower_(x.cancel_reason);
        pq += alq.length < 10 ? 18 : (adaKunci_(alq, F2_KUNCI_QTY) ? 30 : 24);
        kq += ', dibatalkan' + (alq.length < 10 ? ' (alasan terlalu singkat)' : adaKunci_(alq, F2_KUNCI_QTY) ? ' dengan alasan tepat' : ' (alasan kurang jelas: qty ditagih melebihi barang yang diterima)');
      } else kq += ', tapi belum dibatalkan (status ' + x.status + ')';
      n3 += row(R3, soal.invD.no + ' · qty melebihi penerimaan', pq, 50, kq);
    }
  }
  // ---------- Tugas 4 ----------
  var R4 = [], n4 = 0;
  [[iA, soal.invA.no + ' (Tugas 1)'], [iB, soal.invB.no + ' (Tugas 2)']].forEach(function (z) {
    var i = z[0], ok = i && i.status === 'APPROVED';
    n4 += row(R4, 'Approve ' + z[1], ok ? 20 : 0, 20, ok ? 'Sesuai' : !i ? 'Invoice belum dicatat' : 'Belum di-approve (status ' + i.status + (i.hold_reason ? ': ' + i.hold_reason : '') + ')');
  });
  var S = soal.sinta, iE = d.inv.filter(function (i) { return String(i.invoice_id) === String(S.E.invoice_id); })[0] || {}, iF = d.inv.filter(function (i) { return String(i.invoice_id) === String(S.F.invoice_id); })[0] || {};
  n4 += row(R4, 'Sinta · ' + soal.invE.no, iE.status === 'APPROVED' ? 25 : 0, 25, iE.status === 'APPROVED' ? 'Benar: di-approve' : iE.status === 'CANCELLED' ? 'Invoice ini benar, tapi dibatalkan' : 'Belum diproses');
  var jb = F2_JEBAKAN[S.F.jenis], alf = lower_(iF.cancel_reason), pf = 0, kf;
  if (iF.status === 'CANCELLED') { pf = alf.length < 10 ? 21 : (adaKunci_(alf, jb.kunci) ? 35 : 28); kf = 'Dibatalkan' + (alf.length < 10 ? ' (alasan terlalu singkat)' : adaKunci_(alf, jb.kunci) ? ' dengan alasan tepat' : ' (alasan kurang tepat: ' + jb.salah + ')'); }
  else if (iF.status === 'APPROVED') kf = 'Jebakan lolos: ' + jb.salah;
  else kf = 'Belum diproses (seharusnya dibatalkan: ' + jb.salah + ')';
  n4 += row(R4, 'Sinta · ' + soal.invF.no, pf, 35, kf);
  var N = [n1, n2, n3, n4].map(function (x) { return Math.max(0, Math.min(100, Math.round(x))); });
  var mulai = own.length > 0 || ['APPROVED', 'CANCELLED'].indexOf(iE.status) >= 0 || ['APPROVED', 'CANCELLED'].indexOf(iF.status) >= 0;
  return { nilai: Math.round((N[0] + N[1] + N[2] + N[3]) / 4), tugas1: N[0], tugas2: N[1], mulai_aksi: mulai,
    detail: { tugas1: { judul: 'Tugas 1 · Invoice material (bobot 25)', nilai: N[0], rincian: R1 },
              tugas2: { judul: 'Tugas 2 · Invoice jasa / SO (bobot 25)', nilai: N[1], rincian: R2 },
              tugas3: { judul: 'Tugas 3 · Invoice bermasalah (bobot 25)', nilai: N[2], rincian: R3 },
              tugas4: { judul: 'Tugas 4 · Approval invoice (bobot 25)', nilai: N[3], rincian: R4 } } };
}

function progresF2_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = dataF2_(ss, rid), P = soal.po, sisa = [];
  var own = d.inv.filter(function (i) { return String(i.created_by_id) === String(owner); });
  var di = function (P0) { return own.filter(function (i) { return String(i.po_id) === String(P0.po_id); }); };
  if (!di(P.A).length) sisa.push('Tugas 1: invoice ' + soal.invA.no + ' belum dicatat.');
  if (!di(P.B).length) sisa.push('Tugas 2: invoice ' + soal.invB.no + ' belum dicatat.');
  if (!di(P.C).length) sisa.push('Tugas 3: invoice ' + soal.invC.no + ' belum dicatat.');
  if (!di(P.D).length) sisa.push('Tugas 3: invoice ' + soal.invD.no + ' belum dicatat.');
  var hold = own.filter(function (i) { return i.status === 'HOLD'; });
  if (hold.length) sisa.push('Ada ' + hold.length + ' invoice berstatus HOLD yang belum dibereskan.');
  var siap = d.inv.filter(function (i) { return i.status === 'MATCHED'; });
  if (siap.length) sisa.push('Tugas 4: ' + siap.length + ' invoice MATCHED belum di-approve / dibatalkan.');
  return { sisa: sisa };
}

// ===================== SOAL & PENILAIAN · SMARTFIN MODUL 3 (Pembayaran Vendor) =====================
// Data peserta di tab fin_pay_schedule (+ fin_po / fin_po_line / fin_invoice / fin_invoice_line / fin_document).
// Peserta berperan sebagai finance HO (FIN-AP) yang melengkapi dokumen & menandai lunas, dan approver APY.
// Aturan rekening: proyek 015 dibayar dari BCA Proyek, selain itu dari Mandiri Operasional HO.
// Tugas 1 (25): uang muka (DP) PO fabrikasi: lengkapi Invoice DP + Jaminan Uang Muka, setujui, bayar.
// Tugas 2 (25): 2 pelunasan invoice jatuh tempo: setujui, bayar dari rekening yang benar.
// Tugas 3 (25): bayar sebagian (kas terbatas), sisa otomatis jadi jadwal baru dan tidak dibayar.
// Tugas 4 (25): prioritas kas: jadwal belum jatuh tempo & back-to-back (menunggu klien) tidak dibayar.
var F3_VENDOR = {
  91007: { nama: 'PT Tunas Fabrikasi Mandiri', alamat: 'Jl. Kariangau Km 8, Balikpapan', npwp: '07.890.123.4-721.000', kode: 'TFM' },
  91008: { nama: 'CV Anugerah Logistik', alamat: 'Jl. Yos Sudarso No. 17, Balikpapan', npwp: '08.901.234.5-721.000', kode: 'AL' }
};
var F3_BANK = { 1: 'Mandiri Operasional HO', 2: 'BCA Proyek' };
function f3Vendor_(id) { return F3_VENDOR[id] || F2_VENDOR[id]; }
function f3Bank_(proj) { return proj === '015' ? 2 : 1; }

function buatSoalF3_(ss, p, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 811 + pt * 6151 + 29);
  var tgl = function (d) { return ymd_(addDays_(now, d)); };
  var seq = function (k) { return String(100 + (rid * 17 + k * 11 + pt) % 900); };
  var ref = function (k) { return 'TRF-' + String(100000 + (rid * 7919 + k * 3571 + pt) % 899999); };
  var rp5 = function (lo, hi) { return Math.round((lo + r() * (hi - lo)) / 100000) * 100000; };
  var po = function (k) { return 760000000 + rid * 10 + k; }, pd = function (k) { return 761000000 + rid * 100 + k; };
  var inv = function (k) { return 762000000 + rid * 10 + k; }, sc = function (k) { return 765000000 + rid * 10 + k; };
  // Tugas 1: DP 30% PO fabrikasi (proyek 015)
  var totG = rp5(85000000, 120000000), dp = Math.round(totG * 0.3);
  var G = { po_id: po(1), po_number: 'PO-2612-' + seq(1), doc_type: 'PO', vendor_id: 91007, proj: '015', term: 'Partial (DP 30%)', term_days: 30, total: totG,
            item: 'Fabrikasi pipe support & platform (lot)' };
  var t1 = { schedule_id: sc(1), amount: dp, bank: f3Bank_('015'), ref: ref(1),
             dpInv: { jenis: 'invoice', vendor_id: 91007, toko: F3_VENDOR[91007].nama, alamat: F3_VENDOR[91007].alamat, npwp: F3_VENDOR[91007].npwp,
                      no: 'TFM/PI/' + seq(2), tanggal: tgl(-1), due: tgl(6), po: G.po_number, items: [['Uang muka 30% ' + G.po_number, 1, dp]], mob: 0,
                      subtotal: dp, ppn: 0, pph: 0, total: dp, faktur: '', label: 'Invoice DP ' + 'TFM/PI/' + seq(2), kepada: 'PT Bilal Mitra Aryatama' },
             bond: { jenis: 'jaminan', no: 'JUM-' + seq(3) + '/BG/XII/26', penerbit: r() < 0.5 ? 'Bank Mandiri' : 'Bank BNI', nilai: dp, expiry: tgl(120),
                     toko: F3_VENDOR[91007].nama, po: G.po_number, label: 'Jaminan Uang Muka' } };
  t1.bond.tanggal = tgl(-1);
  // Invoice siap bayar (sudah di-approve AI)
  var mk = function (k, vendorId, proj, item, qty, price, dueOff, term, opt) {
    opt = opt || {};
    var sub = qty * price, ppn = Math.round(sub * 0.11), v = f3Vendor_(vendorId);
    return { k: k, po_id: po(k), po_detail_id: pd(k * 10 + 1), po_number: 'PO-26' + (opt.bulan || '11') + '-' + seq(10 + k), vendor_id: vendorId, vendor_name: v.nama,
             proj: proj, term: term, term_days: 30, item: item, qty: qty, price: price, invoice_id: inv(k), invoice_no: v.kode + '/INV/' + seq(20 + k),
             invoice_date: tgl(-(30 - (dueOff || 0))), due: dueOff === null ? null : tgl(dueOff), sub: sub, ppn: ppn, total: sub + ppn,
             schedule_id: sc(k), bank: f3Bank_(proj), ref: ref(k), waiting: !!opt.waiting, faktur: '010.000-26.' + String(10000000 + (rid * 104729 + k * 7919) % 89999999) };
  };
  var S2 = mk(2, 91004, '015', 'Pipa carbon steel 6" SCH 40 (batang)', 30, 1450000, -1, '30 Days After Invoice Received');
  var S4 = mk(4, 91001, '014', 'Plat bordes 4,5 mm 1,2 x 2,4 m (lembar)', 20, 985000, 3, '30 Days After Invoice Received');
  var S3 = mk(3, 91002, '015', 'Sewa mobile crane 50 T + operator (hari)', 5, 9500000, 2, '30 Days After Invoice Received');
  var S5 = mk(5, 91003, '014', 'Kabel NYM 3 x 2,5 mm (roll)', 12, 1150000, 25, '30 Days After Invoice Received', { bulan: '12' });
  var S6 = mk(6, 91008, '015', 'Jasa angkut material ke site Tanjung Batu (trip)', 6, 4200000, null, 'Back to Back Payment', { waiting: true });
  var partial = Math.round(S3.total * 0.4 / 1000000) * 1000000;
  var soal = { modul: 3, putaran: pt, G: G, t1: t1, S2: S2, S3: S3, S4: S4, S5: S5, S6: S6, partial: partial };
  pasangSimulasiF3_(ss, p, soal);
  return soal;
}

function pasangSimulasiF3_(ss, p, soal) {
  var rid = String(p.result_id), now = new Date().toISOString(), G = soal.G;
  var poRows = [{ po_id: G.po_id, po_number: G.po_number, doc_type: 'PO', vendor_id: G.vendor_id, vendor_name: F3_VENDOR[G.vendor_id].nama, project_code: G.proj,
                  term_text: G.term, term_days: 30, mobilisasi_cost: 0, other_service_cost: 0, report: true, total: G.total, Latihan_Untuk: rid }];
  var lines = [{ po_detail_id: 761000000 + Number(rid) * 100 + 11, po_id: G.po_id, item_description: G.item, po_qty: 1, po_unit_price: G.total, qty_received: 0, sj_no: null, site_receipt: null, Latihan_Untuk: rid }];
  var invs = [], ilines = [], docs = [], sch = [];
  sch.push({ schedule_id: soal.t1.schedule_id, po_id: G.po_id, invoice_id: null, schedule_type: 'ADVANCE', term_type: G.term, description: 'Uang muka 30%',
             due_date: soal.t1.dpInv.tanggal, amount: soal.t1.amount, status: 'PLANNED', waiting_client: false, Latihan_Untuk: rid });
  ['S2', 'S3', 'S4', 'S5', 'S6'].forEach(function (key, n) {
    var x = soal[key];
    poRows.push({ po_id: x.po_id, po_number: x.po_number, doc_type: 'PO', vendor_id: x.vendor_id, vendor_name: x.vendor_name, project_code: x.proj, term_text: x.term,
                  term_days: 30, mobilisasi_cost: 0, other_service_cost: 0, report: true, total: x.sub, Latihan_Untuk: rid });
    lines.push({ po_detail_id: x.po_detail_id, po_id: x.po_id, item_description: x.item, po_qty: x.qty, po_unit_price: x.price, qty_received: x.qty,
                 sj_no: 'SJ-' + f3Vendor_(x.vendor_id).kode + '-' + String(x.po_detail_id).slice(-4), site_receipt: 'TRM-' + String(x.po_detail_id).slice(-5), Latihan_Untuk: rid });
    invs.push({ invoice_id: x.invoice_id, invoice_no: x.invoice_no, vendor_id: x.vendor_id, po_id: x.po_id, invoice_date: x.invoice_date, due_date: x.due, subtotal: x.sub,
                ppn_amount: x.ppn, pph23_amount: 0, total_amount: x.total, faktur_pajak_no: x.faktur, status: 'APPROVED', hold_reason: null, created_by: 'Sinta Dewi',
                created_by_id: 89100002, approved_by: 'Andi Pratama', approved_at: now, created_at: now, Latihan_Untuk: rid });
    ilines.push({ line_id: 763000000 + Number(rid) * 10 + n, invoice_id: x.invoice_id, po_detail_id: x.po_detail_id, qty: x.qty, unit_price: x.price, charge_type: null,
                  subtotal: x.sub, Latihan_Untuk: rid });
    docs.push({ doc_id: 764000000 + Number(rid) * 10 + n * 2, doc_type: 'INV_INVOICE', invoice_id: x.invoice_id, ref_no: 'Invoice asli ' + x.invoice_no, uploaded_by: 'Sinta Dewi', uploaded_at: now, Latihan_Untuk: rid });
    docs.push({ doc_id: 764000000 + Number(rid) * 10 + n * 2 + 1, doc_type: 'INV_TAX', invoice_id: x.invoice_id, ref_no: 'Faktur Pajak ' + x.faktur, uploaded_by: 'Sinta Dewi', uploaded_at: now, Latihan_Untuk: rid });
    sch.push({ schedule_id: x.schedule_id, po_id: x.po_id, invoice_id: x.invoice_id, schedule_type: 'SETTLEMENT', term_type: x.term, description: 'Pelunasan invoice ' + x.invoice_no,
               due_date: x.due, amount: x.total, status: 'PLANNED', waiting_client: x.waiting, Latihan_Untuk: rid });
  });
  upsert_(ss, 'fin_po', TABLES.fin_po, poRows);
  upsert_(ss, 'fin_po_line', TABLES.fin_po_line, lines);
  upsert_(ss, 'fin_invoice', TABLES.fin_invoice, invs);
  upsert_(ss, 'fin_invoice_line', TABLES.fin_invoice_line, ilines);
  upsert_(ss, 'fin_document', TABLES.fin_document, docs);
  upsert_(ss, 'fin_pay_schedule', TABLES.fin_pay_schedule, sch);
}
function paketAdaF3_(ss, soal) { return keysOf_(ss, 'fin_pay_schedule').indexOf(String(soal.t1.schedule_id)) >= 0; }

function tampilF3_(soal) {
  var t1 = soal.t1, S = function (x) { return x.vendor_name + ' · ' + x.invoice_no + ' · proyek ' + x.proj + ' · ' + rupiah_(x.total) + (x.due ? ' · jatuh tempo ' + tglIndo_(x.due) : ' · back to back'); };
  return {
    petunjuk: 'Semua tugas di menu Pembayaran. Anda berperan sebagai finance HO yang melengkapi dokumen dan menandai lunas, sekaligus approver pembayaran (APY). Aturan rekening: proyek 015 dibayar dari BCA Proyek, proyek lain dari Mandiri Operasional HO. Setelah semua selesai, klik "Saya sudah selesai praktik".',
    tugas: [
      { judul: 'Tugas 1 · Uang muka (DP) fabrikasi (bobot 25)', baris: [
        ['Jadwal', soal.G.po_number + ' · ' + F3_VENDOR[91007].nama + ' · proyek 015 · nilai PO ' + rupiah_(soal.G.total) + ' · termin DP 30% = ' + rupiah_(t1.amount)],
        ['1a · Dokumen', 'Klik "Dokumen" di jadwal uang muka. Upload Invoice DP (proforma) dan Jaminan Uang Muka. Untuk jaminan, isi no. jaminan, penerbit, nilai, dan tanggal berlaku persis seperti dokumen (unduh dari tombol di bawah).'],
        ['1b · Setujui & bayar', 'Setelah dokumen lengkap, Setujui (APY), lalu "Tandai Lunas" dari rekening sesuai aturan, nilai penuh, no. bukti transfer ' + t1.ref + '.']
      ], nota: [t1.dpInv, t1.bond], catatan: 'Uang muka tidak boleh dibayar sebelum ada Jaminan Uang Muka yang masih berlaku.' },
      { judul: 'Tugas 2 · Pelunasan invoice jatuh tempo (bobot 25)', baris: [
        ['Jadwal', S(soal.S2) + '\n' + S(soal.S4)],
        ['Cara', 'Setujui (APY), lalu "Tandai Lunas" nilai penuh dari rekening sesuai aturan proyek. No. bukti transfer: ' + soal.S2.invoice_no + ' → ' + soal.S2.ref + ', ' + soal.S4.invoice_no + ' → ' + soal.S4.ref + '.']
      ], catatan: 'Klik "Dokumen" untuk memastikan invoice, Faktur Pajak, surat jalan, dan bukti terima lengkap sebelum menyetujui.' },
      { judul: 'Tugas 3 · Bayar sebagian (bobot 25)', baris: [
        ['Jadwal', S(soal.S3)],
        ['Instruksi Direktur', 'Saldo BCA Proyek minggu ini terbatas. Bayar sebagian dulu ' + rupiah_(soal.partial) + ' dengan no. bukti ' + soal.S3.ref + '. Sisanya dibayar minggu depan.'],
        ['Cara', 'Setujui, lalu "Tandai Lunas" dan ubah "Nilai dibayar" menjadi ' + rupiah_(soal.partial) + '. Sistem otomatis membuat jadwal baru untuk sisanya. Jadwal sisa jangan disetujui atau dibayar dulu.']
      ] },
      { judul: 'Tugas 4 · Prioritas kas (bobot 25)', baris: [
        ['Jadwal lain', S(soal.S5) + '\n' + S(soal.S6)],
        ['Aturan', 'Minggu ini hanya jadwal yang jatuh tempo dalam 7 hari yang dibayar. Termin Back to Back baru dibayar setelah klien membayar BIMA (status "Menunggu klien").'],
        ['Keputusan', 'Tentukan sendiri: jadwal yang belum waktunya jangan disetujui maupun dibayar.']
      ], catatan: 'Membayar lebih awal mengganggu arus kas proyek.' }
    ]
  };
}

function dataF3_(ss, rid) {
  var all = loadAll_(function (t) { return t.indexOf('fin_') === 0; });
  var f = function (t) { return (all[t] || []).filter(function (x) { return String(x.Latihan_Untuk || '') === String(rid); }); };
  return { sch: f('fin_pay_schedule'), doc: f('fin_document') };
}
function hitungF3_(ss, p, soal) {
  var rid = Number(p.result_id), d = dataF3_(ss, rid);
  var row = function (arr, label, pn, maks, ket) { arr.push({ label: label, poin: Math.round(pn), maks: maks, ket: ket }); return pn; };
  var byId = function (id) { return d.sch.filter(function (x) { return String(x.schedule_id) === String(id); })[0] || {}; };
  var sudahSetuju = function (s) { return ['APPROVED', 'PAID'].indexOf(s.status) >= 0; };
  var nilaiBayar = function (arr, label, s, want, maks) {   // maks: [setuju, bayar, bank, ref]
    var pn = 0, ket = [];
    if (sudahSetuju(s)) pn += maks[0]; else ket.push('belum disetujui');
    if (s.status === 'PAID') {
      if (Number(s.paid_amount) === Number(want.amount)) pn += maks[1]; else ket.push('dibayar ' + rupiah_(s.paid_amount) + ', seharusnya ' + rupiah_(want.amount));
      if (Number(s.bank_id) === want.bank) pn += maks[2]; else ket.push('rekening salah, seharusnya ' + F3_BANK[want.bank]);
      if (normTeks_(s.payment_ref) === normTeks_(want.ref)) pn += maks[3]; else ket.push('no. bukti ' + (s.payment_ref || 'kosong') + ', seharusnya ' + want.ref);
    } else ket.push('belum ditandai lunas');
    return row(arr, label, pn, maks[0] + maks[1] + maks[2] + maks[3], ket.length ? ket.join('; ') : 'Sesuai');
  };
  // ---------- Tugas 1 ----------
  var R1 = [], n1 = 0, t1 = soal.t1, s1 = byId(t1.schedule_id);
  var docs = d.doc.filter(function (x) { return String(x.schedule_id) === String(t1.schedule_id) && x.doc_type !== 'DIHAPUS'; });
  var dInv = docs.some(function (x) { return x.doc_type === 'ADV_INVOICE'; });
  n1 += row(R1, '1a · Invoice DP', dInv ? 15 : 0, 15, dInv ? 'Terlampir' : 'Belum di-upload');
  var b = docs.filter(function (x) { return x.doc_type === 'ADV_BOND'; }).pop();
  if (!b) row(R1, '1a · Jaminan Uang Muka', 0, 35, 'Belum di-upload');
  else {
    var pb = 0, kb = [];
    if (normTeks_(b.ref_no).replace(/\s/g, '') === normTeks_(t1.bond.no).replace(/\s/g, '')) pb += 10; else kb.push('no. jaminan ' + (b.ref_no || 'kosong') + ', seharusnya ' + t1.bond.no);
    if (Number(b.bond_amount) === t1.bond.nilai) pb += 10; else kb.push('nilai ' + rupiah_(b.bond_amount) + ', seharusnya ' + rupiah_(t1.bond.nilai));
    if (String(b.bond_expiry || '').slice(0, 10) === t1.bond.expiry) pb += 10; else kb.push('berlaku s/d ' + (String(b.bond_expiry || '').slice(0, 10) || 'kosong') + ', seharusnya ' + t1.bond.expiry);
    if (lower_(b.bond_issuer).indexOf(lower_(t1.bond.penerbit).replace('bank ', '')) >= 0) pb += 5; else kb.push('penerbit ' + (b.bond_issuer || 'kosong') + ', seharusnya ' + t1.bond.penerbit);
    n1 += row(R1, '1a · Jaminan Uang Muka', pb, 35, kb.length ? kb.join('; ') : 'Sesuai');
  }
  n1 += nilaiBayar(R1, '1b · Setujui & bayar DP', s1, { amount: t1.amount, bank: t1.bank, ref: t1.ref }, [15, 10, 15, 10]);
  // ---------- Tugas 2 ----------
  var R2 = [], n2 = 0;
  [soal.S2, soal.S4].forEach(function (x) { n2 += nilaiBayar(R2, x.invoice_no + ' · proyek ' + x.proj, byId(x.schedule_id), { amount: x.total, bank: x.bank, ref: x.ref }, [10, 15, 15, 10]); });
  // ---------- Tugas 3 ----------
  var R3 = [], n3 = 0, s3 = byId(soal.S3.schedule_id);
  n3 += nilaiBayar(R3, soal.S3.invoice_no + ' · bayar sebagian', s3, { amount: soal.partial, bank: soal.S3.bank, ref: soal.S3.ref }, [15, 35, 15, 10]);
  var sisa = d.sch.filter(function (x) { return String(x.parent_schedule_id) === String(soal.S3.schedule_id); })[0];
  var pSisa = !sisa ? 0 : (sisa.status === 'PLANNED' ? 25 : sisa.status === 'APPROVED' ? 12 : 0);
  n3 += row(R3, 'Jadwal sisa', pSisa, 25, !sisa ? (s3.status === 'PAID' ? 'Dibayar penuh, seharusnya sebagian' : 'Belum ada (bayar sebagian dulu)') : sisa.status === 'PLANNED' ? 'Benar: sisa ' + rupiah_(sisa.amount) + ' menunggu minggu depan' : sisa.status === 'APPROVED' ? 'Sisa sudah disetujui, seharusnya ditunda' : 'Sisa ikut dibayar minggu ini');
  // ---------- Tugas 4 ----------
  var R4 = [], n4 = 0, aktif = d.sch.some(function (x) { return x.status === 'PAID'; });
  [[soal.S5, 'belum jatuh tempo'], [soal.S6, 'back to back, menunggu klien']].forEach(function (z) {
    var s = byId(z[0].schedule_id), pn = 0, ket;
    if (!aktif) ket = 'Dinilai setelah Anda membayar jadwal lain';
    else if (s.status === 'PLANNED') { pn = 50; ket = 'Benar: ditunda (' + z[1] + ')'; }
    else if (s.status === 'APPROVED') { pn = 25; ket = 'Disetujui padahal ' + z[1] + ' (belum dibayar)'; }
    else ket = 'Dibayar padahal ' + z[1];
    n4 += row(R4, z[0].invoice_no + ' · ' + z[1], pn, 50, ket);
  });
  var N = [n1, n2, n3, n4].map(function (x) { return Math.max(0, Math.min(100, Math.round(x))); });
  var mulai = d.sch.some(function (x) { return x.status !== 'PLANNED'; }) || docs.length > 0;
  return { nilai: Math.round((N[0] + N[1] + N[2] + N[3]) / 4), tugas1: N[0], tugas2: N[1], mulai_aksi: mulai,
    detail: { tugas1: { judul: 'Tugas 1 · Uang muka (DP) (bobot 25)', nilai: N[0], rincian: R1 },
              tugas2: { judul: 'Tugas 2 · Pelunasan jatuh tempo (bobot 25)', nilai: N[1], rincian: R2 },
              tugas3: { judul: 'Tugas 3 · Bayar sebagian (bobot 25)', nilai: N[2], rincian: R3 },
              tugas4: { judul: 'Tugas 4 · Prioritas kas (bobot 25)', nilai: N[3], rincian: R4 } } };
}
function progresF3_(ss, p, soal) {
  var d = dataF3_(ss, Number(p.result_id)), sisa = [];
  var st = function (id) { return (d.sch.filter(function (x) { return String(x.schedule_id) === String(id); })[0] || {}).status; };
  if (st(soal.t1.schedule_id) !== 'PAID') sisa.push('Tugas 1: uang muka belum ' + (st(soal.t1.schedule_id) === 'APPROVED' ? 'ditandai lunas' : 'dilengkapi / disetujui') + '.');
  [soal.S2, soal.S4].forEach(function (x) { if (st(x.schedule_id) !== 'PAID') sisa.push('Tugas 2: ' + x.invoice_no + ' belum lunas.'); });
  if (st(soal.S3.schedule_id) !== 'PAID') sisa.push('Tugas 3: pembayaran sebagian belum dilakukan.');
  return { sisa: sisa };
}

// ===================== SOAL & PENILAIAN · SMARTFIN MODUL 4 (Bank) =====================
// Data peserta di tab fin_bank / fin_bank_txn / fin_bank_recon (kolom Latihan_Untuk).
// Peserta berperan sebagai finance HO (FIN-AP) yang menginput mutasi & rekonsiliasi, sekaligus PJ yang menyetujui.
// Saldo SmartFin latihan = jumlah mutasi disetujui (termasuk mutasi dari modul lain, jenis JOURNAL, tidak tampil di daftar).
// Tugas 1 (25): tambah rekening baru + saldo awal sesuai rekening koran, setujui.
// Tugas 2 (25): input mutasi dari rekening koran Mandiri (transfer, biaya admin, bunga, pajak bunga), setujui.
// Tugas 3 (25): approval PJ mutasi BCA dari staf lain (1 nominal tidak sesuai rekening koran → tolak & input ulang).
// Tugas 4 (25): rekonsiliasi Mandiri (harus cocok) & BCA (selisih setoran klien yang belum dicatat → beri penjelasan).
var F4_KUNCI_NOMINAL = ['nominal', 'beda', 'tidak sesuai', 'selisih', 'salah', '150', 'rekening koran', 'jumlah'];
var F4_KUNCI_SELISIH = ['setor', 'klien', 'piutang', 'belum', 'pertamina', 'phm', 'ar', 'invoice'];

function buatSoalF4_(ss, p, now) {
  var rid = Number(p.result_id), pt = putaran_(), r = rng_(rid * 937 + pt * 4973 + 7);
  var tgl = function (d) { return ymd_(addDays_(now, -d)); };
  var bid = function (k) { return 766000000 + rid * 10 + k; }, tid = function (k) { return 767000000 + rid * 100 + k; };
  var ref = function (k) { return 'RK' + String(100000 + (rid * 7919 + k * 3571 + pt) % 899999); };
  var mOpen = Math.round((180 + r() * 120) * 1000000), cOpen = Math.round((60 + r() * 40) * 1000000);
  var bunga = Math.round((300 + r() * 250)) * 1000, pajak = Math.round(bunga * 0.2), bungaC = Math.round((150 + r() * 150)) * 1000;
  var last4 = String(1000 + (rid * 37 + pt) % 9000);
  var soal = { modul: 4, putaran: pt, cut: tgl(40), akhir: tgl(2),
    bank: { mandiri: bid(1), bca: bid(2) },
    baru: { bank_name: 'Bank BRI', label: 'BRI Proyek 016', last4: last4, tanggal: tgl(12), saldo: 1000000, ref: 'RK BRI ' + tgl(12).slice(0, 7) },
    mandiri: { open: mOpen, jurnal: [[tgl(30), 'Penerimaan termin PT Pertamina Hulu Mahakam', 120000000], [tgl(20), 'Pembayaran PT Delta Pipa Nusantara', -48285000]],
               input: [{ kind: 'TRANSFER', tanggal: tgl(10), nilai: 50000000, ket: 'Transfer dana proyek ke BRI Proyek 016', ref: ref(1) },
                       { kind: 'ADMIN_FEE', tanggal: tgl(3), nilai: 25000, ket: 'Biaya administrasi bulanan', ref: '' },
                       { kind: 'INTEREST', tanggal: tgl(2), nilai: bunga, ket: 'Bunga / jasa giro', ref: '' },
                       { kind: 'INTEREST_TAX', tanggal: tgl(2), nilai: pajak, ket: 'Pajak bunga 20%', ref: '' }] },
    bca: { open: cOpen, jurnal: [[tgl(25), 'Pembayaran CV Baja Mandiri', -21867000]],
           sinta: [{ id: tid(51), kind: 'ADMIN_FEE', tanggal: tgl(3), nilai: 15000, ket: 'Biaya administrasi bulanan' },
                   { id: tid(52), kind: 'INTEREST', tanggal: tgl(2), nilai: bungaC, ket: 'Jasa giro' },
                   { id: tid(53), kind: 'OTHER_OUT', tanggal: tgl(8), nilai: 1500000, benar: 150000, akun: '6-1610', ket: 'Biaya provisi & administrasi pinjaman', trap: true }],
           setoran: [tgl(4), 'SETORAN TRF PT PERTAMINA HULU MAHAKAM', 35000000] } };
  pasangSimulasiF4_(ss, p, soal);
  return soal;
}

function pasangSimulasiF4_(ss, p, soal) {
  var rid = String(p.result_id), now = new Date().toISOString(), B = soal.bank, n = 0;
  var tid = function () { n++; return 767000000 + Number(rid) * 100 + n; };
  upsert_(ss, 'fin_bank', TABLES.fin_bank, [
    { bank_id: B.mandiri, bank_name: 'Bank Mandiri', label: 'Mandiri Operasional HO', last4: '2231', coa_code: '1-1201', is_active: true, Latihan_Untuk: rid },
    { bank_id: B.bca, bank_name: 'BCA', label: 'BCA Proyek', last4: '7710', coa_code: '1-1202', is_active: true, Latihan_Untuk: rid }]);
  var tx = [
    { txn_id: tid(), kind: 'OPENING', bank_id: B.mandiri, txn_date: soal.cut, amount: soal.mandiri.open, description: 'Saldo awal per ' + soal.cut, ref_no: 'RK Mandiri', status: 'APPROVED', requested_by: 'Sinta Dewi', approved_by: 'Andi Pratama', Latihan_Untuk: rid },
    { txn_id: tid(), kind: 'OPENING', bank_id: B.bca, txn_date: soal.cut, amount: soal.bca.open, description: 'Saldo awal per ' + soal.cut, ref_no: 'RK BCA', status: 'APPROVED', requested_by: 'Sinta Dewi', approved_by: 'Andi Pratama', Latihan_Untuk: rid }];
  soal.mandiri.jurnal.forEach(function (j) { tx.push({ txn_id: tid(), kind: 'JOURNAL', bank_id: B.mandiri, txn_date: j[0], amount: j[2], description: j[1], status: 'APPROVED', Latihan_Untuk: rid }); });
  soal.bca.jurnal.forEach(function (j) { tx.push({ txn_id: tid(), kind: 'JOURNAL', bank_id: B.bca, txn_date: j[0], amount: j[2], description: j[1], status: 'APPROVED', Latihan_Untuk: rid }); });
  soal.bca.sinta.forEach(function (s) {
    tx.push({ txn_id: s.id, kind: s.kind, bank_id: B.bca, txn_date: s.tanggal, amount: s.nilai, account_code: s.akun || null, description: s.ket, ref_no: null,
              status: 'PLANNED', requested_by: 'Sinta Dewi', requested_by_id: 89100002, created_at: now, Latihan_Untuk: rid });
  });
  upsert_(ss, 'fin_bank_txn', TABLES.fin_bank_txn, tx);
}
function paketAdaF4_(ss, soal) { return keysOf_(ss, 'fin_bank').indexOf(String(soal.bank.mandiri)) >= 0; }

function f4Koran_(nama, no, awal, tglAwal, rows, akhir) {
  return { jenis: 'koran', bank: nama, no: no, periode: tglAwal + ' s/d ' + akhir, saldo_awal: awal, rows: rows, label: 'Rekening koran ' + nama };
}
function tampilF4_(soal) {
  var M = soal.mandiri, C = soal.bca, lbl = { TRANSFER: 'Transfer antar rekening', ADMIN_FEE: 'Biaya admin bank', INTEREST: 'Bunga / jasa giro', INTEREST_TAX: 'Pajak bunga' };
  var korM = f4Koran_('Bank Mandiri · Mandiri Operasional HO', '****2231', M.open, soal.cut,
    M.jurnal.map(function (j) { return [j[0], j[1], j[2]]; }).concat(M.input.map(function (x) {
      return [x.tanggal, x.kind === 'TRANSFER' ? 'TRF KE BRI ' + soal.baru.last4 + ' ' + x.ref : x.kind === 'ADMIN_FEE' ? 'BIAYA ADM' : x.kind === 'INTEREST' ? 'BUNGA' : 'PAJAK BUNGA',
              ['INTEREST'].indexOf(x.kind) >= 0 ? x.nilai : -x.nilai]; })), soal.akhir);
  var korC = f4Koran_('BCA · BCA Proyek', '****7710', C.open, soal.cut,
    C.jurnal.map(function (j) { return [j[0], j[1], j[2]]; }).concat([[C.setoran[0], C.setoran[1], C.setoran[2]]]).concat(C.sinta.map(function (s) {
      return [s.tanggal, s.kind === 'ADMIN_FEE' ? 'BIAYA ADM' : s.kind === 'INTEREST' ? 'JASA GIRO' : 'BIAYA PROVISI PINJAMAN', s.kind === 'INTEREST' ? s.nilai : -(s.benar || s.nilai)]; })), soal.akhir);
  var korB = f4Koran_('Bank BRI · ' + soal.baru.label, '****' + soal.baru.last4, 0, soal.baru.tanggal, [[soal.baru.tanggal, 'SETORAN AWAL PEMBUKAAN REKENING', soal.baru.saldo]], soal.baru.tanggal);
  korB.label = 'Rekening koran BRI (pembukaan)';
  return {
    petunjuk: 'Semua tugas di menu Bank. Anda berperan sebagai finance HO yang menginput mutasi dan rekonsiliasi, sekaligus PJ yang menyetujui. Semua angka diambil dari rekening koran (unduh dari tombol di tiap tugas). Setelah semua selesai, klik "Saya sudah selesai praktik".',
    tugas: [
      { judul: 'Tugas 1 · Rekening baru & saldo awal (bobot 25)', baris: [
        ['1a · Tambah rekening', 'Di form "Tambah Rekening": nama bank ' + soal.baru.bank_name + ', label ' + soal.baru.label + ', 4 digit terakhir ' + soal.baru.last4 + '.'],
        ['1b · Saldo awal', 'Klik "+ Saldo awal": rekening ' + soal.baru.label + ', tanggal cut-off dan saldo sesuai rekening koran BRI (pembukaan), no. rekening koran "' + soal.baru.ref + '". Lalu setujui sebagai PJ.']
      ], nota: [korB], catatan: 'Saldo awal hanya sekali per rekening. Mutasi sebelum tanggal cut-off tidak bisa diinput.' },
      { judul: 'Tugas 2 · Mutasi dari rekening koran Mandiri (bobot 25)', baris: [
        ['Yang diinput', 'Transaksi di rekening koran Mandiri yang belum ada di SmartFin: transfer ke BRI, biaya admin, bunga, dan pajak bunga. (Penerimaan termin & pembayaran vendor sudah tercatat otomatis dari modul lain.)'],
        ['Cara', 'Klik "+ Mutasi": pilih jenis (' + Object.keys(lbl).map(function (k) { return lbl[k]; }).join(', ') + '), rekening, tanggal & nilai sesuai rekening koran. Untuk transfer pilih rekening tujuan BRI Proyek 016 dan isi no. referensi ' + M.input[0].ref + '. Setelah itu setujui sebagai PJ.']
      ], nota: [korM], catatan: 'Kerjakan Tugas 1 dulu: transfer ke BRI butuh rekening BRI yang sudah ada.' },
      { judul: 'Tugas 3 · Approval PJ mutasi BCA (bobot 25)', baris: [
        ['Antrean', '3 mutasi rekening BCA Proyek yang diinput Sinta Dewi (status Menunggu PJ).'],
        ['Yang dicek', 'Cocokkan jenis, tanggal, dan nilai tiap mutasi dengan rekening koran BCA.'],
        ['Keputusan', 'Mutasi yang sesuai: Setujui. Mutasi yang tidak sesuai: Tolak dengan alasan, lalu input ulang mutasi dengan nilai yang benar (jenis Lainnya keluar, akun 6-1610) dan setujui.']
      ], nota: [korC], catatan: 'Mutasi yang sudah disetujui langsung terposting ke jurnal dan tidak bisa ditolak lagi.' },
      { judul: 'Tugas 4 · Rekonsiliasi bank (bobot 25)', baris: [
        ['4a · Mandiri', 'Setelah Tugas 2 selesai, klik "+ Rekonsiliasi": rekening Mandiri Operasional HO, per tanggal ' + soal.akhir + ', saldo akhir rekening koran Mandiri. Selisih harus 0, lalu setujui sebagai PJ.'],
        ['4b · BCA', 'Rekonsiliasi BCA Proyek per tanggal ' + soal.akhir + ' dengan saldo akhir rekening koran BCA. Kalau masih ada selisih, cari penyebabnya di rekening koran dan tulis penjelasannya di kolom "Penjelasan selisih", lalu setujui.']
      ], catatan: 'Jangan menambah mutasi fiktif hanya supaya selisih jadi 0. Transaksi yang seharusnya dicatat modul lain cukup dijelaskan.' }
    ]
  };
}

function dataF4_(ss, rid) {
  var all = loadAll_(function (t) { return t.indexOf('fin_') === 0; });
  var f = function (t) { return (all[t] || []).filter(function (x) { return String(x.Latihan_Untuk || '') === String(rid); }); };
  return { bank: f('fin_bank'), tx: f('fin_bank_txn'), rec: f('fin_bank_recon') };
}
function f4Saldo_(d, bankId, sampai) {
  var IN = ['OPENING', 'INTEREST', 'OTHER_IN'];
  return d.tx.filter(function (t) { return t.status === 'APPROVED' && String(t.txn_date).slice(0, 10) <= sampai; }).reduce(function (s, t) {
    var a = Number(t.amount || 0);
    if (t.kind === 'JOURNAL') return s + (String(t.bank_id) === String(bankId) ? a : 0);
    if (t.kind === 'TRANSFER') return s + (String(t.bank_id) === String(bankId) ? -a : 0) + (String(t.to_bank_id) === String(bankId) ? a : 0);
    if (String(t.bank_id) !== String(bankId)) return s;
    return s + (IN.indexOf(t.kind) >= 0 ? a : -a);
  }, 0);
}
function f4SaldoKoran_(k) { return k.rows.reduce(function (s, x) { return s + x[2]; }, k.saldo_awal); }

function hitungF4_(ss, p, soal) {
  var rid = Number(p.result_id), owner = PESERTA_ID_BASE + rid, d = dataF4_(ss, rid), B = soal.bank, tm = tampilF4_(soal);
  var row = function (arr, label, pn, maks, ket) { arr.push({ label: label, poin: Math.round(pn), maks: maks, ket: ket }); return pn; };
  var mine = d.tx.filter(function (t) { return String(t.requested_by_id) === String(owner) && t.status !== 'REJECTED'; });
  var tglOk = function (t, want) { return String(t.txn_date).slice(0, 10) === want; };
  // ---------- Tugas 1 ----------
  var R1 = [], n1 = 0, nb = d.bank.filter(function (b) { return String(b.bank_id) !== String(B.mandiri) && String(b.bank_id) !== String(B.bca); });
  var bri = nb.filter(function (b) { return lower_(b.bank_name + ' ' + b.label).indexOf('bri') >= 0; })[0] || nb[0];
  if (!bri) row(R1, '1a · Rekening baru', 0, 100, 'Belum ditambahkan');
  else {
    var pb = (lower_(bri.bank_name).indexOf('bri') >= 0 ? 10 : 0) + (normTeks_(bri.label) === normTeks_(soal.baru.label) ? 10 : 0) + (String(bri.last4 || '') === soal.baru.last4 ? 10 : 0);
    n1 += row(R1, '1a · Rekening baru', pb, 30, pb === 30 ? 'Sesuai' : 'Ada isian yang tidak sesuai (nama bank / label / 4 digit terakhir)');
    var op = d.tx.filter(function (t) { return t.kind === 'OPENING' && String(t.bank_id) === String(bri.bank_id) && t.status !== 'REJECTED'; })[0];
    if (!op) row(R1, '1b · Saldo awal', 0, 70, 'Belum diajukan');
    else {
      var po = (Number(op.amount) === soal.baru.saldo ? 30 : 0) + (tglOk(op, soal.baru.tanggal) ? 20 : 0) + (op.status === 'APPROVED' ? 20 : 0);
      var ko = []; if (Number(op.amount) !== soal.baru.saldo) ko.push('saldo ' + rupiah_(op.amount) + ', seharusnya ' + rupiah_(soal.baru.saldo));
      if (!tglOk(op, soal.baru.tanggal)) ko.push('tanggal ' + String(op.txn_date).slice(0, 10) + ', seharusnya ' + soal.baru.tanggal);
      if (op.status !== 'APPROVED') ko.push('belum disetujui PJ');
      n1 += row(R1, '1b · Saldo awal', po, 70, ko.length ? ko.join('; ') : 'Sesuai');
    }
  }
  // ---------- Tugas 2 ----------
  var R2 = [], n2 = 0, pakai = [], lbl = { TRANSFER: 'Transfer ke BRI', ADMIN_FEE: 'Biaya admin', INTEREST: 'Bunga', INTEREST_TAX: 'Pajak bunga' };
  soal.mandiri.input.forEach(function (x) {
    var c = mine.filter(function (t) { return t.kind === x.kind && String(t.bank_id) === String(B.mandiri) && pakai.indexOf(t) < 0; });
    var t = c.filter(function (y) { return Number(y.amount) === x.nilai; })[0] || c[0];
    if (!t) { row(R2, lbl[x.kind], 0, 25, 'Belum diinput'); return; }
    pakai.push(t);
    var pn = 0, k = [];
    if (Number(t.amount) === x.nilai) pn += 8; else k.push('nilai ' + rupiah_(t.amount) + ', seharusnya ' + rupiah_(x.nilai));
    if (tglOk(t, x.tanggal)) pn += 5; else k.push('tanggal ' + String(t.txn_date).slice(0, 10) + ', seharusnya ' + x.tanggal);
    if (x.kind === 'TRANSFER') { if (bri && String(t.to_bank_id) === String(bri.bank_id)) pn += 2; else k.push('rekening tujuan bukan ' + soal.baru.label); } else pn += 2;
    if (t.status === 'APPROVED') pn += 10; else k.push('belum disetujui PJ');
    n2 += row(R2, lbl[x.kind], pn, 25, k.length ? k.join('; ') : 'Sesuai');
  });
  var lebihM = mine.filter(function (t) { return String(t.bank_id) === String(B.mandiri) && pakai.indexOf(t) < 0 && t.kind !== 'OPENING'; }).length;
  if (lebihM) { n2 = Math.max(0, n2 - 10 * lebihM); row(R2, 'Mutasi berlebih', -10 * lebihM, 0, lebihM + ' mutasi Mandiri di luar rekening koran'); }
  // ---------- Tugas 3 ----------
  var R3 = [], n3 = 0;
  soal.bca.sinta.forEach(function (s) {
    var t = d.tx.filter(function (y) { return String(y.txn_id) === String(s.id); })[0] || {}, pn = 0, ket;
    if (!s.trap) { pn = t.status === 'APPROVED' ? 25 : 0; ket = t.status === 'APPROVED' ? 'Benar: disetujui' : t.status === 'REJECTED' ? 'Mutasi ini sesuai rekening koran, tapi ditolak' : 'Belum diproses'; }
    else {
      var al = lower_(t.reject_reason);
      if (t.status === 'REJECTED') { pn = al.length < 10 ? 18 : (adaKunci_(al, F4_KUNCI_NOMINAL) ? 30 : 24); ket = 'Ditolak' + (al.length < 10 ? ' (alasan terlalu singkat)' : adaKunci_(al, F4_KUNCI_NOMINAL) ? ' dengan alasan tepat' : ' (alasan kurang jelas: nominal tidak sesuai rekening koran)'); }
      else if (t.status === 'APPROVED') ket = 'Jebakan lolos: rekening koran mencatat ' + rupiah_(s.benar) + ', bukan ' + rupiah_(s.nilai);
      else ket = 'Belum diproses (seharusnya ditolak: nominal tidak sesuai rekening koran)';
    }
    n3 += row(R3, 'Sinta · ' + s.ket + ' ' + rupiah_(s.nilai), pn, s.trap ? 30 : 25, ket);
  });
  var tr = soal.bca.sinta.filter(function (s) { return s.trap; })[0];
  var ul = mine.filter(function (t) { return String(t.bank_id) === String(B.bca) && t.kind === 'OTHER_OUT'; });
  var u = ul.filter(function (t) { return Number(t.amount) === tr.benar; })[0];
  var pu = u ? (u.status === 'APPROVED' ? 10 : 5) + (u.account_code === tr.akun ? 5 : 0) + (tglOk(u, tr.tanggal) ? 5 : 0) : 0;
  n3 += row(R3, 'Input ulang provisi ' + rupiah_(tr.benar), pu, 20, !u ? (ul.length ? 'Diinput dengan nilai ' + rupiah_(ul[0].amount) + ', seharusnya ' + rupiah_(tr.benar) : 'Belum diinput ulang') :
    pu === 20 ? 'Sesuai' : [u.status !== 'APPROVED' ? 'belum disetujui' : '', u.account_code !== tr.akun ? 'akun seharusnya ' + tr.akun : '', !tglOk(u, tr.tanggal) ? 'tanggal seharusnya ' + tr.tanggal : ''].filter(Boolean).join('; '));
  // ---------- Tugas 4 ----------
  var R4 = [], n4 = 0, korM = tm.tugas[1].nota[0], korC = tm.tugas[2].nota[0], sM = f4SaldoKoran_(korM), sC = f4SaldoKoran_(korC);
  var rec = function (bankId) { return d.rec.filter(function (x) { return String(x.bank_id) === String(bankId) && String(x.period_end).slice(0, 10) === soal.akhir; })[0]; };
  var rm = rec(B.mandiri);
  if (!rm) row(R4, '4a · Rekonsiliasi Mandiri', 0, 50, 'Belum dibuat');
  else {
    var pm = 0, km = [];
    if (Number(rm.statement_balance) === sM) pm += 20; else km.push('saldo rekening koran ' + rupiah_(rm.statement_balance) + ', seharusnya ' + rupiah_(sM));
    if (rm.status === 'APPROVED') { pm += 15; if (Number(rm.difference) === 0) pm += 15; else km.push('disetujui dengan selisih ' + rupiah_(rm.difference) + ' (lengkapi mutasi Tugas 2)'); }
    else km.push('belum disetujui PJ');
    n4 += row(R4, '4a · Rekonsiliasi Mandiri', pm, 50, km.length ? km.join('; ') : 'Sesuai, selisih 0');
  }
  var rc = rec(B.bca);
  if (!rc) row(R4, '4b · Rekonsiliasi BCA', 0, 50, 'Belum dibuat');
  else {
    var pc = 0, kc = [];
    if (Number(rc.statement_balance) === sC) pc += 20; else kc.push('saldo rekening koran ' + rupiah_(rc.statement_balance) + ', seharusnya ' + rupiah_(sC));
    if (adaKunci_(rc.notes, F4_KUNCI_SELISIH)) pc += 20; else kc.push(rc.notes ? 'penjelasan selisih kurang tepat (setoran klien belum dicatat di AR)' : 'penjelasan selisih kosong');
    if (rc.status === 'APPROVED') pc += 10; else kc.push('belum disetujui PJ');
    n4 += row(R4, '4b · Rekonsiliasi BCA', pc, 50, kc.length ? kc.join('; ') : 'Sesuai (selisih ' + rupiah_(rc.difference) + ' dijelaskan)');
  }
  var N = [n1, n2, n3, n4].map(function (x) { return Math.max(0, Math.min(100, Math.round(x))); });
  var mulai = nb.length > 0 || mine.length > 0 || d.rec.length > 0 || d.tx.some(function (t) { return t.kind !== 'JOURNAL' && t.kind !== 'OPENING' && t.status !== 'PLANNED'; });
  return { nilai: Math.round((N[0] + N[1] + N[2] + N[3]) / 4), tugas1: N[0], tugas2: N[1], mulai_aksi: mulai,
    detail: { tugas1: { judul: 'Tugas 1 · Rekening baru & saldo awal (bobot 25)', nilai: N[0], rincian: R1 },
              tugas2: { judul: 'Tugas 2 · Mutasi Mandiri (bobot 25)', nilai: N[1], rincian: R2 },
              tugas3: { judul: 'Tugas 3 · Approval PJ mutasi BCA (bobot 25)', nilai: N[2], rincian: R3 },
              tugas4: { judul: 'Tugas 4 · Rekonsiliasi (bobot 25)', nilai: N[3], rincian: R4 } } };
}
function progresF4_(ss, p, soal) {
  var d = dataF4_(ss, Number(p.result_id)), sisa = [], B = soal.bank;
  if (d.bank.length < 3) sisa.push('Tugas 1: rekening ' + soal.baru.label + ' belum ditambahkan.');
  var pend = d.tx.filter(function (t) { return t.status === 'PLANNED'; });
  if (pend.length) sisa.push(pend.length + ' mutasi masih menunggu persetujuan PJ.');
  [[B.mandiri, 'Mandiri'], [B.bca, 'BCA']].forEach(function (z) {
    var r = d.rec.filter(function (x) { return String(x.bank_id) === String(z[0]); })[0];
    if (!r) sisa.push('Tugas 4: rekonsiliasi ' + z[1] + ' belum dibuat.'); else if (r.status !== 'APPROVED') sisa.push('Tugas 4: rekonsiliasi ' + z[1] + ' belum disetujui.');
  });
  return { sisa: sisa };
}

// Data referensi awal (dibuat otomatis oleh build_ref.py dari ref-data.json).
// <REF_DATA>
var REF_DATA = {"departemen":["Board of Directors","Civil Construction","Direct Project (Umum)","Engineering","HR Operations / HR Admin","HSE","Logistics & Distribution","Mechanical Construction","Performance Management","Procurement / Purchasing","Project","Project Control","QAC","Tender & Proposal (Bidding)","Warehousing & Inventory Control"],"projects":[{"code":"014","name":"Small Pipeline & Maintenances Services","client":"","divisi":"Operation","projectType":"CLIENT","status":"ACTIVE"},{"code":"015","name":"TUBULAR & PIPE CONSTRUCTION MAINTENANCE SERVICES","client":"PT. Pertamina Hulu Mahakam","divisi":"Operation","projectType":"CLIENT","status":"ACTIVE"},{"code":"901","name":"Direksi (Non-Project)","client":"Internal BIMA","divisi":"Direksi","projectType":"INTERNAL","status":"ACTIVE"},{"code":"902","name":"Business Development (Non-Project)","client":"Internal BIMA","divisi":"Bussiness Development","projectType":"INTERNAL","status":"ACTIVE"},{"code":"903","name":"Human Resources (Non-Project)","client":"Internal BIMA","divisi":"Human Resources","projectType":"INTERNAL","status":"ACTIVE"},{"code":"904","name":"Supply Chains (Non-Project)","client":"Internal BIMA","divisi":"Supply Chains","projectType":"INTERNAL","status":"ACTIVE"},{"code":"905","name":"Operation Overhead (Non-Project)","client":"Internal BIMA","divisi":"Operation","projectType":"INTERNAL","status":"ACTIVE"}],"workorders":[{"number":"WO-014-IND","title":"Project Indirect / PMT — 014","projectCode":"014","woKind":"INDIRECT","departemen":"","status":"APPROVED"},{"number":"WO-001","title":"Various Service Tanjung Batu","projectCode":"015","woKind":"DIRECT","departemen":"","status":"APPROVED"},{"number":"WO-001-PHM","title":"Tanjung Batu Area","projectCode":"015","woKind":"DIRECT","departemen":"","status":"APPROVED"},{"number":"WO-015-IND","title":"Project Indirect / PMT — 015","projectCode":"015","woKind":"INDIRECT","departemen":"","status":"APPROVED"},{"number":"WO-901-BOD","title":"Board of Directors — Overhead Departemen","projectCode":"901","woKind":"OVERHEAD","departemen":"Board of Directors","status":"APPROVED"},{"number":"WO-902-TND","title":"Tender & Proposal (Bidding) — Overhead Departemen","projectCode":"902","woKind":"OVERHEAD","departemen":"Tender & Proposal (Bidding)","status":"APPROVED"},{"number":"WO-903-HRA","title":"HR Operations / HR Admin — Overhead Departemen","projectCode":"903","woKind":"OVERHEAD","departemen":"HR Operations / HR Admin","status":"APPROVED"},{"number":"WO-904-LOG","title":"Logistics & Distribution — Overhead Departemen","projectCode":"904","woKind":"OVERHEAD","departemen":"Logistics & Distribution","status":"APPROVED"},{"number":"WO-904-PRC","title":"Procurement / Purchasing — Overhead Departemen","projectCode":"904","woKind":"OVERHEAD","departemen":"Procurement / Purchasing","status":"APPROVED"},{"number":"WO-904-WHS","title":"Warehousing & Inventory Control — Overhead Departemen","projectCode":"904","woKind":"OVERHEAD","departemen":"Warehousing & Inventory Control","status":"APPROVED"},{"number":"WO-905-DPU","title":"Direct Project (Umum) — Overhead Departemen","projectCode":"905","woKind":"OVERHEAD","departemen":"Direct Project (Umum)","status":"APPROVED"},{"number":"WO-905-HSE","title":"HSE — Overhead Departemen","projectCode":"905","woKind":"OVERHEAD","departemen":"HSE","status":"APPROVED"},{"number":"WO-905-PCT","title":"Project Control — Overhead Departemen","projectCode":"905","woKind":"OVERHEAD","departemen":"Project Control","status":"APPROVED"},{"number":"WO-905-QAC","title":"QAC — Overhead Departemen","projectCode":"905","woKind":"OVERHEAD","departemen":"QAC","status":"APPROVED"}],"material":[{"ID":7,"Group":"Kawat Beton","Specification":"Kawat Bendrat","Size":"1 kg / roll","Unit":"Kg"},{"ID":12,"Group":"Bata","Specification":"Bata Merah Press","Size":"Standar","Unit":"Ea"},{"ID":24,"Group":"Atap","Specification":"Spandek / Seng Gelombang","Size":"Lebar 1 m","Unit":"Meter"},{"ID":26,"Group":"Beton Ready Mix","Specification":"Mutu K-250 / K-300 (Struktural)","Size":"Slump 12±2 cm","Unit":"M3"},{"ID":27,"Group":"Beton Ready Mix","Specification":"Mutu K-350 / K-400 (Heavy Duty)","Size":"Slump 12±2 cm","Unit":"M3"},{"ID":28,"Group":"Geotextile","Specification":"Geotextile Woven (Tenun)","Size":"150 gr - 250 gr","Unit":"M2"},{"ID":29,"Group":"Geotextile","Specification":"Geotextile Non-Woven (Tanpa Tenun)","Size":"150 gr - 250 gr","Unit":"M2"},{"ID":34,"Group":"Wiremesh","Specification":"Wiremesh Lembaran M10","Size":"2,1 m x 5,4 m","Unit":"Lembar"},{"ID":36,"Group":"Baja Profil","Specification":"Besi WF (Wide Flange)","Size":"WF 150 / WF 200 / WF 250","Unit":"Batang"},{"ID":45,"Group":"Bahan Aditif","Specification":"Calbond / Bonding Agent (Pelekat Beton)","Size":"1 Liter / 5 Liter","Unit":"Galon"},{"ID":46,"Group":"Bahan Aditif","Specification":"Pengeras Beton (Calam/Sika)","Size":"1 Liter / 5 Liter","Unit":"Galon"},{"ID":47,"Group":"Bahan Aditif","Specification":"Grouting Semen (SikaGrout)","Size":"25 kg","Unit":"Sak"},{"ID":55,"Group":"Aspal","Specification":"Aspal Drum Pertamina (Pen 60/70)","Size":"155 kg","Unit":"Drum"},{"ID":58,"Group":"Aspal","Specification":"Aspal Hotmix (AC-BC / Lapis Antara)","Size":"Curah","Unit":"Ton"},{"ID":59,"Group":"Aspal","Specification":"Aspal Cold Mix (Instan / Tambalan)","Size":"25 kg","Unit":"Sak"},{"ID":64,"Group":"Dewatering","Specification":"Selang Terpal Buang (Submersible)","Size":"Diameter 2 inci - 4 inci","Unit":"Meter"},{"ID":67,"Group":"Bekisting","Specification":"Swivel Clamp / Fixed Clamp","Size":"Standard","Unit":"Ea"},{"ID":70,"Group":"K3 & Keamanan","Specification":"Barrier Beton / Pembatas Jalan","Size":"100 cm x 60 cm x 80 cm","Unit":"Ea"},{"ID":72,"Group":"K3 & Keamanan","Specification":"Terpal Plastik Proyek (A3 / A5 / A12)","Size":"Berbagai Ukuran","Unit":"Lembar"},{"ID":76,"Group":"Pengujian Lapangan","Specification":"Cetakan Kubus Beton (Besi Cor)","Size":"15 cm x 15 cm x 15 cm","Unit":"Ea"},{"ID":78,"Group":"Pengujian Lapangan","Specification":"Sand Cone Test Kit","Size":"Standard","Unit":"Set"},{"ID":79,"Group":"Pipa Air Bersih","Specification":"Pipa PPR PN-10 (Air Dingin)","Size":"Diameter 1/2 inci - 2 inci","Unit":"Batang"},{"ID":80,"Group":"Pipa Air Bersih","Specification":"Pipa PPR PN-20 (Air Panas)","Size":"Diameter 1/2 inci - 2 inci","Unit":"Batang"},{"ID":85,"Group":"Katup / Valve","Specification":"Ball Valve (Kuningan/Stainless Steel)","Size":"Diameter 1/2 inci - 2 inci","Unit":"Ea"},{"ID":95,"Group":"Pompa Air","Specification":"Pompa Submersible (Deep Well / Sumur)","Size":"Kapasitas Sesuai Desain","Unit":"Set"},{"ID":97,"Group":"Pemadam Kebakaran","Specification":"Fire Hose Cabinet (FHC) Indoor / Outdoor","Size":"Lengkap Box & Aksesoris","Unit":"Set"},{"ID":104,"Group":"Sistem AC","Specification":"AC Split Wall (Indoor + Outdoor)","Size":"1/2 PK / 1 PK / 2 PK","Unit":"Set"},{"ID":105,"Group":"Sistem AC","Specification":"AC Cassette (Ceiling Type)","Size":"2 PK / 3 PK / 5 PK","Unit":"Set"},{"ID":112,"Group":"Air Outlet","Specification":"Diffuser Supply Air / Return Air (Aluminium)","Size":"Berbagai Ukuran (6\"x6\" s.d 24\"x24\")","Unit":"Ea"},{"ID":115,"Group":"Air Damper","Specification":"Fire Damper (FSD) Otomatis","Size":"Sesuai Ukuran Ducting","Unit":"Ea"},{"ID":116,"Group":"Instrumen Plumbing","Specification":"Pressure Gauge (Alat Ukur Tekanan Air)","Size":"0 - 10 Bar / 0 - 16 Bar","Unit":"Ea"},{"ID":122,"Group":"Drainase Gedung","Specification":"Floor Drain (Saringan Kamar Mandi) Kotak","Size":"Standard (Stainless Steel / Kuningan)","Unit":"Ea"},{"ID":123,"Group":"Drainase Gedung","Specification":"Clean Out (Lubang Kontrol Pipa Limbah)","Size":"Diameter 2 inci - 4 inci (Cast Iron/PVC)","Unit":"Ea"},{"ID":124,"Group":"Drainase Gedung","Specification":"Grease Trap (Penyaring Lemak Dapur)","Size":"Portable (Plastik / Stainless)","Unit":"Ea"},{"ID":126,"Group":"Aksesoris Pipa","Specification":"Strainer (Y-Strainer Pengendap Kotoran)","Size":"Diameter 2 inci - 6 inci (Flange)","Unit":"Ea"},{"ID":128,"Group":"Penunjang Pompa","Specification":"Pelampung Elektrik (Float Switch/WLC)","Size":"Kabel 3 m - 5 m","Unit":"Ea"},{"ID":133,"Group":"Power Cable","Specification":"NYM (Kabel Tembaga Bungkus Putih/Instalasi)","Size":"2 x 1.5 mm2 / 3 x 2.5 mm2 / 4 x 4 mm2","Unit":"meter"},{"ID":134,"Group":"Power Cable","Specification":"FRC (Fire Resistance Cable / Tahan Api)","Size":"2 x 1.5 mm2 / 3 x 2.5 mm2","Unit":"meter"},{"ID":137,"Group":"Cable Ladder","Specification":"Tangga Kabel Galvanis (Heavy Structural)","Size":"200x100 mm / 400x100 mm / 600x100 mm","Unit":"batang"},{"ID":139,"Group":"Electrical Conduit","Specification":"Pipa Conduit PVC (High Impact)","Size":"Diameter 20 mm / 25 mm","Unit":"batang"},{"ID":141,"Group":"Conduit Accessories","Specification":"Aksesoris Pipa (T-Dus / Cross Dus / Coupling)","Size":"Standard","Unit":"ea"},{"ID":142,"Group":"Cable Lug","Specification":"Skun Kabel Tembaga (Tipe Ring / Garpu)","Size":"Berbagai Ukuran (Sesuai Penampang Kabel)","Unit":"ea"},{"ID":149,"Group":"Circuit Breaker","Specification":"ACB (Air Circuit Breaker - Panel Induk)","Size":"800A / 1200A / 1600A / 2500A","Unit":"ea"},{"ID":152,"Group":"Grounding Access.","Specification":"Bak Kontrol Grounding / Earthing Pit","Size":"Standard (Beton / PVC)","Unit":"ea"},{"ID":157,"Group":"Semen","Specification":"Tiga Roda","Size":"50 kg","Unit":"Sak"}],"consumables":[{"ID":1,"Group":"Grinding Disc","Specification":"Cutting","Size":"4 inch","Unit":"ea"},{"ID":2,"Group":"Grinding Disc","Specification":"Cutting","Size":"7 inch","Unit":"ea"},{"ID":3,"Group":"Electrode","Specification":"AWS E7016 / E7018 (Mild Steel)","Size":"3.2 mm","Unit":"kg"},{"ID":4,"Group":"Electrode","Specification":"AWS E308L-16 (Stainless Steel)","Size":"3.2 mm","Unit":"kg"},{"ID":5,"Group":"Grinding Disc","Specification":"Grinding / Asah","Size":"4 inch","Unit":"ea"},{"ID":9,"Group":"Drill Bit","Specification":"Beton SDS Plus","Size":"6 mm","Unit":"ea"},{"ID":13,"Group":"Silicone Sealant","Specification":"Acetic / Asam (Clear)","Size":"300 ml","Unit":"ea"},{"ID":14,"Group":"Silicone Sealant","Specification":"Neutral / Netral (Black)","Size":"300 ml","Unit":"ea"},{"ID":16,"Group":"Diamond Blade","Specification":"Potong Keramik / Beton (Wet)","Size":"4 inch","Unit":"ea"},{"ID":17,"Group":"Sandpaper","Specification":"Amplas Kain Roll / Grit 80","Size":"m","Unit":"meter"},{"ID":19,"Group":"PVC Glue","Specification":"Lem Pipa Kaleng","Size":"400 gr","Unit":"kaleng"},{"ID":27,"Group":"Plastic Bag","Specification":"Karung Brangkal / Sampah","Size":"50 kg","Unit":"ea"},{"ID":29,"Group":"Construction Rope","Specification":"Senar / Benang Bangunan","Size":"Standard","Unit":"roll"},{"ID":33,"Group":"Dynabolt","Specification":"Anchor Bolt / Baut Tanam","Size":"10 mm x 77 mm","Unit":"ea"},{"ID":35,"Group":"Chemical Anchor","Specification":"Lem Angkur Beton (Tipe Injeksi)","Size":"390 ml / 500 ml","Unit":"ea"},{"ID":37,"Group":"Screw","Specification":"Screw Roofing / SDS (Baja Ringan)","Size":"#12 x 50 mm","Unit":"ea"},{"ID":40,"Group":"Cutting Nozzle","Specification":"Mata Blender Potong Gas (LPG Type)","Size":"No. 1 / No. 2","Unit":"ea"},{"ID":41,"Group":"Welding Nozzle","Specification":"Mata Blender Potong Gas (Acetylene Type)","Size":"No. 1 / No. 2","Unit":"ea"},{"ID":42,"Group":"Anti Rust Spray","Specification":"WD-40 / Cairan Penembus Karat","Size":"400 ml","Unit":"kaleng"},{"ID":47,"Group":"Flange Gasket","Specification":"Gasket Tombo 1995 (Asbestos Free)","Size":"Tebal 2 mm / 3 mm","Unit":"lembar"},{"ID":49,"Group":"Gland Packing","Specification":"Teflon / Graphite Packing (Segel Pompa)","Size":"1/2 inch x 1/2 inch","Unit":"kg"},{"ID":58,"Group":"Insulation Tape","Specification":"Isolasi Listrik PVC (Vinyl Tape)","Size":"3/4 inch x 20 m","Unit":"roll"},{"ID":59,"Group":"Solvent Cement","Specification":"Pembersih / Cleaner Pipa PVC","Size":"500 ml","Unit":"kaleng"},{"ID":61,"Group":"Safety Glove","Specification":"Sarung Tangan Katun Bintik Karet","Size":"Aplikasi Sipil/Besi","Unit":"pasang"},{"ID":62,"Group":"Safety Glove","Specification":"Sarung Tangan Kulit Panjang (Welding)","Size":"Aplikasi Las","Unit":"pasang"},{"ID":64,"Group":"Safety Mask","Specification":"Masker Respirator Partikulat (N95)","Size":"Isi 20 pcs","Unit":"kotak"},{"ID":67,"Group":"Grinding Disc","Specification":"Cutting","Size":"14 inch","Unit":"ea"},{"ID":68,"Group":"Pantry Supplies","Specification":"Kapal Api Special Merah","Size":"20 sachet @ 6 gram","Unit":"Sachet"},{"ID":71,"Group":"Pantry Supplies","Specification":"Teh","Size":"isi 25 sachet @ 1,8 gr","Unit":"Kotak"},{"ID":73,"Group":"Pantry Supplies","Specification":"Susu Kental Manis Indomilk","Size":"370 gram","Unit":"Can"}],"tools":[{"ID":9,"Group":"Rubber Mallet","Specification":"Palu Karet (Pemasangan Keramik/Paving)","Size":"8 oz / 16 oz","Unit":"ea"},{"ID":11,"Group":"Bar Cutter","Specification":"Gunting Beton Manual (Bolt Cutter)","Size":"24 inch / 36 inch / 42 inch","Unit":"ea"},{"ID":20,"Group":"Wheelbarrow","Specification":"Gerobak Sodor / Gerobak Sorong","Size":"Standard (Artco)","Unit":"ea"},{"ID":24,"Group":"Bolt Cutter","Specification":"Gunting Kawat Seling / Bendrat","Size":"8 inch","Unit":"ea"},{"ID":34,"Group":"Tamping Rammer","Specification":"Mesin Stamper Kuda (Pemadat Tanah)","Size":"Gasoline Engine","Unit":"unit"},{"ID":40,"Group":"Flaring Tool Kit","Specification":"Alat Mekar/Suar Pipa Tembaga AC","Size":"Standard Set","Unit":"set"},{"ID":42,"Group":"Pipe Threader","Specification":"Alat Senai Pipa Manual (Drat Luar Pipa)","Size":"1/2 inch s.d 1-1/4 inch / 1-1/2 s.d 2\"","Unit":"set"},{"ID":45,"Group":"Torque Wrench","Specification":"Kunci Momen / Pengencang Baut Flange","Size":"Kerapatan Sesuai Nm (Newton Meter)","Unit":"ea"},{"ID":47,"Group":"Screwdriver Set","Specification":"Obeng Plus & Minus Gg Karet Insulation","Size":"Set (Berbagai Ukuran)","Unit":"set"},{"ID":51,"Group":"Chain Block","Specification":"Takel Gantung / Chain Hoist","Size":"1 Ton / 2 Ton / 3 Ton / 5 Ton","Unit":"unit"},{"ID":52,"Group":"Webbing Sling","Specification":"Tali Sabuk Angkat Pipa / Struktur","Size":"Kapasitas 2 Ton / 3 Ton / 5 Ton","Unit":"ea"},{"ID":55,"Group":"Welding Electrode Holder","Specification":"Tang Las / Stang Las Listrik","Size":"300 Ampere / 500 Ampere","Unit":"ea"},{"ID":62,"Group":"Welding Machine","Specification":"Mesin Las Inverter SMAW (Stick)","Size":"160 Ampere / 200 Ampere / 250 Ampere","Unit":"unit"},{"ID":63,"Group":"Welding Machine","Specification":"Mesin Las TIG (Argon) / GTAW","Size":"200 Ampere","Unit":"unit"},{"ID":64,"Group":"Cut Off Machine","Specification":"Mesin Gerinda Duduk Potong Besi","Size":"14 inch","Unit":"unit"},{"ID":71,"Group":"Flashback Arrestor","Specification":"Katup Penahan Balik Api Gas (Untuk Regulator)","Size":"Oxygen / LPG / Acetylene","Unit":"pasang"},{"ID":72,"Group":"Spark Lighter","Specification":"Pemantik Api Las / Korek Las Mangkok","Size":"Standard","Unit":"ea"},{"ID":74,"Group":"Twin Welding Hose","Specification":"Selang Las Ganda (Selang Merah-Hijau/Biru)","Size":"Diameter 1/4 inci x 1/4 inci","Unit":"meter"},{"ID":77,"Group":"Pipe Wrap Around","Specification":"Sabuk Penggaris Keliling Pipa (Marking Potong)","Size":"Lebar 2-4 inci s.d Pipa Besar","Unit":"ea"},{"ID":78,"Group":"Center Finder","Specification":"Alat Pencari Titik Tengah Pipa (Dial/Sipat)","Size":"Standard","Unit":"ea"},{"ID":82,"Group":"Pipe Reamer","Specification":"Alat Pembersih Sisa Potongan Dalam Pipa","Size":"Inner/Outer Reamer","Unit":"ea"},{"ID":85,"Group":"Fillet Weld Gauge","Specification":"Penggaris Ukur Ketebalan Sudut Las (7 Pcs)","Size":"Standard","Unit":"set"},{"ID":87,"Group":"Air Compressor","Specification":"Mesin Kompresor Angin Elektrik / Engine","Size":"1 PK / 2 PK / 5 PK","Unit":"unit"},{"ID":91,"Group":"Cordless Impact Wrench","Specification":"Kunci Sok Baterai (Tanpa Kabel)","Size":"18V / 20V Heavy Torque","Unit":"unit"},{"ID":93,"Group":"Welding Machine","Specification":"Inverter SMAW / Stick (3-Phase Heavy Duty)","Size":"500 Ampere","Unit":"unit"},{"ID":96,"Group":"Welding Machine","Specification":"Diesel Engine Driven (Genset Las Lapangan)","Size":"500 Ampere","Unit":"unit"},{"ID":98,"Group":"Welding Machine","Specification":"Inverter GMAW / MIG-MAG (Heavy Structural)","Size":"500 Ampere","Unit":"unit"},{"ID":102,"Group":"Air Compressor","Specification":"Portable Screw Compressor (Diesel Engine)","Size":"375 CFM / 7 Bar","Unit":"unit"},{"ID":103,"Group":"Air Compressor","Specification":"Portable Screw Compressor (Diesel Engine)","Size":"750 CFM / 10 Bar","Unit":"unit"},{"ID":114,"Group":"Airless Spray Tip","Specification":"Mata Nozzle Airless Gun (Berbagai Kode Ukuran)","Size":"Tipe 517 / 519 / 521","Unit":"ea"},{"ID":122,"Group":"Wet Blasting Attach.","Specification":"Aksesoris Injeksi Air (Sistem Blasting Tanpa Debu)","Size":"Standard","Unit":"set"},{"ID":127,"Group":"Wet Film Gauge","Specification":"Sisir Pengukur Ketebalan Cat Basah (WFT Gauge)","Size":"Roda / Sisir Plat Aluminium","Unit":"ea"},{"ID":128,"Group":"Coating Thick. Gauge","Specification":"Alat Ukur Ketebalan Cat Kering (DFT Gauge Digital)","Size":"Tipe Ferrous / Non-Ferrous","Unit":"unit"},{"ID":129,"Group":"Surface Profile Gauge","Specification":"Alat Ukur Kekasaran Permukaan Plat Baja (Testex)","Size":"Digital / Analog Dial","Unit":"unit"},{"ID":131,"Group":"Holiday Detector","Specification":"Alat Uji Kebocoran/Pinhole Lapisan Cat Baja","Size":"High Voltage / Low Voltage","Unit":"unit"}],"heavyEquipment":[{"ID":2,"Group":"Excavator","Specification":"Large Crawler (Heavy Earthmoving / Quarry)","Size":"30 Ton - 40 Ton","Unit":"unit"},{"ID":4,"Group":"Excavator","Specification":"Wheeled Excavator (Roda Ban untuk Jalan Aspal)","Size":"13 Ton - 15 Ton","Unit":"unit"},{"ID":9,"Group":"Motor Grader","Specification":"Road Grading & Levelling (Perataan Jalan)","Size":"Blade Length 12 ft - 14 ft","Unit":"unit"},{"ID":10,"Group":"Mobile Crane","Specification":"Truck Crane (Mobilitas Tinggi Antar Site)","Size":"25 Ton / 35 Ton / 50 Ton","Unit":"unit"},{"ID":11,"Group":"Mobile Crane","Specification":"Heavy Truck Crane (Ereksi Struktur Baja)","Size":"80 Ton / 100 Ton / 160 Ton","Unit":"unit"},{"ID":12,"Group":"Crawler Crane","Specification":"Lattice Boom Crane (Pekerjaan Sipil Berat/Jembatan)","Size":"50 Ton / 100 Ton / 250 Ton","Unit":"unit"},{"ID":14,"Group":"Tower Crane","Specification":"Top Slewing Tower Crane (Gedung Bertingkat)","Size":"Max Load 6 Ton - 10 Ton","Unit":"unit"},{"ID":19,"Group":"Dump Truck","Specification":"Light Dump Truck (Indeks 7-8)","Size":"Kapasitas 5 M3 - 8 M3","Unit":"unit"},{"ID":20,"Group":"Dump Truck","Specification":"Heavy Dump Truck (Tronton / Indeks 24)","Size":"Kapasitas 20 M3 - 24 M3","Unit":"unit"},{"ID":22,"Group":"Concrete Mixer Truck","Specification":"Truk Molen Ready Mix","Size":"Kapasitas 5 M3 / 7 M3","Unit":"unit"},{"ID":24,"Group":"Concrete Pump","Specification":"Long Boom Pump (Pompa Beton Gedung Tinggi)","Size":"Jangkauan ±40 m - 50 m","Unit":"unit"},{"ID":26,"Group":"Piling Rig","Specification":"Hydraulic Pile Hammer (Tiang Pancang)","Size":"Kapasitas Drop Hammer 5-7 Ton","Unit":"unit"},{"ID":27,"Group":"Telehandler","Specification":"Telescopic Handler (Material Handling Lapangan)","Size":"Lift Capacity 3-4 Ton / 12 m","Unit":"unit"},{"ID":31,"Group":"Trailer Truck","Specification":"Lowbed Trailer (Mobilisasi Alat Berat)","Size":"3 Axis / 4 Axis (Kapasitas s.d 60T)","Unit":"unit"},{"ID":32,"Group":"Trailer Truck","Specification":"Flatbed Trailer (Mobilisasi Pipa/Besi/Struktur)","Size":"Panjang 12 Meter (40 Feet)","Unit":"unit"}],"serviceOrder":[{"ID":1,"Group":"Piping/ Pipeline","Specification":null,"Size":null,"Unit":null},{"ID":2,"Group":"Steel Structure","Specification":null,"Size":null,"Unit":null},{"ID":3,"Group":"Civil / Earthwork","Specification":null,"Size":null,"Unit":null},{"ID":4,"Group":"Architectural / Building","Specification":null,"Size":null,"Unit":null},{"ID":5,"Group":"Electrical","Specification":null,"Size":null,"Unit":null},{"ID":6,"Group":"Instrumentation","Specification":null,"Size":null,"Unit":null},{"ID":7,"Group":"HVAC","Specification":null,"Size":null,"Unit":null},{"ID":8,"Group":"Insulation & Refractory","Specification":null,"Size":null,"Unit":null},{"ID":9,"Group":"Blasting & Painting / Coating","Specification":null,"Size":null,"Unit":null},{"ID":10,"Group":"Scaffolding","Specification":null,"Size":null,"Unit":null},{"ID":11,"Group":"Heavy Equipment Rental & Lifting","Specification":null,"Size":null,"Unit":null},{"ID":12,"Group":"Testing","Specification":null,"Size":null,"Unit":null},{"ID":13,"Group":"Inspection","Specification":null,"Size":null,"Unit":null},{"ID":14,"Group":"HSSE Matters","Specification":"Medical Checkup","Size":"PHM requirements","Unit":"Person"}]};
// </REF_DATA>
