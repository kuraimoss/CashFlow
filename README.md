<div align="center">

<img src="assets/illustrations/mascot.svg" alt="Maskot celengan babi CashFlow" width="180">

# CashFlow

**Aplikasi Pencatatan Arus Keuangan Pribadi**

*Small Steps, Better Finances.*

[Buka aplikasi](https://kuraimoss.github.io/CashFlow/) · [Repository](https://github.com/kuraimoss/CashFlow)

</div>

---

## Tentang aplikasi

CashFlow adalah aplikasi web sederhana untuk mencatat pemasukan dan pengeluaran sehari-hari. Saldo dihitung otomatis, transaksi dikelompokkan per kategori, dan laporannya ditampilkan dalam grafik yang mudah dibaca. Aplikasi ini tidak membutuhkan pengetahuan akuntansi dan tidak membutuhkan akun.

Aplikasi dibuat karena masih banyak orang yang kesulitan mengatur keuangan, lupa mencatat transaksi, dan tidak tahu pasti ke mana uangnya pergi.

Target pengguna: mahasiswa, pelajar, pekerja, dan masyarakat umum.

**Link GitHub Pages:** https://kuraimoss.github.io/CashFlow/

## Screenshot

| Dashboard | Laporan keuangan |
| --- | --- |
| ![Dashboard CashFlow di desktop](assets/screenshots/dashboard-desktop.png) | ![Halaman laporan keuangan](assets/screenshots/laporan-desktop.png) |

| Riwayat transaksi | Tentang aplikasi |
| --- | --- |
| ![Halaman riwayat transaksi](assets/screenshots/riwayat-desktop.png) | ![Halaman tentang aplikasi](assets/screenshots/tentang-desktop.png) |

| Dashboard (ponsel) | Tambah transaksi (ponsel) | Riwayat (ponsel) |
| --- | --- | --- |
| ![Dashboard di ponsel](assets/screenshots/dashboard-mobile.png) | ![Form tambah transaksi di ponsel](assets/screenshots/tambah-mobile.png) | ![Riwayat transaksi di ponsel](assets/screenshots/riwayat-mobile.png) |

Semua screenshot diambil dari aplikasi yang berjalan, memakai data demo bawaan.

## Tujuan project

- Mempermudah pencatatan keuangan.
- Membantu mengetahui kondisi saldo.
- Membantu mengontrol pengeluaran.
- Meningkatkan kesadaran dalam mengelola keuangan pribadi.

## Fitur utama

**Pencatatan**
- Tambah pemasukan dan pengeluaran lewat form dengan validasi.
- Edit dan hapus transaksi, dengan modal konfirmasi buatan sendiri (bukan `alert` atau `confirm` browser).
- 6 kategori pemasukan dan 9 kategori pengeluaran, masing-masing dengan icon SVG dan warna pastel sendiri.
- Nominal otomatis berformat Rupiah, tanggal otomatis berbahasa Indonesia.

**Dashboard**
- Sapaan netral yang mengikuti jam (pagi, siang, sore, malam) dan tanggal hari ini dalam bahasa Indonesia.
- Nama panggilan: tiap pengunjung bisa mengisi namanya sendiri, lalu dashboard menyapa "Halo, (nama)!".
- Total saldo, total pemasukan, dan total pengeluaran dengan animasi angka (count-up).
- Grafik pemasukan dibanding pengeluaran 6 bulan terakhir, grafik pengeluaran per kategori, dan ringkasan bulan berjalan.
- Lima transaksi terbaru dan kartu motivasi yang kalimatnya berganti otomatis.
- Peringatan ramah saat saldo negatif (transaksi tetap bisa disimpan).

**Riwayat**
- Pencarian berdasarkan nama atau catatan.
- Filter jenis, kategori, dan bulan, serta urutan terbaru atau terlama.
- Tabel di desktop, kartu di ponsel (tanpa scroll horizontal).

**Laporan**
- Total pemasukan, total pengeluaran, selisih, jumlah transaksi, kategori pengeluaran terbesar, dan ringkasan kondisi keuangan.
- Tiga grafik: batang (Income vs Expense), donat (Spending Categories), dan garis (CashFlow Trend).
- Pilihan periode: bulan ini, bulan sebelumnya, semua waktu.
- Export riwayat ke CSV yang bisa dibuka di Microsoft Excel.

**Data**
- Export backup ke JSON dan import backup dengan validasi.
- Tombol "Coba Data Demo" untuk mengisi contoh transaksi. Data demo diberi tanda "Demo" dan tidak menimpa catatan asli.

**Tampilan dan animasi**
- Desain pastel pink, lavender, peach, dan mint dengan kartu membulat dan efek kaca lembut.
- Animasi looping yang terus bergerak: background gradient, bunga, hati, sparkle, gelembung, kupu-kupu, awan, koin, dan maskot celengan babi yang berkedip, bernapas, dan menerima koin.
- Maskot berganti ekspresi saat saldo negatif.
- Confetti, tanda centang, dan toast saat transaksi berhasil disimpan.
- Tombol untuk mematikan animasi dekoratif, dan otomatis mengikuti pengaturan `prefers-reduced-motion` di perangkat.
- Responsif: sidebar di desktop, top bar dan bottom navigation di tablet dan ponsel.

## Teknologi yang digunakan

| Teknologi | Dipakai untuk |
| --- | --- |
| HTML5 | Struktur halaman, form transaksi, dan template komponen |
| CSS3 | Design system (custom properties), layout Grid dan Flexbox, animasi keyframes |
| Vanilla JavaScript | Validasi, perhitungan saldo, navigasi tanpa reload, dan grafik |
| SVG | Icon, ilustrasi, maskot, dan grafik (semua digambar sendiri) |
| LocalStorage | Menyimpan transaksi di browser pengguna |
| GitHub Pages | Menayangkan aplikasi sebagai website statis |

Tanpa framework, tanpa backend, tanpa database, dan tanpa proses build.

## Struktur file

```
CashFlow/
├── index.html              Seluruh halaman, sprite icon SVG, dan template
├── css/
│   ├── style.css           Design system, layout, dan komponen
│   ├── animations.css      Animasi looping dan animasi sekali jalan
│   └── responsive.css      Penyesuaian desktop, tablet, dan ponsel
├── js/
│   ├── logic.js            Business logic: validasi, perhitungan, filter, format
│   ├── storage.js          Lapisan data: baca dan tulis LocalStorage, backup
│   ├── charts.js           Grafik batang, donat, dan garis (SVG)
│   ├── animations.js       Ornamen background, maskot, count-up, confetti
│   └── app.js              Tampilan dan interaksi: navigasi, form, render halaman
├── assets/
│   ├── favicon.svg
│   ├── illustrations/      Ilustrasi maskot
│   └── screenshots/        Screenshot untuk README
├── tests/
│   └── logic.test.js       Pengujian logika (opsional, memakai Node.js)
├── README.md
└── .nojekyll
```

Data, logika, dan tampilan sengaja dipisah supaya kode mudah dibaca:

| File | Fungsi utama |
| --- | --- |
| `js/storage.js` | `loadTransactions()`, `saveTransactions()`, `addTransaction()`, `editTransaction()`, `deleteTransaction()` |
| `js/logic.js` | `validateTransaction()`, `calculateBalance()`, `calculateSummary()`, `filterTransactions()`, `formatCurrency()`, `formatDate()` |
| `js/app.js` | `renderDashboard()`, `renderTransactions()`, `renderReports()`, `navigatePage()`, `showToast()`, `exportCSV()` |

Catatan: icon tidak disimpan sebagai file terpisah di `assets/icons/`. Semua icon digabung dalam satu sprite SVG di `index.html` supaya aplikasi tetap bisa dibuka langsung dari file tanpa server.

## Cara menjalankan aplikasi

**Cara 1, lewat internet.** Buka https://kuraimoss.github.io/CashFlow/

**Cara 2, di komputer sendiri.**
1. Unduh atau clone repository ini.
2. Buka file `index.html` di browser (klik dua kali).

Tidak perlu `npm install`, `npm run dev`, atau proses build apa pun.

## Cara menggunakan aplikasi

1. Buka aplikasi. Setelah splash screen, dashboard langsung tampil.
2. Tekan **+ Pemasukan** atau **+ Pengeluaran**.
3. Isi nama transaksi, nominal, kategori, tanggal, dan catatan (opsional), lalu tekan **Simpan Transaksi**.
4. Lihat saldo, grafik, dan transaksi terbaru berubah di dashboard.
5. Buka **Riwayat Transaksi** untuk mencari, menyaring, mengedit, atau menghapus transaksi.
6. Buka **Laporan Keuangan** untuk melihat ringkasan per periode dan mengunduh CSV.
7. Buka **Pengaturan & Data** untuk mencoba data demo, membuat backup JSON, atau mematikan animasi.
8. Tekan **Atur nama panggilan** di dashboard kalau ingin disapa dengan namamu sendiri.

## Penjelasan LocalStorage

Semua transaksi disimpan di LocalStorage browser dengan key `cashflow_transactions_v1`. Pengaturan (animasi, pemisah CSV, dan nama panggilan) disimpan di `cashflow_settings_v1`.

Contoh satu transaksi:

```json
{
  "id": "tx_3f9a...",
  "type": "expense",
  "title": "Makan siang",
  "amount": 25000,
  "category": "makanan",
  "date": "2026-12-04",
  "note": "",
  "createdAt": "2026-12-04T05:10:00.000Z",
  "updatedAt": "2026-12-04T05:10:00.000Z"
}
```

Yang perlu diketahui:

- Data hanya ada di browser dan perangkat yang dipakai. Data tidak dikirim ke server mana pun.
- Data tidak tersinkron ke perangkat atau browser lain.
- Data hilang kalau data browser dihapus. Gunakan **Export Backup JSON** secara berkala.
- Kalau LocalStorage tidak tersedia (misalnya mode privat tertentu), aplikasi tetap berjalan dan memberi tahu bahwa catatan hanya tersimpan sementara.
- Kalau isi LocalStorage rusak, aplikasi tidak berhenti: data yang tidak valid dilewati dan salinan mentahnya diamankan di key `cashflow_transactions_v1_rusak`.

## Logika perhitungan

```
Total Pemasukan   = jumlah seluruh transaksi berjenis pemasukan
Total Pengeluaran = jumlah seluruh transaksi berjenis pengeluaran
Total Saldo       = Total Pemasukan - Total Pengeluaran
Jumlah Transaksi  = jumlah seluruh transaksi yang tersimpan
Persentase Kategori = total pengeluaran kategori / total pengeluaran x 100%
```

Kalau total pengeluaran nol, persentase tidak dihitung dan grafik menampilkan empty state. Saldo boleh negatif.

## Alur kerja sistem

```
INPUT  →  PROCESS  →  STORAGE  →  OUTPUT
```

| Tahap | Isi |
| --- | --- |
| INPUT | Data pemasukan dan pengeluaran dari form |
| PROCESS | Validasi dan perhitungan transaksi menggunakan JavaScript |
| STORAGE | Penyimpanan menggunakan LocalStorage |
| OUTPUT | Saldo, riwayat transaksi, dan laporan keuangan |

- **Pemasukan:** buka aplikasi → pilih pemasukan → isi form → validasi data → simpan ke LocalStorage → hitung ulang saldo → tampil di dashboard dan riwayat.
- **Pengeluaran:** buka aplikasi → pilih pengeluaran → isi form → validasi data → simpan ke LocalStorage → hitung ulang saldo → tampil di dashboard dan riwayat.
- **Edit:** pilih transaksi → ubah data → validasi → simpan perubahan → hitung ulang saldo → perbarui grafik dan dashboard.
- **Hapus:** pilih transaksi → konfirmasi hapus → hapus data dari LocalStorage → hitung ulang saldo → perbarui tampilan.

## Keamanan

- Teks yang diketik pengguna selalu ditampilkan lewat `textContent`, sehingga HTML atau JavaScript yang disisipkan tidak akan dijalankan.
- Halaman memakai Content Security Policy yang hanya mengizinkan file milik aplikasi ini dan Google Fonts.
- File backup yang diimpor divalidasi satu per satu; field yang tidak dikenal dibuang.
- Teks di CSV yang diawali `=`, `+`, `-`, atau `@` diberi tanda petik agar tidak dijalankan Excel sebagai rumus.

## Pengujian

Logika perhitungan bisa diuji tanpa browser (butuh Node.js 18 atau lebih baru, tanpa instalasi tambahan):

```
node --test tests/
```

Aplikasi juga diuji di browser Chrome dengan skenario berikut dan hasilnya sesuai:

| Langkah | Hasil |
| --- | --- |
| Tambah pemasukan Rp1.000.000 | Saldo Rp 1.000.000 |
| Tambah pengeluaran Rp250.000 | Saldo Rp 750.000 |
| Edit pengeluaran menjadi Rp300.000 | Saldo Rp 700.000 |
| Hapus pengeluaran | Saldo Rp 1.000.000 |
| Refresh halaman, tutup lalu buka browser | Data dan saldo tetap |

## Keterbatasan aplikasi

- Data hanya tersimpan di satu browser pada satu perangkat, tanpa sinkronisasi dan tanpa akun.
- Belum ada fitur anggaran (budget), target tabungan, atau transaksi berulang.
- Hanya memakai satu mata uang, yaitu Rupiah bulat tanpa sen.
- Kategori sudah ditentukan dan belum bisa ditambah sendiri.
- Font Poppins, Quicksand, dan Pacifico dimuat dari Google Fonts. Tanpa internet, aplikasi tetap berjalan dengan font bawaan perangkat.
- Pemisah kolom CSV ditebak dari bahasa browser. Kalau kolom di Excel tidak terpisah, ganti pemisahnya di **Pengaturan & Data** lalu export ulang.

## Identitas pembuat

Aplikasi ini bisa dibuka dan dipakai siapa saja, jadi sapaan di dashboard dibuat netral ("Halo, selamat pagi!", mengikuti jam), dan setiap pengunjung bisa mengisi nama panggilannya sendiri. Identitas di bawah ini adalah identitas pembuat aplikasi, yang juga tampil di halaman Tentang Aplikasi.

| | |
| --- | --- |
| Nama | Gisella Keysa |
| NIM | 263010061 |
| Kelas | AK 26.1 |
| Mata Kuliah | Pengantar Sistem Teknologi Informasi |

---

<div align="center">

Made with love by Gisella Keysa ♡

CashFlow — Pengantar Sistem Teknologi Informasi

</div>
