/**
 * utils.js
 * Fungsi bantu inti untuk manipulasi ImageData, statistik citra,
 * metrik kualitas (MSE, PSNR, Entropi), dan penggambaran histogram.
 */

const PCDUtils = (() => {
    const clamp = (v, min = 0, max = 255) => {
        if (v < min) return min;
        if (v > max) return max;
        return Math.round(v);
    };

    const cloneImageData = (src) => {
        return new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
    };

    const createImageData = (width, height) => {
        return new ImageData(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
    };

    /**
     * Menghitung nilai keabuan BT.601: Y = 0.299R + 0.587G + 0.114B
     */
    const rgbToGrayValue = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

    /**
     * Mengonversi citra ke grayscale (ImageData 4 channel)
     */
    const toGrayImageData = (src) => {
        const out = createImageData(src.width, src.height);
        const s = src.data;
        const d = out.data;
        for (let i = 0; i < s.length; i += 4) {
            const g = clamp(rgbToGrayValue(s[i], s[i + 1], s[i + 2]));
            d[i] = g;
            d[i + 1] = g;
            d[i + 2] = g;
            d[i + 3] = s[i + 3];
        }
        return out;
    };

    /**
     * Resize citra ke ukuran target (nearest/bilinear sederhana untuk operasi dua citra)
     */
    const resizeToMatch = (src, targetW, targetH) => {
        if (src.width === targetW && src.height === targetH) {
            return cloneImageData(src);
        }
        const out = createImageData(targetW, targetH);
        const s = src.data;
        const d = out.data;
        const xRatio = src.width / targetW;
        const yRatio = src.height / targetH;
        for (let y = 0; y < targetH; y++) {
            const sy = Math.min(src.height - 1, Math.floor(y * yRatio));
            for (let x = 0; x < targetW; x++) {
                const sx = Math.min(src.width - 1, Math.floor(x * xRatio));
                const si = (sy * src.width + sx) * 4;
                const di = (y * targetW + x) * 4;
                d[di] = s[si];
                d[di + 1] = s[si + 1];
                d[di + 2] = s[si + 2];
                d[di + 3] = s[si + 3];
            }
        }
        return out;
    };

    /**
     * Membuat citra pola sintetis (fallback jika gambar lokal tidak bisa dimuat / untuk operasi dua citra)
     */
    const generateSampleImage = (width = 480, height = 320, type = "cyber") => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");

        if (type === "mask") {
            ctx.fillStyle = "#000000";
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(width * 0.5, height * 0.5, Math.min(width, height) * 0.34, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#888888";
            ctx.fillRect(width * 0.12, height * 0.18, width * 0.18, height * 0.64);
            ctx.fillRect(width * 0.7, height * 0.18, width * 0.18, height * 0.64);
        } else if (type === "gradient") {
            const grad = ctx.createLinearGradient(0, 0, width, height);
            grad.addColorStop(0, "#0b132b");
            grad.addColorStop(0.5, "#1c7293");
            grad.addColorStop(1, "#00ff88");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, height);
            ctx.strokeStyle = "rgba(255,255,255,0.28)";
            ctx.lineWidth = 2;
            for (let x = 24; x < width; x += 36) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, height);
                ctx.stroke();
            }
            for (let y = 24; y < height; y += 36) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
            }
        } else {
            // Default low-contrast cyber scene agar cocok untuk semua demo
            const bg = ctx.createLinearGradient(0, 0, width, height);
            bg.addColorStop(0, "#101820");
            bg.addColorStop(0.5, "#1f3a4d");
            bg.addColorStop(1, "#2a473e");
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, width, height);

            // Grid perspektif
            ctx.strokeStyle = "rgba(0, 255, 136, 0.22)";
            ctx.lineWidth = 1;
            for (let x = 0; x < width; x += 32) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, height);
                ctx.stroke();
            }
            for (let y = 0; y < height; y += 32) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
            }

            // Objek terang & berwarna
            const sun = ctx.createRadialGradient(width * 0.28, height * 0.34, 8, width * 0.28, height * 0.34, 85);
            sun.addColorStop(0, "#ffe066");
            sun.addColorStop(0.5, "#ff7b54");
            sun.addColorStop(1, "rgba(255,123,84,0)");
            ctx.fillStyle = sun;
            ctx.beginPath();
            ctx.arc(width * 0.28, height * 0.34, 85, 0, Math.PI * 2);
            ctx.fill();

            // Blok geometris
            ctx.fillStyle = "#3a86ff";
            ctx.fillRect(width * 0.52, height * 0.26, 95, 95);
            ctx.fillStyle = "#00f5d4";
            ctx.beginPath();
            ctx.moveTo(width * 0.42, height * 0.82);
            ctx.lineTo(width * 0.62, height * 0.44);
            ctx.lineTo(width * 0.82, height * 0.82);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = "rgba(255,255,255,0.88)";
            ctx.font = "bold 24px monospace";
            ctx.fillText("CYPHER::PCD", 28, height - 34);
            ctx.font = "13px monospace";
            ctx.fillStyle = "rgba(220,255,235,0.75)";
            ctx.fillText("TEST_SIGNAL_2517051076", 28, height - 14);
        }

        return ctx.getImageData(0, 0, width, height);
    };

    /**
     * Menghitung histogram grayscale dan RGB
     */
    const computeHistograms = (imgData) => {
        const gray = new Uint32Array(256);
        const r = new Uint32Array(256);
        const g = new Uint32Array(256);
        const b = new Uint32Array(256);
        const data = imgData.data;
        const total = imgData.width * imgData.height;

        for (let i = 0; i < data.length; i += 4) {
            const rv = data[i];
            const gv = data[i + 1];
            const bv = data[i + 2];
            r[rv]++;
            g[gv]++;
            b[bv]++;
            gray[clamp(rgbToGrayValue(rv, gv, bv))]++;
        }

        const grayNorm = new Float64Array(256);
        const cdf = new Float64Array(256);
        let acc = 0;
        for (let k = 0; k < 256; k++) {
            grayNorm[k] = total > 0 ? gray[k] / total : 0;
            acc += grayNorm[k];
            cdf[k] = acc;
        }

        return { gray, r, g, b, grayNorm, cdf, total };
    };

    /**
     * Menghitung statistik intensitas citra grayscale
     */
    const computeStats = (imgData) => {
        const h = computeHistograms(imgData);
        const total = h.total || 1;
        let sum = 0;
        let min = 255;
        let max = 0;
        let entropy = 0;

        for (let k = 0; k < 256; k++) {
            const c = h.gray[k];
            if (c > 0) {
                sum += k * c;
                if (k < min) min = k;
                if (k > max) max = k;
                const p = c / total;
                entropy -= p * Math.log2(p);
            }
        }

        const mean = sum / total;
        let varSum = 0;
        for (let k = 0; k < 256; k++) {
            const c = h.gray[k];
            if (c > 0) {
                const diff = k - mean;
                varSum += diff * diff * c;
            }
        }
        const std = Math.sqrt(varSum / total);

        return {
            width: imgData.width,
            height: imgData.height,
            pixels: total,
            min,
            max,
            dynamicRange: max - min,
            mean,
            std,
            entropy
        };
    };

    /**
     * Menghitung MSE dan PSNR antara dua ImageData (dibandingkan per channel RGB)
     */
    const computeMSE_PSNR = (ref, target, useGrayOnly = false) => {
        if (!ref || !target) return { mse: 0, psnr: Infinity };
        const w = Math.min(ref.width, target.width);
        const h = Math.min(ref.height, target.height);
        const rD = ref.data;
        const tD = target.data;
        let errSum = 0;
        let count = 0;

        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const ir = (y * ref.width + x) * 4;
                const it = (y * target.width + x) * 4;
                if (useGrayOnly) {
                    const gr = rgbToGrayValue(rD[ir], rD[ir + 1], rD[ir + 2]);
                    const gt = rgbToGrayValue(tD[it], tD[it + 1], tD[it + 2]);
                    const diff = gr - gt;
                    errSum += diff * diff;
                    count++;
                } else {
                    for (let c = 0; c < 3; c++) {
                        const diff = rD[ir + c] - tD[it + c];
                        errSum += diff * diff;
                        count++;
                    }
                }
            }
        }

        const mse = count > 0 ? errSum / count : 0;
        const psnr = mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse);
        return { mse, psnr };
    };

    /**
     * Menggambar grafik histogram ke elemen <canvas> bergaya hacker terminal
     */
    const drawHistogramCanvas = (canvas, histObj, options = {}) => {
        if (!canvas || !histObj) return;
        const ctx = canvas.getContext("2d");
        const w = canvas.width;
        const h = canvas.height;
        const mode = options.mode || "gray"; // gray | rgb | norm
        const padL = 34;
        const padR = 10;
        const padT = 16;
        const padB = 22;
        const plotW = w - padL - padR;
        const plotH = h - padT - padB;

        // Background gelap terminal
        ctx.fillStyle = "#040807";
        ctx.fillRect(0, 0, w, h);

        // Grid tipis
        ctx.strokeStyle = "rgba(0, 255, 136, 0.12)";
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const y = padT + (plotH * i) / 4;
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(w - padR, y);
            ctx.stroke();
        }
        for (let v = 0; v <= 255; v += 64) {
            const x = padL + (v / 255) * plotW;
            ctx.beginPath();
            ctx.moveTo(x, padT);
            ctx.lineTo(x, padT + plotH);
            ctx.stroke();
        }

        const barW = Math.max(1, plotW / 256);

        if (mode === "rgb") {
            let maxVal = 1;
            for (let k = 0; k < 256; k++) {
                if (histObj.r[k] > maxVal) maxVal = histObj.r[k];
                if (histObj.g[k] > maxVal) maxVal = histObj.g[k];
                if (histObj.b[k] > maxVal) maxVal = histObj.b[k];
            }

            const channels = [
                { arr: histObj.r, color: "rgba(255, 77, 109, 0.72)" },
                { arr: histObj.g, color: "rgba(0, 255, 136, 0.72)" },
                { arr: histObj.b, color: "rgba(0, 217, 255, 0.72)" }
            ];

            channels.forEach(ch => {
                ctx.strokeStyle = ch.color;
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                for (let k = 0; k < 256; k++) {
                    const x = padL + (k / 255) * plotW;
                    const y = padT + plotH - (ch.arr[k] / maxVal) * plotH;
                    if (k === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            });

            ctx.fillStyle = "#95b8aa";
            ctx.font = "10px monospace";
            ctx.textAlign = "right";
            ctx.fillText(maxVal.toLocaleString(), padL - 4, padT + 8);
            ctx.fillText("0", padL - 4, padT + plotH + 2);
        } else {
            const arr = mode === "norm" ? histObj.grayNorm : histObj.gray;
            let maxVal = 0;
            for (let k = 0; k < 256; k++) {
                if (arr[k] > maxVal) maxVal = arr[k];
            }
            if (maxVal === 0) maxVal = 1;

            const fillColor = options.color || (mode === "norm" ? "rgba(0, 217, 255, 0.85)" : "rgba(0, 255, 136, 0.85)");
            ctx.fillStyle = fillColor;
            for (let k = 0; k < 256; k++) {
                const bh = (arr[k] / maxVal) * plotH;
                const x = padL + (k / 256) * plotW;
                ctx.fillRect(x, padT + plotH - bh, barW + 0.35, bh);
            }

            // Overlay kurva CDF jika diminta
            if (options.showCDF && histObj.cdf) {
                ctx.strokeStyle = "#ffbe0b";
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                for (let k = 0; k < 256; k++) {
                    const x = padL + (k / 255) * plotW;
                    const y = padT + plotH - histObj.cdf[k] * plotH;
                    if (k === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }

            ctx.fillStyle = "#95b8aa";
            ctx.font = "10px monospace";
            ctx.textAlign = "right";
            const topLabel = mode === "norm" ? maxVal.toFixed(3) : Math.round(maxVal).toString();
            ctx.fillText(topLabel, padL - 4, padT + 8);
            ctx.fillText("0", padL - 4, padT + plotH + 2);
        }

        // Label sumbu X
        ctx.fillStyle = "#76998c";
        ctx.font = "10px monospace";
        ctx.textAlign = "center";
        [0, 64, 128, 192, 255].forEach(v => {
            const x = padL + (v / 255) * plotW;
            ctx.fillText(String(v), x, h - 6);
        });

        // Border plot
        ctx.strokeStyle = "rgba(0, 255, 136, 0.3)";
        ctx.strokeRect(padL, padT, plotW, plotH);

        // Judul kecil di atas kanan
        if (options.title) {
            ctx.fillStyle = "#d9fff0";
            ctx.font = "10px monospace";
            ctx.textAlign = "right";
            ctx.fillText(options.title, w - padR, 11);
        }
    };

    /**
     * Menampilkan ImageData ke canvas (otomatis menyesuaikan ukuran)
     */
    const renderImageData = (canvas, imgData) => {
        if (!canvas || !imgData) return;
        if (canvas.width !== imgData.width || canvas.height !== imgData.height) {
            canvas.width = imgData.width;
            canvas.height = imgData.height;
        }
        const ctx = canvas.getContext("2d");
        ctx.putImageData(imgData, 0, 0);
    };

    const formatBytes = (bytes) => {
        if (bytes < 1024) return `${bytes.toFixed(0)} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    };

    const applyLUT = (src, lut, grayOnly = false) => {
        const out = createImageData(src.width, src.height);
        const s = src.data;
        const d = out.data;
        for (let i = 0; i < s.length; i += 4) {
            if (grayOnly) {
                const g = clamp(rgbToGrayValue(s[i], s[i + 1], s[i + 2]));
                const v = lut[g];
                d[i] = v;
                d[i + 1] = v;
                d[i + 2] = v;
            } else {
                d[i] = lut[s[i]];
                d[i + 1] = lut[s[i + 1]];
                d[i + 2] = lut[s[i + 2]];
            }
            d[i + 3] = s[i + 3];
        }
        return out;
    };

    return {
        clamp,
        cloneImageData,
        createImageData,
        rgbToGrayValue,
        toGrayImageData,
        resizeToMatch,
        generateSampleImage,
        computeHistograms,
        computeStats,
        computeMSE_PSNR,
        drawHistogramCanvas,
        renderImageData,
        formatBytes,
        applyLUT
    };
})();
