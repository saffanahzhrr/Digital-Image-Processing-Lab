/**
 * pixel.js
 * Modul Operasi Piksel:
 * 1. Operasi Aritmetika: Penjumlahan, Pengurangan, Perkalian, Pembagian Citra
 * 2. Operasi Logika: AND, OR, NOT, XOR
 * 3. Operasi Intensitas: Brightness, Contrast, Image Negative
 * 4. Operasi Ambang: Global Thresholding & Adaptive Thresholding (Mean / Integral Image)
 */

const PixelModule = (() => {
    const { clamp, createImageData, rgbToGrayValue, resizeToMatch } = PCDUtils;

    /**
     * Operasi Aritmetika antara citra A dan B (atau skalar jika B null)
     * op: 'add' | 'sub' | 'mul' | 'div'
     */
    const arithmetic = (srcA, srcB, op = "add", weight = 1.0) => {
        const w = srcA.width;
        const h = srcA.height;
        const matchedB = srcB ? resizeToMatch(srcB, w, h) : null;
        const out = createImageData(w, h);
        const a = srcA.data;
        const b = matchedB ? matchedB.data : null;
        const d = out.data;

        for (let i = 0; i < a.length; i += 4) {
            for (let c = 0; c < 3; c++) {
                const va = a[i + c];
                const vb = b ? b[i + c] : clamp(weight * 60);
                let res = va;
                if (op === "add") {
                    res = va + vb * weight;
                } else if (op === "sub") {
                    res = va - vb * weight;
                } else if (op === "mul") {
                    // Normalisasi agar rentang [0..255] tetap proporsional
                    res = ((va * vb) / 255) * weight;
                } else if (op === "div") {
                    // Hindari pembagian dengan nol
                    const denom = Math.max(1, vb);
                    res = (va / denom) * 128 * weight;
                }
                d[i + c] = clamp(res);
            }
            d[i + 3] = a[i + 3];
        }
        return out;
    };

    /**
     * Operasi Logika bitwise (AND, OR, NOT, XOR)
     * Jika modeBiner = true, citra di-threshold dulu ke 0/255 agar hasil logika biner lebih jelas
     */
    const logical = (srcA, srcB, op = "and", modeBiner = true, thresh = 128) => {
        const w = srcA.width;
        const h = srcA.height;
        const matchedB = srcB ? resizeToMatch(srcB, w, h) : null;
        const out = createImageData(w, h);
        const a = srcA.data;
        const b = matchedB ? matchedB.data : null;
        const d = out.data;

        for (let i = 0; i < a.length; i += 4) {
            if (op === "not") {
                if (modeBiner) {
                    const g = rgbToGrayValue(a[i], a[i + 1], a[i + 2]) >= thresh ? 255 : 0;
                    const inv = 255 - g;
                    d[i] = d[i + 1] = d[i + 2] = inv;
                } else {
                    d[i] = (~a[i]) & 0xff;
                    d[i + 1] = (~a[i + 1]) & 0xff;
                    d[i + 2] = (~a[i + 2]) & 0xff;
                }
            } else {
                if (modeBiner) {
                    const ga = rgbToGrayValue(a[i], a[i + 1], a[i + 2]) >= thresh ? 1 : 0;
                    const gb = b && rgbToGrayValue(b[i], b[i + 1], b[i + 2]) >= thresh ? 1 : 0;
                    let bit = 0;
                    if (op === "and") bit = ga & gb;
                    else if (op === "or") bit = ga | gb;
                    else if (op === "xor") bit = ga ^ gb;
                    const val = bit ? 255 : 0;
                    d[i] = d[i + 1] = d[i + 2] = val;
                } else {
                    for (let c = 0; c < 3; c++) {
                        const va = a[i + c];
                        const vb = b ? b[i + c] : 0xaa;
                        let v = 0;
                        if (op === "and") v = va & vb;
                        else if (op === "or") v = va | vb;
                        else if (op === "xor") v = va ^ vb;
                        d[i + c] = v;
                    }
                }
            }
            d[i + 3] = a[i + 3];
        }
        return out;
    };

    /**
     * Operasi Intensitas: Brightness, Contrast, Image Negative
     */
    const intensity = (src, op = "brightness", value = 0) => {
        const out = createImageData(src.width, src.height);
        const s = src.data;
        const d = out.data;

        for (let i = 0; i < s.length; i += 4) {
            const r = s[i];
            const g = s[i + 1];
            const b = s[i + 2];

            if (op === "brightness") {
                d[i] = clamp(r + value);
                d[i + 1] = clamp(g + value);
                d[i + 2] = clamp(b + value);
            } else if (op === "contrast") {
                // Faktor kontras linear: (100 + value) / 100
                const faktor = (100 + value) / 100;
                d[i] = clamp(128 + faktor * (r - 128));
                d[i + 1] = clamp(128 + faktor * (g - 128));
                d[i + 2] = clamp(128 + faktor * (b - 128));
            } else if (op === "negative") {
                d[i] = 255 - r;
                d[i + 1] = 255 - g;
                d[i + 2] = 255 - b;
            }
            d[i + 3] = s[i + 3];
        }
        return out;
    };

    /**
     * Global Thresholding (bisa pakai nilai T manual atau otomatis Otsu)
     */
    const globalThreshold = (src, T = 128, useOtsu = false) => {
        const w = src.width;
        const h = src.height;
        const s = src.data;
        const total = w * h || 1;

        let chosenT = T;
        if (useOtsu) {
            const hist = new Uint32Array(256);
            for (let i = 0; i < s.length; i += 4) {
                hist[clamp(rgbToGrayValue(s[i], s[i + 1], s[i + 2]))]++;
            }
            let sumAll = 0;
            for (let k = 0; k < 256; k++) sumAll += k * hist[k];

            let sumB = 0;
            let wB = 0;
            let maxVar = -1;
            let bestT = 128;

            for (let k = 0; k < 256; k++) {
                wB += hist[k];
                if (wB === 0) continue;
                const wF = total - wB;
                if (wF === 0) break;
                sumB += k * hist[k];
                const mB = sumB / wB;
                const mF = (sumAll - sumB) / wF;
                const betweenVar = wB * wF * (mB - mF) * (mB - mF);
                if (betweenVar > maxVar) {
                    maxVar = betweenVar;
                    bestT = k;
                }
            }
            chosenT = bestT;
        }

        const out = createImageData(w, h);
        const d = out.data;
        let white = 0;
        for (let i = 0; i < s.length; i += 4) {
            const gray = rgbToGrayValue(s[i], s[i + 1], s[i + 2]);
            const v = gray >= chosenT ? 255 : 0;
            if (v === 255) white++;
            d[i] = d[i + 1] = d[i + 2] = v;
            d[i + 3] = s[i + 3];
        }

        return {
            image: out,
            thresholdUsed: chosenT,
            whitePct: (white / total) * 100
        };
    };

    /**
     * Adaptive Thresholding (Mean lokal menggunakan Integral Image agar cepat O(W*H))
     */
    const adaptiveThreshold = (src, blockSize = 15, C = 7) => {
        const w = src.width;
        const h = src.height;
        const s = src.data;
        const out = createImageData(w, h);
        const d = out.data;

        // Pastikan ukuran blok ganjil >= 3
        let bs = Math.max(3, Math.round(blockSize));
        if (bs % 2 === 0) bs++;
        const half = Math.floor(bs / 2);

        // Hitung array grayscale & integral image berukuran (w+1) x (h+1)
        const gray = new Float64Array(w * h);
        const stride = w + 1;
        const integral = new Float64Array(stride * (h + 1));

        for (let y = 0; y < h; y++) {
            let rowSum = 0;
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                const g = rgbToGrayValue(s[i], s[i + 1], s[i + 2]);
                gray[y * w + x] = g;
                rowSum += g;
                integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
            }
        }

        let white = 0;
        for (let y = 0; y < h; y++) {
            const y0 = Math.max(0, y - half);
            const y1 = Math.min(h - 1, y + half);
            for (let x = 0; x < w; x++) {
                const x0 = Math.max(0, x - half);
                const x1 = Math.min(w - 1, x + half);
                const area = (x1 - x0 + 1) * (y1 - y0 + 1);
                const sum =
                    integral[(y1 + 1) * stride + (x1 + 1)] -
                    integral[y0 * stride + (x1 + 1)] -
                    integral[(y1 + 1) * stride + x0] +
                    integral[y0 * stride + x0];
                const localMean = sum / area;
                const v = gray[y * w + x] >= localMean - C ? 255 : 0;
                if (v === 255) white++;
                const di = (y * w + x) * 4;
                d[di] = d[di + 1] = d[di + 2] = v;
                d[di + 3] = s[di + 3];
            }
        }

        return {
            image: out,
            blockSize: bs,
            C,
            whitePct: (white / (w * h || 1)) * 100
        };
    };

    return {
        arithmetic,
        logical,
        intensity,
        globalThreshold,
        adaptiveThreshold
    };
})();
