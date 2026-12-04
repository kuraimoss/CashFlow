/* ==========================================================================
   CashFlow — pengujian logika (tanpa browser, tanpa instalasi apa pun)
   Jalankan:  node --test tests/
   ========================================================================== */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Logic = require('../js/logic.js');

const rupiah = (text) => text.replace(/\u00A0/g, ' ');
const tx = (type, amount, category, date, extra) => Object.assign({
  id: 'tx_' + Math.random().toString(36).slice(2, 10),
  type, title: 'Contoh', amount, category, date, note: '',
  createdAt: date + 'T08:00:00.000Z', updatedAt: date + 'T08:00:00.000Z'
}, extra);

test('skenario wajib: 1.000.000 - 250.000 = 750.000, edit jadi 300.000 = 700.000, hapus = 1.000.000', () => {
  const income = tx('income', 1000000, 'uang-saku', '2026-12-04');
  const expense = tx('expense', 250000, 'makanan', '2026-12-04');
  assert.equal(Logic.calculateBalance([income]), 1000000);
  assert.equal(Logic.calculateBalance([income, expense]), 750000);
  assert.equal(Logic.calculateBalance([income, Object.assign({}, expense, { amount: 300000 })]), 700000);
  assert.equal(Logic.calculateBalance([income]), 1000000);
});

test('calculateSummary menjumlahkan pemasukan, pengeluaran, saldo, dan jumlah transaksi', () => {
  const summary = Logic.calculateSummary([
    tx('income', 500000, 'gaji', '2026-12-01'),
    tx('income', 250000, 'bonus', '2026-12-02'),
    tx('expense', 100000, 'belanja', '2026-12-03')
  ]);
  assert.deepEqual(summary, { income: 750000, expense: 100000, balance: 650000, count: 3, incomeCount: 2, expenseCount: 1 });
  assert.deepEqual(Logic.calculateSummary([]), { income: 0, expense: 0, balance: 0, count: 0, incomeCount: 0, expenseCount: 0 });
});

test('saldo boleh negatif', () => {
  assert.equal(Logic.calculateBalance([tx('expense', 50000, 'belanja', '2026-12-04')]), -50000);
  assert.equal(Logic.describeCondition(Logic.calculateSummary([tx('expense', 50000, 'belanja', '2026-12-04')])).tone, 'warn');
});

test('persentase kategori = total kategori / total pengeluaran x 100, tanpa pembagian dengan nol', () => {
  const breakdown = Logic.calculateCategoryBreakdown([
    tx('expense', 150000, 'makanan', '2026-12-01'),
    tx('expense', 50000, 'makanan', '2026-12-02'),
    tx('expense', 50000, 'transportasi', '2026-12-02'),
    tx('income', 900000, 'gaji', '2026-12-02')
  ]);
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].id, 'makanan');
  assert.equal(breakdown[0].total, 200000);
  assert.equal(breakdown[0].percent, 80);
  assert.equal(breakdown[1].percent, 20);
  assert.deepEqual(Logic.calculateCategoryBreakdown([tx('income', 1000, 'gaji', '2026-12-02')]), []);
  assert.deepEqual(Logic.calculateCategoryBreakdown([]), []);
});

test('formatCurrency memakai format Rupiah Indonesia', () => {
  assert.equal(rupiah(Logic.formatCurrency(1750000)), 'Rp 1.750.000');
  assert.equal(rupiah(Logic.formatCurrency(0)), 'Rp 0');
  assert.equal(rupiah(Logic.formatCurrency(-250000)), '-Rp 250.000');
  assert.equal(rupiah(Logic.formatCurrency('bukan angka')), 'Rp 0');
});

test('formatDate memakai bahasa Indonesia', () => {
  assert.equal(Logic.formatDate('2026-12-04', 'long'), 'Jumat, 4 Desember 2026');
  assert.equal(Logic.formatDate('2026-12-04'), '4 Des 2026');
  assert.equal(Logic.formatDate('bukan tanggal'), '-');
  assert.equal(Logic.formatMonth('2026-11'), 'November 2026');
});

