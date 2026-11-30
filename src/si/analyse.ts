/* eslint-disable */
// @ts-nocheck
// Splat Inspector's analysis, ported: reconstruction statistics (detail
// score from footprint + local density, needle-like share, extent) and the
// colour analysis (hue/lightness map, dominant colours by opacity-weighted
// k-means, channel, lightness, hue, saturation, opacity and view-dependent
// strength distributions, SH band shares, out-of-range colours).
import type { RawSplats } from './raw';

const cl01 = (v) => Math.min(1, Math.max(0, v));
const hex = (c) => '#' + c.map((v) => Math.round(cl01(v) * 255).toString(16).padStart(2, '0')).join('');
const css = (c) => `rgb(${c.map((v) => Math.round(cl01(v) * 255)).join(',')})`;
const fmt = (v, d = 2) => (Number.isFinite(v) ? (Math.abs(v) >= 1000 ? v.toExponential(2) : v.toFixed(d)) : '—');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function turbo(x) {
    x = cl01(x);
    const x2 = x * x, x3 = x2 * x, x4 = x2 * x2, x5 = x4 * x;
    return [
        0.13572138 + 4.6153926 * x - 42.66032258 * x2 + 132.13108234 * x3 - 152.94239396 * x4 + 59.28637943 * x5,
        0.09140261 + 2.19418839 * x + 4.84296658 * x2 - 14.18503333 * x3 + 4.27729857 * x4 + 2.82956604 * x5,
        0.1066733 + 12.64194608 * x - 60.58204836 * x2 + 110.36276771 * x3 - 89.90310912 * x4 + 27.34824973 * x5
    ].map(cl01);
}
function pct(a, ps, keep) {
    const st = Math.max(1, Math.floor(a.length / 200000)), s = [];
    for (let i = 0; i < a.length; i += st) { const v = a[i]; if (!keep || keep(v)) s.push(v); }
    s.sort((x, y) => x - y);
    return ps.map((p) => (s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0));
}

