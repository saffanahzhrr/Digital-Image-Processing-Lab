# Pseudocode & Panduan Flowgorithm — UAS PCD (2517051076)

Folder ini berisi **4 file `.fprg` siap buka di Flowgorithm** (mendukung simulasi *step-by-step* sesuai arahan Pak Febi di video):

| File `.fprg` | Isi Simulasi | Cocok Ditampilkan di Segmen Video |
|---|---|---|
| `01_Konversi_Warna.fprg` | RGB → Grayscale (Average & Luminance BT.601) + Biner (Threshold `T`) | Segmen 3 (Konversi Warna) |
| `02_Operasi_Piksel_Intensitas.fprg` | Brightness, Contrast, Image Negative + fungsi `Clamp(0..255)` | Segmen 4 (Operasi Piksel) |
| `03_Perbaikan_Citra_NPM6_Gamma_vs_HE.fprg` | **Tugas Khusus `NPM[9]=6`**: Perbandingan **Gamma Correction vs Histogram Equalization** pada 8 piksel gelap + Mean & MSE | Segmen 7 (Perbaikan Citra) |
| `04_Kompresi_RLE_Lossless.fprg` | **Bonus**: Simulasi **Run-Length Encoding (RLE)** pada 12 piksel biner + rasio & persentase hemat | Segmen 8 (Pemampatan Citra) |

## Cara Membuka & Simulasi Step-by-Step di Flowgorithm
1. Buka aplikasi **Flowgorithm** di laptop.
2. Klik **File → Open** → pilih salah satu file `.fprg` di folder ini.
3. Aktifkan **Tools → Variable Watch Window** agar nilai variabel berubah terlihat jelas saat direkam.
4. Klik tombol **Step** (ikon jejak kaki/panah langkah) berulang kali untuk menjelaskan alur per tahap, atau klik **Play** untuk menjalankan sampai selesai.

---

## Pseudocode Lengkap Semua 6 Modul

### 1. Konversi Warna (RGB → Grayscale, Biner, HSV, YCbCr)
```text
ALGORITMA KonversiWarna(citraRGB, mode, T)
  DEKLARASI W, H, x, y, r, g, b, gray, out
  UNTUK setiap piksel (x, y) DALAM citraRGB:
    (r, g, b) ← citraRGB[x, y]
    JIKA mode = "average":
      out ← Clamp(Round((r + g + b) / 3))
    JIKA mode = "luminance":
      out ← Clamp(Round(0.299*r + 0.587*g + 0.114*b))
    JIKA mode = "binary":
      gray ← 0.299*r + 0.587*g + 0.114*b
      out ← 255 JIKA gray >= T ELSE 0
    JIKA mode = "hsv":
      (r', g', b') ← (r/255, g/255, b/255)
      Cmax ← max(r', g', b'); Cmin ← min(r', g', b'); Δ ← Cmax - Cmin
      H ← sudut warna [0..360°]; S ← 0 JIKA Cmax=0 ELSE Δ/Cmax; V ← Cmax
    JIKA mode = "ycbcr":
      Y  ← 0.299*r + 0.587*g + 0.114*b
      Cb ← 128 - 0.168736*r - 0.331264*g + 0.5*b
      Cr ← 128 + 0.5*r - 0.418688*g - 0.081312*b
    citraOut[x, y] ← out
  KEMBALIKAN citraOut
```

### 2. Operasi Piksel (Aritmetika, Logika, Intensitas, Ambang)
```text
ALGORITMA OperasiPiksel(A, B, jenis, param)
  // Aritmetika:
  //   ADD: clip(A + w*B), SUB: clip(A - w*B)
  //   MUL: clip((A*B)/255 * w), DIV: clip((A / max(1, B)) * 128 * w)
  // Logika (biner 0/255 atau bitwise 8-bit):
  //   AND: A & B, OR: A | B, NOT: ~A, XOR: A ^ B
  // Intensitas:
  //   Brightness: clip(r + offset), Contrast: clip(128 + α*(r-128)), Negative: 255 - r
  // Global Thresholding (Otsu):
  //   Hitung histogram 256 level → pilih T yang memaksimalkan σ²B(T) = wB * wF * (mB - mF)²
  // Adaptive Thresholding (Mean via Integral Image):
  //   Bangun IntegralImage[(W+1)×(H+1)]
  //   UNTUK tiap (x, y):
  //     meanLokal ← jumlahBlok(x, y, blockSize) / luasBlok
  //     out[x, y] ← 255 JIKA gray[x, y] >= (meanLokal - C) ELSE 0
```

