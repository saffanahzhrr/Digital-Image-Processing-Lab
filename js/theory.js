/**
 * theory.js
 * Bank teori ringkas, rumus matematis, dan langkah algoritma per modul
 * agar tampil langsung di panel info UI (sangat membantu saat rekaman demo video!).
 */

const THEORY_DATA = {
    color: {
        title: "KONVERSI WARNA (COLOR SPACE)",
        subtitle: "Transformasi representasi nilai piksel dari ruang RGB ke model warna lain.",
        formulas: [
            "Grayscale (Average)   : I = (R + G + B) / 3",
            "Grayscale (BT.601)    : Y = 0.299R + 0.587G + 0.114B",
            "Biner (Threshold T)   : B = 255 jika Y ≥ T, else 0",
            "HSV                   : H ∈ [0°,360°], S = Δ/Cmax, V = Cmax",
            "YCbCr (BT.601)        : Cb = 128 - 0.1687R - 0.3313G + 0.5B"
        ],
        steps: [
            "Baca data piksel (R, G, B, A) dari ImageData citra asli.",
            "Hitung nilai warna baru untuk tiap piksel berdasarkan mode pilihan.",
            "Clamping hasil ke rentang valid [0..255] lalu tulis ke ImageData baru.",
            "Render ke kanvas output dan perbarui histogram serta statistik."
        ]
    },
    pixel: {
        title: "OPERASI PIKSEL (POINT & LOCAL)",
        subtitle: "Aritmetika, Logika bitwise, Intensitas linear, dan Ambang (Global & Adaptive).",
        formulas: [
            "Aritmetika : C = clip(A ⊕ w·B)  |  Mul: (A·B)/255  |  Div: (A/max(1,B))·128",
            "Logika     : AND (A & B), OR (A | B), NOT (~A), XOR (A ^ B)",
            "Intensitas : Bright: r+b | Contrast: 128+α(r-128) | Neg: 255-r",
            "Global Thr : Otsu memaksimalkan variansi antar-kelas σ²B(T)",
            "Adaptif    : T(x,y) = mean_lokal(x,y, blok) - C"
        ],
        steps: [
            "Siapkan citra utama A (dan citra kedua B bila operasi aritmetika/logika biner).",
            "Untuk setiap piksel (x,y), jalankan operasi titik atau ambang lokal.",
            "Untuk Adaptive Thresholding, bangun Integral Image agar rata-rata blok O(1).",
            "Simpan ke ImageData baru tanpa merusak data citra asli."
        ]
    },
    histogram: {
        title: "HISTOGRAM CITRA & PENGOLAHAN",
        subtitle: "Analisis distribusi intensitas piksel serta metode Stretching & Matching.",
        formulas: [
            "Normalisasi : p(r_k) = n_k / (W × H),   CDF(r_k) = Σ p(r_j)",
            "Stretching  : s = 255 × (r - r_min) / (r_max - r_min)",
            "Matching    : s = argmin_z | CDF_target(z) - CDF_src(r) |"
        ],
        steps: [
            "Hitung frekuensi 256 level keabuan serta kanal R, G, dan B.",
            "Hitung histogram normalisasi p(r_k) dan distribusi kumulatif CDF.",
            "Bangun Look-Up Table (LUT) untuk Stretching atau pencocokan CDF Target.",
            "Petakan ulang seluruh piksel citra melalui LUT dan plot histogram hasil."
        ]
    },
    geometry: {
        title: "TRANSFORMASI GEOMETRI (AFFINE 3×3)",
        subtitle: "Translasi, Rotasi, Scaling, dan Flipping menggunakan inverse mapping.",
        formulas: [
            "Translasi : [1 0 Tx; 0 1 Ty; 0 0 1]",
            "Rotasi    : [cosθ -sinθ 0; sinθ cosθ 0; 0 0 1] di pusat citra",
            "Scaling   : [Sx 0 0; 0 Sy 0; 0 0 1]",
            "Flipping  : Fx, Fy ∈ {+1, -1} (Horizontal / Vertikal)",
            "Inverse   : [x_s, y_s, 1]^T = M⁻¹ · [x_t, y_t, 1]^T"
        ],
        steps: [
            "Susun matriks homogen 3×3 (dipindahkan ke titik pusat citra kecuali translasi).",
            "Hitung matriks invers M⁻¹ (pastikan determinan ≠ 0).",
            "Iterasi setiap piksel tujuan (x_t, y_t) untuk mencari posisi sumber (x_s, y_s).",
            "Ambil warna dengan interpolasi Nearest-Neighbor atau Bilinear (anti-lubang)."
        ]
    },
    enhancement: {
        title: "PERBAIKAN CITRA [KHUSUS NPM[9] = 6]",
        subtitle: "Kategori 1 — Perbaikan Intensitas: perbandingan dua metode lengkap dengan metrik.",
        formulas: [
            "Brightness : s = clip(r + b)",
            "Contrast   : s = clip(α · (r - 128) + 128)",
            "Gamma      : s = clip(255 · (r / 255)^γ)",
            "Equalize   : s = clip(255 · (CDF(r) - CDF_min) / (1 - CDF_min))",
            "PSNR       : 10 · log10(255² / MSE)  [dB]"
        ],
        steps: [
            "Ubah citra input ke grayscale agar perbandingan intensitas objektif.",
            "Bangun LUT untuk Metode A dan Metode B sesuai parameter yang dipilih.",
            "Terapkan kedua LUT ke salinan citra asli secara berdampingan (side-by-side).",
            "Plot kurva transformasi s = T(r), histogram, serta hitung Mean, Std Dev, Entropy, MSE, PSNR."
        ]
    },
    compression: {
        title: "PEMAMPATAN CITRA [BONUS: LOSSY vs LOSSLESS]",
        subtitle: "Perbandingan nyata JPEG (DCT 8×8 + Quantization) melawan RLE & Huffman Coding.",
        formulas: [
            "2D DCT     : F(u,v) = ¼ α(u)α(v) ΣΣ f(x,y)·cos(...)·cos(...)",
            "Kuantisasi : F_Q(u,v) = round( F(u,v) / Q(u,v) )  [hilang informasi]",
            "RLE        : Deret piksel berulang → pasangan (jumlah, nilai)",
            "Huffman    : Kode biner panjang-variabel berdasarkan frekuensi simbol",
            "Rasio      : CR = Ukuran_Asli / Ukuran_Kompresi"
        ],
        steps: [
            "Jalur Lossy: Bagi citra ke blok 8×8 → shift -128 → 2D DCT → Quantization → IDCT.",
            "Hitung persentase koefisien nol, estimasi ukuran JPEG, MSE, dan PSNR.",
            "Jalur Lossless: Jalankan RLE dan bangun pohon Huffman biner nyata dari frekuensi simbol.",
            "Bandingkan rasio kompresi, efisiensi bit/piksel (bpp), serta kehilangan data (Lossy vs Lossless)."
        ]
    }
};
