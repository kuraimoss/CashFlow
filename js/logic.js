/* ==========================================================================
   CashFlow — logic.js  (BUSINESS LOGIC)
   Berisi aturan dan perhitungan: kategori, validasi, total saldo, filter,
   format Rupiah dan tanggal, serta penyusunan data grafik dan CSV.
   Semua fungsi di file ini "murni": tidak menyentuh tampilan (DOM) maupun
   LocalStorage, sehingga mudah dibaca dan diuji.
   ========================================================================== */
const CashFlowLogic = (function () {
  'use strict';

  /* ------------------------------------------------------------------------
     Data tetap
     ------------------------------------------------------------------------ */
  const LIMITS = { titleMax: 60, noteMax: 200, amountMax: 999999999999, nicknameMax: 20 };

  // soft = warna latar icon, ink = warna icon/teks, chart = warna di grafik
  const CATEGORIES = {
    income: [
      { id: 'uang-saku', label: 'Uang Saku', icon: 'i-cat-wallet', soft: '#FFE0EC', ink: '#A8395C', chart: '#F9A8C4' },
      { id: 'gaji', label: 'Gaji', icon: 'i-cat-salary', soft: '#DDF4E7', ink: '#26734D', chart: '#8FD8B4' },
      { id: 'hadiah', label: 'Hadiah', icon: 'i-cat-gift', soft: '#F0E1FA', ink: '#7B4FA6', chart: '#C9A8EA' },
      { id: 'bonus', label: 'Bonus', icon: 'i-cat-bonus', soft: '#FFF0C9', ink: '#855F0B', chart: '#FFD877' },
      { id: 'penjualan', label: 'Penjualan', icon: 'i-cat-sale', soft: '#FFE2CF', ink: '#984E21', chart: '#FFB894' },
      { id: 'lainnya-masuk', label: 'Lainnya', icon: 'i-cat-other', soft: '#E3ECFB', ink: '#46639E', chart: '#A5CDF2' }
    ],
    expense: [
      { id: 'makanan', label: 'Makanan dan Minuman', icon: 'i-cat-food', soft: '#FFE2CF', ink: '#984E21', chart: '#FFB894' },
      { id: 'transportasi', label: 'Transportasi', icon: 'i-cat-transport', soft: '#DCEBFB', ink: '#386299', chart: '#A5CDF2' },
      { id: 'belanja', label: 'Belanja', icon: 'i-cat-shopping', soft: '#FFE0EC', ink: '#A8395C', chart: '#F78FB3' },
      { id: 'pendidikan', label: 'Pendidikan', icon: 'i-cat-education', soft: '#E6DDFA', ink: '#6A4FB0', chart: '#BBA7EA' },
      { id: 'skincare', label: 'Skincare dan Kecantikan', icon: 'i-cat-beauty', soft: '#FBDDF3', ink: '#983D80', chart: '#F0A6DC' },
      { id: 'hiburan', label: 'Hiburan', icon: 'i-cat-fun', soft: '#FFF0C9', ink: '#855F0B', chart: '#FFD877' },
      { id: 'kesehatan', label: 'Kesehatan', icon: 'i-cat-health', soft: '#D9F3E5', ink: '#26734D', chart: '#94DDB8' },
      { id: 'tagihan', label: 'Tagihan', icon: 'i-cat-bill', soft: '#E0E6FB', ink: '#4D5BA8', chart: '#AAB6EE' },
      { id: 'lainnya-keluar', label: 'Lainnya', icon: 'i-cat-other', soft: '#EFE6EA', ink: '#7A6072', chart: '#D9C7CF' }
    ]
  };

  const TYPE_LABELS = { income: 'Pemasukan', expense: 'Pengeluaran' };

  function getCategory(id) {
    return CATEGORIES.income.find(function (c) { return c.id === id; })
      || CATEGORIES.expense.find(function (c) { return c.id === id; })
      || null;
  }

  function isCategoryOfType(id, type) {
    return Boolean(CATEGORIES[type] && CATEGORIES[type].some(function (c) { return c.id === id; }));
  }

  /* ------------------------------------------------------------------------
     Format angka dan tanggal (bahasa Indonesia)
     ------------------------------------------------------------------------ */
  const currencyFormatter = new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0
  });
  const numberFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const compactFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  const dateLongFormatter = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dateMediumFormatter = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const dateShortFormatter = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
  const monthLongFormatter = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
  const monthShortFormatter = new Intl.DateTimeFormat('id-ID', { month: 'short' });
  const monthNameFormatter = new Intl.DateTimeFormat('id-ID', { month: 'long' });

  /** Mengubah angka menjadi teks Rupiah, contoh: 1750000 -> "Rp 1.750.000". */
  function formatCurrency(amount) {
    const value = Number(amount);
    return currencyFormatter.format(Number.isFinite(value) ? Math.round(value) : 0);
  }

  /** Angka dengan pemisah ribuan tanpa "Rp", contoh: 25000 -> "25.000". */
  function formatNumber(amount) {
    const value = Number(amount);
    return numberFormatter.format(Number.isFinite(value) ? value : 0);
  }

  /** Versi singkat untuk sumbu grafik, contoh: 1500000 -> "1,5 jt". */
  function formatCompact(amount) {
    const value = Math.abs(Number(amount) || 0);
    if (value >= 1e9) return compactFormatter.format(value / 1e9) + ' M';
    if (value >= 1e6) return compactFormatter.format(value / 1e6) + ' jt';
    if (value >= 1e3) return compactFormatter.format(value / 1e3) + ' rb';
    return compactFormatter.format(value);
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  /** Date -> "YYYY-MM-DD" memakai tanggal lokal (bukan UTC). */
  function toISODate(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function todayISO() { return toISODate(new Date()); }

  /** "YYYY-MM-DD" -> Date lokal. Mengembalikan null kalau tanggalnya tidak nyata (mis. 2026-02-31). */
  function parseISODate(text) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof text === 'string' ? text : '');
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return date;
  }

  function isValidDate(text) {
    const date = parseISODate(text);
    return Boolean(date) && date.getFullYear() >= 2000 && date.getFullYear() <= 2100;
  }

  /** Format tanggal Indonesia. style: "long" (Jumat, 4 Desember 2026), "medium" (4 Des 2026), "short" (4 Des). */
  function formatDate(value, style) {
    const date = value instanceof Date ? value : parseISODate(value);
    if (!date) return '-';
    if (style === 'long') return dateLongFormatter.format(date);
    if (style === 'short') return dateShortFormatter.format(date);
    return dateMediumFormatter.format(date);
  }

  /** "2026-12" -> "Desember 2026". */
  function formatMonth(monthKey) {
    const date = parseISODate(monthKey + '-01');
    return date ? monthLongFormatter.format(date) : '-';
  }

  function monthKeyOf(date) { return date.getFullYear() + '-' + pad2(date.getMonth() + 1); }

  /**
   * Sapaan netral mengikuti jam, untuk siapa pun yang membuka aplikasi:
   * pagi (04.00-10.59), siang (11.00-14.59), sore (15.00-17.59), malam (18.00-03.59).
   */
  function getGreeting(date) {
    const hour = (date || new Date()).getHours();
    if (hour >= 4 && hour < 11) return 'selamat pagi';
    if (hour >= 11 && hour < 15) return 'selamat siang';
    if (hour >= 15 && hour < 18) return 'selamat sore';
    return 'selamat malam';
  }

  /* ------------------------------------------------------------------------
     Validasi
     ------------------------------------------------------------------------ */

  // Membuang karakter kontrol (yang tidak terlihat) dari teks pengguna.
  function cleanText(value, keepNewLines) {
    let text = value === null || value === undefined ? '' : String(value);
    text = keepNewLines
      ? text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
      : text.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ');
    return text.trim();
  }

  /**
   * Merapikan nama panggilan pengunjung (dipakai untuk sapaan di dashboard).
   * Spasi berlebih dan karakter kontrol dibuang, panjang dibatasi 20 karakter.
   * Mengembalikan teks kosong kalau tidak diisi.
   */
  function cleanNickname(value) {
    return Array.from(cleanText(value, false)).slice(0, LIMITS.nicknameMax).join('').trim();
  }

  /**
   * Membaca isi kolom nominal. Titik dianggap pemisah ribuan ("1.000.000"),
   * koma dianggap tanda desimal ala Indonesia ("12,75").
   * Hasil:
   *   value         bagian bulat (untuk ditampilkan dengan titik ribuan), null kalau kosong
   *   amount        angka yang dikirim ke validasi; tidak bulat kalau ada desimal bukan nol
   *   hadDecimal    true kalau pengguna mengetik koma
   *   decimalDigits angka di belakang koma
   */
  function parseAmountInput(raw) {
    const text = raw === null || raw === undefined ? '' : String(raw).trim();
    const commaAt = text.indexOf(',');
    const hadDecimal = commaAt !== -1;
    const integerDigits = (hadDecimal ? text.slice(0, commaAt) : text).replace(/\D/g, '').slice(0, 15);
    const decimalDigits = hadDecimal ? text.slice(commaAt + 1).replace(/\D/g, '').slice(0, 4) : '';
    const hasFraction = /[1-9]/.test(decimalDigits);
    const value = integerDigits ? Number(integerDigits) : null;
    let amount = value;
    if (hasFraction) amount = Number((integerDigits || '0') + '.' + decimalDigits);
    return { value: value, amount: amount, hadDecimal: hadDecimal, decimalDigits: decimalDigits };
  }

  /**
   * Memeriksa satu data transaksi.
   * Hasil: { valid, errors: { namaField: pesan }, value: data yang sudah dirapikan }.
   */
  function validateTransaction(input) {
    const data = input && typeof input === 'object' ? input : {};
    const errors = {};

    const type = data.type;
    if (type !== 'income' && type !== 'expense') {
      errors.type = 'Pilih jenis transaksi dulu, ya.';
    }

    const title = cleanText(data.title, false);
    if (!title) {
      errors.title = 'Nama transaksi wajib diisi.';
    } else if (title.length > LIMITS.titleMax) {
      errors.title = 'Nama transaksi maksimal ' + LIMITS.titleMax + ' karakter.';
    }

    let amount = data.amount;
    if (typeof amount === 'string' && /^\d+$/.test(amount.trim())) amount = Number(amount.trim());
    if (typeof amount !== 'number' || !Number.isFinite(amount)) {
      errors.amount = 'Nominal wajib diisi dengan angka.';
    } else if (amount <= 0) {
      errors.amount = 'Nominal harus lebih besar dari 0.';
    } else if (!Number.isInteger(amount)) {
      errors.amount = 'Nominal harus bilangan bulat Rupiah, tanpa desimal.';
    } else if (amount > LIMITS.amountMax) {
      errors.amount = 'Nominal terlalu besar.';
    }

    const category = typeof data.category === 'string' ? data.category : '';
    if (!category || !isCategoryOfType(category, type)) {
      errors.category = 'Pilih kategori transaksi.';
    }

    const date = typeof data.date === 'string' ? data.date : '';
    if (!isValidDate(date)) {
      errors.date = 'Tanggal wajib diisi dengan tanggal yang valid.';
    }

    const note = cleanText(data.note, true);
    if (note.length > LIMITS.noteMax) {
      errors.note = 'Catatan maksimal ' + LIMITS.noteMax + ' karakter.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      value: { type: type, title: title, amount: amount, category: category, date: date, note: note }
    };
  }

  function isISOTimestamp(value) {
    return typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value));
  }

  /**
   * Membersihkan data mentah (dari LocalStorage atau file backup).
   * Mengembalikan transaksi yang aman dipakai, atau null kalau datanya tidak valid.
   * Field yang tidak dikenal dibuang. id bisa null kalau tidak valid (pemanggil membuat id baru).
   */
  function sanitizeTransaction(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const check = validateTransaction(raw);
    if (!check.valid) return null;
    const now = new Date().toISOString();
    const createdAt = isISOTimestamp(raw.createdAt) ? raw.createdAt : now;
    const clean = {
      id: typeof raw.id === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(raw.id) ? raw.id : null,
      type: check.value.type,
      title: check.value.title,
      amount: check.value.amount,
      category: check.value.category,
      date: check.value.date,
      note: check.value.note,
      createdAt: createdAt,
      updatedAt: isISOTimestamp(raw.updatedAt) ? raw.updatedAt : createdAt
    };
    if (raw.isDemo === true) clean.isDemo = true;
    return clean;
  }

  /* ------------------------------------------------------------------------
     Perhitungan
     ------------------------------------------------------------------------ */

  /**
   * Total Pemasukan  = jumlah seluruh transaksi berjenis pemasukan
   * Total Pengeluaran = jumlah seluruh transaksi berjenis pengeluaran
   * Total Saldo      = Total Pemasukan - Total Pengeluaran
   */
  function calculateSummary(transactions) {
    const summary = { income: 0, expense: 0, balance: 0, count: 0, incomeCount: 0, expenseCount: 0 };
    (transactions || []).forEach(function (tx) {
      if (tx.type === 'income') {
        summary.income += tx.amount;
        summary.incomeCount += 1;
      } else if (tx.type === 'expense') {
        summary.expense += tx.amount;
        summary.expenseCount += 1;
      }
    });
    summary.count = summary.incomeCount + summary.expenseCount;
    summary.balance = summary.income - summary.expense;
    return summary;
  }

  /** Total Saldo = Total Pemasukan - Total Pengeluaran (boleh negatif). */
  function calculateBalance(transactions) {
    return calculateSummary(transactions).balance;
  }

  /**
   * Pengeluaran per kategori, diurutkan dari yang terbesar.
   * Persentase = total kategori / total pengeluaran x 100%.
   * Kalau total pengeluaran nol, hasilnya daftar kosong (tidak ada pembagian dengan nol).
   */
  function calculateCategoryBreakdown(transactions) {
    const totals = {};
    let totalExpense = 0;
    (transactions || []).forEach(function (tx) {
      if (tx.type !== 'expense') return;
      totals[tx.category] = (totals[tx.category] || 0) + tx.amount;
      totalExpense += tx.amount;
    });
    if (totalExpense <= 0) return [];
    return Object.keys(totals).map(function (id) {
      const category = getCategory(id) || { id: id, label: 'Lainnya', icon: 'i-cat-other', soft: '#EFE6EA', ink: '#7A6072', chart: '#D9C7CF' };
      return {
        id: id,
        label: category.label,
        icon: category.icon,
        soft: category.soft,
        ink: category.ink,
        color: category.chart,
        total: totals[id],
        percent: (totals[id] / totalExpense) * 100
      };
    }).sort(function (a, b) { return b.total - a.total; });
  }

  /** Kalimat ringkas tentang kondisi keuangan pada suatu periode. */
  function describeCondition(summary) {
    if (!summary || summary.count === 0) {
      return { tone: 'neutral', title: 'Belum ada data', message: 'Catat transaksi untuk melihat kondisi keuanganmu.' };
    }
    if (summary.expense > summary.income) {
      return { tone: 'warn', title: 'Perlu perhatian', message: 'Pengeluaranmu lebih besar dari pemasukan. Yuk, periksa kembali catatanmu!' };
    }
    if (summary.expense === 0) {
      return { tone: 'great', title: 'Sehat banget!', message: 'Belum ada pengeluaran. Seluruh pemasukanmu masih utuh.' };
    }
    const usedPercent = Math.round((summary.expense / summary.income) * 100);
    if (usedPercent <= 50) {
      return { tone: 'great', title: 'Sehat banget!', message: 'Baru ' + usedPercent + '% pemasukan terpakai. Sisanya bisa ditabung.' };
    }
    if (usedPercent <= 80) {
      return { tone: 'good', title: 'Cukup aman', message: usedPercent + '% pemasukan sudah terpakai. Tetap pantau pengeluaranmu, ya.' };
    }
    return { tone: 'careful', title: 'Mulai menipis', message: usedPercent + '% pemasukan sudah terpakai. Yuk, tahan dulu belanjanya.' };
  }

  /* ------------------------------------------------------------------------
     Filter, pencarian, dan urutan
     ------------------------------------------------------------------------ */

  function compareNewest(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return 0;
  }

  /**
   * filters: { search, type: all|income|expense, category: all|id, month: all|YYYY-MM, sort: newest|oldest }
   * Pencarian memeriksa nama transaksi dan catatan (huruf besar/kecil diabaikan).
   */
  function filterTransactions(transactions, filters) {
    const f = filters || {};
    const keyword = cleanText(f.search, false).toLowerCase();
    const result = (transactions || []).filter(function (tx) {
      if (f.type && f.type !== 'all' && tx.type !== f.type) return false;
      if (f.category && f.category !== 'all' && tx.category !== f.category) return false;
      if (f.month && f.month !== 'all' && tx.date.slice(0, 7) !== f.month) return false;
      if (keyword) {
        const haystack = (tx.title + ' ' + (tx.note || '')).toLowerCase();
        if (haystack.indexOf(keyword) === -1) return false;
      }
      return true;
    });
    result.sort(compareNewest);
    if (f.sort === 'oldest') result.reverse();
    return result;
  }

  /** Daftar bulan (YYYY-MM) yang punya transaksi, terbaru dulu. */
  function listMonths(transactions) {
    const seen = {};
    (transactions || []).forEach(function (tx) { seen[tx.date.slice(0, 7)] = true; });
    return Object.keys(seen).sort().reverse();
  }

  /** Keterangan periode laporan: this-month | last-month | all. */
  function getPeriodRange(period, today) {
    const now = today || new Date();
    if (period === 'all') return { period: 'all', label: 'Semua waktu', monthKey: null, year: null, month: null };
    const offset = period === 'last-month' ? -1 : 0;
    const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return {
      period: offset ? 'last-month' : 'this-month',
      label: monthLongFormatter.format(first),
      monthKey: monthKeyOf(first),
      year: first.getFullYear(),
      month: first.getMonth()
    };
  }

  function filterByPeriod(transactions, period, today) {
    const range = getPeriodRange(period, today);
    if (!range.monthKey) return (transactions || []).slice();
    return (transactions || []).filter(function (tx) { return tx.date.slice(0, 7) === range.monthKey; });
  }

  /* ------------------------------------------------------------------------
     Data untuk grafik
     ------------------------------------------------------------------------ */

  function sumInto(bucket, tx) {
    if (tx.type === 'income') bucket.income += tx.amount;
    else if (tx.type === 'expense') bucket.expense += tx.amount;
  }

  /** Pemasukan dan pengeluaran per bulan untuk beberapa bulan terakhir (termasuk bulan ini). */
  function buildMonthlySeries(transactions, monthCount, today) {
    const now = today || new Date();
    const series = [];
    const index = {};
    for (let i = monthCount - 1; i >= 0; i--) {
      const first = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const bucket = {
        key: monthKeyOf(first),
        label: monthShortFormatter.format(first),
        fullLabel: monthLongFormatter.format(first),
        income: 0,
        expense: 0
      };
      index[bucket.key] = bucket;
      series.push(bucket);
    }
    (transactions || []).forEach(function (tx) {
      const bucket = index[tx.date.slice(0, 7)];
      if (bucket) sumInto(bucket, tx);
    });
    return series;
  }

  /** Semua waktu: per bulan dari transaksi pertama sampai terakhir (maksimal 12 bulan terakhir). */
  function buildAllTimeSeries(transactions) {
    const months = listMonths(transactions);
    if (!months.length) return [];
    const last = parseISODate(months[0] + '-01');
    const first = parseISODate(months[months.length - 1] + '-01');
    const span = (last.getFullYear() - first.getFullYear()) * 12 + (last.getMonth() - first.getMonth()) + 1;
    const series = buildMonthlySeries(transactions, Math.min(span, 12), last);
    if (span > 1 && first.getFullYear() !== last.getFullYear()) {
      // Rentang lintas tahun: tambahkan dua digit tahun supaya label tidak ambigu.
      series.forEach(function (bucket) { bucket.label = bucket.label + ' ' + bucket.key.slice(2, 4); });
    }
    return series;
  }

  /** Satu bulan dibagi per minggu: tanggal 1-7, 8-14, 15-21, 22-28, dan sisanya. */
  function buildWeeklySeries(transactions, year, month) {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthName = monthNameFormatter.format(new Date(year, month, 1));
    const key = year + '-' + pad2(month + 1);
    const series = [];
    for (let start = 1, week = 1; start <= daysInMonth; start += 7, week++) {
      const end = week === 5 ? daysInMonth : Math.min(start + 6, daysInMonth);
      series.push({
        key: key + '-w' + week,
        label: 'Mgg ' + week,
        fullLabel: (start === end ? String(start) : start + '–' + end) + ' ' + monthName,
        income: 0,
        expense: 0
      });
      if (week === 5) break;
    }
    (transactions || []).forEach(function (tx) {
      if (tx.date.slice(0, 7) !== key) return;
      const day = Number(tx.date.slice(8, 10));
      sumInto(series[Math.min(Math.floor((day - 1) / 7), series.length - 1)], tx);
    });
    return series;
  }

  /**
   * Tren pemasukan dan pengeluaran berdasarkan tanggal.
   * Bulan ini / bulan sebelumnya: satu titik per hari.
   * Semua waktu: per hari kalau rentangnya pendek, per bulan kalau panjang.
   */
  function buildTrendSeries(transactions, period, today) {
    const list = filterByPeriod(transactions, period, today);
    const now = today || new Date();
    const range = getPeriodRange(period, now);
    let start;
    let end;

    if (range.monthKey) {
      start = new Date(range.year, range.month, 1);
      end = new Date(range.year, range.month + 1, 0);
      if (range.period === 'this-month') {
        // Bulan berjalan: cukup sampai hari ini (atau transaksi terakhir kalau ada yang bertanggal lebih maju).
        let lastDay = now.getDate();
        list.forEach(function (tx) { lastDay = Math.max(lastDay, Number(tx.date.slice(8, 10))); });
        end = new Date(range.year, range.month, Math.min(lastDay, end.getDate()));
      }
    } else {
      if (!list.length) return [];
      const dates = list.map(function (tx) { return tx.date; }).sort();
      start = parseISODate(dates[0]);
      end = parseISODate(dates[dates.length - 1]);
      const spanDays = Math.round((end - start) / 86400000) + 1;
      if (spanDays > 45) return buildAllTimeSeries(list);
    }

    const series = [];
    const index = {};
    const sameMonth = Boolean(range.monthKey);
    for (let day = new Date(start); day <= end; day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)) {
      const key = toISODate(day);
      const bucket = {
        key: key,
        label: sameMonth ? String(day.getDate()) : dateShortFormatter.format(day),
        fullLabel: dateMediumFormatter.format(day),
        income: 0,
        expense: 0
      };
      index[key] = bucket;
      series.push(bucket);
    }
    list.forEach(function (tx) {
      if (index[tx.date]) sumInto(index[tx.date], tx);
    });
    return series;
  }

  /* ------------------------------------------------------------------------
     Export CSV
     ------------------------------------------------------------------------ */

  // Excel berbahasa Indonesia memakai titik koma sebagai pemisah kolom,
  // Excel berbahasa Inggris memakai koma. Tebak dari format angka browser.
  function detectCsvSeparator() {
    try {
      return new Intl.NumberFormat().format(1.5).indexOf(',') !== -1 ? ';' : ',';
    } catch (error) {
      return ';';
    }
  }

  function csvCell(value, separator) {
    let text = value === null || value === undefined ? '' : String(value);
    // Cegah "formula injection": teks yang diawali = + - @ tidak boleh dijalankan Excel sebagai rumus.
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    if (text.indexOf('"') !== -1 || text.indexOf(separator) !== -1 || /[\r\n]/.test(text)) {
      text = '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  /** Menyusun isi file CSV (diawali UTF-8 BOM supaya karakter terbaca benar di Microsoft Excel). */
  function buildCSV(transactions, separator) {
    const sep = separator === ',' ? ',' : ';';
    const rows = [['Tanggal', 'Jenis', 'Nama Transaksi', 'Kategori', 'Nominal (Rp)', 'Catatan', 'Penanda']];
    const sorted = (transactions || []).slice().sort(compareNewest).reverse();
    sorted.forEach(function (tx) {
      const category = getCategory(tx.category);
      rows.push([
        tx.date,
        TYPE_LABELS[tx.type] || tx.type,
        tx.title,
        category ? category.label : tx.category,
        tx.amount,
        tx.note || '',
        tx.isDemo ? 'Demo' : ''
      ]);
    });
    const body = rows.map(function (row) {
      return row.map(function (cell) {
        return typeof cell === 'number' ? String(cell) : csvCell(cell, sep);
      }).join(sep);
    }).join('\r\n');
    return '﻿' + body + '\r\n';
  }

  /* ------------------------------------------------------------------------
     Data demo (contoh transaksi, selalu diberi tanda oleh storage.js)
     ------------------------------------------------------------------------ */
  function buildDemoTransactions(today) {
    const now = today || new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const lastMonthDays = new Date(year, month, 0).getDate();

    function thisMonth(day) { return toISODate(new Date(year, month, Math.min(day, now.getDate()))); }
    function lastMonth(day) { return toISODate(new Date(year, month - 1, Math.min(day, lastMonthDays))); }

    return [
      { type: 'income', title: 'Uang saku bulanan', amount: 1500000, category: 'uang-saku', date: lastMonth(1), note: 'Kiriman dari orang tua' },
      { type: 'income', title: 'Gaji part-time', amount: 750000, category: 'gaji', date: lastMonth(5), note: 'Jaga stand bazar kampus' },
      { type: 'expense', title: 'Buku referensi kuliah', amount: 145000, category: 'pendidikan', date: lastMonth(7), note: '' },
      { type: 'expense', title: 'Belanja bulanan', amount: 320000, category: 'belanja', date: lastMonth(10), note: 'Kebutuhan kos' },
      { type: 'expense', title: 'Nonton bioskop', amount: 55000, category: 'hiburan', date: lastMonth(12), note: 'Bareng teman kelas' },
      { type: 'expense', title: 'Kuota internet', amount: 100000, category: 'tagihan', date: lastMonth(15), note: '' },
      { type: 'expense', title: 'Vitamin dan obat', amount: 68000, category: 'kesehatan', date: lastMonth(18), note: '' },
      { type: 'income', title: 'Bonus lomba desain', amount: 250000, category: 'bonus', date: lastMonth(20), note: 'Juara 2 tingkat kampus' },
      { type: 'income', title: 'Hadiah ulang tahun', amount: 200000, category: 'hadiah', date: lastMonth(22), note: '' },
      { type: 'expense', title: 'Ongkos pulang kampung', amount: 150000, category: 'transportasi', date: lastMonth(25), note: '' },
      { type: 'expense', title: 'Kado untuk teman', amount: 90000, category: 'lainnya-keluar', date: lastMonth(27), note: '' },
      { type: 'income', title: 'Uang saku bulanan', amount: 1500000, category: 'uang-saku', date: thisMonth(1), note: 'Kiriman dari orang tua' },
      { type: 'expense', title: 'Makan siang di kantin', amount: 25000, category: 'makanan', date: thisMonth(2), note: '' },
      { type: 'expense', title: 'Top up e-wallet transport', amount: 50000, category: 'transportasi', date: thisMonth(2), note: 'Ojek online ke kampus' },
      { type: 'expense', title: 'Skincare bulanan', amount: 185000, category: 'skincare', date: thisMonth(3), note: 'Sunscreen dan moisturizer' },
      { type: 'income', title: 'Jual buku preloved', amount: 120000, category: 'penjualan', date: thisMonth(3), note: '' },
      { type: 'expense', title: 'Boba bareng teman', amount: 32000, category: 'makanan', date: thisMonth(4), note: '' }
    ];
  }

  return {
    LIMITS: LIMITS,
    CATEGORIES: CATEGORIES,
    TYPE_LABELS: TYPE_LABELS,
    getCategory: getCategory,
    isCategoryOfType: isCategoryOfType,
    formatCurrency: formatCurrency,
    formatNumber: formatNumber,
    formatCompact: formatCompact,
    formatDate: formatDate,
    formatMonth: formatMonth,
    getGreeting: getGreeting,
    toISODate: toISODate,
    todayISO: todayISO,
    parseISODate: parseISODate,
    isValidDate: isValidDate,
    parseAmountInput: parseAmountInput,
    cleanNickname: cleanNickname,
    validateTransaction: validateTransaction,
    sanitizeTransaction: sanitizeTransaction,
    calculateSummary: calculateSummary,
    calculateBalance: calculateBalance,
    calculateCategoryBreakdown: calculateCategoryBreakdown,
    describeCondition: describeCondition,
    filterTransactions: filterTransactions,
    listMonths: listMonths,
    getPeriodRange: getPeriodRange,
    filterByPeriod: filterByPeriod,
    buildMonthlySeries: buildMonthlySeries,
    buildAllTimeSeries: buildAllTimeSeries,
    buildWeeklySeries: buildWeeklySeries,
    buildTrendSeries: buildTrendSeries,
    detectCsvSeparator: detectCsvSeparator,
    buildCSV: buildCSV,
    buildDemoTransactions: buildDemoTransactions
  };
})();

// Supaya file ini juga bisa diuji lewat Node.js (lihat folder tests/). Di browser baris ini dilewati.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CashFlowLogic;
}
