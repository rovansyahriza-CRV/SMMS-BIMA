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
 * Reset sebelum sesi training: buka Sheet → menu "Latihan SMMS" → "Reset data latihan".
 * Data yang tersimpan di sini FIKTIF dan tidak terhubung ke database SMMS asli.
 */

// Tabel transaksi yang disimpan + kolom yang ditampilkan agar mudah dibaca trainer.
var TABLES = {
  request: { key: 'ID', show: ['RefNo', 'DATE_REQUEST', 'RequestBy', 'ItemDescription', 'QTY', 'UNIT', 'WO_NO', 'Status'] },
  request_approval: { key: 'RefNo', show: ['RefNo', 'ProjectID', 'CurrentLevel', 'ReviewedBy', 'ApprovedBy', 'RejectedBy', 'RejectReason'] }
};
var LOG_SHEET = '_log';
var MAX_ROWS_PER_CALL = 300;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Latihan SMMS')
    .addItem('Reset data latihan', 'resetData')
    .addItem('Siapkan tab (setup)', 'setup')
    .addToUi();
}

function setup() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(TABLES).forEach(function (t) { sheetFor_(ss, t); });
  var log = ss.getSheetByName(LOG_SHEET) || ss.insertSheet(LOG_SHEET);
  if (log.getLastRow() === 0) log.appendRow(['Waktu', 'Akun', 'Aksi']);
  log.setFrozenRows(1);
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
    if (action === 'load') return json_({ ok: true, tables: loadAll_() });
    return json_({ ok: false, message: 'Aksi tidak dikenal' });
  } catch (err) { return json_({ ok: false, message: String(err) }); }
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || '{}');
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
