/**
 * color.js
 * Modul Konversi Warna:
 * - RGB ke Grayscale (Average & Luminance BT.601)
 * - RGB ke Biner (Thresholding)
 * - RGB ke HSV (visualisasi komposit, H, S, atau V)
 * - RGB ke YCbCr (visualisasi komposit, Y, Cb, atau Cr)
 */

const ColorModule = (() => {
    const { clamp, createImageData, rgbToGrayValue } = PCDUtils;

    /**
     * Konversi RGB ke Grayscale
     * method: 'luminance' | 'average'
     */
    const rgbToGrayscale = (src, method = "luminance") => {
        const out = createImageData(src.width, src.height);
        const s = src.data;
        const d = out.data;

        for (let i = 0; i < s.length; i += 4) {
            const r = s[i];
            const g = s[i + 1];
            const b = s[i + 2];
            const val = method === "average"
                ? clamp((r + g + b) / 3)
                : clamp(rgbToGrayValue(r, g, b));
            d[i] = val;
            d[i + 1] = val;
            d[i + 2] = val;
            d[i + 3] = s[i + 3];
        }
        return out;
    };

    /**
     * Konversi RGB ke Biner menggunakan nilai ambang T
     */
    const rgbToBinary = (src, threshold = 128) => {
        const out = createImageData(src.width, src.height);
        const s = src.data;
        const d = out.data;
        let whiteCount = 0;

        for (let i = 0; i < s.length; i += 4) {
            const gray = rgbToGrayValue(s[i], s[i + 1], s[i + 2]);
            const v = gray >= threshold ? 255 : 0;
            if (v === 255) whiteCount++;
            d[i] = v;
            d[i + 1] = v;
            d[i + 2] = v;
            d[i + 3] = s[i + 3];
        }

        const total = src.width * src.height || 1;
        return {
            image: out,
            stats: {
                threshold,
                whitePct: (whiteCount / total) * 100,
                blackPct: ((total - whiteCount) / total) * 100
            }
        };
    };

    /**
     * Helper konversi satu piksel RGB (0..255) ke HSV
     * Return: H (0..360), S (0..1), V (0..1)
     */
    const pixelRgbToHsv = (r, g, b) => {
        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        const max = Math.max(rn, gn, bn);
        const min = Math.min(rn, gn, bn);
        const delta = max - min;

        let h = 0;
        if (delta !== 0) {
            if (max === rn) {
                h = 60 * (((gn - bn) / delta) % 6);
            } else if (max === gn) {
                h = 60 * ((bn - rn) / delta + 2);
            } else {
                h = 60 * ((rn - gn) / delta + 4);
            }
            if (h < 0) h += 360;
        }
        const s = max === 0 ? 0 : delta / max;
        const v = max;
        return { h, s, v };
    };

    /**
     * Konversi RGB ke HSV
     * view: 'composite' | 'h' | 's' | 'v' | 'h_color'
     */
    const rgbToHsv = (src, view = "composite") => {
        const out = createImageData(src.width, src.height);
        const s = src.data;
        const d = out.data;

        let sumH = 0, sumS = 0, sumV = 0;
        const total = src.width * src.height || 1;

        for (let i = 0; i < s.length; i += 4) {
            const { h, s: sat, v: val } = pixelRgbToHsv(s[i], s[i + 1], s[i + 2]);
            sumH += h;
            sumS += sat;
            sumV += val;

            const hByte = clamp((h / 360) * 255);
            const sByte = clamp(sat * 255);
            const vByte = clamp(val * 255);

            if (view === "h") {
                d[i] = d[i + 1] = d[i + 2] = hByte;
            } else if (view === "s") {
                d[i] = d[i + 1] = d[i + 2] = sByte;
            } else if (view === "v") {
                d[i] = d[i + 1] = d[i + 2] = vByte;
            } else {
                // Visualisasi pseudo-RGB dari channel (H, S, V)
                d[i] = hByte;
                d[i + 1] = sByte;
                d[i + 2] = vByte;
            }
            d[i + 3] = s[i + 3];
        }

        return {
            image: out,
            stats: {
                avgH: sumH / total,
                avgS: (sumS / total) * 100,
                avgV: (sumV / total) * 100
            }
        };
    };

    /**
     * Helper konversi satu piksel RGB ke YCbCr (ITU-R BT.601)
     */
    const pixelRgbToYcbcr = (r, g, b) => {
        const y = 0.299 * r + 0.587 * g + 0.114 * b;
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        return {
            y: clamp(y),
            cb: clamp(cb),
            cr: clamp(cr)
        };
    };

    /**
     * Konversi RGB ke YCbCr
     * view: 'composite' | 'y' | 'cb' | 'cr'
     */
    const rgbToYcbcr = (src, view = "composite") => {
        const out = createImageData(src.width, src.height);
        const s = src.data;
        const d = out.data;

        let sumY = 0, sumCb = 0, sumCr = 0;
        const total = src.width * src.height || 1;

        for (let i = 0; i < s.length; i += 4) {
            const { y, cb, cr } = pixelRgbToYcbcr(s[i], s[i + 1], s[i + 2]);
            sumY += y;
            sumCb += cb;
            sumCr += cr;

            if (view === "y") {
                d[i] = d[i + 1] = d[i + 2] = y;
            } else if (view === "cb") {
                d[i] = d[i + 1] = d[i + 2] = cb;
            } else if (view === "cr") {
                d[i] = d[i + 1] = d[i + 2] = cr;
            } else {
                // Visualisasi pseudo-RGB (Y, Cb, Cr)
                d[i] = y;
                d[i + 1] = cb;
                d[i + 2] = cr;
            }
            d[i + 3] = s[i + 3];
        }

        return {
            image: out,
            stats: {
                avgY: sumY / total,
                avgCb: sumCb / total,
                avgCr: sumCr / total
            }
        };
    };

    return {
        rgbToGrayscale,
        rgbToBinary,
        rgbToHsv,
        rgbToYcbcr,
        pixelRgbToHsv,
        pixelRgbToYcbcr
    };
})();