test('getGreeting memberi sapaan netral sesuai jam', () => {
  const at = (hour) => Logic.getGreeting(new Date(2026, 11, 4, hour, 30));
  assert.equal(at(4), 'selamat pagi');
  assert.equal(at(10), 'selamat pagi');
  assert.equal(at(11), 'selamat siang');
  assert.equal(at(14), 'selamat siang');
  assert.equal(at(15), 'selamat sore');
  assert.equal(at(17), 'selamat sore');
  assert.equal(at(18), 'selamat malam');
  assert.equal(at(23), 'selamat malam');
  assert.equal(at(0), 'selamat malam');
  assert.equal(at(3), 'selamat malam');
});

test('cleanNickname merapikan nama panggilan dan membatasi panjangnya', () => {
  assert.equal(Logic.cleanNickname('  Kei  '), 'Kei');
  assert.equal(Logic.cleanNickname('Kei   Sa'), 'Kei Sa');
  assert.equal(Logic.cleanNickname(''), '');
  assert.equal(Logic.cleanNickname(null), '');
  assert.equal(Logic.cleanNickname('   '), '');
  assert.equal(Logic.cleanNickname('a'.repeat(50)).length, 20);
  assert.equal(Logic.cleanNickname('Kei\u0000\u0007!'), 'Kei !');
  assert.equal(Logic.cleanNickname('<b>Kei</b>'), '<b>Kei</b>'); // disimpan apa adanya, ditampilkan aman lewat textContent
  assert.equal(Array.from(Logic.cleanNickname('💗'.repeat(30))).length, 20); // emoji tidak terpotong di tengah
});

test('validateTransaction menerima data yang benar dan merapikannya', () => {
  const result = Logic.validateTransaction({ type: 'expense', title: '  Makan   siang ', amount: 25000, category: 'makanan', date: '2026-12-04', note: ' enak ' });
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, { type: 'expense', title: 'Makan siang', amount: 25000, category: 'makanan', date: '2026-12-04', note: 'enak' });
});

test('validateTransaction menolak data kosong atau tidak valid', () => {
  const base = { type: 'income', title: 'Gaji', amount: 1000, category: 'gaji', date: '2026-12-04', note: '' };
  const errorsOf = (change) => Object.keys(Logic.validateTransaction(Object.assign({}, base, change)).errors);
  assert.deepEqual(errorsOf({}), []);
  assert.deepEqual(errorsOf({ title: '   ' }), ['title']);
  assert.deepEqual(errorsOf({ title: 'x'.repeat(61) }), ['title']);
  assert.deepEqual(errorsOf({ amount: 0 }), ['amount']);
  assert.deepEqual(errorsOf({ amount: -100 }), ['amount']);
  assert.deepEqual(errorsOf({ amount: 10.5 }), ['amount']);
  assert.deepEqual(errorsOf({ amount: null }), ['amount']);
  assert.deepEqual(errorsOf({ amount: '12rb' }), ['amount']);
  assert.deepEqual(errorsOf({ amount: Infinity }), ['amount']);
  assert.deepEqual(errorsOf({ amount: 1e15 }), ['amount']);
  assert.deepEqual(errorsOf({ category: 'makanan' }), ['category']); // kategori pengeluaran untuk pemasukan
  assert.deepEqual(errorsOf({ category: '' }), ['category']);
  assert.deepEqual(errorsOf({ date: '2026-02-31' }), ['date']);
  assert.deepEqual(errorsOf({ date: '04/12/2026' }), ['date']);
  assert.deepEqual(errorsOf({ note: 'x'.repeat(201) }), ['note']);
  assert.deepEqual(errorsOf({ type: 'transfer' }).sort(), ['category', 'type']);
  assert.equal(Logic.validateTransaction(null).valid, false);
});

