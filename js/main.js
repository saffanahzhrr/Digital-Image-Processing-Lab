/**
 * main.js
 * Controller utama aplikasi CYPHER::VISION (UAS PCD 2517051076).
 * Menghubungkan UI dark-mode hacker dengan seluruh modul pengolahan citra.
 */

(() => {
    const el = (id) => document.getElementById(id);

    const state = {
        tab: "color",
        sourceName: "Minim Cahaya",
        origImage: null,
        secondaryImage: null,
        refImage: null,
        outImage: null,
        enhOutA: null,
        enhOutB: null,
        histMode: "gray",

        // Parameter tiap modul
        color: { mode: "luminance", threshold: 128, view: "composite" },
        pixel: {
            category: "arithmetic", // arithmetic | logical | intensity | threshold
            arithOp: "add",
            arithWeight: 0.6,
            logicOp: "and",
            logicBinary: true,
            logicThresh: 128,
            intOp: "brightness",
            intVal: 40,
            thrMode: "global", // global | adaptive
            thrVal: 128,
            thrOtsu: false,
            blockSize: 15,
            adaptC: 7
        },
        histogram: {
            op: "stretch", // analyze | stretch | match
            stretchMode: "grayscale",
            clipPct: 0,
            targetType: "gaussian"
        },
        geometry: {
            type: "rotate", // translate | rotate | scale | flip
            tx: 40,
            ty: 25,
            angle: 30,
            sx: 1.25,
            sy: 1.25,
            fx: -1,
            fy: 1,
            interp: "bilinear",
            resizeCanvas: false
        },
        enhancement: {
            methodA: "gamma",
            paramA: 0.5,
            methodB: "equalize",
            paramB: 1.0,
            grayOnly: true
        },
        compression: {
            jpegQuality: 35,
            losslessMode: "exact" // exact | binary
        }
    };

    const MODULE_META = {
        color: {
            kicker: "MODULE_01 // FITUR WAJIB",
            title: "KONVERSI WARNA",
            sub: "RGB → Grayscale (Average & Luminance BT.601), RGB → Biner, RGB → HSV, RGB → YCbCr."
        },
        pixel: {
            kicker: "MODULE_02 // FITUR WAJIB",
            title: "OPERASI PIKSEL",
            sub: "Aritmetika (+, -, ×, ÷), Logika (AND, OR, NOT, XOR), Intensitas, Global & Adaptive Thresholding."
        },
        histogram: {
            kicker: "MODULE_03 // FITUR WAJIB",
            title: "HISTOGRAM CITRA",
            sub: "Analisis Grayscale/RGB/Normalisasi serta pengolahan Stretching & Histogram Matching (Specification)."
        },
        geometry: {
            kicker: "MODULE_04 // FITUR WAJIB",
            title: "TRANSFORMASI GEOMETRI",
            sub: "Translasi, Rotasi, Scaling, dan Flipping berbasis matriks homogen 3×3 dengan inverse mapping."
        },
        enhancement: {
            kicker: "MODULE_05 // KHUSUS NPM[9] = 6",
            title: "PERBAIKAN CITRA — PERBANDINGAN INTENSITAS",
            sub: "Bandingkan 2 metode dari: Brightness, Contrast, Gamma Correction, dan Histogram Equalization."
        },
        compression: {
            kicker: "MODULE_06 // BONUS PEMAMPATAN CITRA",
            title: "PEMAMPATAN CITRA — LOSSY vs LOSSLESS",
            sub: "Perbandingan nyata JPEG (DCT 8×8 + Quantization) melawan RLE dan Huffman Coding."
        }
    };

    const ENH_PARAMS = {
        brightness: { label: "Offset (b)", min: -180, max: 180, step: 1, def: 45 },
        contrast: { label: "Faktor (α)", min: 0.2, max: 3.0, step: 0.05, def: 1.6 },
        gamma: { label: "Gamma (γ)", min: 0.15, max: 4.0, step: 0.05, def: 0.5 },
        equalize: { label: "Otomatis (CDF)", min: 1, max: 1, step: 1, def: 1, disabled: true }
    };

    const setStatus = (msg, ms = null) => {
        el("statusText").textContent = msg;
        if (ms !== null) {
            el("execTime").textContent = `EXEC: ${ms.toFixed(1)} ms`;
        }
    };

    /**
     * Memuat gambar dengan batas ukuran agar pemrosesan DCT/Adaptive selalu responsif
     */
    const loadImageFromSrc = (src, label, onSuccess) => {
        const img = new Image();
        img.onload = () => {
            try {
                const maxW = 560;
                const maxH = 420;
                const scale = Math.min(1, maxW / img.width, maxH / img.height);
                const w = Math.max(16, Math.round(img.width * scale));
                const h = Math.max(16, Math.round(img.height * scale));
                const c = document.createElement("canvas");
                c.width = w;
                c.height = h;
                const ctx = c.getContext("2d");
                ctx.drawImage(img, 0, 0, w, h);
                const data = ctx.getImageData(0, 0, w, h);
                onSuccess(data, label);
            } catch (err) {
                // Fallback otomatis bila dibuka via file:// sehingga kena CORS tainted canvas
                console.warn("CORS/Canvas fallback:", err);
                const fallback = PCDUtils.generateSampleImage(480, 320, "cyber");
                onSuccess(fallback, `${label} (Fallback Sintetis)`);
                setStatus("CORS_FALLBACK::SYNTH");
            }
        };
        img.onerror = () => {
            const fallback = PCDUtils.generateSampleImage(480, 320, "cyber");
            onSuccess(fallback, `${label} (Fallback Sintetis)`);
            setStatus("LOAD_FAIL::SYNTH");
        };
        img.src = src;
    };

    const setPrimaryImage = (imgData, name) => {
        state.origImage = imgData;
        state.sourceName = name;
        el("infoName").textContent = name;
        el("infoDim").textContent = `${imgData.width} × ${imgData.height}`;
        el("infoPixels").textContent = (imgData.width * imgData.height).toLocaleString();
        el("tagOrig").textContent = `${imgData.width}×${imgData.height}`;
        el("enhTagBase").textContent = `${imgData.width}×${imgData.height}`;
        el("cmpTagRaw").textContent = PCDUtils.formatBytes(imgData.width * imgData.height);
        processCurrentTab();
    };

    const renderTheory = () => {
        const t = THEORY_DATA[state.tab];
        const m = MODULE_META[state.tab];
        el("modKicker").textContent = m.kicker;
        el("modTitle").textContent = m.title;
        el("modSubtitle").textContent = m.sub;
        el("theoryFormulas").textContent = t.formulas.join("\n");
        el("theorySteps").innerHTML = t.steps.map(s => `<li>${s}</li>`).join("");
    };

    const switchViewport = () => {
        el("viewStandard").classList.toggle("hidden", state.tab === "enhancement" || state.tab === "compression");
        el("viewEnhancement").classList.toggle("hidden", state.tab !== "enhancement");
        el("viewCompression").classList.toggle("hidden", state.tab !== "compression");
        el("extraReadout").classList.add("hidden");
    };

    /**
     * Render control strip dinamis sesuai tab aktif
     */
    const renderControls = () => {
        const panel = el("controlsPanel");
        panel.innerHTML = "";

        if (state.tab === "color") {
            const c = state.color;
            panel.innerHTML = `
                <div class="ctrl-group">
                    <label>MODE KONVERSI</label>
                    <select class="ctrl-select" id="cMode">
                        <option value="luminance">RGB → Grayscale (Luminance BT.601)</option>
                        <option value="average">RGB → Grayscale (Average)</option>
                        <option value="binary">RGB → Biner (Thresholding)</option>
                        <option value="hsv">RGB → HSV</option>
                        <option value="ycbcr">RGB → YCbCr</option>
                    </select>
                </div>
                <div class="ctrl-group wide ${c.mode !== "binary" ? "hidden" : ""}" id="cThrGroup">
                    <label>NILAI AMBANG (T) <span class="val" id="cThrVal">${c.threshold}</span></label>
                    <input type="range" id="cThr" min="0" max="255" value="${c.threshold}" />
                </div>
                <div class="ctrl-group ${c.mode !== "hsv" && c.mode !== "ycbcr" ? "hidden" : ""}" id="cViewGroup">
                    <label>KANAL VISUALISASI</label>
                    <select class="ctrl-select" id="cView"></select>
                </div>
            `;
            el("cMode").value = c.mode;
            const populateView = () => {
                const vSel = el("cView");
                if (c.mode === "hsv") {
                    vSel.innerHTML = `
                        <option value="composite">Komposit Pseudo-RGB (H,S,V)</option>
                        <option value="h">Channel H (Hue)</option>
                        <option value="s">Channel S (Saturation)</option>
                        <option value="v">Channel V (Value)</option>
                    `;
                } else {
                    vSel.innerHTML = `
                        <option value="composite">Komposit Pseudo-RGB (Y,Cb,Cr)</option>
                        <option value="y">Channel Y (Luminance)</option>
                        <option value="cb">Channel Cb (Blue-diff)</option>
                        <option value="cr">Channel Cr (Red-diff)</option>
                    `;
                }
                vSel.value = c.view;
            };
            populateView();

            el("cMode").addEventListener("change", (e) => {
                c.mode = e.target.value;
                c.view = "composite";
                renderControls();
                processCurrentTab();
            });
            el("cThr").addEventListener("input", (e) => {
                c.threshold = Number(e.target.value);
                el("cThrVal").textContent = c.threshold;
                processCurrentTab();
            });
            el("cView").addEventListener("change", (e) => {
                c.view = e.target.value;
                processCurrentTab();
            });
        }

        else if (state.tab === "pixel") {
            const p = state.pixel;
            let specificHTML = "";
            if (p.category === "arithmetic") {
                specificHTML = `
                    <div class="ctrl-group">
                        <label>OPERASI ARITMETIKA</label>
                        <select class="ctrl-select" id="pArithOp">
                            <option value="add">Penjumlahan (A + w·B)</option>
                            <option value="sub">Pengurangan (A - w·B)</option>
                            <option value="mul">Perkalian ((A × B)/255)</option>
                            <option value="div">Pembagian (A / B)</option>
                        </select>
                    </div>
                    <div class="ctrl-group wide">
                        <label>BOBOT / SKALA (w) <span class="val" id="pWVal">${p.arithWeight.toFixed(2)}</span></label>
                        <input type="range" id="pWeight" min="0.1" max="2.0" step="0.05" value="${p.arithWeight}" />
                    </div>
                    <div class="ctrl-group">
                        <label>CITRA KEDUA (B)</label>
                        <label class="btn btn-cyan btn-sm" for="inputSecond">[+ UPLOAD B]</label>
                        <input type="file" id="inputSecond" accept="image/*" hidden />
                    </div>
                `;
            } else if (p.category === "logical") {
                specificHTML = `
                    <div class="ctrl-group">
                        <label>GERBANG LOGIKA</label>
                        <select class="ctrl-select" id="pLogicOp">
                            <option value="and">AND (A &amp; B)</option>
                            <option value="or">OR (A | B)</option>
                            <option value="not">NOT (~A)</option>
                            <option value="xor">XOR (A ^ B)</option>
                        </select>
                    </div>
                    <div class="ctrl-group">
                        <label>MODE BIT</label>
                        <label class="ctrl-check"><input type="checkbox" id="pLogicBin" ${p.logicBinary ? "checked" : ""} /> Biner (0/255)</label>
                    </div>
                    <div class="ctrl-group wide ${!p.logicBinary ? "hidden" : ""}">
                        <label>THRESHOLD BINER <span class="val" id="pLTVal">${p.logicThresh}</span></label>
                        <input type="range" id="pLT" min="0" max="255" value="${p.logicThresh}" />
                    </div>
                    <div class="ctrl-group">
                        <label>MASK / CITRA B</label>
                        <label class="btn btn-cyan btn-sm" for="inputSecond">[+ UPLOAD B]</label>
                        <input type="file" id="inputSecond" accept="image/*" hidden />
                    </div>
                `;
            } else if (p.category === "intensity") {
                const isNeg = p.intOp === "negative";
                specificHTML = `
                    <div class="ctrl-group">
                        <label>OPERASI INTENSITAS</label>
                        <select class="ctrl-select" id="pIntOp">
                            <option value="brightness">Brightness (+ offset)</option>
                            <option value="contrast">Contrast (linear)</option>
                            <option value="negative">Image Negative (255 - r)</option>
                        </select>
                    </div>
                    <div class="ctrl-group wide ${isNeg ? "hidden" : ""}">
                        <label>${p.intOp === "brightness" ? "OFFSET KECERAHAN" : "PERSEN KONTRAS"} <span class="val" id="pIntValLbl">${p.intVal}</span></label>
                        <input type="range" id="pIntVal" min="${p.intOp === "brightness" ? -150 : -90}" max="${p.intOp === "brightness" ? 150 : 200}" value="${p.intVal}" />
                    </div>
                `;
            } else {
                specificHTML = `
                    <div class="ctrl-group">
                        <label>TIPE AMBANG</label>
                        <select class="ctrl-select" id="pThrMode">
                            <option value="global">Global Thresholding</option>
                            <option value="adaptive">Adaptive Thresholding (Mean)</option>
                        </select>
                    </div>
                    ${p.thrMode === "global" ? `
                        <div class="ctrl-group wide">
                            <label>NILAI T <span class="val" id="pThrLbl">${p.thrVal}</span></label>
                            <input type="range" id="pThrVal" min="0" max="255" value="${p.thrVal}" ${p.thrOtsu ? "disabled" : ""} />
                        </div>
                        <div class="ctrl-group">
                            <label>OTOMATIS</label>
                            <label class="ctrl-check"><input type="checkbox" id="pOtsu" ${p.thrOtsu ? "checked" : ""} /> Otsu Auto-T</label>
                        </div>
                    ` : `
                        <div class="ctrl-group wide">
                            <label>UKURAN BLOK <span class="val" id="pBSLbl">${p.blockSize}×${p.blockSize}</span></label>
                            <input type="range" id="pBS" min="3" max="51" step="2" value="${p.blockSize}" />
                        </div>
                        <div class="ctrl-group wide">
                            <label>KONSTANTA C <span class="val" id="pCLbl">${p.adaptC}</span></label>
                            <input type="range" id="pC" min="-25" max="40" value="${p.adaptC}" />
                        </div>
                    `}
                `;
            }

            panel.innerHTML = `
                <div class="ctrl-group">
                    <label>KATEGORI</label>
                    <select class="ctrl-select" id="pCat">
                        <option value="arithmetic">1. Aritmetika</option>
                        <option value="logical">2. Logika</option>
                        <option value="intensity">3. Intensitas</option>
                        <option value="threshold">4. Operasi Ambang</option>
                    </select>
                </div>
                <div class="ctrl-divider"></div>
                ${specificHTML}
            `;

            el("pCat").value = p.category;
            el("pCat").addEventListener("change", (e) => {
                p.category = e.target.value;
                renderControls();
                processCurrentTab();
            });

            const bindSecond = () => {
                const inp = el("inputSecond");
                if (!inp) return;
                inp.addEventListener("change", (e) => {
                    const f = e.target.files[0];
                    if (!f) return;
                    const url = URL.createObjectURL(f);
                    loadImageFromSrc(url, f.name, (img) => {
                        state.secondaryImage = img;
                        processCurrentTab();
                        URL.revokeObjectURL(url);
                    });
                });
            };
            bindSecond();

            if (p.category === "arithmetic") {
                el("pArithOp").value = p.arithOp;
                el("pArithOp").addEventListener("change", (e) => { p.arithOp = e.target.value; processCurrentTab(); });
                el("pWeight").addEventListener("input", (e) => {
                    p.arithWeight = Number(e.target.value);
                    el("pWVal").textContent = p.arithWeight.toFixed(2);
                    processCurrentTab();
                });
            } else if (p.category === "logical") {
                el("pLogicOp").value = p.logicOp;
                el("pLogicOp").addEventListener("change", (e) => { p.logicOp = e.target.value; processCurrentTab(); });
                el("pLogicBin").addEventListener("change", (e) => { p.logicBinary = e.target.checked; renderControls(); processCurrentTab(); });
                const lt = el("pLT");
                if (lt) lt.addEventListener("input", (e) => {
                    p.logicThresh = Number(e.target.value);
                    el("pLTVal").textContent = p.logicThresh;
                    processCurrentTab();
                });
            } else if (p.category === "intensity") {
                el("pIntOp").value = p.intOp;
                el("pIntOp").addEventListener("change", (e) => {
                    p.intOp = e.target.value;
                    p.intVal = p.intOp === "brightness" ? 40 : 60;
                    renderControls();
                    processCurrentTab();
                });
                const iv = el("pIntVal");
                if (iv) iv.addEventListener("input", (e) => {
                    p.intVal = Number(e.target.value);
                    el("pIntValLbl").textContent = p.intVal;
                    processCurrentTab();
                });
            } else {
                el("pThrMode").value = p.thrMode;
                el("pThrMode").addEventListener("change", (e) => { p.thrMode = e.target.value; renderControls(); processCurrentTab(); });
                if (p.thrMode === "global") {
                    el("pThrVal").addEventListener("input", (e) => {
                        p.thrVal = Number(e.target.value);
                        el("pThrLbl").textContent = p.thrVal;
                        processCurrentTab();
                    });
                    el("pOtsu").addEventListener("change", (e) => { p.thrOtsu = e.target.checked; renderControls(); processCurrentTab(); });
                } else {
                    el("pBS").addEventListener("input", (e) => {
                        p.blockSize = Number(e.target.value);
                        el("pBSLbl").textContent = `${p.blockSize}×${p.blockSize}`;
                        processCurrentTab();
                    });
                    el("pC").addEventListener("input", (e) => {
                        p.adaptC = Number(e.target.value);
                        el("pCLbl").textContent = p.adaptC;
                        processCurrentTab();
                    });
                }
            }
        }

        else if (state.tab === "histogram") {
            const h = state.histogram;
            panel.innerHTML = `
                <div class="ctrl-group">
                    <label>METODE HISTOGRAM</label>
                    <select class="ctrl-select" id="hOp">
                        <option value="analyze">Analisis Saja (Gray/RGB/Normalisasi)</option>
                        <option value="stretch">Histogram Stretching</option>
                        <option value="match">Histogram Matching (Specification)</option>
                    </select>
                </div>
                ${h.op === "stretch" ? `
                    <div class="ctrl-group">
                        <label>RUANG WARNA</label>
                        <select class="ctrl-select" id="hStrMode">
                            <option value="grayscale">Grayscale</option>
                            <option value="rgb">Berwarna (RGB LUT)</option>
                        </select>
                    </div>
                    <div class="ctrl-group wide">
                        <label>CLIP PERSENTIL <span class="val" id="hClipVal">${h.clipPct}%</span></label>
                        <input type="range" id="hClip" min="0" max="5" step="0.5" value="${h.clipPct}" />
                    </div>
                ` : ""}
                ${h.op === "match" ? `
                    <div class="ctrl-group">
                        <label>TARGET DISTRIBUSI</label>
                        <select class="ctrl-select" id="hTarget">
                            <option value="gaussian">Gaussian (Tengah)</option>
                            <option value="bimodal">Bimodal (2 Puncak)</option>
                            <option value="bright">Terang (High-Key)</option>
                            <option value="dark">Gelap (Low-Key)</option>
                            <option value="flat">Uniform (Datar)</option>
                            <option value="upload">Gunakan Citra Referensi Upload</option>
                        </select>
                    </div>
                    <div class="ctrl-group">
                        <label>CITRA REFERENSI</label>
                        <label class="btn btn-cyan btn-sm" for="inputRef">[+ UPLOAD REF]</label>
                        <input type="file" id="inputRef" accept="image/*" hidden />
                    </div>
                ` : ""}
            `;
            el("hOp").value = h.op;
            el("hOp").addEventListener("change", (e) => { h.op = e.target.value; renderControls(); processCurrentTab(); });
            if (h.op === "stretch") {
                el("hStrMode").value = h.stretchMode;
                el("hStrMode").addEventListener("change", (e) => { h.stretchMode = e.target.value; processCurrentTab(); });
                el("hClip").addEventListener("input", (e) => {
                    h.clipPct = Number(e.target.value);
                    el("hClipVal").textContent = `${h.clipPct}%`;
                    processCurrentTab();
                });
            }
            if (h.op === "match") {
                el("hTarget").value = h.targetType;
                el("hTarget").addEventListener("change", (e) => { h.targetType = e.target.value; processCurrentTab(); });
                el("inputRef").addEventListener("change", (e) => {
                    const f = e.target.files[0];
                    if (!f) return;
                    const url = URL.createObjectURL(f);
                    loadImageFromSrc(url, f.name, (img) => {
                        state.refImage = img;
                        h.targetType = "upload";
                        el("hTarget").value = "upload";
                        processCurrentTab();
                        URL.revokeObjectURL(url);
                    });
                });
            }
        }

        else if (state.tab === "geometry") {
            const g = state.geometry;
            let extra = "";
            if (g.type === "translate") {
                extra = `
                    <div class="ctrl-group wide">
                        <label>Tx (px) <span class="val" id="gTxV">${g.tx}</span></label>
                        <input type="range" id="gTx" min="-200" max="200" value="${g.tx}" />
                    </div>
                    <div class="ctrl-group wide">
                        <label>Ty (px) <span class="val" id="gTyV">${g.ty}</span></label>
                        <input type="range" id="gTy" min="-150" max="150" value="${g.ty}" />
                    </div>
                `;
            } else if (g.type === "rotate") {
                extra = `
                    <div class="ctrl-group wide">
                        <label>SUDUT ROTASI (°) <span class="val" id="gAngV">${g.angle}°</span></label>
                        <input type="range" id="gAng" min="-180" max="180" value="${g.angle}" />
                    </div>
                `;
            } else if (g.type === "scale") {
                extra = `
                    <div class="ctrl-group wide">
                        <label>Sx <span class="val" id="gSxV">${g.sx.toFixed(2)}</span></label>
                        <input type="range" id="gSx" min="0.3" max="2.5" step="0.05" value="${g.sx}" />
                    </div>
                    <div class="ctrl-group wide">
                        <label>Sy <span class="val" id="gSyV">${g.sy.toFixed(2)}</span></label>
                        <input type="range" id="gSy" min="0.3" max="2.5" step="0.05" value="${g.sy}" />
                    </div>
                    <div class="ctrl-group">
                        <label>KANVAS</label>
                        <label class="ctrl-check"><input type="checkbox" id="gResize" ${g.resizeCanvas ? "checked" : ""} /> Ubah Dimensi</label>
                    </div>
                `;
            } else {
                extra = `
                    <div class="ctrl-group">
                        <label>ARAH FLIPPING</label>
                        <select class="ctrl-select" id="gFlip">
                            <option value="-1,1">Horizontal (Cermin X)</option>
                            <option value="1,-1">Vertikal (Cermin Y)</option>
                            <option value="-1,-1">Keduanya (180°)</option>
                        </select>
                    </div>
                `;
            }

            panel.innerHTML = `
                <div class="ctrl-group">
                    <label>TRANSFORMASI</label>
                    <select class="ctrl-select" id="gType">
                        <option value="translate">Translasi</option>
                        <option value="rotate">Rotasi</option>
                        <option value="scale">Scaling</option>
                        <option value="flip">Flipping</option>
                    </select>
                </div>
                <div class="ctrl-group">
                    <label>INTERPOLASI</label>
                    <select class="ctrl-select" id="gInterp">
                        <option value="bilinear">Bilinear (Halus)</option>
                        <option value="nearest">Nearest-Neighbor</option>
                    </select>
                </div>
                <div class="ctrl-divider"></div>
                ${extra}
            `;
            el("gType").value = g.type;
            el("gInterp").value = g.interp;
            el("gType").addEventListener("change", (e) => { g.type = e.target.value; renderControls(); processCurrentTab(); });
            el("gInterp").addEventListener("change", (e) => { g.interp = e.target.value; processCurrentTab(); });

            if (g.type === "translate") {
                el("gTx").addEventListener("input", (e) => { g.tx = Number(e.target.value); el("gTxV").textContent = g.tx; processCurrentTab(); });
                el("gTy").addEventListener("input", (e) => { g.ty = Number(e.target.value); el("gTyV").textContent = g.ty; processCurrentTab(); });
            } else if (g.type === "rotate") {
                el("gAng").addEventListener("input", (e) => { g.angle = Number(e.target.value); el("gAngV").textContent = `${g.angle}°`; processCurrentTab(); });
            } else if (g.type === "scale") {
                el("gSx").addEventListener("input", (e) => { g.sx = Number(e.target.value); el("gSxV").textContent = g.sx.toFixed(2); processCurrentTab(); });
                el("gSy").addEventListener("input", (e) => { g.sy = Number(e.target.value); el("gSyV").textContent = g.sy.toFixed(2); processCurrentTab(); });
                el("gResize").addEventListener("change", (e) => { g.resizeCanvas = e.target.checked; processCurrentTab(); });
            } else {
                el("gFlip").value = `${g.fx},${g.fy}`;
                el("gFlip").addEventListener("change", (e) => {
                    const [fx, fy] = e.target.value.split(",").map(Number);
                    g.fx = fx; g.fy = fy;
                    processCurrentTab();
                });
            }
        }

        else if (state.tab === "enhancement") {
            const en = state.enhancement;
            const cfgA = ENH_PARAMS[en.methodA];
            const cfgB = ENH_PARAMS[en.methodB];
            panel.innerHTML = `
                <div class="ctrl-group">
                    <label>METODE A (HIJAU)</label>
                    <select class="ctrl-select" id="enhA">
                        <option value="brightness">Brightness Adjustment</option>
                        <option value="contrast">Contrast Adjustment</option>
                        <option value="gamma">Gamma Correction</option>
                        <option value="equalize">Histogram Equalization</option>
                    </select>
                </div>
                <div class="ctrl-group">
                    <label>${cfgA.label} <span class="val" id="enhPAVal">${cfgA.disabled ? "AUTO" : en.paramA}</span></label>
                    <input type="range" id="enhPA" min="${cfgA.min}" max="${cfgA.max}" step="${cfgA.step}" value="${en.paramA}" ${cfgA.disabled ? "disabled" : ""} />
                </div>
                <div class="ctrl-divider"></div>
                <div class="ctrl-group">
                    <label>METODE B (CYAN)</label>
                    <select class="ctrl-select" id="enhB">
                        <option value="brightness">Brightness Adjustment</option>
                        <option value="contrast">Contrast Adjustment</option>
                        <option value="gamma">Gamma Correction</option>
                        <option value="equalize">Histogram Equalization</option>
                    </select>
                </div>
                <div class="ctrl-group">
                    <label>${cfgB.label} <span class="val" id="enhPBVal">${cfgB.disabled ? "AUTO" : en.paramB}</span></label>
                    <input type="range" id="enhPB" min="${cfgB.min}" max="${cfgB.max}" step="${cfgB.step}" value="${en.paramB}" ${cfgB.disabled ? "disabled" : ""} />
                </div>
                <div class="ctrl-divider"></div>
                <div class="ctrl-group">
                    <label>MODE CITRA</label>
                    <label class="ctrl-check"><input type="checkbox" id="enhGray" ${en.grayOnly ? "checked" : ""} /> Grayscale (Objektif)</label>
                </div>
            `;
            el("enhA").value = en.methodA;
            el("enhB").value = en.methodB;
            el("enhA").addEventListener("change", (e) => {
                en.methodA = e.target.value;
                en.paramA = ENH_PARAMS[en.methodA].def;
                renderControls();
                processCurrentTab();
            });
            el("enhB").addEventListener("change", (e) => {
                en.methodB = e.target.value;
                en.paramB = ENH_PARAMS[en.methodB].def;
                renderControls();
                processCurrentTab();
            });
            el("enhPA").addEventListener("input", (e) => {
                en.paramA = Number(e.target.value);
                el("enhPAVal").textContent = en.paramA;
                processCurrentTab();
            });
            el("enhPB").addEventListener("input", (e) => {
                en.paramB = Number(e.target.value);
                el("enhPBVal").textContent = en.paramB;
                processCurrentTab();
            });
            el("enhGray").addEventListener("change", (e) => {
                en.grayOnly = e.target.checked;
                processCurrentTab();
            });
        }

        else if (state.tab === "compression") {
            const cm = state.compression;
            panel.innerHTML = `
                <div class="ctrl-group wide">
                    <label>KUALITAS JPEG (LOSSY) <span class="val" id="cmpQVal">${cm.jpegQuality}</span></label>
                    <input type="range" id="cmpQ" min="5" max="95" step="5" value="${cm.jpegQuality}" />
                </div>
                <div class="ctrl-group">
                    <label>INPUT UJI LOSSLESS (RLE &amp; HUFFMAN)</label>
                    <select class="ctrl-select" id="cmpMode">
                        <option value="exact">Grayscale Asli (Murni 8-bit)</option>
                        <option value="binary">Citra Biner (0 / 255 — RLE Optimal)</option>
                    </select>
                </div>
                <div class="ctrl-group">
                    <label>PRESET KUALITAS</label>
                    <div class="btn-row">
                        <button class="btn btn-sm" data-q="10" type="button">Q=10</button>
                        <button class="btn btn-sm" data-q="35" type="button">Q=35</button>
                        <button class="btn btn-sm" data-q="75" type="button">Q=75</button>
                    </div>
                </div>
            `;
            el("cmpMode").value = cm.losslessMode;
            el("cmpQ").addEventListener("input", (e) => {
                cm.jpegQuality = Number(e.target.value);
                el("cmpQVal").textContent = cm.jpegQuality;
                processCurrentTab();
            });
            el("cmpMode").addEventListener("change", (e) => {
                cm.losslessMode = e.target.value;
                processCurrentTab();
            });
            panel.querySelectorAll("[data-q]").forEach(btn => {
                btn.addEventListener("click", () => {
                    cm.jpegQuality = Number(btn.dataset.q);
                    el("cmpQ").value = cm.jpegQuality;
                    el("cmpQVal").textContent = cm.jpegQuality;
                    processCurrentTab();
                });
            });
        }
    };

    /**
     * Helper membuat box statistik standar
     */
    const renderStatsStrip = (items) => {
        el("statsStripStandard").innerHTML = items.map(it => `
            <div class="stat-box">
                <div class="lbl">${it.lbl}</div>
                <div class="num">${it.val}</div>
                ${it.sub ? `<div class="sub">${it.sub}</div>` : ""}
            </div>
        `).join("");
    };

    const renderMiniStats = (containerId, stats, extra = []) => {
        const rows = [
            ["MEAN", stats.mean.toFixed(1)],
            ["STD DEV", stats.std.toFixed(1)],
            ["ENTROPY", `${stats.entropy.toFixed(2)} b`],
            ["RANGE", `${stats.min}–${stats.max}`],
            ...extra
        ];
        el(containerId).innerHTML = rows.map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join("");
    };

    /**
     * Eksekusi algoritma sesuai modul aktif
     */
    const processCurrentTab = () => {
        if (!state.origImage) return;
        const t0 = performance.now();
        const src = state.origImage;

        if (state.tab === "color") {
            const c = state.color;
            let resImg;
            let label = "";
            let extraStats = [];

            if (c.mode === "luminance" || c.mode === "average") {
                resImg = ColorModule.rgbToGrayscale(src, c.mode);
                label = c.mode === "average" ? "GRAYSCALE_AVG" : "GRAYSCALE_BT601";
            } else if (c.mode === "binary") {
                const res = ColorModule.rgbToBinary(src, c.threshold);
                resImg = res.image;
                label = `BINER_T${c.threshold}`;
                extraStats = [
                    { lbl: "PUTIH (255)", val: `${res.stats.whitePct.toFixed(1)}%` },
                    { lbl: "HITAM (0)", val: `${res.stats.blackPct.toFixed(1)}%` }
                ];
            } else if (c.mode === "hsv") {
                const res = ColorModule.rgbToHsv(src, c.view);
                resImg = res.image;
                label = `HSV_${c.view.toUpperCase()}`;
                extraStats = [
                    { lbl: "AVG HUE", val: `${res.stats.avgH.toFixed(1)}°` },
                    { lbl: "AVG SAT", val: `${res.stats.avgS.toFixed(1)}%` },
                    { lbl: "AVG VAL", val: `${res.stats.avgV.toFixed(1)}%` }
                ];
            } else {
                const res = ColorModule.rgbToYcbcr(src, c.view);
                resImg = res.image;
                label = `YCBCR_${c.view.toUpperCase()}`;
                extraStats = [
                    { lbl: "AVG Y", val: res.stats.avgY.toFixed(1) },
                    { lbl: "AVG Cb", val: res.stats.avgCb.toFixed(1) },
                    { lbl: "AVG Cr", val: res.stats.avgCr.toFixed(1) }
                ];
            }

            state.outImage = resImg;
            renderStandardOutputs(src, resImg, label, extraStats);
        }

        else if (state.tab === "pixel") {
            const p = state.pixel;
            let resImg;
            let label = "";
            let extraStats = [];

            if (p.category === "arithmetic") {
                const B = state.secondaryImage || PCDUtils.generateSampleImage(src.width, src.height, "gradient");
                resImg = PixelModule.arithmetic(src, B, p.arithOp, p.arithWeight);
                label = `ARITH_${p.arithOp.toUpperCase()}`;
                extraStats = [{ lbl: "SUMBER B", val: state.secondaryImage ? "Uploaded" : "Gradient" }];
            } else if (p.category === "logical") {
                const B = state.secondaryImage || PCDUtils.generateSampleImage(src.width, src.height, "mask");
                resImg = PixelModule.logical(src, B, p.logicOp, p.logicBinary, p.logicThresh);
                label = `LOGIC_${p.logicOp.toUpperCase()}`;
                extraStats = [{ lbl: "MODE", val: p.logicBinary ? "Biner 0/255" : "Bitwise 8-bit" }];
            } else if (p.category === "intensity") {
                resImg = PixelModule.intensity(src, p.intOp, p.intVal);
                label = `INT_${p.intOp.toUpperCase()}`;
            } else {
                if (p.thrMode === "global") {
                    const res = PixelModule.globalThreshold(src, p.thrVal, p.thrOtsu);
                    resImg = res.image;
                    label = p.thrOtsu ? `OTSU_T${res.thresholdUsed}` : `GLOBAL_T${res.thresholdUsed}`;
                    extraStats = [
                        { lbl: "THRESHOLD USED", val: String(res.thresholdUsed), sub: p.thrOtsu ? "Otsu Auto" : "Manual" },
                        { lbl: "PUTIH", val: `${res.whitePct.toFixed(1)}%` }
                    ];
                } else {
                    const res = PixelModule.adaptiveThreshold(src, p.blockSize, p.adaptC);
                    resImg = res.image;
                    label = `ADAPT_${res.blockSize}x${res.blockSize}`;
                    extraStats = [
                        { lbl: "BLOK LOKAL", val: `${res.blockSize}×${res.blockSize}`, sub: `C = ${res.C}` },
                        { lbl: "PUTIH", val: `${res.whitePct.toFixed(1)}%` }
                    ];
                }
            }

            state.outImage = resImg;
            renderStandardOutputs(src, resImg, label, extraStats);
        }

        else if (state.tab === "histogram") {
            const h = state.histogram;
            let resImg = src;
            let label = "HIST_ANALISIS";
            let extraText = "";
            let extraStats = [];

            if (h.op === "stretch") {
                const res = HistogramModule.stretch(src, h.stretchMode, h.clipPct);
                resImg = res.image;
                label = "HIST_STRETCH";
                extraStats = [
                    { lbl: "RENTANG ASAL", val: `${res.minVal} – ${res.maxVal}` },
                    { lbl: "TARGET", val: "0 – 255" }
                ];
                extraText = `Histogram Stretching: memetakan intensitas [${res.minVal}, ${res.maxVal}] → [0, 255] (clip ${h.clipPct}%).`;
            } else if (h.op === "match") {
                const ref = h.targetType === "upload" ? state.refImage : null;
                const res = HistogramModule.match(src, ref, h.targetType === "upload" ? "gaussian" : h.targetType);
                resImg = res.image;
                label = `HIST_MATCH_${h.targetType.toUpperCase()}`;
                extraText = `Histogram Matching (Specification): mencocokkan CDF citra sumber ke CDF target (${h.targetType === "upload" && ref ? "Citra Referensi Upload" : h.targetType}).`;
            } else {
                resImg = PCDUtils.toGrayImageData(src);
                extraText = "Mode Analisis: tampilkan distribusi Grayscale, RGB, dan Normalisasi + CDF di grafik bawah.";
            }

            state.outImage = resImg;
            renderStandardOutputs(src, resImg, label, extraStats);
            const ro = el("extraReadout");
            ro.classList.remove("hidden");
            ro.textContent = extraText;
        }

        else if (state.tab === "geometry") {
            const g = state.geometry;
            let p1 = 0, p2 = 0;
            if (g.type === "translate") { p1 = g.tx; p2 = g.ty; }
            else if (g.type === "rotate") { p1 = g.angle; p2 = 0; }
            else if (g.type === "scale") { p1 = g.sx; p2 = g.sy; }
            else { p1 = g.fx; p2 = g.fy; }

            const res = GeometryModule.applyTransform(src, g.type, p1, p2, g.interp, g.resizeCanvas);
            state.outImage = res.image;
            renderStandardOutputs(src, res.image, `${g.type.toUpperCase()}_${g.interp.toUpperCase()}`, [
                { lbl: "DIMENSI OUT", val: `${res.image.width}×${res.image.height}` },
                { lbl: "INTERPOLASI", val: g.interp }
            ]);
            const ro = el("extraReadout");
            ro.classList.remove("hidden");
            ro.textContent = `${GeometryModule.formatMatrix(res.matrix, "M (Forward)")}\n\n${GeometryModule.formatMatrix(res.inverse, "M⁻¹ (Inverse Mapping)")}`;
        }

        else if (state.tab === "enhancement") {
            const en = state.enhancement;
            const res = EnhancementModule.compare(src, en.methodA, en.paramA, en.methodB, en.paramB, en.grayOnly);
            state.enhOutA = res.resA.image;
            state.enhOutB = res.resB.image;
            state.outImage = res.resA.image;

            PCDUtils.renderImageData(el("enhCanvasBase"), res.base);
            PCDUtils.renderImageData(el("enhCanvasA"), res.resA.image);
            PCDUtils.renderImageData(el("enhCanvasB"), res.resB.image);

            el("enhLabelA").textContent = `// A: ${res.resA.label}`;
            el("enhLabelB").textContent = `// B: ${res.resB.label}`;

            PCDUtils.drawHistogramCanvas(el("enhHistBase"), res.baseHist, { mode: "gray", color: "#9db7ab", showCDF: true, title: "ASLI" });
            PCDUtils.drawHistogramCanvas(el("enhHistA"), res.resA.hist, { mode: "gray", color: "#00ff88", showCDF: true, title: "METODE A" });
            PCDUtils.drawHistogramCanvas(el("enhHistB"), res.resB.hist, { mode: "gray", color: "#00d9ff", showCDF: true, title: "METODE B" });

            renderMiniStats("enhStatsBase", res.baseStats, [["PSNR", "REF"], ["MSE", "0.0"]]);
            renderMiniStats("enhStatsA", res.resA.stats, [
                ["PSNR", res.resA.quality.psnr === Infinity ? "∞" : `${res.resA.quality.psnr.toFixed(1)}dB`],
                ["MSE", res.resA.quality.mse.toFixed(1)]
            ]);
            renderMiniStats("enhStatsB", res.resB.stats, [
                ["PSNR", res.resB.quality.psnr === Infinity ? "∞" : `${res.resB.quality.psnr.toFixed(1)}dB`],
                ["MSE", res.resB.quality.mse.toFixed(1)]
            ]);

            EnhancementModule.drawTransferCurve(el("enhCurveCanvas"), res.resA.lut, res.resB.lut);
            el("enhAnalysisLog").innerHTML = res.notes.map(n => `<li>${n}</li>`).join("");
        }

        else if (state.tab === "compression") {
            const cm = state.compression;
            const res = CompressionModule.compare(src, cm.jpegQuality, cm.losslessMode);
            state.outImage = res.jpeg.image;

            PCDUtils.renderImageData(el("cmpCanvasOrig"), res.jpeg.grayOriginal);
            PCDUtils.renderImageData(el("cmpCanvasJpeg"), res.jpeg.image);
            PCDUtils.renderImageData(el("cmpCanvasLossless"), res.losslessImage);

            el("cmpTagJpeg").textContent = `Q=${res.jpeg.quality}`;
            el("cmpTagLossless").textContent = cm.losslessMode === "binary" ? "BINER / LOSS=0" : "EXACT / LOSS=0";

            el("cmpStatsRaw").innerHTML = `
                <div><span>RAW 8-BIT</span><strong>${PCDUtils.formatBytes(res.rawBytes)}</strong></div>
                <div><span>BIT/PIKSEL</span><strong>8.00 bpp</strong></div>
                <div><span>DIMENSI</span><strong>${src.width}×${src.height}</strong></div>
                <div><span>TIPE</span><strong>Asli</strong></div>
            `;
            el("cmpStatsJpeg").innerHTML = `
                <div><span>EST. SIZE</span><strong>${PCDUtils.formatBytes(res.jpeg.compressedBytes)}</strong></div>
                <div><span>RASIO</span><strong>${res.jpeg.ratio.toFixed(2)}:1</strong></div>
                <div><span>NOL DCT</span><strong>${res.jpeg.zeroPct.toFixed(1)}%</strong></div>
                <div><span>PSNR</span><strong>${res.jpeg.psnr === Infinity ? "∞" : res.jpeg.psnr.toFixed(2) + " dB"}</strong></div>
            `;
            el("cmpStatsLossless").innerHTML = `
                <div><span>RLE</span><strong>${PCDUtils.formatBytes(res.rle.compressedBytes)}</strong></div>
                <div><span>HUFFMAN</span><strong>${PCDUtils.formatBytes(res.huffman.compressedBytes)}</strong></div>
                <div><span>ENTROPI</span><strong>${res.huffman.entropy.toFixed(2)} b</strong></div>
                <div><span>PSNR</span><strong>∞ (MSE=0)</strong></div>
            `;

            // Benchmark table
            const rows = [
                { name: "Raw Grayscale", type: "Asli", size: res.rawBytes, ratio: 1, bpp: 8.0, psnr: "∞" },
                { name: `JPEG (Q=${res.jpeg.quality})`, type: "Lossy", size: res.jpeg.compressedBytes, ratio: res.jpeg.ratio, bpp: res.jpeg.bpp, psnr: res.jpeg.psnr === Infinity ? "∞" : `${res.jpeg.psnr.toFixed(2)} dB` },
                { name: "RLE", type: "Lossless", size: res.rle.compressedBytes, ratio: res.rle.ratio, bpp: res.rle.bpp, psnr: "∞" },
                { name: "Huffman Coding", type: "Lossless", size: res.huffman.compressedBytes, ratio: res.huffman.ratio, bpp: res.huffman.bpp, psnr: "∞" }
            ];
            el("cmpTable").querySelector("tbody").innerHTML = rows.map(r => `
                <tr>
                    <td><strong>${r.name}</strong></td>
                    <td>${r.type}</td>
                    <td>${PCDUtils.formatBytes(r.size)}</td>
                    <td>${r.ratio.toFixed(2)}:1</td>
                    <td>${r.bpp.toFixed(2)}</td>
                    <td>${r.psnr}</td>
                </tr>
            `).join("");

            el("cmpSummaryLog").innerHTML = res.summary.map(s => `<li>${s}</li>`).join("");
            drawCompressionBarChart(el("cmpBarCanvas"), rows);
            renderDCTInspect(res.jpeg);
            renderHuffmanInspect(res.huffman, res.rle, res.losslessLabel);
        }

        const dt = performance.now() - t0;
        setStatus("SYS::ONLINE", dt);
    };

    const renderStandardOutputs = (src, out, label, extraStats = []) => {
        PCDUtils.renderImageData(el("canvasOriginal"), src);
        PCDUtils.renderImageData(el("canvasOutput"), out);
        el("outputLabel").textContent = `// OUTPUT: ${label}`;
        el("tagOut").textContent = `${out.width}×${out.height}`;

        const hOrig = PCDUtils.computeHistograms(src);
        const hOut = PCDUtils.computeHistograms(out);
        const sOrig = PCDUtils.computeStats(src);
        const sOut = PCDUtils.computeStats(out);
        const q = PCDUtils.computeMSE_PSNR(src, out, false);

        const showCDF = state.histMode === "norm";
        PCDUtils.drawHistogramCanvas(el("histCanvasOrig"), hOrig, { mode: state.histMode, showCDF, title: "ASLI" });
        PCDUtils.drawHistogramCanvas(el("histCanvasOut"), hOut, { mode: state.histMode, showCDF, color: "#00d9ff", title: "HASIL" });

        renderStatsStrip([
            { lbl: "MEAN (ASLI → HASIL)", val: `${sOrig.mean.toFixed(1)} → ${sOut.mean.toFixed(1)}` },
            { lbl: "STD DEV", val: `${sOrig.std.toFixed(1)} → ${sOut.std.toFixed(1)}` },
            { lbl: "ENTROPY", val: `${sOut.entropy.toFixed(2)} bit` },
            { lbl: "MSE / PSNR", val: q.psnr === Infinity ? "∞ dB" : `${q.psnr.toFixed(2)} dB`, sub: `MSE: ${q.mse.toFixed(1)}` },
            ...extraStats
        ]);
    };

    const drawCompressionBarChart = (canvas, rows) => {
        const ctx = canvas.getContext("2d");
        const w = canvas.width;
        const h = canvas.height;
        const padL = 112;
        const padR = 72;
        const padT = 18;
        const padB = 18;
        const plotW = w - padL - padR;
        const plotH = h - padT - padB;

        ctx.fillStyle = "#040807";
        ctx.fillRect(0, 0, w, h);

        const maxBytes = Math.max(...rows.map(r => r.size), 1);
        const colors = ["#7ea897", "#ffbe0b", "#ff4d6d", "#00d9ff"];
        const rowH = plotH / rows.length;

        rows.forEach((r, idx) => {
            const y = padT + idx * rowH + 8;
            const bh = Math.max(16, rowH - 18);
            const bw = Math.max(3, (r.size / maxBytes) * plotW);

            ctx.fillStyle = "#cdeee0";
            ctx.font = "11px monospace";
            ctx.textAlign = "right";
            ctx.fillText(r.name, padL - 10, y + bh * 0.65);

            ctx.fillStyle = "rgba(255,255,255,0.05)";
            ctx.fillRect(padL, y, plotW, bh);

            ctx.fillStyle = colors[idx % colors.length];
            ctx.fillRect(padL, y, bw, bh);

            ctx.fillStyle = "#eafff5";
            ctx.textAlign = "left";
            ctx.fillText(PCDUtils.formatBytes(r.size), padL + bw + 8, y + bh * 0.65);
        });
    };

    const renderDCTInspect = (jpeg) => {
        const buildTable = (arr, title, highlightZero = false) => {
            if (!arr) return "";
            let html = `<div class="mini-matrix"><div class="mini-matrix-title">${title}</div><table>`;
            for (let r = 0; r < 8; r++) {
                html += "<tr>";
                for (let c = 0; c < 8; c++) {
                    const v = arr[r * 8 + c];
                    const cls = highlightZero && v === 0 ? ' class="zero"' : "";
                    html += `<td${cls}>${v}</td>`;
                }
                html += "</tr>";
            }
            html += "</table></div>";
            return html;
        };
        el("dctBlockInspect").innerHTML =
            buildTable(jpeg.sampleBlockRaw, "Blok 8×8 Asli (0..255)") +
            buildTable(jpeg.sampleBlockQ, "Setelah DCT + Kuantisasi", true);
    };

    const renderHuffmanInspect = (huffman, rle, label) => {
        const rows = huffman.sampleCodes.map(s => `
            <tr>
                <td><strong>${s.sym}</strong></td>
                <td>${s.freq} (${s.pct.toFixed(1)}%)</td>
                <td style="color:#00ff88">${s.code}</td>
                <td>${s.code.length} bit</td>
            </tr>
        `).join("");

        el("huffmanInspect").innerHTML = `
            <div style="font-size:11px;color:#7ea897;margin-bottom:6px;">
                Input: <strong style="color:#d8f8ea">${label}</strong> • Simbol Unik: <strong style="color:#00d9ff">${huffman.uniqueSymbols}</strong> • Avg Code: <strong style="color:#00ff88">${huffman.avgCodeLen.toFixed(2)} bit</strong>
            </div>
            <table class="cyber-table">
                <thead><tr><th>Intensitas</th><th>Frekuensi</th><th>Kode Huffman</th><th>Panjang</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
            <div class="stream-box">
                <div style="font-size:10px;color:#ffbe0b;margin-bottom:3px;">SAMPEL STREAM RLE (jumlah × nilai) — Total ${rle.runsCount.toLocaleString()} run:</div>
                ${rle.sample || "-"} ...
            </div>
        `;
    };

    const downloadImageData = (imgData, filename) => {
        if (!imgData) return;
        const c = document.createElement("canvas");
        c.width = imgData.width;
        c.height = imgData.height;
        c.getContext("2d").putImageData(imgData, 0, 0);
        const a = document.createElement("a");
        a.download = filename;
        a.href = c.toDataURL("image/png");
        a.click();
    };

    /**
     * Inisialisasi event listener global
     */
    const initEvents = () => {
        // Navigasi modul
        el("navList").querySelectorAll(".nav-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                el("navList").querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                state.tab = btn.dataset.tab;
                switchViewport();
                renderTheory();
                renderControls();
                processCurrentTab();
            });
        });

        // Upload citra utama
        el("inputPrimary").addEventListener("change", (e) => {
            const f = e.target.files[0];
            if (!f) return;
            const url = URL.createObjectURL(f);
            loadImageFromSrc(url, f.name, (img, name) => {
                setPrimaryImage(img, name);
                URL.revokeObjectURL(url);
            });
        });

        // Sample presets
        el("sampleGrid").querySelectorAll(".sample-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                el("sampleGrid").querySelectorAll(".sample-btn").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                const src = btn.dataset.src;
                if (src === "synthetic") {
                    setPrimaryImage(PCDUtils.generateSampleImage(480, 320, "cyber"), "Pola Sintetis");
                } else {
                    loadImageFromSrc(src, btn.textContent.trim(), setPrimaryImage);
                }
            });
        });

        // Histogram mode tabs
        el("histModeTabs").querySelectorAll(".mini-tab").forEach(btn => {
            btn.addEventListener("click", () => {
                el("histModeTabs").querySelectorAll(".mini-tab").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                state.histMode = btn.dataset.hmode;
                processCurrentTab();
            });
        });

        // Download buttons
        el("btnDownload").addEventListener("click", () => {
            downloadImageData(state.outImage, `cypher_vision_${state.tab}.png`);
        });
        el("btnDownloadEnhA").addEventListener("click", () => {
            downloadImageData(state.enhOutA, `enhancement_A_${state.enhancement.methodA}.png`);
        });
        el("btnDownloadEnhB").addEventListener("click", () => {
            downloadImageData(state.enhOutB, `enhancement_B_${state.enhancement.methodB}.png`);
        });

        // Reset modul
        el("btnResetGlobal").addEventListener("click", () => {
            state.color = { mode: "luminance", threshold: 128, view: "composite" };
            state.pixel = { category: "arithmetic", arithOp: "add", arithWeight: 0.6, logicOp: "and", logicBinary: true, logicThresh: 128, intOp: "brightness", intVal: 40, thrMode: "global", thrVal: 128, thrOtsu: false, blockSize: 15, adaptC: 7 };
            state.histogram = { op: "stretch", stretchMode: "grayscale", clipPct: 0, targetType: "gaussian" };
            state.geometry = { type: "rotate", tx: 40, ty: 25, angle: 30, sx: 1.25, sy: 1.25, fx: -1, fy: 1, interp: "bilinear", resizeCanvas: false };
            state.enhancement = { methodA: "gamma", paramA: 0.5, methodB: "equalize", paramB: 1.0, grayOnly: true };
            state.compression = { jpegQuality: 35, losslessMode: "exact" };
            renderControls();
            processCurrentTab();
        });

        // Toggle teori
        el("btnToggleTheory").addEventListener("click", () => {
            el("theoryBody").classList.toggle("hidden");
        });
    };

    // Bootstrap
    initEvents();
    switchViewport();
    renderTheory();
    renderControls();
    loadImageFromSrc("assets/minim_cahaya.png", "Minim Cahaya", setPrimaryImage);
})();
