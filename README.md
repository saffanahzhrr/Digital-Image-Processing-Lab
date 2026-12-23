# CYPHER::VISION — Aplikasi Pengolahan Citra Digital (UAS PCD)

**Nama:** Saffanah Azzahra  
**NPM:** 2517051076 (`NPM[9] = 6` → **Perbaikan Citra**)  
**Tema UI:** Hacker Dark Mode (Terminal Cyber)  
**Teknologi:** HTML5, CSS3, Vanilla JavaScript, HTML5 Canvas (`ImageData` manual, **tanpa library pengolahan citra / `ctx.filter`**).

## Fitur Lengkap

### 1. Fitur Wajib
- **Konversi Warna:** RGB → Grayscale (Average & Luminance BT.601), RGB → Biner (Thresholding), RGB → HSV, RGB → YCbCr.
- **Operasi Piksel:**
  - Aritmetika: Penjumlahan, Pengurangan, Perkalian, Pembagian Citra.
  - Logika: AND, OR, NOT, XOR (mode biner atau bitwise 8-bit).
  - Intensitas: Brightness, Contrast, Image Negative.
  - Operasi Ambang: Global Thresholding (Manual & Otsu) serta Adaptive Thresholding (Mean lokal via Integral Image).
- **Histogram Citra:**
  - Analisis: Histogram Grayscale, Histogram RGB, Histogram Normalisasi + CDF.
  - Pengolahan: Histogram Stretching & Histogram Matching (Specification).
- **Transformasi Geometri:** Translasi, Rotasi, Scaling, dan Flipping menggunakan matriks homogen 3×3 + *inverse mapping* (Nearest-Neighbor & Bilinear).

### 2. Fitur Khusus (`NPM[9] = 6`: Perbaikan Citra)
- **Kategori 1 — Perbaikan Intensitas** (perbandingan interaktif 2 metode berdampingan):
  - Brightness Adjustment
  - Contrast Adjustment
  - Gamma Correction
  - Histogram Equalization (CDF)
  - Dilengkapi kurva transfer `s = T(r)`, histogram + CDF, serta metrik Mean, Std Dev, Entropy, MSE, dan PSNR.

### 3. Fitur Bonus (Pemampatan Citra)
- **Metode Lossy:** JPEG pipeline (blok 8×8, level shift -128, 2D DCT, Quantization tabel standar JPEG, Inverse DCT) + inspeksi matriks 8×8.
- **Metode Lossless:** Run-Length Encoding (RLE) dan Huffman Coding (pohon frekuensi biner nyata) + tabel kode Huffman & sampel stream RLE.
- Perbandingan ukuran file, rasio kompresi, bit/piksel (bpp), MSE, dan PSNR.

## Cara Menjalankan Lokal
1. Buka folder `UAS_PCD_2517051076` di VS Code.
2. Klik kanan `index.html` → **Open with Live Server**.
   *(Jika dibuka langsung lewat `file://`, fitur preset gambar akan otomatis beralih ke pola sintetis bebas CORS; kamu tetap bisa upload gambar sendiri dari tombol `[+ UPLOAD CITRA]`.)*

## Cara Deploy Gratis ke GitHub Pages (untuk Tautan Web)
1. Buat repository baru di GitHub (misal: `uas-pcd-2517051076`).
2. Upload seluruh isi folder `UAS_PCD_2517051076` (pastikan `index.html` ada di root repo).
3. Buka **Settings → Pages**.
4. Di bagian **Source**, pilih **Deploy from a branch** → branch `main` → folder `/ (root)` → klik **Save**.
5. Tunggu 1–2 menit, link website kamu akan muncul (contoh: `https://username.github.io/uas-pcd-2517051076/`).

## Dokumentasi & Naskah Video
Panduan lengkap, dasar teori, rancangan flowchart (siap dibuat ulang di Flowgorithm), analisis perbandingan, dan teks narasi video tersedia di folder `docs/`.