function analyse(raw: RawSplats) {
    const { n, pos, scale, dc, op, energy, band, nC } = raw;
    const deg = nC === 3 ? 1 : nC === 8 ? 2 : nC === 15 ? 3 : nC === 24 ? 4 : 0;
    // ---- reconstruction
    const lo = [0, 1, 2].map((k) => pct(Array.from({ length: Math.min(n, 200000) }, (_, j) => pos[3 * Math.floor(j * n / Math.min(n, 200000)) + k]), [0.01])[0]);
    const hi = [0, 1, 2].map((k) => pct(Array.from({ length: Math.min(n, 200000) }, (_, j) => pos[3 * Math.floor(j * n / Math.min(n, 200000)) + k]), [0.99])[0]);
    const ext = [0, 1, 2].map((k) => Math.max(hi[k] - lo[k], 1e-6));
    const foot = new Float32Array(n), elong = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const s = [scale[3 * i], scale[3 * i + 1], scale[3 * i + 2]].sort((a, b) => a - b);
        foot[i] = 0.5 * (Math.log(s[1] + 1e-12) + Math.log(s[2] + 1e-12));
        elong[i] = Math.log((s[2] + 1e-12) / (s[1] + 1e-12));
    }
    let cell = Math.max(...ext) / 200;
    const dims = () => ext.map((e) => Math.max(1, Math.ceil(e / cell)));
    let D = dims();
    while (D[0] * D[1] * D[2] > 8e6) { cell *= 1.25; D = dims(); }
    const grid = new Uint32Array(D[0] * D[1] * D[2]), cid = new Int32Array(n);
    for (let i = 0; i < n; i++) {
        let id = 0;
        for (let k = 2; k >= 0; k--) { const c = Math.floor((pos[3 * i + k] - lo[k]) / cell); if (c < 0 || c >= D[k]) { id = -1; break; } id = id * D[k] + c; }
        cid[i] = id;
        if (id >= 0) grid[id]++;
    }
    const dens = new Float32Array(n);
    for (let i = 0; i < n; i++) dens[i] = cid[i] < 0 ? 0 : Math.log(grid[cid[i]]);
    const [f2, f98] = pct(foot, [0.02, 0.98]), [d2, d98] = pct(dens, [0.02, 0.98], (v) => v > 0), [e2, e98] = pct(elong, [0.02, 0.98]);
    const q = (v, a, b) => cl01((v - a) / (b - a || 1));
    const detailHist = new Float64Array(48);
    let fine = 0, med = 0, coarse = 0, needle = 0;
    for (let i = 0; i < n; i++) {
        const hs = 1 - q(foot[i], f2, f98), hd = cid[i] < 0 ? 0 : q(dens[i], d2, d98), he = q(elong[i], e2, e98);
        const v = (hs + hd) / 2;
        detailHist[Math.min(47, Math.floor(v * 48))]++;
        v >= 0.67 ? fine++ : v >= 0.33 ? med++ : coarse++;
        if (he >= 0.8) needle++;
    }
    const stats = { n, deg, ext, footMed: Math.exp(pct(foot, [0.5])[0]), fine, med, coarse, needle, detailHist };

    // ---- colour
    const st = Math.max(1, Math.floor(n / 300000)), HX = 90, HY = 40;
    const rgb = [0, 1, 2].map(() => new Float64Array(64)), lum = new Float64Array(64), sat = new Float64Array(32), hue = new Float64Array(72), opH = new Float64Array(50),
        map = new Float64Array(HX * HY * 4), neu = new Float64Array(HY * 4), pts = [];
    const pst = Math.max(1, Math.floor(n / 30000));
    let sumW = 0, oog = 0, over = 0, under = 0;
    const mean = [0, 0, 0];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = dc[3 * i + k]; if (v > 1) over++; else if (v < 0) under++; }
    for (let i = 0; i < n; i++) if (dc[3 * i] > 1 || dc[3 * i] < 0 || dc[3 * i + 1] > 1 || dc[3 * i + 1] < 0 || dc[3 * i + 2] > 1 || dc[3 * i + 2] < 0) oog++;
    for (let i = 0; i < n; i += st) {
        const r = cl01(dc[3 * i]), g = cl01(dc[3 * i + 1]), b = cl01(dc[3 * i + 2]), a = op[i], w = a;
        sumW += w; mean[0] += r * w; mean[1] += g * w; mean[2] += b * w;
        [r, g, b].forEach((v, c) => (rgb[c][Math.min(63, (v * 64) | 0)] += w));
        lum[Math.min(63, ((0.2126 * r + 0.7152 * g + 0.0722 * b) * 64) | 0)] += w;
        opH[Math.min(49, (a * 50) | 0)]++;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, s = d < 1e-6 ? 0 : d / (1 - Math.abs(2 * l - 1) || 1);
        let h = 0;
        if (d > 1e-6) { h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
        sat[Math.min(31, (s * 32) | 0)] += w;
        const hy = Math.min(HY - 1, (l * HY) | 0);
        if (s >= 0.12) {
            hue[Math.min(71, (h / 5) | 0)] += w * s;
            const k = 4 * (hy * HX + Math.min(HX - 1, ((h / 360) * HX) | 0));
            map[k] += r * w; map[k + 1] += g * w; map[k + 2] += b * w; map[k + 3] += w;
        } else { neu[4 * hy] += r * w; neu[4 * hy + 1] += g * w; neu[4 * hy + 2] += b * w; neu[4 * hy + 3] += w; }
        if (i % pst < st) pts.push([r, g, b, w]);
    }
    const K = Math.min(8, pts.length);
    let C = pts.length ? [pts.reduce((m, p) => (p[3] > m[3] ? p : m), pts[0]).slice(0, 3)] : [];
    const d2f = (p, c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
    while (C.length < K) {
        let bi = 0, bd = -1;
        for (let j = 0; j < pts.length; j++) { const dd = Math.min(...C.map((c) => d2f(pts[j], c))) * pts[j][3]; if (dd > bd) { bd = dd; bi = j; } }
        C.push(pts[bi].slice(0, 3));
    }
    let share = [];
    for (let it = 0; it < 14; it++) {
        const acc = C.map(() => [0, 0, 0, 0]);
        for (const p of pts) {
            let bk = 0, bd = Infinity;
            C.forEach((c, k) => { const dd = d2f(p, c); if (dd < bd) { bd = dd; bk = k; } });
            const ac = acc[bk]; ac[0] += p[0] * p[3]; ac[1] += p[1] * p[3]; ac[2] += p[2] * p[3]; ac[3] += p[3];
        }
        C = acc.map((ac, k) => (ac[3] ? [ac[0] / ac[3], ac[1] / ac[3], ac[2] / ac[3]] : C[k]));
        const tw = acc.reduce((s, ac) => s + ac[3], 0) || 1;
        share = acc.map((ac) => ac[3] / tw);
    }
    const palette = C.map((c, k) => ({ c, s: share[k] })).filter((p) => p.s > 0.004).sort((x, y) => y.s - x.s);
    const [e50, e90, e99] = pct(energy, [0.5, 0.9, 0.99]);
    const shH = new Float64Array(50);
    for (let i = 0; i < n; i += st) shH[Math.min(49, ((energy[i] / (e99 || 1)) * 50) | 0)]++;
    const tb = band[0] + band[1] + band[2] || 1;
    let lowOp = 0;
    for (let i = 0; i < n; i++) if (op[i] < 0.05) lowOp++;
    const colour = { n, deg, rgb, lum, sat, hue, op: opH, map, neu, HX, HY, palette, mean: mean.map((v) => v / (sumW || 1)), shH, e50, e90, e99,
        bands: band.map((b) => b / tb), oog, over, under, lowOp };
    return { stats, colour };
}

// ---- drawing
function hiDPI(cv) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return null;
    const dpr = devicePixelRatio || 1;
    cv.width = w * dpr; cv.height = h * dpr;
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    return { c, w, h };
}
function bars(cv, data, colour) {
    const g = hiDPI(cv); if (!g) return;
    const { c, w, h } = g, B = data.length, mx = Math.max(...data) || 1, bw = w / B;
    for (let k = 0; k < B; k++) { const bh = ((h - 2) * data[k]) / mx; c.fillStyle = colour(k / (B - 1), k); c.fillRect(k * bw + 0.5, h - bh, Math.max(1, bw - 1), bh); }
    c.fillStyle = 'rgba(128,128,128,.5)'; c.fillRect(0, h - 1, w, 1);
}
function lines(cv, series) {
    const g = hiDPI(cv); if (!g) return;
    const { c, w, h } = g, mx = Math.max(...series.flatMap((s) => [...s.d])) || 1;
    for (const s of series) {
        const B = s.d.length; c.beginPath();
        for (let k = 0; k < B; k++) { const x = ((k + 0.5) / B) * w, y = h - 2 - ((h - 6) * s.d[k]) / mx; k ? c.lineTo(x, y) : c.moveTo(x, y); }
        c.strokeStyle = s.c; c.lineWidth = 1.8; c.stroke(); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.globalAlpha = 0.12; c.fillStyle = s.c; c.fill(); c.globalAlpha = 1;
    }
}
function drawMap(cv, A) {
    const g = hiDPI(cv); if (!g) return;
    const { c, w, h } = g, { HX, HY, map, neu } = A, nw = Math.max(22, w * 0.06), mw = w - nw - 6;
    let mx = 0;
    for (let k = 3; k < map.length; k += 4) mx = Math.max(mx, map[k]);
    for (let k = 3; k < neu.length; k += 4) mx = Math.max(mx, neu[k]);
    const lm = Math.log1p(mx) || 1;
    const cell = (arr, k, x, y, cw, chh) => { const wt = arr[k + 3]; if (!wt) return; c.globalAlpha = 0.15 + (0.85 * Math.log1p(wt)) / lm; c.fillStyle = css([arr[k] / wt, arr[k + 1] / wt, arr[k + 2] / wt]); c.fillRect(x, y, cw + 0.6, chh + 0.6); };
    const ch = h / HY;
    for (let y = 0; y < HY; y++) { cell(neu, 4 * y, 0, h - (y + 1) * ch, nw, ch); for (let x = 0; x < HX; x++) cell(map, 4 * (y * HX + x), nw + 6 + (x * mw) / HX, h - (y + 1) * ch, mw / HX, ch); }
    c.globalAlpha = 1; c.fillStyle = 'rgba(191,227,255,.7)'; c.font = '11px Geist, sans-serif'; c.fillText('light', nw + 10, 14); c.fillText('dark', nw + 10, h - 6);
}

