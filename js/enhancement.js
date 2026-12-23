/**
 * enhancement.js
 * Modul Khusus NPM[9] = 6 — Perbaikan Citra (No. 1: Perbaikan Intensitas)
 * Metode yang tersedia dan dapat dibandingkan berpasangan:
 * 1. Brightness Adjustment   : s = clip(r + b)
 * 2. Contrast Adjustment     : s = clip(c * (r - 128) + 128)
 * 3. Gamma Correction        : s = clip(255 * (r / 255)^gamma)
 * 4. Histogram Equalization  : s = clip(255 * (CDF(r) - CDF_min) / (1 - CDF_min))
 */

const EnhancementModule = (() => {
    const {
        clamp,
        computeHistograms,
        computeStats,
        computeMSE_PSNR,
        toGrayImageData,
        applyLUT
    } = PCDUtils;

    /**
     * Membuat Look-Up Table (LUT) 256 elemen untuk metode perbaikan intensitas
     */
    const buildLUT = (imgData, method, param = 1) => {
        const lut = new Uint8ClampedArray(256);

        if (method === "brightness") {
            const offset = Number(param) || 0;
            for (let k = 0; k < 256; k++) {
                lut[k] = clamp(k + offset);
            }
            return { lut, label: `Brightness (offset = ${offset >= 0 ? "+" : ""}${offset})` };
        }

        if (method === "contrast") {
            const factor = Math.max(0.1, Number(param) || 1);
            for (let k = 0; k < 256; k++) {
                lut[k] = clamp(factor * (k - 128) + 128);
            }
            return { lut, label: `Contrast (α = ${factor.toFixed(2)})` };
        }

        if (method === "gamma") {
            const gamma = Math.max(0.05, Number(param) || 1);
            for (let k = 0; k < 256; k++) {
                lut[k] = clamp(255 * Math.pow(k / 255, gamma));
            }
            return { lut, label: `Gamma Correction (γ = ${gamma.toFixed(2)})` };
        }

        if (method === "equalize") {
            const h = computeHistograms(imgData);
            const total = h.total || 1;
            const firstNonZeroIdx = h.gray.findIndex(v => v > 0);
            const minCount = firstNonZeroIdx >= 0 ? h.gray[firstNonZeroIdx] : 0;
            const denom = Math.max(1, total - minCount);
            let cum = 0;
            for (let k = 0; k < 256; k++) {
                cum += h.gray[k];
                if (cum <= minCount) {
                    lut[k] = 0;
                } else {
                    lut[k] = clamp(((cum - minCount) / denom) * 255);
                }
            }
            return { lut, label: "Histogram Equalization (CDF)" };
        }

        for (let k = 0; k < 256; k++) lut[k] = k;
        return { lut, label: "Identity" };
    };

    /**
     * Terapkan satu metode perbaikan intensitas + hitung metriknya
     */
    const applyMethod = (src, method, param = 1, grayOnly = true) => {
        const base = grayOnly ? toGrayImageData(src) : src;
        const { lut, label } = buildLUT(base, method, param);
        const image = applyLUT(base, lut, grayOnly);
        const hist = computeHistograms(image);
        const stats = computeStats(image);
        const quality = computeMSE_PSNR(base, image, grayOnly);
        return { image, lut, label, hist, stats, quality };
    };

    /**
     * Bandingkan dua metode secara paralel (A vs B) beserta analisis perbandingan otomatis
     */
    const compare = (src, methodA, paramA, methodB, paramB, grayOnly = true) => {
        const base = grayOnly ? toGrayImageData(src) : src;
        const baseStats = computeStats(base);
        const baseHist = computeHistograms(base);
        const resA = applyMethod(base, methodA, paramA, grayOnly);
        const resB = applyMethod(base, methodB, paramB, grayOnly);

        // Analisis ringkas otomatis untuk membantu pembacaan saat demo video
        const notes = [];
        if (resA.stats.std > resB.stats.std + 1) {
            notes.push(`Metode A memiliki sebaran kontras (Std Dev) lebih tinggi (${resA.stats.std.toFixed(2)} vs ${resB.stats.std.toFixed(2)}).`);
        } else if (resB.stats.std > resA.stats.std + 1) {
            notes.push(`Metode B memiliki sebaran kontras (Std Dev) lebih tinggi (${resB.stats.std.toFixed(2)} vs ${resA.stats.std.toFixed(2)}).`);
        } else {
            notes.push(`Kedua metode menghasilkan sebaran kontras (Std Dev) hampir setara.`);
        }

        if (resA.stats.entropy > resB.stats.entropy + 0.05) {
            notes.push(`Metode A mempertahankan variasi informasi (Entropy) lebih tinggi (${resA.stats.entropy.toFixed(3)} vs ${resB.stats.entropy.toFixed(3)} bit/piksel).`);
        } else if (resB.stats.entropy > resA.stats.entropy + 0.05) {
            notes.push(`Metode B mempertahankan variasi informasi (Entropy) lebih tinggi (${resB.stats.entropy.toFixed(3)} vs ${resA.stats.entropy.toFixed(3)} bit/piksel).`);
        }

        const psnrA = resA.quality.psnr === Infinity ? "∞" : `${resA.quality.psnr.toFixed(2)} dB`;
        const psnrB = resB.quality.psnr === Infinity ? "∞" : `${resB.quality.psnr.toFixed(2)} dB`;
        notes.push(`Terhadap citra asli: PSNR A = ${psnrA} (MSE ${resA.quality.mse.toFixed(1)}), PSNR B = ${psnrB} (MSE ${resB.quality.mse.toFixed(1)}).`);

        return { base, baseStats, baseHist, resA, resB, notes };
    };

    /**
     * Menggambar kurva fungsi transfer LUT s = T(r) pada canvas kecil
     */
    const drawTransferCurve = (canvas, lutA, lutB) => {
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        const w = canvas.width;
        const h = canvas.height;
        const pad = 22;
        const pw = w - pad * 2;
        const ph = h - pad * 2;

        ctx.fillStyle = "#040807";
        ctx.fillRect(0, 0, w, h);

        // Grid
        ctx.strokeStyle = "rgba(0, 255, 136, 0.14)";
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const x = pad + (pw * i) / 4;
            const y = pad + (ph * i) / 4;
            ctx.beginPath();
            ctx.moveTo(x, pad);
            ctx.lineTo(x, pad + ph);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(pad, y);
            ctx.lineTo(pad + pw, y);
            ctx.stroke();
        }

        // Garis identitas (y = x)
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
        ctx.beginPath();
        ctx.moveTo(pad, pad + ph);
        ctx.lineTo(pad + pw, pad);
        ctx.stroke();
        ctx.setLineDash([]);

        const plotCurve = (lut, color) => {
            if (!lut) return;
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let k = 0; k < 256; k++) {
                const x = pad + (k / 255) * pw;
                const y = pad + ph - (lut[k] / 255) * ph;
                if (k === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
        };

        plotCurve(lutA, "#00ff88");
        plotCurve(lutB, "#00d9ff");

        ctx.strokeStyle = "rgba(0, 255, 136, 0.35)";
        ctx.strokeRect(pad, pad, pw, ph);

        ctx.fillStyle = "#8cb3a3";
        ctx.font = "10px monospace";
        ctx.fillText("r=0", pad - 4, h - 6);
        ctx.fillText("255", pad + pw - 14, h - 6);
        ctx.fillText("s", 6, pad + 6);
    };

    return {
        buildLUT,
        applyMethod,
        compare,
        drawTransferCurve
    };
})();