test('parseAmountInput: titik = ribuan, koma = desimal (ditolak validasi kalau bukan nol)', () => {
  assert.deepEqual(Logic.parseAmountInput('1.000.000'), { value: 1000000, amount: 1000000, hadDecimal: false, decimalDigits: '' });
  assert.deepEqual(Logic.parseAmountInput('Rp 25.000'), { value: 25000, amount: 25000, hadDecimal: false, decimalDigits: '' });
  assert.equal(Logic.parseAmountInput('').amount, null);
  assert.equal(Logic.parseAmountInput('abc').amount, null);
  assert.equal(Logic.parseAmountInput('12,75').amount, 12.75);
  assert.equal(Logic.parseAmountInput('12,75').value, 12);
  assert.equal(Logic.parseAmountInput('12,00').amount, 12);
  assert.equal(Logic.validateTransaction({ type: 'income', title: 'a', amount: Logic.parseAmountInput('12,75').amount, category: 'gaji', date: '2026-12-04' }).errors.amount,
    'Nominal harus bilangan bulat Rupiah, tanpa desimal.');
});

test('sanitizeTransaction membuang field asing dan menolak data rusak', () => {
  const clean = Logic.sanitizeTransaction({ id: 'tx_abcdef123', type: 'income', title: '<b>Gaji</b>', amount: 5000, category: 'gaji', date: '2026-12-04', note: '', jahat: '<script>', isDemo: true, createdAt: 'x' });
  assert.equal(clean.title, '<b>Gaji</b>'); // disimpan apa adanya; ditampilkan aman lewat textContent
  assert.equal(clean.jahat, undefined);
  assert.equal(clean.isDemo, true);
  assert.ok(!Number.isNaN(Date.parse(clean.createdAt)));
  assert.equal(Logic.sanitizeTransaction({ id: 'tx_abcdef123', type: 'income', title: 'x', amount: '5 ribu', category: 'gaji', date: '2026-12-04' }), null);
  assert.equal(Logic.sanitizeTransaction(null), null);
  assert.equal(Logic.sanitizeTransaction([1, 2]), null);
  assert.equal(Logic.sanitizeTransaction({ id: '../x', type: 'income', title: 'x', amount: 5, category: 'gaji', date: '2026-12-04' }).id, null);
});

test('filterTransactions: cari nama/catatan, jenis, kategori, bulan, dan urutan', () => {
  const list = [
    tx('income', 1000, 'gaji', '2026-11-05', { id: 'tx_aaaaaa1', title: 'Gaji part-time', note: 'bazar kampus' }),
    tx('expense', 200, 'makanan', '2026-12-01', { id: 'tx_aaaaaa2', title: 'Boba', note: '' }),
    tx('expense', 300, 'transportasi', '2026-12-03', { id: 'tx_aaaaaa3', title: 'Ojek ke Kampus', note: '' })
  ];
  const ids = (filters) => Logic.filterTransactions(list, filters).map((t) => t.id);
  assert.deepEqual(ids({}), ['tx_aaaaaa3', 'tx_aaaaaa2', 'tx_aaaaaa1']);
  assert.deepEqual(ids({ sort: 'oldest' }), ['tx_aaaaaa1', 'tx_aaaaaa2', 'tx_aaaaaa3']);
  assert.deepEqual(ids({ search: 'KAMPUS' }), ['tx_aaaaaa3', 'tx_aaaaaa1']);
  assert.deepEqual(ids({ type: 'expense' }), ['tx_aaaaaa3', 'tx_aaaaaa2']);
  assert.deepEqual(ids({ type: 'income' }), ['tx_aaaaaa1']);
  assert.deepEqual(ids({ category: 'makanan' }), ['tx_aaaaaa2']);
  assert.deepEqual(ids({ month: '2026-11' }), ['tx_aaaaaa1']);
  assert.deepEqual(ids({ type: 'expense', month: '2026-12', search: 'boba' }), ['tx_aaaaaa2']);
  assert.deepEqual(ids({ search: 'tidak ada' }), []);
  assert.deepEqual(Logic.listMonths(list), ['2026-12', '2026-11']);
});

