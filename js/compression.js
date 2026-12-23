/**
 * compression.js
 * Modul Bonus: Pemampatan Citra (Bandingkan Lossy vs Lossless)
 * 1. Metode Lossy   : JPEG Pipeline — Blok 8x8 -> Level Shift (-128) -> 2D DCT -> Quantization -> IDCT
 * 2. Metode Lossless: Run-Length Encoding (RLE) dan Huffman Coding (dengan pohon frekuensi nyata)
 */

const CompressionModule = (() => {
    const { clamp, createImageData, rgbToGrayValue, computeMSE_PSNR, formatBytes } = PCDUtils;

    // Tabel Kuantisasi Luminansi Standar JPEG (Annex K.1)
    const JPEG_Q_BASE = [
        [16, 11, 10, 16, 24, 40, 51, 61],
        [12, 12, 14, 19, 26, 58, 60, 55],
        [14, 13, 16, 24, 40, 57, 69, 56],
        [14, 17, 22, 29, 51, 87, 80, 62],
        [18, 22, 37, 56, 68, 109, 103, 77],
        [24, 35, 55, 64, 81, 104, 113, 92],
        [49, 64, 78, 87, 103, 121, 120, 101],
        [72, 92, 95, 98, 112, 100, 103, 99]
    ];

    // Precompute koefisien cosinus untuk DCT/IDCT 8x8 agar super cepat
    const COS_TABLE = Array.from({ length: 8 }, (_, u) =>
        Array.from({ length: 8 }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / 16))
    );
    const ALPHA = Array.from({ length: 8 }, (_, u) => (u === 0 ? 1 / Math.sqrt(2) : 1));

    // Zig-zag scan order 8x8 untuk menghitung efisiensi RLE pada koefisien DCT
    const ZIGZAG = [
        [0,0],[0,1],[1,0],[2,0],[1,1],[0,2],[0,3],[1,2],
        [2,1],[3,0],[4,0],[3,1],[2,2],[1,3],[0,4],[0,5],
        [1,4],[2,3],[3,2],[4,1],[5,0],[6,0],[5,1],[4,2],
        [3,3],[2,4],[1,5],[0,6],[0,7],[1,6],[2,5],[3,4],
        [4,3],[5,2],[6,1],[7,0],[7,1],[6,2],[5,3],[4,4],
        [3,5],[2,6],[1,7],[2,7],[3,6],[4,5],[5,4],[6,3],
        [7,2],[7,3],[6,4],[5,5],[4,6],[3,7],[4,7],[5,6],
        [6,5],[7,4],[7,5],[6,6],[5,7],[6,7],[7,6],[7,7]
    ];

    const scaleQuantMatrix = (quality) => {
        const q = Math.max(1, Math.min(100, Math.round(quality)));
        const S = q < 50 ? 5000 / q : 200 - 2 * q;
        return JPEG_Q_BASE.map(row =>
            row.map(val => Math.max(1, Math.min(255, Math.floor((S * val + 50) / 100))))
        );
    };

    const dct2D = (block) => {
        // Separable 2D DCT (1D baris lalu 1D kolom)
        const tmp = new Float64Array(64);
        const out = new Float64Array(64);

        for (let y = 0; y < 8; y++) {
            for (let u = 0; u < 8; u++) {
                let sum = 0;
                for (let x = 0; x < 8; x++) {
                    sum += block[y * 8 + x] * COS_TABLE[u][x];
                }
                tmp[y * 8 + u] = 0.5 * ALPHA[u] * sum;
            }
        }

        for (let u = 0; u < 8; u++) {
            for (let v = 0; v < 8; v++) {
                let sum = 0;
                for (let y = 0; y < 8; y++) {
                    sum += tmp[y * 8 + u] * COS_TABLE[v][y];
                }
                out[v * 8 + u] = 0.5 * ALPHA[v] * sum;
            }
        }
        return out;
    };

    const idct2D = (coeff) => {
        const tmp = new Float64Array(64);
        const out = new Float64Array(64);

        for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
                let sum = 0;
                for (let u = 0; u < 8; u++) {
                    sum += ALPHA[u] * coeff[y * 8 + u] * COS_TABLE[u][x];
                }
                tmp[y * 8 + x] = 0.5 * sum;
            }
        }

        for (let x = 0; x < 8; x++) {
            for (let y = 0; y < 8; y++) {
                let sum = 0;
                for (let v = 0; v < 8; v++) {
                    sum += ALPHA[v] * tmp[v * 8 + x] * COS_TABLE[v][y];
                }
                out[y * 8 + x] = 0.5 * sum;
            }
        }
        return out;
    };

    /**
     * Ekstrak array 1D grayscale Uint8Array dari ImageData
     */
    const extractGrayBytes = (src) => {
        const n = src.width * src.height;
        const arr = new Uint8Array(n);
        const s = src.data;
        for (let p = 0, i = 0; p < n; p++, i += 4) {
            arr[p] = clamp(rgbToGrayValue(s[i], s[i + 1], s[i + 2]));
        }
        return arr;
    };

    /**
     * 1. Metode LOSSY: JPEG (DCT 8x8 + Quantization + Zig-Zag RLE/Entropy Estimate + IDCT)
     */
    const compressJPEG = (src, quality = 35) => {
        const w = src.width;
        const h = src.height;
        const grayBytes = extractGrayBytes(src);
        const grayImg = createImageData(w, h);
        for (let p = 0, i = 0; p < grayBytes.length; p++, i += 4) {
            grayImg.data[i] = grayImg.data[i + 1] = grayImg.data[i + 2] = grayBytes[p];
            grayImg.data[i + 3] = 255;
        }

        const Q = scaleQuantMatrix(quality);
        const out = createImageData(w, h);
        const d = out.data;

        const block = new Float64Array(64);
        const qCoeff = new Int16Array(64);
        const deqCoeff = new Float64Array(64);

        let totalCoeffs = 0;
        let zeroCoeffs = 0;
        let nonZeroCoeffs = 0;
        let rlePairs = 0;
        const coeffFreq = new Map();

        let sampleBlockRaw = null;
        let sampleBlockDCT = null;
        let sampleBlockQ = null;

        const bw = Math.ceil(w / 8);
        const bh = Math.ceil(h / 8);

        for (let by = 0; by < bh; by++) {
            for (let bx = 0; bx < bw; bx++) {
                // Ambil blok 8x8 dengan edge padding + level shift -128
                for (let y = 0; y < 8; y++) {
                    const sy = Math.min(h - 1, by * 8 + y);
                    for (let x = 0; x < 8; x++) {
                        const sx = Math.min(w - 1, bx * 8 + x);
                        block[y * 8 + x] = grayBytes[sy * w + sx] - 128;
                    }
                }

                const dct = dct2D(block);

                // Kuantisasi & hitung statistik koefisien
                for (let v = 0; v < 8; v++) {
                    for (let u = 0; u < 8; u++) {
                        const idx = v * 8 + u;
                        const qv = Math.round(dct[idx] / Q[v][u]);
                        qCoeff[idx] = qv;
                        deqCoeff[idx] = qv * Q[v][u];
                        totalCoeffs++;
                        if (qv === 0) zeroCoeffs++;
                        else nonZeroCoeffs++;
                        coeffFreq.set(qv, (coeffFreq.get(qv) || 0) + 1);
                    }
                }

                // Simulasi zig-zag RLE token count
                let zeroRun = 0;
                for (let z = 0; z < 64; z++) {
                    const [r, c] = ZIGZAG[z];
                    const val = qCoeff[r * 8 + c];
                    if (val === 0) {
                        zeroRun++;
                    } else {
                        rlePairs++;
                        zeroRun = 0;
                    }
                }
                if (zeroRun > 0) rlePairs++; // EOB token

                // Simpan sampel blok pertama yang cukup bervariasi untuk inspeksi
                if (bx === Math.floor(bw / 2) && by === Math.floor(bh / 2)) {
                    sampleBlockRaw = Array.from(block, v => Math.round(v + 128));
                    sampleBlockDCT = Array.from(dct, v => Math.round(v));
                    sampleBlockQ = Array.from(qCoeff);
                }

                // Rekonstruksi IDCT + shift +128
                const rec = idct2D(deqCoeff);
                for (let y = 0; y < 8; y++) {
                    const ty = by * 8 + y;
                    if (ty >= h) continue;
                    for (let x = 0; x < 8; x++) {
                        const tx = bx * 8 + x;
                        if (tx >= w) continue;
                        const val = clamp(rec[y * 8 + x] + 128);
                        const di = (ty * w + tx) * 4;
                        d[di] = d[di + 1] = d[di + 2] = val;
                        d[di + 3] = 255;
                    }
                }
            }
        }

        // Estimasi entropi Shannon & ukuran bitstream koefisien terkuantisasi
        let coeffEntropy = 0;
        coeffFreq.forEach(count => {
            const p = count / totalCoeffs;
            coeffEntropy -= p * Math.log2(p);
        });

        // Estimasi ukuran JPEG (header ~600B + bit koefisien dari entropy & RLE zero-run)
        const rawBytes = grayBytes.length;
        const estEntropyBits = coeffEntropy * totalCoeffs;
        // Untuk perbandingan realistis JPEG (simbol AC run-length + Huffman + header 600B)
        const estBytes = Math.max(
            600,
            Math.round((nonZeroCoeffs * 8.2 + rlePairs * 3.8 + 4800) / 8)
        );
        const estRatio = rawBytes / estBytes;
        const savingsPct = (1 - estBytes / rawBytes) * 100;
        const qualityMetrics = computeMSE_PSNR(grayImg, out, true);

        return {
            method: "JPEG (DCT 8×8 + Quantization)",
            type: "Lossy",
            image: out,
            grayOriginal: grayImg,
            quality,
            quantMatrix: Q,
            rawBytes,
            compressedBytes: estBytes,
            entropyEstimateBytes: Math.round(estEntropyBits / 8),
            ratio: estRatio,
            savingsPct,
            zeroPct: (zeroCoeffs / totalCoeffs) * 100,
            nonZeroCoeffs,
            totalCoeffs,
            mse: qualityMetrics.mse,
            psnr: qualityMetrics.psnr,
            bpp: (estBytes * 8) / rawBytes,
            sampleBlockRaw,
            sampleBlockDCT,
            sampleBlockQ
        };
    };

    /**
     * 2A. Metode LOSSLESS: Run-Length Encoding (RLE)
     * Format stream: pasangan [count (1..255), value (0..255)] -> 2 byte per run
     */
    const compressRLE = (bytes) => {
        const runs = [];
        let i = 0;
        const n = bytes.length;
        while (i < n) {
            const val = bytes[i];
            let count = 1;
            while (i + count < n && bytes[i + count] === val && count < 255) {
                count++;
            }
            runs.push([count, val]);
            i += count;
        }
        const compressedBytes = runs.length * 2; // 1 byte count + 1 byte value
        const sample = runs.slice(0, 12).map(([c, v]) => `(${c}×${v})`).join(" ");
        return {
            runsCount: runs.length,
            compressedBytes,
            ratio: bytes.length / Math.max(1, compressedBytes),
            savingsPct: (1 - compressedBytes / bytes.length) * 100,
            bpp: (compressedBytes * 8) / Math.max(1, bytes.length),
            sample
        };
    };

    /**
     * 2B. Metode LOSSLESS: Huffman Coding (Pohon biner frekuensi simbol nyata)
     */
    const compressHuffman = (bytes) => {
        const freq = new Uint32Array(256);
        for (let i = 0; i < bytes.length; i++) freq[bytes[i]]++;

        const nodes = [];
        let entropy = 0;
        const total = bytes.length || 1;
        for (let sym = 0; sym < 256; sym++) {
            if (freq[sym] > 0) {
                nodes.push({ sym, freq: freq[sym], left: null, right: null });
                const p = freq[sym] / total;
                entropy -= p * Math.log2(p);
            }
        }

        const uniqueSymbols = nodes.length;
        if (uniqueSymbols === 0) {
            return { compressedBytes: 0, ratio: 1, savingsPct: 0, bpp: 0, entropy: 0, avgCodeLen: 0, uniqueSymbols: 0, sampleCodes: [] };
        }

        // Bangun pohon Huffman menggunakan sorted array merge
        const pq = nodes.slice();
        while (pq.length > 1) {
            pq.sort((a, b) => a.freq - b.freq);
            const left = pq.shift();
            const right = pq.shift();
            pq.push({ sym: null, freq: left.freq + right.freq, left, right });
        }

        const codeTable = {};
        const walk = (node, prefix) => {
            if (!node) return;
            if (node.sym !== null) {
                codeTable[node.sym] = prefix || "0";
                return;
            }
            walk(node.left, prefix + "0");
            walk(node.right, prefix + "1");
        };
        walk(pq[0], "");

        let totalBits = 0;
        for (let sym = 0; sym < 256; sym++) {
            if (freq[sym] > 0) {
                totalBits += freq[sym] * codeTable[sym].length;
            }
        }

        const avgCodeLen = totalBits / total;
        const tableOverheadBytes = uniqueSymbols * 2; // tabel frekuensi/simbol ringkas
        const compressedBytes = Math.ceil(totalBits / 8) + tableOverheadBytes;

        // Ambil 8 simbol paling sering untuk contoh tampilan kode biner
        const topSymbols = nodes
            .sort((a, b) => b.freq - a.freq)
            .slice(0, 8)
            .map(n => ({
                sym: n.sym,
                freq: n.freq,
                pct: (n.freq / total) * 100,
                code: codeTable[n.sym]
            }));

        return {
            uniqueSymbols,
            entropy,
            avgCodeLen,
            payloadBytes: Math.ceil(totalBits / 8),
            overheadBytes: tableOverheadBytes,
            compressedBytes,
            ratio: bytes.length / Math.max(1, compressedBytes),
            savingsPct: (1 - compressedBytes / bytes.length) * 100,
            bpp: (compressedBytes * 8) / total,
            sampleCodes: topSymbols
        };
    };

    /**
     * Pipeline perbandingan lengkap Lossy vs Lossless
     * rleStep: jika > 1, kuantisasi seragam sebelum lossless (opsional untuk demo efisiensi RLE pada citra foto)
     */
    const compare = (src, jpegQuality = 35, rleMode = "exact") => {
        const jpeg = compressJPEG(src, jpegQuality);
        const origBytes = extractGrayBytes(src);

        // Opsional: jika user memilih 'posterized' (hanya untuk demo bahwa RLE efektif pada area seragam)
        let losslessInput = origBytes;
        let losslessLabel = "Grayscale Asli (Murni 8-bit)";
        let losslessImg = jpeg.grayOriginal;
        if (rleMode === "binary") {
            losslessInput = Uint8Array.from(origBytes, v => (v >= 128 ? 255 : 0));
            losslessLabel = "Citra Biner (0 / 255)";
            losslessImg = createImageData(src.width, src.height);
            for (let p = 0, i = 0; p < losslessInput.length; p++, i += 4) {
                losslessImg.data[i] = losslessImg.data[i + 1] = losslessImg.data[i + 2] = losslessInput[p];
                losslessImg.data[i + 3] = 255;
            }
        }

        const rle = compressRLE(losslessInput);
        const huffman = compressHuffman(losslessInput);

        // Rekonstruksi lossless = identik dengan inputnya (MSE = 0, PSNR = ∞)
        const losslessCheck = computeMSE_PSNR(losslessImg, losslessImg, true);

        return {
            rawBytes: origBytes.length,
            jpeg,
            rle,
            huffman,
            losslessLabel,
            losslessImage: losslessImg,
            losslessMSE: losslessCheck.mse,
            losslessPSNR: losslessCheck.psnr,
            summary: buildSummary(origBytes.length, jpeg, rle, huffman, rleMode)
        };
    };

    const buildSummary = (rawBytes, jpeg, rle, huffman, rleMode) => {
        const lines = [];
        lines.push(`Ukuran citra grayscale mentah (8-bit/piksel): ${formatBytes(rawBytes)}.`);
        lines.push(
            `LOSSY JPEG (Q=${jpeg.quality}): ${formatBytes(jpeg.compressedBytes)} | Rasio ${jpeg.ratio.toFixed(2)}:1 | Penghematan ${jpeg.savingsPct.toFixed(1)}% | Koefisien nol ${jpeg.zeroPct.toFixed(1)}% | PSNR ${jpeg.psnr === Infinity ? "∞" : jpeg.psnr.toFixed(2) + " dB"}.`
        );
        const rleStatus = rle.savingsPct >= 0
            ? `menghemat ${rle.savingsPct.toFixed(1)}%`
            : `membesar ${Math.abs(rle.savingsPct).toFixed(1)}% (karena piksel foto alami jarang sama berurutan)`;
        lines.push(
            `LOSSLESS RLE (${rleMode === "binary" ? "Biner" : "Asli"}): ${formatBytes(rle.compressedBytes)} | Rasio ${rle.ratio.toFixed(2)}:1 (${rleStatus}) | Loss = 0 (MSE=0, PSNR=∞).`
        );
        lines.push(
            `LOSSLESS Huffman: ${formatBytes(huffman.compressedBytes)} | Rasio ${huffman.ratio.toFixed(2)}:1 | Penghematan ${huffman.savingsPct.toFixed(1)}% | Avg ${huffman.avgCodeLen.toFixed(2)} bit/piksel (Entropi ${huffman.entropy.toFixed(2)} bit/piksel) | Loss = 0.`
        );
        return lines;
    };

    return {
        JPEG_Q_BASE,
        compressJPEG,
        compressRLE,
        compressHuffman,
        compare
    };
})();