// render the analysis into a container; returns a redraw function for resizes
function renderAnalysis(el: HTMLElement, result, label: string) {
    const { stats: s, colour: A } = result;
    const pc = (v) => ((100 * v) / s.n).toFixed(1) + '%';
    const top = A.palette[0] ?? { c: [0, 0, 0], s: 0 };
    const dl = (rows) => `<dl class="si-dl">${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${b}</dd>`).join('')}</dl>`;
    const fig = (id, title, note, key = '') => `<div class="si-card"><h5>${title}</h5><p>${note}</p><div class="si-fig"><canvas data-c="${id}"></canvas></div>${key}</div>`;
    el.innerHTML = `
<p class="si-note">${esc(label)} · the file as loaded, before edits.</p>
<h4 class="si-h">Reconstruction</h4>
${dl([
    ['Splats', s.n.toLocaleString()],
    ['SH degree', `${s.deg} (${(s.deg + 1) ** 2} coeffs)`],
    ['Extent (98%)', s.ext.map((v) => fmt(v, 1)).join(' × ')],
    ['Median footprint', fmt(s.footMed, 4)],
    ['Fine detail', pc(s.fine)],
    ['Medium', pc(s.med)],
    ['Coarse', pc(s.coarse)],
    ['Needle-like', pc(s.needle)]
])}
${fig('detail', 'Detail score', 'Footprint + local density per splat: coarse → fine.')}
<h4 class="si-h">Colour</h4>
${dl([
    ['Dominant colour', `<i class="si-sw" style="background:${hex(top.c)}"></i>${hex(top.c)} · ${(top.s * 100).toFixed(0)}%`],
    ['Weighted mean', `<i class="si-sw" style="background:${hex(A.mean)}"></i>${hex(A.mean)}`],
    ['Median SH energy', fmt(A.e50, 3)],
    ['Out-of-range colours', ((100 * A.oog) / A.n).toFixed(1) + '%'],
    ['Nearly transparent', ((100 * A.lowOp) / A.n).toFixed(2) + '%']
])}
<div class="si-card"><h5>Every splat by hue and lightness</h5><p>Cells drawn in the average colour of their splats; brighter = more splats. Greys sit in the strip on the left.</p><div class="si-fig si-map"><canvas data-c="map"></canvas></div>
<div class="si-pal">${A.palette.map((p) => { const L = 0.2126 * p.c[0] + 0.7152 * p.c[1] + 0.0722 * p.c[2]; return `<div style="flex:${p.s};background:${hex(p.c)};color:${L > 0.5 ? '#111' : '#f2f2f2'}" title="${hex(p.c)} · ${(p.s * 100).toFixed(1)}%">${p.s > 0.12 ? hex(p.c) : ''}</div>`; }).join('')}</div>
<button type="button" class="si-btn si-copy">Copy palette hex codes</button></div>
${fig('rgb', 'RGB channels', 'Base colour per channel, 0 → 1.')}
${fig('lum', 'Lightness', 'Luma of the base colour, dark → light.')}
${fig('hue', 'Hue', 'Weighted by saturation, so greys don’t count.')}
${fig('sat', 'Saturation', 'Grey → fully saturated.')}
${fig('op', 'Opacity', 'Splat count by stored opacity, 0 → 1.')}
${fig('sh', 'View-dependent strength', 'Per-splat SH energy, up to the 99th percentile.')}
<div class="si-card"><h5>Where the view-dependent colour lives</h5><p>Share of total SH energy per band: band 1 is broad shading, bands 2–3 sharper highlights.</p>
<div class="si-bands">${A.bands.slice(0, Math.max(1, Math.min(3, A.deg))).map((b, k) => `<div><span>Band ${k + 1}</span><i style="width:${(b * 100).toFixed(1)}%"></i><em>${(b * 100).toFixed(1)}%</em></div>`).join('')}</div></div>`;
    const cv = (id) => el.querySelector(`canvas[data-c="${id}"]`);
    const draw = () => {
        bars(cv('detail'), s.detailHist, (t) => css(turbo(t)));
        drawMap(cv('map'), A);
        lines(cv('rgb'), [{ d: A.rgb[0], c: '#ff4b4b' }, { d: A.rgb[1], c: '#3ccf5a' }, { d: A.rgb[2], c: '#4b8bff' }]);
        bars(cv('lum'), A.lum, (t) => css([t, t, t]));
        bars(cv('hue'), A.hue, (t, k) => `hsl(${k * 5 + 2.5} 85% 55%)`);
        bars(cv('sat'), A.sat, (t) => `hsl(18 ${t * 100}% 50%)`);
        bars(cv('op'), A.op, () => '#8b8f97');
        bars(cv('sh'), A.shH, (t) => css(turbo(t)));
    };
    el.querySelector('.si-copy').addEventListener('click', async (e) => {
        const t = A.palette.map((p) => `${hex(p.c)} ${(p.s * 100).toFixed(1)}%`).join('\n');
        try { await navigator.clipboard.writeText(t); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Copy blocked'; }
        setTimeout(() => (e.target.textContent = 'Copy palette hex codes'), 1500);
    });
    requestAnimationFrame(draw);
    return draw;
}

export { analyse, renderAnalysis, turbo, css, fmt, esc, hex };
