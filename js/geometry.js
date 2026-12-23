/**
 * geometry.js
 * Modul Transformasi Geometri (dengan matriks homogen 3x3 & inverse mapping):
 * - Translasi (Tx, Ty)
 * - Rotasi (sudut derajat terhadap pusat citra)
 * - Scaling (Sx, Sy terhadap pusat citra, atau ubah ukuran kanvas)
 * - Flipping (Horizontal, Vertical, Keduanya)
 * Mendukung interpolasi Nearest-Neighbor dan Bilinear.
 */

const GeometryModule = (() => {
    const { clamp, createImageData } = PCDUtils;

    const matMul = (A, B) => {
        const C = [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0]
        ];
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                for (let k = 0; k < 3; k++) {
                    C[i][j] += A[i][k] * B[k][j];
                }
            }
        }
        return C;
    };

    const aroundCenter = (M, cx, cy) => {
        const toOrigin = [
            [1, 0, -cx],
            [0, 1, -cy],
            [0, 0, 1]
        ];
        const back = [
            [1, 0, cx],
            [0, 1, cy],
            [0, 0, 1]
        ];
        return matMul(back, matMul(M, toOrigin));
    };

    const invertAffine = (M) => {
        const det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
        if (Math.abs(det) < 1e-9) return null;
        return [
            [M[1][1] / det, -M[0][1] / det, (M[0][1] * M[1][2] - M[1][1] * M[0][2]) / det],
            [-M[1][0] / det, M[0][0] / det, (M[1][0] * M[0][2] - M[0][0] * M[1][2]) / det],
            [0, 0, 1]
        ];
    };

    const buildMatrix = (type, p1, p2, w, h) => {
        const cx = w / 2;
        const cy = h / 2;
        if (type === "translate") {
            return [
                [1, 0, p1],
                [0, 1, p2],
                [0, 0, 1]
            ];
        }
        if (type === "rotate") {
            const rad = (p1 * Math.PI) / 180;
            const c = Math.cos(rad);
            const s = Math.sin(rad);
            return aroundCenter(
                [
                    [c, -s, 0],
                    [s, c, 0],
                    [0, 0, 1]
                ],
                cx,
                cy
            );
        }
        if (type === "scale") {
            return aroundCenter(
                [
                    [p1, 0, 0],
                    [0, p2, 0],
                    [0, 0, 1]
                ],
                cx,
                cy
            );
        }
        if (type === "flip") {
            // p1 = fx (-1 atau 1), p2 = fy (-1 atau 1)
            return aroundCenter(
                [
                    [p1, 0, 0],
                    [0, p2, 0],
                    [0, 0, 1]
                ],
                cx,
                cy
            );
        }
        return [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1]
        ];
    };

    /**
     * Terapkan matriks transformasi menggunakan inverse mapping
     * agar tidak muncul lubang piksel (holes) pada citra hasil.
     */
    const applyTransform = (src, type, p1, p2, interpolation = "bilinear", resizeCanvas = false) => {
        const w = src.width;
        const h = src.height;
        const M = buildMatrix(type, p1, p2, w, h);

        let outW = w;
        let outH = h;
        let finalM = M;

        if (type === "scale" && resizeCanvas) {
            outW = Math.max(16, Math.min(1200, Math.round(w * Math.abs(p1))));
            outH = Math.max(16, Math.min(1200, Math.round(h * Math.abs(p2))));
            finalM = [
                [outW / w, 0, 0],
                [0, outH / h, 0],
                [0, 0, 1]
            ];
        }

        const inv = invertAffine(finalM);
        if (!inv) {
            return { image: PCDUtils.cloneImageData(src), matrix: finalM, inverse: null, error: "Determinan = 0" };
        }

        const out = createImageData(outW, outH);
        const s = src.data;
        const d = out.data;

        for (let yT = 0; yT < outH; yT++) {
            for (let xT = 0; xT < outW; xT++) {
                const xS = inv[0][0] * xT + inv[0][1] * yT + inv[0][2];
                const yS = inv[1][0] * xT + inv[1][1] * yT + inv[1][2];
                const iT = (yT * outW + xT) * 4;

                if (interpolation === "nearest") {
                    const xi = Math.round(xS);
                    const yi = Math.round(yS);
                    if (xi >= 0 && xi < w && yi >= 0 && yi < h) {
                        const iS = (yi * w + xi) * 4;
                        d[iT] = s[iS];
                        d[iT + 1] = s[iS + 1];
                        d[iT + 2] = s[iS + 2];
                        d[iT + 3] = s[iS + 3];
                    } else {
                        d[iT] = 5;
                        d[iT + 1] = 10;
                        d[iT + 2] = 8;
                        d[iT + 3] = 255;
                    }
                } else {
                    // Bilinear interpolation
                    if (xS >= 0 && xS <= w - 1 && yS >= 0 && yS <= h - 1) {
                        const x0 = Math.floor(xS);
                        const y0 = Math.floor(yS);
                        const x1 = Math.min(w - 1, x0 + 1);
                        const y1 = Math.min(h - 1, y0 + 1);
                        const dx = xS - x0;
                        const dy = yS - y0;

                        const i00 = (y0 * w + x0) * 4;
                        const i10 = (y0 * w + x1) * 4;
                        const i01 = (y1 * w + x0) * 4;
                        const i11 = (y1 * w + x1) * 4;

                        for (let c = 0; c < 4; c++) {
                            const top = s[i00 + c] * (1 - dx) + s[i10 + c] * dx;
                            const bot = s[i01 + c] * (1 - dx) + s[i11 + c] * dx;
                            d[iT + c] = clamp(top * (1 - dy) + bot * dy);
                        }
                    } else {
                        d[iT] = 5;
                        d[iT + 1] = 10;
                        d[iT + 2] = 8;
                        d[iT + 3] = 255;
                    }
                }
            }
        }

        return { image: out, matrix: finalM, inverse: inv, error: null };
    };

    const formatMatrix = (M, title = "M") => {
        if (!M) return `${title}: N/A`;
        const rows = M.map(r => `[ ${r.map(v => v.toFixed(3).padStart(8)).join("  ")} ]`);
        return `${title} =\n${rows.join("\n")}`;
    };

    return {
        applyTransform,
        buildMatrix,
        invertAffine,
        formatMatrix
    };
})();
