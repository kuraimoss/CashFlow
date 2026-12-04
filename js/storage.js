/* ==========================================================================
   CashFlow — storage.js  (LAPISAN DATA)
   Satu-satunya file yang membaca dan menulis LocalStorage.
   Key utama: cashflow_transactions_v1

   Bentuk satu transaksi:
   {
     id:        "tx_..."            // identitas unik
     type:      "income" | "expense"
     title:     "Uang saku"         // nama transaksi
     amount:    25000               // nominal (bilangan bulat Rupiah)
     category:  "makanan"           // id kategori
     date:      "2026-12-04"        // tanggal transaksi
     note:      "..."               // catatan (boleh kosong)
     createdAt: "2026-12-04T03:00:00.000Z"
     updatedAt: "2026-12-04T03:00:00.000Z"
     isDemo:    true                // hanya ada pada data demo
   }
   ========================================================================== */
const CashFlowStorage = (function (Logic) {
  'use strict';

  const STORAGE_KEY = 'cashflow_transactions_v1';
  const SETTINGS_KEY = 'cashflow_settings_v1';
  const RESCUE_KEY = 'cashflow_transactions_v1_rusak';
  const BACKUP_FORMAT = 'cashflow-backup';
  const BACKUP_VERSION = 1;
  const MAX_IMPORT_ITEMS = 5000;
  const DEFAULT_SETTINGS = { motion: 'auto', csvSeparator: 'auto', nickname: '' };

  // Salinan transaksi di memori. Kalau LocalStorage tidak bisa dipakai
  // (mode privat, diblokir, dsb.) aplikasi tetap jalan memakai salinan ini.
  let cache = [];
  let availability = null;
  const status = {
    available: true,        // LocalStorage bisa dipakai?
    persistent: true,       // perubahan terakhir benar-benar tersimpan?
    corruptRecovered: false, // data lama rusak dan diganti catatan kosong?
    droppedInvalid: 0       // jumlah item tidak valid yang dilewati saat memuat
  };

  function isStorageAvailable() {
    if (availability !== null) return availability;
    try {
      const probe = '__cashflow_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      availability = true;
    } catch (error) {
      availability = false;
    }
    status.available = availability;
    if (!availability) status.persistent = false;
    return availability;
  }

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return 'tx_' + window.crypto.randomUUID().replace(/-/g, '');
    }
    return 'tx_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }

  function isQuotaError(error) {
    return Boolean(error) && (
      error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      error.code === 22 || error.code === 1014
    );
  }

  /* ------------------------------------------------------------------------
     Baca dan tulis
     ------------------------------------------------------------------------ */

  /** Membaca seluruh transaksi dari LocalStorage. Data rusak tidak membuat aplikasi berhenti. */
  function loadTransactions() {
    status.corruptRecovered = false;
    status.droppedInvalid = 0;
    if (!isStorageAvailable()) return cache.slice();

    let raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      availability = false;
      status.available = false;
      status.persistent = false;
      return cache.slice();
    }
    if (raw === null) {
      cache = [];
      return [];
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      parsed = undefined;
    }

    if (!Array.isArray(parsed)) {
      // Isi tidak bisa dibaca: amankan salinan mentahnya, lalu mulai dari catatan kosong.
      rescueRawData(raw);
      status.corruptRecovered = true;
      cache = [];
      saveTransactions(cache);
      return [];
    }

    const seenIds = {};
    const clean = [];
    parsed.forEach(function (item) {
      const tx = Logic.sanitizeTransaction(item);
      if (!tx || !tx.id || seenIds[tx.id]) {
        status.droppedInvalid += 1;
        return;
      }
      seenIds[tx.id] = true;
      clean.push(tx);
    });
    if (status.droppedInvalid > 0) rescueRawData(raw);
    cache = clean;
    return cache.slice();
  }

  function rescueRawData(raw) {
    try {
      window.localStorage.setItem(RESCUE_KEY, raw);
    } catch (error) {
      /* tidak apa-apa: penyelamatan ini hanya upaya tambahan */
    }
  }

  /** Menyimpan seluruh transaksi. Mengembalikan { ok, persistent, reason }. */
  function saveTransactions(transactions) {
    const next = (transactions || []).slice();
    if (!isStorageAvailable()) {
      cache = next;
      status.persistent = false;
      return { ok: true, persistent: false };
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      cache = next;
      status.persistent = true;
      return { ok: true, persistent: true };
    } catch (error) {
      // Penyimpanan penuh atau ditolak: data di memori tidak diubah supaya tetap konsisten.
      return { ok: false, persistent: false, reason: isQuotaError(error) ? 'quota' : 'unknown' };
    }
  }

  function getTransactions() {
    return cache.slice();
  }

  /* ------------------------------------------------------------------------
     Tambah, edit, hapus
     ------------------------------------------------------------------------ */

  function addTransaction(data) {
    const check = Logic.validateTransaction(data);
    if (!check.valid) return { ok: false, reason: 'invalid', errors: check.errors };
    const now = new Date().toISOString();
    const transaction = Object.assign({ id: generateId() }, check.value, { createdAt: now, updatedAt: now });
    const result = saveTransactions(cache.concat([transaction]));
    return Object.assign({ transaction: transaction }, result);
  }

  function editTransaction(id, data) {
    const index = cache.findIndex(function (tx) { return tx.id === id; });
    if (index === -1) return { ok: false, reason: 'not-found' };
    const check = Logic.validateTransaction(data);
    if (!check.valid) return { ok: false, reason: 'invalid', errors: check.errors };
    const transaction = Object.assign({}, cache[index], check.value, { updatedAt: new Date().toISOString() });
    const next = cache.slice();
    next[index] = transaction;
    const result = saveTransactions(next);
    return Object.assign({ transaction: transaction }, result);
  }

  function deleteTransaction(id) {
    const target = cache.find(function (tx) { return tx.id === id; });
    if (!target) return { ok: false, reason: 'not-found' };
    const result = saveTransactions(cache.filter(function (tx) { return tx.id !== id; }));
    return Object.assign({ transaction: target }, result);
  }

  function clearAllTransactions() {
    return saveTransactions([]);
  }

  /* ------------------------------------------------------------------------
     Data demo: selalu ditambahkan (tidak menimpa) dan diberi tanda isDemo
     ------------------------------------------------------------------------ */

  function hasDemoTransactions() {
    return cache.some(function (tx) { return tx.isDemo === true; });
  }

  function addDemoTransactions() {
    const base = Date.now();
    const demo = Logic.buildDemoTransactions(new Date()).map(function (item, index) {
      const stamp = new Date(base + index).toISOString();
      return Object.assign({ id: generateId() }, item, { createdAt: stamp, updatedAt: stamp, isDemo: true });
    });
    const result = saveTransactions(cache.concat(demo));
    return Object.assign({ count: demo.length }, result);
  }

  function removeDemoTransactions() {
    const kept = cache.filter(function (tx) { return tx.isDemo !== true; });
    const removed = cache.length - kept.length;
    const result = saveTransactions(kept);
    return Object.assign({ count: removed }, result);
  }

  /* ------------------------------------------------------------------------
     Backup JSON
     ------------------------------------------------------------------------ */

  function createBackup() {
    return JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      app: 'CashFlow',
      exportedAt: new Date().toISOString(),
      count: cache.length,
      transactions: cache
    }, null, 2);
  }

  /**
   * Memeriksa isi file backup. Tidak mengubah data apa pun.
   * Hasil: { ok, transactions, skipped, error }.
   */
  function parseBackup(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      return { ok: false, error: 'File bukan JSON yang valid.' };
    }
    const items = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.transactions) ? parsed.transactions : null);
    if (!items) return { ok: false, error: 'File ini bukan backup CashFlow.' };
    if (items.length > MAX_IMPORT_ITEMS) {
      return { ok: false, error: 'File berisi terlalu banyak data (maksimal ' + MAX_IMPORT_ITEMS + ' transaksi).' };
    }

    const seenIds = {};
    const transactions = [];
    let skipped = 0;
    items.forEach(function (item) {
      const tx = Logic.sanitizeTransaction(item);
      if (!tx) {
        skipped += 1;
        return;
      }
      if (!tx.id || seenIds[tx.id]) tx.id = generateId();
      seenIds[tx.id] = true;
      transactions.push(tx);
    });
    if (!transactions.length) return { ok: false, error: 'Tidak ada transaksi valid di dalam file ini.' };
    return { ok: true, transactions: transactions, skipped: skipped };
  }

  /**
   * mode "merge": menambahkan transaksi yang belum ada (berdasarkan id).
   * mode "replace": mengganti seluruh catatan dengan isi backup.
   */
  function importTransactions(transactions, mode) {
    if (mode === 'replace') {
      const replaced = saveTransactions(transactions);
      return Object.assign({ added: transactions.length, duplicates: 0 }, replaced);
    }
    const existing = {};
    cache.forEach(function (tx) { existing[tx.id] = true; });
    const fresh = transactions.filter(function (tx) { return !existing[tx.id]; });
    const merged = saveTransactions(cache.concat(fresh));
    return Object.assign({ added: fresh.length, duplicates: transactions.length - fresh.length }, merged);
  }

  /* ------------------------------------------------------------------------
     Pengaturan tampilan
     ------------------------------------------------------------------------ */

  function loadSettings() {
    const settings = Object.assign({}, DEFAULT_SETTINGS);
    if (!isStorageAvailable()) return settings;
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        if (['auto', 'on', 'off'].indexOf(saved.motion) !== -1) settings.motion = saved.motion;
        if (['auto', ';', ','].indexOf(saved.csvSeparator) !== -1) settings.csvSeparator = saved.csvSeparator;
        if (typeof saved.nickname === 'string') settings.nickname = Logic.cleanNickname(saved.nickname);
      }
    } catch (error) {
      /* pengaturan rusak: pakai bawaan */
    }
    return settings;
  }

  function saveSettings(settings) {
    if (!isStorageAvailable()) return false;
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        motion: settings.motion,
        csvSeparator: settings.csvSeparator,
        nickname: Logic.cleanNickname(settings.nickname)
      }));
      return true;
    } catch (error) {
      return false;
    }
  }

  function getStatus() {
    isStorageAvailable();
    return Object.assign({}, status);
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    loadTransactions: loadTransactions,
    saveTransactions: saveTransactions,
    getTransactions: getTransactions,
    addTransaction: addTransaction,
    editTransaction: editTransaction,
    deleteTransaction: deleteTransaction,
    clearAllTransactions: clearAllTransactions,
    hasDemoTransactions: hasDemoTransactions,
    addDemoTransactions: addDemoTransactions,
    removeDemoTransactions: removeDemoTransactions,
    createBackup: createBackup,
    parseBackup: parseBackup,
    importTransactions: importTransactions,
    loadSettings: loadSettings,
    saveSettings: saveSettings,
    getStatus: getStatus
  };
})(CashFlowLogic);
