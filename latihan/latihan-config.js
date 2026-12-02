// =====================================================================================
// SMMS-BIMA — MODE LATIHAN: konfigurasi
// Isi LATIHAN_SHEET_URL dengan URL Web App Apps Script (lihat latihan/Code.gs).
// Kosongkan untuk mode lokal (data hanya di browser ini, tidak dibagi antar peserta).
// =====================================================================================
window.LATIHAN_SHEET_URL = 'https://script.google.com/macros/s/AKfycbwdGYESarZIC1K_gb9NSeYgunD-gRiYOmEXzWAwSS75G5NrDwD7IaGQAuFByPQjp-cbIw/exec';

// Database (Supabase) — HANYA untuk RPC latihan_* : login peserta dengan password SMMS,
// status nilai, dan post-test. Kunci publik yang sama dengan aplikasi SMMS.
window.LATIHAN_DB = {
  url: 'https://nhmpwjriextmbotmvvbu.supabase.co',
  key: 'sb_publishable_XNqLw7iz873TtrLn9ag8dQ_AkL2rImz'
};

// Password akun "Trainer Latihan" (peserta login dengan password SMMS masing-masing).
window.LATIHAN_PASSWORD = 'latihan';
