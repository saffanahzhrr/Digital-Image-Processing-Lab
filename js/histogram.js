/**
 * histogram.js
 * Modul Histogram Citra:
 * 1. Analisis: Histogram Grayscale, Histogram RGB, Histogram Normalisasi (+ CDF)
 * 2. Pengolahan: Histogram Stretching (Min-Max Linear) & Histogram Matching (Specification)
 */

const HistogramModule = (() => {
    const { clamp, createImageData, rgbToGrayValue, computeHistograms, toGrayImageData, applyLUT } = PCDUtils;

    /**
     * Histogram Stretching (Linear Contrast Stretching)
     * Memetakan rentang intensitas [min, max] (atau persentil) ke [0, 255]
     */
    const stretch = (src, mode = "grayscale", clipPercent = 0) => {
        const h = computeHistograms(src);
        const total = h.total;
        const cut = Math.floor((clipPercent / 100) * total);

        let minVal = 0;
        let maxVal = 255;

        if (clipPercent <= 0) {
            minVal = h.gray.findIndex(v => v > 0);
            if (minVal < 0) minVal = 0;
            for (let k = 255; k >= minVal; k--) {
                if (h.gray[k] > 0) {
                    maxVal = k;
                    break;
                }
            }
        } else {
            let acc = 0;
            for (let k = 0; k < 256; k++) {
                acc += h.gray[k];
                if (acc >= cut) {
                    minVal = k;
                    break;
                }
            }
            acc = 0;
            for (let k = 255; k >= 0; k--) {
                acc += h.gray[k];
                if (acc >= cut) {
                    maxVal = k;
                    break;
                }
            }
        }

        const span = Math.max(1, maxVal - minVal);
        const lut = new Uint8ClampedArray(256);
        for (let k = 0; k < 256; k++) {
            lut[k] = clamp(((k - minVal) / span) * 255);
        }

        const base = mode === "grayscale" ? toGrayImageData(src) : src;
        const out = applyLUT(base, lut, mode === "grayscale");
        return {
            image: out,
            minVal,
            maxVal,
            lut
        };
    };

    /**
     * Membuat CDF target sintetis jika user tidak upload citra referensi
     * targetType: 'gaussian' | 'bimodal' | 'bright' | 'dark' | 'flat'
     */
    const buildTargetCDF = (targetType = "gaussian") => {
        const pdf = new Float64Array(256);
        let sum = 0;

        for (let k = 0; k < 256; k++) {
            let v = 0;
            if (targetType === "gaussian") {
                const mu = 128;
                const sigma = 42;
                v = Math.exp(-0.5 * Math.pow((k - mu) / sigma, 2));
            } else if (targetType === "bimodal") {
                const v1 = Math.exp(-0.5 * Math.pow((k - 65) / 22, 2));
                const v2 = Math.exp(-0.5 * Math.pow((k - 195) / 24, 2));
                v = v1 + v2;
            } else if (targetType === "bright") {
                const mu = 185;
                const sigma = 38;
                v = Math.exp(-0.5 * Math.pow((k - mu) / sigma, 2));
            } else if (targetType === "dark") {
                const mu = 72;
                const sigma = 35;
                v = Math.exp(-0.5 * Math.pow((k - mu) / sigma, 2));
            } else {
                // Uniform / flat (mirip equalization)
                v = 1;
            }
            pdf[k] = v;
            sum += v;
        }

        const cdf = new Float64Array(256);
        let acc = 0;
        for (let k = 0; k < 256; k++) {
            acc += pdf[k] / sum;
            cdf[k] = acc;
        }
        return { pdf, cdf };
    };

    /**
     * Histogram Matching (Specification)
     * Mencocokkan CDF citra sumber ke CDF citra referensi (atau distribusi target sintetis)
     */
    const match = (src, refImgData = null, targetType = "gaussian") => {
        const srcHist = computeHistograms(src);
        let targetCDF;
        let targetHistObj;

        if (refImgData) {
            targetHistObj = computeHistograms(refImgData);
            targetCDF = targetHistObj.cdf;
        } else {
            const built = buildTargetCDF(targetType);
            targetCDF = built.cdf;
            const fakeGray = new Uint32Array(256);
            for (let k = 0; k < 256; k++) {
                fakeGray[k] = Math.round(built.pdf[k] * 1000);
            }
            targetHistObj = { gray: fakeGray, cdf: targetCDF };
        }

        // Bangun Look-Up Table mapping dari srcCDF ke targetCDF terdekat
        const lut = new Uint8ClampedArray(256);
        for (let r = 0; r < 256; r++) {
            const srcVal = srcHist.cdf[r];
            let bestZ = 0;
            let bestDiff = Infinity;
            for (let z = 0; z < 256; z++) {
                const diff = Math.abs(targetCDF[z] - srcVal);
                if (diff < bestDiff) {
                    bestDiff = diff;
                    bestZ = z;
                }
            }
            lut[r] = bestZ;
        }

        const out = createImageData(src.width, src.height);
        const s = src.data;
        const d = out.data;
        for (let i = 0; i < s.length; i += 4) {
            const g = clamp(rgbToGrayValue(s[i], s[i + 1], s[i + 2]));
            const mapped = lut[g];
            d[i] = mapped;
            d[i + 1] = mapped;
            d[i + 2] = mapped;
            d[i + 3] = s[i + 3];
        }

        return {
            image: out,
            lut,
            srcHist,
            targetHist: targetHistObj,
            outHist: computeHistograms(out)
        };
    };

    return {
        stretch,
        match,
        buildTargetCDF
    };
})();