### 3. Histogram Citra (Analisis, Stretching, Matching)
```text
ALGORITMA HistogramDanPengolahan(citra, mode, refHist)
  Inisialisasi hist[0..255] ← 0
  UNTUK tiap piksel: hist[gray] ← hist[gray] + 1
  Hitung p[k] ← hist[k] / (W * H)   // Normalisasi
  Hitung CDF[k] ← Σ p[0..k]          // Kumulatif
  JIKA mode = "stretching":
    Cari r_min dan r_max pertama/terakhir yang > 0
    UNTUK k = 0..255: LUT[k] ← Clamp(255 * (k - r_min) / (r_max - r_min))
  JIKA mode = "matching":
    UNTUK r = 0..255:
      LUT[r] ← argmin_z | CDF_target[z] - CDF[r] |
  Terapkan LUT pada seluruh piksel citra
```

### 4. Transformasi Geometri (Matriks Homogen 3×3 + Inverse Mapping)
```text
ALGORITMA TransformasiGeometri(src, M)
  Hitung matriks invers M⁻¹ (pastikan determinan ≠ 0)
  UNTUK yT = 0..H-1:
    UNTUK xT = 0..W-1:
      [xS, yS, 1]^T ← M⁻¹ × [xT, yT, 1]^T
      JIKA (xS, yS) di dalam batas citra src:
        out[xT, yT] ← Interpolasi(src, xS, yS)   // Nearest atau Bilinear
      SELAIN ITU:
        out[xT, yT] ← warna latar
```

### 5. Perbaikan Citra — Perbaikan Intensitas (`NPM[9] = 6`)
```text
ALGORITMA BandingkanPerbaikanIntensitas(citra, metodeA, paramA, metodeB, paramB)
  gray ← KonversiGrayscaleBT601(citra)
  LUT_A ← BangunLUT(gray, metodeA, paramA)
    // Brightness: clip(k + b)
    // Contrast  : clip(α * (k - 128) + 128)
    // Gamma     : clip(255 * (k / 255)^γ)
    // Equalize  : clip(255 * (CDF(k) - CDF_min) / (1 - CDF_min))
  LUT_B ← BangunLUT(gray, metodeB, paramB)
  hasilA ← TerapkanLUT(gray, LUT_A)
  hasilB ← TerapkanLUT(gray, LUT_B)
  Hitung Mean, StdDev, Entropy, MSE, PSNR untuk kedua hasil
  Tampilkan side-by-side beserta histogram & kurva transfer s = T(r)
```

### 6. Pemampatan Citra (Bonus: Lossy JPEG vs Lossless RLE & Huffman)
```text
ALGORITMA KompresiJPEG_Lossy(gray, Q)
  Skalakan matriks kuantisasi standar JPEG 8×8 berdasarkan kualitas Q
  UNTUK tiap blok 8×8:
    Shift nilai piksel -128
    F(u, v) ← DCT_2D(blok)
    Fq(u, v) ← Round(F(u, v) / Q_matrix[u, v])   // tahap lossy
    Hitung koefisien nol & panjang run zig-zag
    F_deq ← Fq * Q_matrix
    blokRekonstruksi ← Clamp(IDCT_2D(F_deq) + 128)
  Hitung MSE, PSNR, estimasi ukuran, dan rasio kompresi

ALGORITMA KompresiHuffman_Lossless(bytes)
  Hitung frekuensi setiap simbol 0..255
  Masukkan seluruh simbol aktif sebagai node daun ke priority queue
  SELAMA jumlah node > 1:
    Ambil 2 node berfrekuensi terkecil (left, right)
    Gabungkan menjadi parent (freq = left.freq + right.freq)
  Telusuri pohon biner (kiri='0', kanan='1') untuk menyusun kode prefiks
  TotalBit ← Σ (freq[s] * panjangKode[s])
  Hitung rata-rata bit/piksel (bpp), bandingkan dengan Entropi Shannon
```