test('periode laporan dan data grafik berasal dari transaksi', () => {
  const today = new Date(2026, 11, 4);
  const list = [
    tx('income', 1000, 'gaji', '2026-11-05'),
    tx('expense', 400, 'makanan', '2026-11-20'),
    tx('income', 2000, 'gaji', '2026-12-01'),
    tx('expense', 500, 'makanan', '2026-12-03')
  ];
  assert.equal(Logic.filterByPeriod(list, 'this-month', today).length, 2);
  assert.equal(Logic.filterByPeriod(list, 'last-month', today).length, 2);
  assert.equal(Logic.filterByPeriod(list, 'all', today).length, 4);
  assert.equal(Logic.getPeriodRange('last-month', today).label, 'November 2026');
  assert.equal(Logic.getPeriodRange('last-month', new Date(2026, 0, 15)).monthKey, '2025-12');

  const monthly = Logic.buildMonthlySeries(list, 6, today);
  assert.equal(monthly.length, 6);
  assert.deepEqual(monthly.slice(-2).map((m) => [m.key, m.income, m.expense]), [['2026-11', 1000, 400], ['2026-12', 2000, 500]]);

  const weekly = Logic.buildWeeklySeries(Logic.filterByPeriod(list, 'last-month', today), 2026, 10);
  assert.equal(weekly.length, 5);
  assert.deepEqual(weekly.map((w) => w.income + w.expense), [1000, 0, 400, 0, 0]);
  assert.equal(Logic.buildWeeklySeries([], 2027, 1).length, 4); // Februari 2027: 28 hari

  const trend = Logic.buildTrendSeries(list, 'this-month', today);
  assert.equal(trend.length, 4); // tanggal 1 sampai hari ini
  assert.deepEqual(trend.map((d) => d.income - d.expense), [2000, 0, -500, 0]);
  assert.equal(Logic.buildTrendSeries(list, 'last-month', today).length, 30);
  assert.equal(Logic.buildTrendSeries([], 'all', today).length, 0);
  assert.equal(Logic.buildTrendSeries(list, 'all', today).length, 29); // 5 Nov sampai 3 Des, per hari
});

test('buildCSV: BOM UTF-8, pemisah, tanda kutip, dan pencegahan formula', () => {
  const csv = Logic.buildCSV([
    tx('expense', 25000, 'makanan', '2026-12-02', { title: 'Nasi; ayam "geprek"', note: '=SUM(A1:A9)' }),
    tx('income', 1000000, 'uang-saku', '2026-12-01', { title: 'Uang saku', note: 'baris 1\nbaris 2', isDemo: true })
  ], ';');
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  const lines = csv.slice(1).trimEnd().split('\r\n');
  assert.equal(lines[0], 'Tanggal;Jenis;Nama Transaksi;Kategori;Nominal (Rp);Catatan;Penanda');
  // Catatan dua baris tetap satu sel karena diapit tanda kutip.
  assert.equal(lines.length, 3);
  assert.equal(lines[1], '2026-12-01;Pemasukan;Uang saku;Uang Saku;1000000;"baris 1\nbaris 2";Demo');
  assert.equal(lines[2],'2026-12-02;Pengeluaran;"Nasi; ayam ""geprek""";Makanan dan Minuman;25000;\'=SUM(A1:A9);');
  assert.ok(Logic.buildCSV([], ',').includes('Tanggal,Jenis,Nama Transaksi'));
});

test('data demo: semua valid, tidak bertanggal di masa depan, mencakup dua bulan', () => {
  const today = new Date(2026, 11, 4);
  const demo = Logic.buildDemoTransactions(today);
  assert.ok(demo.length >= 15);
  demo.forEach((item) => {
    assert.equal(Logic.validateTransaction(item).valid, true, item.title);
    assert.ok(item.date <= '2026-12-04', item.title + ' ' + item.date);
  });
  assert.deepEqual(Array.from(new Set(demo.map((d) => d.date.slice(0, 7)))).sort(), ['2026-11', '2026-12']);
  const firstDay = Logic.buildDemoTransactions(new Date(2026, 0, 1));
  assert.ok(firstDay.every((item) => item.date <= '2026-01-01'));
  assert.ok(firstDay.some((item) => item.date.startsWith('2025-12')));
});
