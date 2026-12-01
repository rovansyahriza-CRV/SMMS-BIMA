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
  request_approval: { key: 'RefNo', show: ['RefNo', 'ProjectID', 'CurrentLevel', 'ReviewedBy', 'ApprovedBy', 'RejectedBy', 'RejectReason'] }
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
  var keep = pesertaRows_(ss).filter(function (x) { return x.session_id !== sid; }).map(function (x) {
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
  var ok = ui.alert('Reset data latihan', 'Semua transaksi latihan peserta akan dihapus. Lanjutkan?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActive();
    Object.keys(TABLES).concat([LOG_SHEET]).forEach(function (name) {
      var sh = ss.getSheetByName(name);
      if (sh && sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
    });
    log_(ss, 'Trainer', 'RESET data latihan');
  } finally { lock.releaseLock(); }
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'load';
  try {
    if (action === 'ping') return json_({ ok: true });
    if (action === 'load') return json_({ ok: true, tables: loadAll_(), ref: loadRef_(),
      peserta: pesertaRows_(SpreadsheetApp.getActive()).map(function (x) {   // tanpa kode
        return { result_id: x.result_id, nama: x.nama, session_id: x.session_id, module_no: x.module_no };
      }) });
    return json_({ ok: false, message: 'Aksi tidak dikenal' });
  } catch (err) { return json_({ ok: false, message: String(err) }); }
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    if (body.action === 'login') {
      var rid = String(body.result_id || '').trim(), kode = String(body.kode || '').trim().toUpperCase();
      var p = pesertaRows_(SpreadsheetApp.getActive()).filter(function (x) { return x.result_id === rid; })[0];
      if (!p) return json_({ ok: false, message: 'Peserta tidak terdaftar. Minta trainer mengirim ulang daftar peserta.' });
      if (!kode || p.kode.toUpperCase() !== kode) return json_({ ok: false, message: 'Kode latihan salah. Lihat kode di menu Training SmartFin Anda.' });
      return json_({ ok: true, nama: p.nama });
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

function loadAll_() {
  var ss = SpreadsheetApp.getActive(), out = {};
  Object.keys(TABLES).forEach(function (t) {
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

// Data referensi awal (dibuat otomatis oleh build_ref.py dari ref-data.json).
// <REF_DATA>
var REF_DATA = {"departemen":["Board of Directors","Civil Construction","Direct Project (Umum)","Engineering","HR Operations / HR Admin","HSE","Logistics & Distribution","Mechanical Construction","Performance Management","Procurement / Purchasing","Project","Project Control","QAC","Tender & Proposal (Bidding)","Warehousing & Inventory Control"],"projects":[{"code":"014","name":"Small Pipeline & Maintenances Services","client":"","divisi":"Operation","projectType":"CLIENT","status":"ACTIVE"},{"code":"015","name":"TUBULAR & PIPE CONSTRUCTION MAINTENANCE SERVICES","client":"PT. Pertamina Hulu Mahakam","divisi":"Operation","projectType":"CLIENT","status":"ACTIVE"},{"code":"901","name":"Direksi (Non-Project)","client":"Internal BIMA","divisi":"Direksi","projectType":"INTERNAL","status":"ACTIVE"},{"code":"902","name":"Business Development (Non-Project)","client":"Internal BIMA","divisi":"Bussiness Development","projectType":"INTERNAL","status":"ACTIVE"},{"code":"903","name":"Human Resources (Non-Project)","client":"Internal BIMA","divisi":"Human Resources","projectType":"INTERNAL","status":"ACTIVE"},{"code":"904","name":"Supply Chains (Non-Project)","client":"Internal BIMA","divisi":"Supply Chains","projectType":"INTERNAL","status":"ACTIVE"},{"code":"905","name":"Operation Overhead (Non-Project)","client":"Internal BIMA","divisi":"Operation","projectType":"INTERNAL","status":"ACTIVE"}],"workorders":[{"number":"WO-014-IND","title":"Project Indirect / PMT — 014","projectCode":"014","woKind":"INDIRECT","departemen":"","status":"APPROVED"},{"number":"WO-001","title":"Various Service Tanjung Batu","projectCode":"015","woKind":"DIRECT","departemen":"","status":"APPROVED"},{"number":"WO-001-PHM","title":"Tanjung Batu Area","projectCode":"015","woKind":"DIRECT","departemen":"","status":"APPROVED"},{"number":"WO-015-IND","title":"Project Indirect / PMT — 015","projectCode":"015","woKind":"INDIRECT","departemen":"","status":"APPROVED"},{"number":"WO-901-BOD","title":"Board of Directors — Overhead Departemen","projectCode":"901","woKind":"OVERHEAD","departemen":"Board of Directors","status":"APPROVED"},{"number":"WO-902-TND","title":"Tender & Proposal (Bidding) — Overhead Departemen","projectCode":"902","woKind":"OVERHEAD","departemen":"Tender & Proposal (Bidding)","status":"APPROVED"},{"number":"WO-903-HRA","title":"HR Operations / HR Admin — Overhead Departemen","projectCode":"903","woKind":"OVERHEAD","departemen":"HR Operations / HR Admin","status":"APPROVED"},{"number":"WO-904-LOG","title":"Logistics & Distribution — Overhead Departemen","projectCode":"904","woKind":"OVERHEAD","departemen":"Logistics & Distribution","status":"APPROVED"},{"number":"WO-904-PRC","title":"Procurement / Purchasing — Overhead Departemen","projectCode":"904","woKind":"OVERHEAD","departemen":"Procurement / Purchasing","status":"APPROVED"},{"number":"WO-904-WHS","title":"Warehousing & Inventory Control — Overhead Departemen","projectCode":"904","woKind":"OVERHEAD","departemen":"Warehousing & Inventory Control","status":"APPROVED"},{"number":"WO-905-DPU","title":"Direct Project (Umum) — Overhead Departemen","projectCode":"905","woKind":"OVERHEAD","departemen":"Direct Project (Umum)","status":"APPROVED"},{"number":"WO-905-HSE","title":"HSE — Overhead Departemen","projectCode":"905","woKind":"OVERHEAD","departemen":"HSE","status":"APPROVED"},{"number":"WO-905-PCT","title":"Project Control — Overhead Departemen","projectCode":"905","woKind":"OVERHEAD","departemen":"Project Control","status":"APPROVED"},{"number":"WO-905-QAC","title":"QAC — Overhead Departemen","projectCode":"905","woKind":"OVERHEAD","departemen":"QAC","status":"APPROVED"}],"material":[{"ID":7,"Group":"Kawat Beton","Specification":"Kawat Bendrat","Size":"1 kg / roll","Unit":"Kg"},{"ID":12,"Group":"Bata","Specification":"Bata Merah Press","Size":"Standar","Unit":"Ea"},{"ID":24,"Group":"Atap","Specification":"Spandek / Seng Gelombang","Size":"Lebar 1 m","Unit":"Meter"},{"ID":26,"Group":"Beton Ready Mix","Specification":"Mutu K-250 / K-300 (Struktural)","Size":"Slump 12±2 cm","Unit":"M3"},{"ID":27,"Group":"Beton Ready Mix","Specification":"Mutu K-350 / K-400 (Heavy Duty)","Size":"Slump 12±2 cm","Unit":"M3"},{"ID":28,"Group":"Geotextile","Specification":"Geotextile Woven (Tenun)","Size":"150 gr - 250 gr","Unit":"M2"},{"ID":29,"Group":"Geotextile","Specification":"Geotextile Non-Woven (Tanpa Tenun)","Size":"150 gr - 250 gr","Unit":"M2"},{"ID":34,"Group":"Wiremesh","Specification":"Wiremesh Lembaran M10","Size":"2,1 m x 5,4 m","Unit":"Lembar"},{"ID":36,"Group":"Baja Profil","Specification":"Besi WF (Wide Flange)","Size":"WF 150 / WF 200 / WF 250","Unit":"Batang"},{"ID":45,"Group":"Bahan Aditif","Specification":"Calbond / Bonding Agent (Pelekat Beton)","Size":"1 Liter / 5 Liter","Unit":"Galon"},{"ID":46,"Group":"Bahan Aditif","Specification":"Pengeras Beton (Calam/Sika)","Size":"1 Liter / 5 Liter","Unit":"Galon"},{"ID":47,"Group":"Bahan Aditif","Specification":"Grouting Semen (SikaGrout)","Size":"25 kg","Unit":"Sak"},{"ID":55,"Group":"Aspal","Specification":"Aspal Drum Pertamina (Pen 60/70)","Size":"155 kg","Unit":"Drum"},{"ID":58,"Group":"Aspal","Specification":"Aspal Hotmix (AC-BC / Lapis Antara)","Size":"Curah","Unit":"Ton"},{"ID":59,"Group":"Aspal","Specification":"Aspal Cold Mix (Instan / Tambalan)","Size":"25 kg","Unit":"Sak"},{"ID":64,"Group":"Dewatering","Specification":"Selang Terpal Buang (Submersible)","Size":"Diameter 2 inci - 4 inci","Unit":"Meter"},{"ID":67,"Group":"Bekisting","Specification":"Swivel Clamp / Fixed Clamp","Size":"Standard","Unit":"Ea"},{"ID":70,"Group":"K3 & Keamanan","Specification":"Barrier Beton / Pembatas Jalan","Size":"100 cm x 60 cm x 80 cm","Unit":"Ea"},{"ID":72,"Group":"K3 & Keamanan","Specification":"Terpal Plastik Proyek (A3 / A5 / A12)","Size":"Berbagai Ukuran","Unit":"Lembar"},{"ID":76,"Group":"Pengujian Lapangan","Specification":"Cetakan Kubus Beton (Besi Cor)","Size":"15 cm x 15 cm x 15 cm","Unit":"Ea"},{"ID":78,"Group":"Pengujian Lapangan","Specification":"Sand Cone Test Kit","Size":"Standard","Unit":"Set"},{"ID":79,"Group":"Pipa Air Bersih","Specification":"Pipa PPR PN-10 (Air Dingin)","Size":"Diameter 1/2 inci - 2 inci","Unit":"Batang"},{"ID":80,"Group":"Pipa Air Bersih","Specification":"Pipa PPR PN-20 (Air Panas)","Size":"Diameter 1/2 inci - 2 inci","Unit":"Batang"},{"ID":85,"Group":"Katup / Valve","Specification":"Ball Valve (Kuningan/Stainless Steel)","Size":"Diameter 1/2 inci - 2 inci","Unit":"Ea"},{"ID":95,"Group":"Pompa Air","Specification":"Pompa Submersible (Deep Well / Sumur)","Size":"Kapasitas Sesuai Desain","Unit":"Set"},{"ID":97,"Group":"Pemadam Kebakaran","Specification":"Fire Hose Cabinet (FHC) Indoor / Outdoor","Size":"Lengkap Box & Aksesoris","Unit":"Set"},{"ID":104,"Group":"Sistem AC","Specification":"AC Split Wall (Indoor + Outdoor)","Size":"1/2 PK / 1 PK / 2 PK","Unit":"Set"},{"ID":105,"Group":"Sistem AC","Specification":"AC Cassette (Ceiling Type)","Size":"2 PK / 3 PK / 5 PK","Unit":"Set"},{"ID":112,"Group":"Air Outlet","Specification":"Diffuser Supply Air / Return Air (Aluminium)","Size":"Berbagai Ukuran (6\"x6\" s.d 24\"x24\")","Unit":"Ea"},{"ID":115,"Group":"Air Damper","Specification":"Fire Damper (FSD) Otomatis","Size":"Sesuai Ukuran Ducting","Unit":"Ea"},{"ID":116,"Group":"Instrumen Plumbing","Specification":"Pressure Gauge (Alat Ukur Tekanan Air)","Size":"0 - 10 Bar / 0 - 16 Bar","Unit":"Ea"},{"ID":122,"Group":"Drainase Gedung","Specification":"Floor Drain (Saringan Kamar Mandi) Kotak","Size":"Standard (Stainless Steel / Kuningan)","Unit":"Ea"},{"ID":123,"Group":"Drainase Gedung","Specification":"Clean Out (Lubang Kontrol Pipa Limbah)","Size":"Diameter 2 inci - 4 inci (Cast Iron/PVC)","Unit":"Ea"},{"ID":124,"Group":"Drainase Gedung","Specification":"Grease Trap (Penyaring Lemak Dapur)","Size":"Portable (Plastik / Stainless)","Unit":"Ea"},{"ID":126,"Group":"Aksesoris Pipa","Specification":"Strainer (Y-Strainer Pengendap Kotoran)","Size":"Diameter 2 inci - 6 inci (Flange)","Unit":"Ea"},{"ID":128,"Group":"Penunjang Pompa","Specification":"Pelampung Elektrik (Float Switch/WLC)","Size":"Kabel 3 m - 5 m","Unit":"Ea"},{"ID":133,"Group":"Power Cable","Specification":"NYM (Kabel Tembaga Bungkus Putih/Instalasi)","Size":"2 x 1.5 mm2 / 3 x 2.5 mm2 / 4 x 4 mm2","Unit":"meter"},{"ID":134,"Group":"Power Cable","Specification":"FRC (Fire Resistance Cable / Tahan Api)","Size":"2 x 1.5 mm2 / 3 x 2.5 mm2","Unit":"meter"},{"ID":137,"Group":"Cable Ladder","Specification":"Tangga Kabel Galvanis (Heavy Structural)","Size":"200x100 mm / 400x100 mm / 600x100 mm","Unit":"batang"},{"ID":139,"Group":"Electrical Conduit","Specification":"Pipa Conduit PVC (High Impact)","Size":"Diameter 20 mm / 25 mm","Unit":"batang"},{"ID":141,"Group":"Conduit Accessories","Specification":"Aksesoris Pipa (T-Dus / Cross Dus / Coupling)","Size":"Standard","Unit":"ea"},{"ID":142,"Group":"Cable Lug","Specification":"Skun Kabel Tembaga (Tipe Ring / Garpu)","Size":"Berbagai Ukuran (Sesuai Penampang Kabel)","Unit":"ea"},{"ID":149,"Group":"Circuit Breaker","Specification":"ACB (Air Circuit Breaker - Panel Induk)","Size":"800A / 1200A / 1600A / 2500A","Unit":"ea"},{"ID":152,"Group":"Grounding Access.","Specification":"Bak Kontrol Grounding / Earthing Pit","Size":"Standard (Beton / PVC)","Unit":"ea"},{"ID":157,"Group":"Semen","Specification":"Tiga Roda","Size":"50 kg","Unit":"Sak"}],"consumables":[{"ID":1,"Group":"Grinding Disc","Specification":"Cutting","Size":"4 inch","Unit":"ea"},{"ID":2,"Group":"Grinding Disc","Specification":"Cutting","Size":"7 inch","Unit":"ea"},{"ID":3,"Group":"Electrode","Specification":"AWS E7016 / E7018 (Mild Steel)","Size":"3.2 mm","Unit":"kg"},{"ID":4,"Group":"Electrode","Specification":"AWS E308L-16 (Stainless Steel)","Size":"3.2 mm","Unit":"kg"},{"ID":5,"Group":"Grinding Disc","Specification":"Grinding / Asah","Size":"4 inch","Unit":"ea"},{"ID":9,"Group":"Drill Bit","Specification":"Beton SDS Plus","Size":"6 mm","Unit":"ea"},{"ID":13,"Group":"Silicone Sealant","Specification":"Acetic / Asam (Clear)","Size":"300 ml","Unit":"ea"},{"ID":14,"Group":"Silicone Sealant","Specification":"Neutral / Netral (Black)","Size":"300 ml","Unit":"ea"},{"ID":16,"Group":"Diamond Blade","Specification":"Potong Keramik / Beton (Wet)","Size":"4 inch","Unit":"ea"},{"ID":17,"Group":"Sandpaper","Specification":"Amplas Kain Roll / Grit 80","Size":"m","Unit":"meter"},{"ID":19,"Group":"PVC Glue","Specification":"Lem Pipa Kaleng","Size":"400 gr","Unit":"kaleng"},{"ID":27,"Group":"Plastic Bag","Specification":"Karung Brangkal / Sampah","Size":"50 kg","Unit":"ea"},{"ID":29,"Group":"Construction Rope","Specification":"Senar / Benang Bangunan","Size":"Standard","Unit":"roll"},{"ID":33,"Group":"Dynabolt","Specification":"Anchor Bolt / Baut Tanam","Size":"10 mm x 77 mm","Unit":"ea"},{"ID":35,"Group":"Chemical Anchor","Specification":"Lem Angkur Beton (Tipe Injeksi)","Size":"390 ml / 500 ml","Unit":"ea"},{"ID":37,"Group":"Screw","Specification":"Screw Roofing / SDS (Baja Ringan)","Size":"#12 x 50 mm","Unit":"ea"},{"ID":40,"Group":"Cutting Nozzle","Specification":"Mata Blender Potong Gas (LPG Type)","Size":"No. 1 / No. 2","Unit":"ea"},{"ID":41,"Group":"Welding Nozzle","Specification":"Mata Blender Potong Gas (Acetylene Type)","Size":"No. 1 / No. 2","Unit":"ea"},{"ID":42,"Group":"Anti Rust Spray","Specification":"WD-40 / Cairan Penembus Karat","Size":"400 ml","Unit":"kaleng"},{"ID":47,"Group":"Flange Gasket","Specification":"Gasket Tombo 1995 (Asbestos Free)","Size":"Tebal 2 mm / 3 mm","Unit":"lembar"},{"ID":49,"Group":"Gland Packing","Specification":"Teflon / Graphite Packing (Segel Pompa)","Size":"1/2 inch x 1/2 inch","Unit":"kg"},{"ID":58,"Group":"Insulation Tape","Specification":"Isolasi Listrik PVC (Vinyl Tape)","Size":"3/4 inch x 20 m","Unit":"roll"},{"ID":59,"Group":"Solvent Cement","Specification":"Pembersih / Cleaner Pipa PVC","Size":"500 ml","Unit":"kaleng"},{"ID":61,"Group":"Safety Glove","Specification":"Sarung Tangan Katun Bintik Karet","Size":"Aplikasi Sipil/Besi","Unit":"pasang"},{"ID":62,"Group":"Safety Glove","Specification":"Sarung Tangan Kulit Panjang (Welding)","Size":"Aplikasi Las","Unit":"pasang"},{"ID":64,"Group":"Safety Mask","Specification":"Masker Respirator Partikulat (N95)","Size":"Isi 20 pcs","Unit":"kotak"},{"ID":67,"Group":"Grinding Disc","Specification":"Cutting","Size":"14 inch","Unit":"ea"},{"ID":68,"Group":"Pantry Supplies","Specification":"Kapal Api Special Merah","Size":"20 sachet @ 6 gram","Unit":"Sachet"},{"ID":71,"Group":"Pantry Supplies","Specification":"Teh","Size":"isi 25 sachet @ 1,8 gr","Unit":"Kotak"},{"ID":73,"Group":"Pantry Supplies","Specification":"Susu Kental Manis Indomilk","Size":"370 gram","Unit":"Can"}],"tools":[{"ID":9,"Group":"Rubber Mallet","Specification":"Palu Karet (Pemasangan Keramik/Paving)","Size":"8 oz / 16 oz","Unit":"ea"},{"ID":11,"Group":"Bar Cutter","Specification":"Gunting Beton Manual (Bolt Cutter)","Size":"24 inch / 36 inch / 42 inch","Unit":"ea"},{"ID":20,"Group":"Wheelbarrow","Specification":"Gerobak Sodor / Gerobak Sorong","Size":"Standard (Artco)","Unit":"ea"},{"ID":24,"Group":"Bolt Cutter","Specification":"Gunting Kawat Seling / Bendrat","Size":"8 inch","Unit":"ea"},{"ID":34,"Group":"Tamping Rammer","Specification":"Mesin Stamper Kuda (Pemadat Tanah)","Size":"Gasoline Engine","Unit":"unit"},{"ID":40,"Group":"Flaring Tool Kit","Specification":"Alat Mekar/Suar Pipa Tembaga AC","Size":"Standard Set","Unit":"set"},{"ID":42,"Group":"Pipe Threader","Specification":"Alat Senai Pipa Manual (Drat Luar Pipa)","Size":"1/2 inch s.d 1-1/4 inch / 1-1/2 s.d 2\"","Unit":"set"},{"ID":45,"Group":"Torque Wrench","Specification":"Kunci Momen / Pengencang Baut Flange","Size":"Kerapatan Sesuai Nm (Newton Meter)","Unit":"ea"},{"ID":47,"Group":"Screwdriver Set","Specification":"Obeng Plus & Minus Gg Karet Insulation","Size":"Set (Berbagai Ukuran)","Unit":"set"},{"ID":51,"Group":"Chain Block","Specification":"Takel Gantung / Chain Hoist","Size":"1 Ton / 2 Ton / 3 Ton / 5 Ton","Unit":"unit"},{"ID":52,"Group":"Webbing Sling","Specification":"Tali Sabuk Angkat Pipa / Struktur","Size":"Kapasitas 2 Ton / 3 Ton / 5 Ton","Unit":"ea"},{"ID":55,"Group":"Welding Electrode Holder","Specification":"Tang Las / Stang Las Listrik","Size":"300 Ampere / 500 Ampere","Unit":"ea"},{"ID":62,"Group":"Welding Machine","Specification":"Mesin Las Inverter SMAW (Stick)","Size":"160 Ampere / 200 Ampere / 250 Ampere","Unit":"unit"},{"ID":63,"Group":"Welding Machine","Specification":"Mesin Las TIG (Argon) / GTAW","Size":"200 Ampere","Unit":"unit"},{"ID":64,"Group":"Cut Off Machine","Specification":"Mesin Gerinda Duduk Potong Besi","Size":"14 inch","Unit":"unit"},{"ID":71,"Group":"Flashback Arrestor","Specification":"Katup Penahan Balik Api Gas (Untuk Regulator)","Size":"Oxygen / LPG / Acetylene","Unit":"pasang"},{"ID":72,"Group":"Spark Lighter","Specification":"Pemantik Api Las / Korek Las Mangkok","Size":"Standard","Unit":"ea"},{"ID":74,"Group":"Twin Welding Hose","Specification":"Selang Las Ganda (Selang Merah-Hijau/Biru)","Size":"Diameter 1/4 inci x 1/4 inci","Unit":"meter"},{"ID":77,"Group":"Pipe Wrap Around","Specification":"Sabuk Penggaris Keliling Pipa (Marking Potong)","Size":"Lebar 2-4 inci s.d Pipa Besar","Unit":"ea"},{"ID":78,"Group":"Center Finder","Specification":"Alat Pencari Titik Tengah Pipa (Dial/Sipat)","Size":"Standard","Unit":"ea"},{"ID":82,"Group":"Pipe Reamer","Specification":"Alat Pembersih Sisa Potongan Dalam Pipa","Size":"Inner/Outer Reamer","Unit":"ea"},{"ID":85,"Group":"Fillet Weld Gauge","Specification":"Penggaris Ukur Ketebalan Sudut Las (7 Pcs)","Size":"Standard","Unit":"set"},{"ID":87,"Group":"Air Compressor","Specification":"Mesin Kompresor Angin Elektrik / Engine","Size":"1 PK / 2 PK / 5 PK","Unit":"unit"},{"ID":91,"Group":"Cordless Impact Wrench","Specification":"Kunci Sok Baterai (Tanpa Kabel)","Size":"18V / 20V Heavy Torque","Unit":"unit"},{"ID":93,"Group":"Welding Machine","Specification":"Inverter SMAW / Stick (3-Phase Heavy Duty)","Size":"500 Ampere","Unit":"unit"},{"ID":96,"Group":"Welding Machine","Specification":"Diesel Engine Driven (Genset Las Lapangan)","Size":"500 Ampere","Unit":"unit"},{"ID":98,"Group":"Welding Machine","Specification":"Inverter GMAW / MIG-MAG (Heavy Structural)","Size":"500 Ampere","Unit":"unit"},{"ID":102,"Group":"Air Compressor","Specification":"Portable Screw Compressor (Diesel Engine)","Size":"375 CFM / 7 Bar","Unit":"unit"},{"ID":103,"Group":"Air Compressor","Specification":"Portable Screw Compressor (Diesel Engine)","Size":"750 CFM / 10 Bar","Unit":"unit"},{"ID":114,"Group":"Airless Spray Tip","Specification":"Mata Nozzle Airless Gun (Berbagai Kode Ukuran)","Size":"Tipe 517 / 519 / 521","Unit":"ea"},{"ID":122,"Group":"Wet Blasting Attach.","Specification":"Aksesoris Injeksi Air (Sistem Blasting Tanpa Debu)","Size":"Standard","Unit":"set"},{"ID":127,"Group":"Wet Film Gauge","Specification":"Sisir Pengukur Ketebalan Cat Basah (WFT Gauge)","Size":"Roda / Sisir Plat Aluminium","Unit":"ea"},{"ID":128,"Group":"Coating Thick. Gauge","Specification":"Alat Ukur Ketebalan Cat Kering (DFT Gauge Digital)","Size":"Tipe Ferrous / Non-Ferrous","Unit":"unit"},{"ID":129,"Group":"Surface Profile Gauge","Specification":"Alat Ukur Kekasaran Permukaan Plat Baja (Testex)","Size":"Digital / Analog Dial","Unit":"unit"},{"ID":131,"Group":"Holiday Detector","Specification":"Alat Uji Kebocoran/Pinhole Lapisan Cat Baja","Size":"High Voltage / Low Voltage","Unit":"unit"}],"heavyEquipment":[{"ID":2,"Group":"Excavator","Specification":"Large Crawler (Heavy Earthmoving / Quarry)","Size":"30 Ton - 40 Ton","Unit":"unit"},{"ID":4,"Group":"Excavator","Specification":"Wheeled Excavator (Roda Ban untuk Jalan Aspal)","Size":"13 Ton - 15 Ton","Unit":"unit"},{"ID":9,"Group":"Motor Grader","Specification":"Road Grading & Levelling (Perataan Jalan)","Size":"Blade Length 12 ft - 14 ft","Unit":"unit"},{"ID":10,"Group":"Mobile Crane","Specification":"Truck Crane (Mobilitas Tinggi Antar Site)","Size":"25 Ton / 35 Ton / 50 Ton","Unit":"unit"},{"ID":11,"Group":"Mobile Crane","Specification":"Heavy Truck Crane (Ereksi Struktur Baja)","Size":"80 Ton / 100 Ton / 160 Ton","Unit":"unit"},{"ID":12,"Group":"Crawler Crane","Specification":"Lattice Boom Crane (Pekerjaan Sipil Berat/Jembatan)","Size":"50 Ton / 100 Ton / 250 Ton","Unit":"unit"},{"ID":14,"Group":"Tower Crane","Specification":"Top Slewing Tower Crane (Gedung Bertingkat)","Size":"Max Load 6 Ton - 10 Ton","Unit":"unit"},{"ID":19,"Group":"Dump Truck","Specification":"Light Dump Truck (Indeks 7-8)","Size":"Kapasitas 5 M3 - 8 M3","Unit":"unit"},{"ID":20,"Group":"Dump Truck","Specification":"Heavy Dump Truck (Tronton / Indeks 24)","Size":"Kapasitas 20 M3 - 24 M3","Unit":"unit"},{"ID":22,"Group":"Concrete Mixer Truck","Specification":"Truk Molen Ready Mix","Size":"Kapasitas 5 M3 / 7 M3","Unit":"unit"},{"ID":24,"Group":"Concrete Pump","Specification":"Long Boom Pump (Pompa Beton Gedung Tinggi)","Size":"Jangkauan ±40 m - 50 m","Unit":"unit"},{"ID":26,"Group":"Piling Rig","Specification":"Hydraulic Pile Hammer (Tiang Pancang)","Size":"Kapasitas Drop Hammer 5-7 Ton","Unit":"unit"},{"ID":27,"Group":"Telehandler","Specification":"Telescopic Handler (Material Handling Lapangan)","Size":"Lift Capacity 3-4 Ton / 12 m","Unit":"unit"},{"ID":31,"Group":"Trailer Truck","Specification":"Lowbed Trailer (Mobilisasi Alat Berat)","Size":"3 Axis / 4 Axis (Kapasitas s.d 60T)","Unit":"unit"},{"ID":32,"Group":"Trailer Truck","Specification":"Flatbed Trailer (Mobilisasi Pipa/Besi/Struktur)","Size":"Panjang 12 Meter (40 Feet)","Unit":"unit"}],"serviceOrder":[{"ID":1,"Group":"Piping/ Pipeline","Specification":null,"Size":null,"Unit":null},{"ID":2,"Group":"Steel Structure","Specification":null,"Size":null,"Unit":null},{"ID":3,"Group":"Civil / Earthwork","Specification":null,"Size":null,"Unit":null},{"ID":4,"Group":"Architectural / Building","Specification":null,"Size":null,"Unit":null},{"ID":5,"Group":"Electrical","Specification":null,"Size":null,"Unit":null},{"ID":6,"Group":"Instrumentation","Specification":null,"Size":null,"Unit":null},{"ID":7,"Group":"HVAC","Specification":null,"Size":null,"Unit":null},{"ID":8,"Group":"Insulation & Refractory","Specification":null,"Size":null,"Unit":null},{"ID":9,"Group":"Blasting & Painting / Coating","Specification":null,"Size":null,"Unit":null},{"ID":10,"Group":"Scaffolding","Specification":null,"Size":null,"Unit":null},{"ID":11,"Group":"Heavy Equipment Rental & Lifting","Specification":null,"Size":null,"Unit":null},{"ID":12,"Group":"Testing","Specification":null,"Size":null,"Unit":null},{"ID":13,"Group":"Inspection","Specification":null,"Size":null,"Unit":null},{"ID":14,"Group":"HSSE Matters","Specification":"Medical Checkup","Size":"PHM requirements","Unit":"Person"}]};
// </REF_DATA>
