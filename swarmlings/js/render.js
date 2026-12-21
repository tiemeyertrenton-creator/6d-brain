// 2.5D isometric renderer. World units are cells; z is height (1 z = TH pixels).
(function (G) {
  const TW = 64, TH = 32, ZH = 32, WH = 1.55, FZ = 0.12;
  G.TW = TW; G.TH = TH; G.WH = WH;
  let cv, cx, W = 300, H = 300, DPR = 1, time = 0, lights = [];
  G.cam = { x: 0, y: 0, z: 1 };
  G.fx = { parts: [], burst(x, y, color, n, kind) { if (this.parts.length > 220) return; for (let i = 0; i < n; i++) this.parts.push({ x, y, z: 0.5, vx: G.rnd(-0.6, 0.6), vy: G.rnd(-0.6, 0.6), vz: G.rnd(0.6, 1.6), l: 1, color, kind: kind || 'dot' }); } };
  const rain = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random(), s: G.rnd(0.7, 1.3) }));

  // ---------- projection ----------
  const P = (x, y, z) => [(x - y) * TW / 2, (x + y) * TH / 2 - (z || 0) * ZH];
  G.P = P;
  G.worldToScreen = (x, y, z) => { const [px, py] = P(x, y, z); return [(px - G.cam.x) * G.cam.z + W / 2, (py - G.cam.y) * G.cam.z + H / 2]; };
  G.screenToWorld = (sx, sy, z) => {
    const px = (sx - W / 2) / G.cam.z + G.cam.x, py = (sy - H / 2) / G.cam.z + G.cam.y + (z || 0) * ZH;
    const a = px / (TW / 2), b = py / (TH / 2);
    return { x: (a + b) / 2, y: (b - a) / 2 };
  };

  G.initRender = function (canvas) { cv = canvas; cx = cv.getContext('2d'); G.resize(); };
  G.resize = function () {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    const r = cv.getBoundingClientRect(); W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  };
  G.viewSize = () => ({ W, H });
  G.centerOn = (x, y) => { const [px, py] = P(x, y, 0.4); G.cam.x = px; G.cam.y = py; };
  G.clampCam = () => {
    const N = G.N; G.cam.z = G.clamp(G.cam.z, 0.45, 3.2);
    const [l] = P(0, N), [r] = P(N, 0), [, t] = P(0, 0), [, b] = P(N, N);
    G.cam.x = G.clamp(G.cam.x, l, r); G.cam.y = G.clamp(G.cam.y, t - 60, b);
  };

  // ---------- primitives ----------
  function poly(pts, fill, stroke, lw) {
    cx.beginPath(); cx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) cx.lineTo(pts[i][0], pts[i][1]);
    cx.closePath();
    if (fill) { cx.fillStyle = fill; cx.fill(); }
    if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = lw || 1; cx.stroke(); }
  }
  const shade = (c, f) => G.shade(c, f);
  // a box from (x,y,z) with size w,d,h. Draws its top, +y (left) face and +x (right) face.
  function box(x, y, z, w, d, h, col, opt) {
    opt = opt || {};
    const a = P(x, y + d, z), b = P(x + w, y + d, z), c = P(x + w, y, z);
    const at = P(x, y + d, z + h), bt = P(x + w, y + d, z + h), ct = P(x + w, y, z + h), dt = P(x, y, z + h);
    if (!opt.noLeft) poly([a, b, bt, at], opt.left || shade(col, 0.82), opt.edge, 0.6);
    if (!opt.noRight) poly([b, c, ct, bt], opt.right || shade(col, 0.66), opt.edge, 0.6);
    if (!opt.noTop) poly([at, bt, ct, dt], opt.top || col, opt.edge, 0.6);
  }
  // map (u,v) on a box face to screen. side 'L' = +y face, u along x. side 'R' = +x face, u along y.
  const faceP = (b, side, u, v) => side === 'L' ? P(b.x + u, b.y + b.d + 0.002, b.z + v) : P(b.x + b.w + 0.002, b.y + u, b.z + v);
  function faceRect(b, side, u0, u1, v0, v1, fill, stroke) { poly([faceP(b, side, u0, v0), faceP(b, side, u1, v0), faceP(b, side, u1, v1), faceP(b, side, u0, v1)], fill, stroke); }
  // a vertical plane: side 'N' (y = const, u along x) or 'W' (x = const, u along y), or 'S'/'E' fronts
  const planeP = (pl, u, v) => pl.s === 'N' || pl.s === 'S' ? P(pl.x + u, pl.y, v) : P(pl.x, pl.y + u, v);
  function planeRect(pl, u0, u1, v0, v1, fill, stroke, lw) { poly([planeP(pl, u0, v0), planeP(pl, u1, v0), planeP(pl, u1, v1), planeP(pl, u0, v1)], fill, stroke, lw); }
  function planeEllipse(pl, uc, vc, ru, rv, fill, stroke) { const pts = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; pts.push(planeP(pl, uc + Math.cos(a) * ru, vc + Math.sin(a) * rv)); } poly(pts, fill, stroke); }
  function circleAt(x, y, z, r, fill) { const [sx, sy] = P(x, y, z); cx.beginPath(); cx.arc(sx, sy, r, 0, 7); cx.fillStyle = fill; cx.fill(); }
  function ellAt(x, y, z, rx, ry, fill) { const [sx, sy] = P(x, y, z); cx.beginPath(); cx.ellipse(sx, sy, rx, ry, 0, 0, 7); cx.fillStyle = fill; cx.fill(); }
  function light(x, y, z, r, color, a) { lights.push({ p: P(x, y, z), r, color, a: a || 1 }); }
  function line(p1, p2, col, lw) { cx.beginPath(); cx.moveTo(p1[0], p1[1]); cx.lineTo(p2[0], p2[1]); cx.strokeStyle = col; cx.lineWidth = lw || 1; cx.stroke(); }
  const hash = n => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };

  // ---------- terrain ----------
  const TILE = { 0: '#5fbf5f', 1: '#c9a46c', 2: '#3d8fd6', 3: '#e8d49a', 4: '#b9b2a6', 5: '#5fbf5f', 6: '#6f9e4f' };
  // The ground rarely changes, so when zoomed out it is drawn once into a cached picture.
  let tcache = null, tkey = '';
  function terrainKey() { const t = G.S.map.tiles; let h = G.N; for (let i = 0; i < t.length; i += 1) h = (h * 31 + t[i]) | 0; return h + ':' + G.S.seed; }
  function drawTerrainCached(view) {
    const N = G.N, k = terrainKey();
    if (!tcache || tkey !== k) {
      tkey = k; tcache = tcache || document.createElement('canvas');
      tcache.width = N * TW + 4; tcache.height = N * TH + 1.7 * ZH + 4;
      const real = cx, rt = time; cx = tcache.getContext('2d'); time = 0;
      cx.setTransform(1, 0, 0, 1, N * TW / 2 + 2, 2);
      drawTerrain({ l: -1e9, r: 1e9, t: -1e9, b: 1e9 }, true);
      cx = real; time = rt;
    }
    cx.drawImage(tcache, -N * TW / 2 - 2, -2);
    // water still shimmers live
    const S = G.S;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = G.idx(x, y); if (S.map.tiles[i] !== 2) continue;
      const [sx, sy] = P(x + 0.5, y + 0.5); if (sx < view.l - TW || sx > view.r + TW || sy < view.t - TH || sy > view.b + TH) continue;
      const [a, b] = P(x + 0.3 + Math.sin(time + i) * 0.1, y + 0.5); cx.strokeStyle = '#ffffff40'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(a - 6, b); cx.lineTo(a + 6, b); cx.stroke();
    }
  }
  function drawTerrain(view, still) {
    const S = G.S, N = G.N;
    // island sides
    const dep = 1.6;
    poly([P(0, N, 0), P(N, N, 0), P(N, N, -dep), P(0, N, -dep)], '#6b4a2f');
    poly([P(N, 0, 0), P(N, N, 0), P(N, N, -dep), P(N, 0, -dep)], '#56391f');
    poly([P(0, N, -dep * 0.45), P(N, N, -dep * 0.45), P(N, N, -dep * 0.55), P(0, N, -dep * 0.55)], '#7d5a3a');
    poly([P(N, 0, -dep * 0.45), P(N, N, -dep * 0.45), P(N, N, -dep * 0.55), P(N, 0, -dep * 0.55)], '#654428');
    poly([P(0, N, 0), P(N, N, 0), P(N, N, -0.18), P(0, N, -0.18)], '#3f8f3f');
    poly([P(N, 0, 0), P(N, N, 0), P(N, N, -0.18), P(N, 0, -0.18)], '#357a35');
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [sx, sy] = P(x + 0.5, y + 0.5);
      if (sx < view.l - TW || sx > view.r + TW || sy < view.t - TH || sy > view.b + TH) continue;
      const i = G.idx(x, y), t = S.map.tiles[i], v = hash(i + S.seed);
      let col = TILE[t];
      if (t === 0 || t === 5) col = shade(col, 0.93 + v * 0.14);
      if (t === 1) col = shade(col, 0.94 + v * 0.1);
      if (t === 2 && !still) col = shade(col, 0.95 + Math.sin(time * 1.5 + x * 0.8 + y * 0.5) * 0.05);
      const pts = [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)];
      poly(pts, col);
      if (t === 4) poly(pts, null, '#9e978b', 1);
      if (t === 2 && !still) { const [a, b] = P(x + 0.3 + Math.sin(time + i) * 0.1, y + 0.5); cx.strokeStyle = '#ffffff40'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(a - 6, b); cx.lineTo(a + 6, b); cx.stroke(); }
      if (t === 5) for (let k = 0; k < 4; k++) { const fx = hash(i * 7 + k), fy = hash(i * 13 + k); circleAt(x + 0.15 + fx * 0.7, y + 0.15 + fy * 0.7, 0, 2.2, ['#fff', '#ffd166', '#ff6fae', '#9b5de5'][k]); }
      if (t === 0 && v > 0.7) { const [gx, gy] = P(x + v * 0.8, y + (1 - v) * 0.8); cx.strokeStyle = '#3f9a3f'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(gx - 3, gy); cx.lineTo(gx - 4, gy - 5); cx.moveTo(gx, gy); cx.lineTo(gx, gy - 6); cx.moveTo(gx + 3, gy); cx.lineTo(gx + 4, gy - 5); cx.stroke(); }
    }
  }

  // ---------- world objects ----------
  function drawObj(o) {
    const S = G.S, x = o.x, y = o.y, wind = S.wx.k === 'windy' ? Math.sin(time * 3 + x) * 2.5 : Math.sin(time + x + y) * 0.6;
    ellAt(x + 0.5, y + 0.5, 0, 18, 8, '#0000002a');
    switch (o.type) {
      case 'tree': {
        box(x + 0.42, y + 0.42, 0, 0.16, 0.16, 0.9, '#7a4b2a');
        const g = 0.85 + (o.v || 0.5) * 0.3, [sx, sy] = P(x + 0.5, y + 0.5, 1.35);
        const cols = o.v > 0.6 ? ['#2e7d32', '#43a047', '#66bb6a'] : ['#33691e', '#558b2f', '#7cb342'];
        [[0, 6, 22], [-10, -2, 15], [10, -2, 15], [0, -12, 14]].forEach(([dx, dy, r], k) => { cx.beginPath(); cx.arc(sx + dx * g + wind, sy + dy * g, r * g, 0, 7); cx.fillStyle = cols[k % 3]; cx.fill(); });
        cx.beginPath(); cx.arc(sx - 6 + wind, sy - 10, 6, 0, 7); cx.fillStyle = '#ffffff22'; cx.fill();
        break;
      }
      case 'pine': {
        box(x + 0.44, y + 0.44, 0, 0.12, 0.12, 0.5, '#6d4425');
        const [sx, sy] = P(x + 0.5, y + 0.5, 0.4), g = 0.9 + (o.v || 0.5) * 0.3;
        for (let k = 0; k < 3; k++) { const yy = sy - k * 15 * g, w = (20 - k * 5) * g; poly([[sx - w + wind * k * 0.4, yy], [sx + w + wind * k * 0.4, yy], [sx + wind * (k + 1) * 0.5, yy - 24 * g]], ['#1b5e20', '#2e7d32', '#388e3c'][k]); }
        break;
      }
      case 'bush': {
        const [sx, sy] = P(x + 0.5, y + 0.5, 0.25);
        cx.fillStyle = '#2f8f3a'; cx.beginPath(); cx.arc(sx - 7, sy + 2, 10, 0, 7); cx.arc(sx + 7, sy + 2, 10, 0, 7); cx.arc(sx, sy - 5, 11, 0, 7); cx.fill();
        for (let k = 0; k < o.berries; k++) { const a = k * 1.3 + 0.4; cx.beginPath(); cx.arc(sx + Math.cos(a) * 9, sy - 2 + Math.sin(a) * 6, 2.8, 0, 7); cx.fillStyle = '#e8344e'; cx.fill(); }
        break;
      }
      case 'rock': { const [sx, sy] = P(x + 0.5, y + 0.5, 0.1); poly([[sx - 13, sy + 4], [sx - 9, sy - 7], [sx + 2, sy - 11], [sx + 12, sy - 4], [sx + 13, sy + 5]], '#9aa0a6'); poly([[sx - 9, sy - 7], [sx + 2, sy - 11], [sx + 4, sy - 3], [sx - 4, sy]], '#b8bec4'); break; }
      case 'tower': {
        const hp = S.netHealth;
        box(x + 0.15, y + 0.15, 0, 0.7, 0.7, 0.5, '#5c6770');
        box(x + 0.25, y + 0.25, 0.5, 0.5, 0.5, 2.6, '#8d99ae');
        for (let k = 0; k < 5; k++) box(x + 0.24, y + 0.24, 0.8 + k * 0.48, 0.52, 0.52, 0.06, '#ef476f');
        const top = P(x + 0.5, y + 0.5, 3.1), tip = P(x + 0.5, y + 0.5, 4.0);
        line(top, tip, '#ccc', 2);
        const blink = Math.sin(time * 4) > 0;
        cx.beginPath(); cx.arc(tip[0], tip[1], 3.5, 0, 7); cx.fillStyle = hp > 20 ? (blink ? '#ff3b3b' : '#7a1a1a') : '#333'; cx.fill();
        if (hp > 20 && blink) light(x + 0.5, y + 0.5, 4.0, 40, '255,60,60');
        if (hp > 20) { const p = P(x + 0.5, y + 0.5, 3.1); for (let k = 0; k < 3; k++) { const r = ((time * 30 + k * 18) % 54); cx.beginPath(); cx.arc(p[0], p[1] - 22, r, Math.PI * 1.15, Math.PI * 1.85); cx.strokeStyle = 'rgba(0,240,255,' + (1 - r / 54) * 0.7 + ')'; cx.lineWidth = 2; cx.stroke(); } }
        const b = { x: x + 0.25, y: y + 0.25, z: 0.5, w: 0.5, d: 0.5 };
        faceRect(b, 'L', 0.08, 0.42, 0.15, 0.4, hp > 20 ? '#00f0ff' : '#223');
        break;
      }
      case 'pantry': {
        box(x + 0.1, y + 0.15, 0, 0.8, 0.7, 0.45, '#a0703f');
        const b = { x: x + 0.1, y: y + 0.15, z: 0, w: 0.8, d: 0.7 };
        for (let k = 1; k < 4; k++) faceRect(b, 'L', 0, 0.8, k * 0.11, k * 0.11 + 0.015, '#6b4723');
        const n = Math.min(o.berries, 30);
        for (let k = 0; k < n; k++) { const a = hash(k + 3) * 0.6, bb = hash(k + 9) * 0.5; circleAt(x + 0.2 + a, y + 0.25 + bb, 0.47 + (k / 30) * 0.2, 3, '#e8344e'); }
        break;
      }
      case 'pietable': {
        box(x + 0.15, y + 0.15, 0.4, 0.7, 0.7, 0.07, '#d4a373');
        box(x + 0.2, y + 0.2, 0, 0.06, 0.06, 0.4, '#8b5e34'); box(x + 0.74, y + 0.74, 0, 0.06, 0.06, 0.4, '#8b5e34');
        for (let k = 0; k < o.pies; k++) { const px = x + 0.3 + (k % 3) * 0.2, py = y + 0.3 + Math.floor(k / 3) * 0.2; ellAt(px, py, 0.5, 6, 3.5, '#c47a3d'); ellAt(px, py, 0.53, 4.5, 2.5, '#8e1b3a'); }
        break;
      }
      case 'board': {
        box(x + 0.2, y + 0.42, 0, 0.06, 0.06, 1.1, '#6d4425'); box(x + 0.74, y + 0.42, 0, 0.06, 0.06, 1.1, '#6d4425');
        box(x + 0.15, y + 0.4, 0.55, 0.7, 0.08, 0.6, '#a0703f');
        const b = { x: x + 0.15, y: y + 0.4, z: 0.55, w: 0.7, d: 0.08 };
        ['#fff59d', '#80deea', '#ffab91', '#ce93d8', '#c5e1a5'].forEach((c, k) => faceRect(b, 'L', 0.05 + (k % 3) * 0.22, 0.2 + (k % 3) * 0.22, 0.08 + Math.floor(k / 3) * 0.26, 0.28 + Math.floor(k / 3) * 0.26, c));
        break;
      }
      case 'well': {
        const [sx, sy] = P(x + 0.5, y + 0.5, 0);
        cx.fillStyle = '#8d8d8d'; cx.beginPath(); cx.ellipse(sx, sy - 8, 16, 8, 0, 0, Math.PI); cx.lineTo(sx - 16, sy - 8); cx.ellipse(sx, sy - 8, 16, 8, 0, Math.PI, 0, true); cx.fill();
        cx.fillRect(sx - 16, sy - 16, 32, 8); cx.fillStyle = '#2b5f8a'; cx.beginPath(); cx.ellipse(sx, sy - 16, 13, 6, 0, 0, 7); cx.fill();
        cx.fillStyle = '#6d4425'; cx.fillRect(sx - 15, sy - 46, 3, 30); cx.fillRect(sx + 12, sy - 46, 3, 30);
        poly([[sx - 22, sy - 44], [sx, sy - 58], [sx + 22, sy - 44]], '#b5523b');
        break;
      }
      case 'ruin': {
        box(x + 0.05, y + 0.05, 0, 0.9, 0.9, 0.12, '#8d8d8d');
        box(x + 0.1, y + 0.1, 0.12, 0.18, 0.18, 0.9, '#b0aca4'); box(x + 0.7, y + 0.12, 0.12, 0.18, 0.18, 0.55, '#a8a49c');
        box(x + 0.12, y + 0.7, 0.12, 0.18, 0.18, 0.35, '#9e9a92'); box(x + 0.05, y + 0.08, 1.0, 0.85, 0.22, 0.1, '#bdb8ae');
        if (o.loot > 0) { const pulse = 0.6 + Math.sin(time * 2.5) * 0.3; const [sx, sy] = P(x + 0.55, y + 0.55, 0.3); cx.fillStyle = `rgba(255,209,102,${pulse})`; cx.beginPath(); cx.arc(sx, sy, 5, 0, 7); cx.fill(); light(x + 0.55, y + 0.55, 0.3, 40, '255,209,102', pulse); }
        break;
      }
      case 'shrine': {
        box(x + 0.2, y + 0.2, 0, 0.6, 0.6, 0.35, '#7d7d8a');
        const [sx, sy] = P(x + 0.5, y + 0.5, 0.75), pulse = 0.7 + Math.sin(time * 2) * 0.3;
        poly([[sx, sy - 14], [sx + 9, sy], [sx, sy + 9], [sx - 9, sy]], `rgba(190,120,255,${pulse})`);
        light(x + 0.5, y + 0.5, 0.75, 70 * pulse, '190,120,255', 0.9);
        break;
      }
    }
  }

  // ---------- creatures ----------
  function drawCreature(c, z) {
    const S = G.S, T = c.task, sleeping = T && T.k === 'sleep' && T.ph === 'do', dancing = T && T.k === 'dance' && T.ph === 'do';
    const s = 10 * c.g * ((c.genes && c.genes.size) || 1);
    const bob = c.moving ? Math.abs(Math.sin(time * 10 + c.id)) * 3 : dancing ? Math.abs(Math.sin(time * 8 + c.id)) * 7 : Math.sin(time * 2 + c.id) * 0.8;
    const [sx, sy0] = P(c.x, c.y, z), sy = sy0;
    cx.globalAlpha = Math.max(0, c.alpha);
    cx.beginPath(); cx.ellipse(sx, sy, s * 0.85, s * 0.35, 0, 0, 7); cx.fillStyle = '#00000038'; cx.fill();
    if (G.sel && G.sel.c === c.id) { cx.beginPath(); cx.ellipse(sx, sy, s * 1.5, s * 0.65, 0, 0, 7); cx.strokeStyle = '#ffd166'; cx.lineWidth = 2.5; cx.stroke(); }
    const by = by0(sy, s, bob);
    const hungry = c.h > 85, sat = c.grey ? 6 : hungry ? 28 : 68, lig = c.grey ? 62 : hungry ? 55 : 58;
    if ((c.treat || 0) >= 8) { cx.beginPath(); cx.ellipse(sx, by0(sy, s, bob) - s * 1.9, s * 0.55, s * 0.18, 0, 0, 7); cx.strokeStyle = '#ffe066'; cx.lineWidth = 2; cx.stroke(); }
    const fs = c.moving ? Math.sin(time * 16 + c.id) * 3 : 0;
    cx.fillStyle = G.hsl(c.hue, sat, lig - 22);
    cx.beginPath(); cx.ellipse(sx - s * 0.42 + fs, sy - 2, s * 0.3, s * 0.17, 0, 0, 7); cx.ellipse(sx + s * 0.42 - fs, sy - 2, s * 0.3, s * 0.17, 0, 0, 7); cx.fill();
    const rot = dancing ? Math.sin(time * 8 + c.id) * 0.25 : 0;
    cx.save(); cx.translate(sx, by); cx.rotate(rot);
    const gr = cx.createRadialGradient(-s * 0.3, -s * 0.4, s * 0.1, 0, 0, s * 1.1);
    gr.addColorStop(0, G.hsl(c.hue, sat, lig + 18)); gr.addColorStop(1, G.hsl(c.hue, sat, lig - 8));
    cx.fillStyle = gr; cx.beginPath(); cx.ellipse(0, 0, s, s * 0.92, 0, 0, 7); cx.fill();
    if (c.sick) { cx.fillStyle = `rgba(120,200,60,${0.25 + c.sick * 0.45})`; cx.beginPath(); cx.ellipse(0, 0, s, s * 0.92, 0, 0, 7); cx.fill(); }
    if ((c.treat || 0) <= -6) { cx.strokeStyle = '#3a0d0d'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(-s * 0.5, -s * 0.62); cx.lineTo(-s * 0.1, -s * 0.48); cx.moveTo(s * 0.5, -s * 0.62); cx.lineTo(s * 0.1, -s * 0.48); cx.stroke(); }
    // sprout
    cx.strokeStyle = '#3e8f2a'; cx.lineWidth = Math.max(1.5, s * 0.12); cx.beginPath(); cx.moveTo(0, -s * 0.88); cx.quadraticCurveTo(s * 0.2, -s * 1.3, s * 0.1 * c.dir, -s * 1.45); cx.stroke();
    cx.fillStyle = c.j < 30 ? '#a8a04a' : '#7ed957'; cx.beginPath(); cx.ellipse(s * 0.35 * c.dir, -s * 1.45, s * 0.32, s * 0.15, c.dir * -0.5 + Math.sin(time * 3 + c.id) * 0.15, 0, 7); cx.fill();
    // personality accessory
    acc(c, s);
    // eye
    const ey = -s * 0.15, er = s * 0.44, blink = ((time + c.blink) % 4) < 0.13;
    if (sleeping || blink) { cx.strokeStyle = '#1c2b22'; cx.lineWidth = Math.max(1.5, s * 0.1); cx.beginPath(); cx.arc(0, ey, er * 0.7, 0.15 * Math.PI, 0.85 * Math.PI); cx.stroke(); }
    else {
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(0, ey, er, 0, 7); cx.fill();
      let px = 0, py = 0, pr = er * 0.48;
      if (G.stare > 0) pr = er * 0.62;
      else if (T && T.k === 'pc' && T.ph === 'do') { px = -er * 0.3; py = -er * 0.3; }
      else if (c.path.length) { const wp = c.path[0]; const [wx, wy] = P(wp.x, wp.y); const ddx = wx - sx, ddy = wy - sy, dd = Math.hypot(ddx, ddy) || 1; px = ddx / dd * er * 0.35; py = ddy / dd * er * 0.3; }
      cx.fillStyle = G.stare > 0 ? '#000' : '#1c2b22'; cx.beginPath(); cx.arc(px, ey + py, pr, 0, 7); cx.fill();
      cx.fillStyle = G.stare > 0 ? '#ff6fae' : '#fff'; cx.beginPath(); cx.arc(px - pr * 0.35, ey + py - pr * 0.35, pr * 0.28, 0, 7); cx.fill();
    }
    // mouth
    cx.strokeStyle = '#1c2b22'; cx.lineWidth = Math.max(1.2, s * 0.08); cx.beginPath();
    const my = s * 0.5;
    if (G.stare > 0) { cx.moveTo(-s * 0.18, my); cx.lineTo(s * 0.18, my); }
    else if (c.j > 55) cx.arc(0, my - s * 0.12, s * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (c.j < 30) cx.arc(0, my + s * 0.12, s * 0.18, 1.15 * Math.PI, 1.85 * Math.PI);
    else { cx.moveTo(-s * 0.15, my); cx.lineTo(s * 0.15, my); }
    cx.stroke();
    // carried berries / tools
    const invN = c.inv ? Object.values(c.inv).reduce((a, b) => a + b, 0) : 0;
    if (T && T.k === 'deliver2' && invN) { cx.fillStyle = '#a0703f'; cx.fillRect(-6, -s * 1.5, 12, 8); cx.fillStyle = '#e9c46a'; cx.fillRect(-4, -s * 1.5 - 3, 8, 4); }
    if (T && T.k === 'fish' && T.ph === 'do') { cx.strokeStyle = '#6d4425'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(s * 0.6, -s * 0.2); cx.lineTo(s * 2.4, -s * 1.6); cx.stroke(); cx.strokeStyle = '#ffffffaa'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(s * 2.4, -s * 1.6); cx.lineTo(s * 2.8, s * 0.9 + Math.sin(time * 3) * 2); cx.stroke(); }
    if (T && T.k === 'water2' && T.ph === 'do') { cx.fillStyle = '#6c757d'; cx.fillRect(s * 0.6, -s * 0.4, 8, 6); cx.fillStyle = '#8ecae6'; for (let k = 0; k < 3; k++) { cx.beginPath(); cx.arc(s * 1.4 + k * 2, s * 0.2 + ((time * 20 + k * 4) % 10), 1.4, 0, 7); cx.fill(); } }
    if ((T && T.k === 'harvest2' || T && T.k === 'plant' || T && T.k === 'till') && T.ph === 'do') { cx.save(); cx.translate(s * 0.9, -s * 0.1); cx.rotate(Math.sin(time * 10) * 0.5); cx.fillStyle = '#8b5e34'; cx.fillRect(0, -1.5, s, 3); cx.fillStyle = '#aaa'; cx.fillRect(s * 0.9, -3, 4, 6); cx.restore(); }
    if (c.carry) { cx.fillStyle = '#e8344e'; cx.beginPath(); cx.arc(-3, -s * 1.2, 3, 0, 7); cx.arc(3, -s * 1.15, 3, 0, 7); cx.fill(); }
    if (T && T.ph === 'do' && (T.k === 'build' || T.k === 'paint')) {
      const sw = Math.sin(time * 12) * 0.6;
      cx.save(); cx.translate(s * 0.9, -s * 0.1); cx.rotate(sw);
      cx.fillStyle = '#8b5e34'; cx.fillRect(0, -1.5, s * 0.9, 3);
      cx.fillStyle = T.k === 'build' ? '#999' : G.pick(['#f15bb5', '#00bbf9']); cx.fillRect(s * 0.8, -4, 5, 8); cx.restore();
    }
    cx.restore();
    if (sleeping && Math.floor(time * 1.5 + c.id) % 3 === 0) { cx.fillStyle = '#fff'; cx.font = 'bold 11px Fredoka'; cx.fillText('z', sx + s, by - s - ((time * 10 + c.id * 7) % 10)); }
    cx.globalAlpha = 1;
  }
  function by0(sy, s, bob) { return sy - s * 0.95 - bob; }
  function acc(c, s) {
    switch (c.pers) {
      case 'gamer': cx.strokeStyle = '#222'; cx.lineWidth = 2; cx.beginPath(); cx.arc(0, -s * 0.2, s * 0.98, Math.PI * 1.05, Math.PI * 1.95); cx.stroke(); cx.fillStyle = '#00f0ff'; cx.fillRect(-s * 1.05, -s * 0.35, 4, 7); cx.fillRect(s * 1.05 - 4, -s * 0.35, 4, 7); break;
      case 'coder': cx.strokeStyle = '#222'; cx.lineWidth = 1.5; cx.strokeRect(-s * 0.55, -s * 0.5, s * 1.1, s * 0.7); break;
      case 'artist': cx.fillStyle = '#e63946'; cx.beginPath(); cx.ellipse(-s * 0.1, -s * 0.85, s * 0.55, s * 0.2, -0.3, 0, 7); cx.fill(); break;
      case 'chef': cx.fillStyle = '#fff'; cx.fillRect(-s * 0.4, -s * 1.25, s * 0.8, s * 0.4); cx.beginPath(); cx.arc(0, -s * 1.3, s * 0.45, 0, 7); cx.fill(); break;
      case 'explorer': cx.fillStyle = '#c8a165'; cx.beginPath(); cx.ellipse(0, -s * 0.8, s * 0.95, s * 0.22, 0, 0, 7); cx.fill(); cx.fillRect(-s * 0.45, -s * 1.15, s * 0.9, s * 0.38); break;
      case 'mystic': cx.fillStyle = '#5a189a'; cx.beginPath(); cx.moveTo(-s * 0.6, -s * 0.75); cx.lineTo(0, -s * 1.9); cx.lineTo(s * 0.6, -s * 0.75); cx.fill(); cx.fillStyle = '#ffd166'; cx.beginPath(); cx.arc(0, -s * 1.2, 2, 0, 7); cx.fill(); break;
      case 'musician': cx.fillStyle = '#222'; cx.beginPath(); cx.arc(-s * 0.95, -s * 0.15, 3.5, 0, 7); cx.arc(s * 0.95, -s * 0.15, 3.5, 0, 7); cx.fill(); break;
      case 'sleepy': cx.fillStyle = '#9381ff'; cx.beginPath(); cx.moveTo(-s * 0.6, -s * 0.7); cx.quadraticCurveTo(s * 0.4, -s * 1.6, s * 0.9, -s * 0.9); cx.lineTo(s * 0.4, -s * 0.7); cx.fill(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(s * 0.9, -s * 0.9, 2.5, 0, 7); cx.fill(); break;
      case 'prankster': cx.fillStyle = '#ffbe0b'; cx.beginPath(); cx.moveTo(-s * 0.5, -s * 0.8); cx.lineTo(-s * 0.2, -s * 1.5); cx.lineTo(0, -s * 0.85); cx.lineTo(s * 0.2, -s * 1.5); cx.lineTo(s * 0.5, -s * 0.8); cx.fill(); break;
      case 'athlete': cx.fillStyle = '#e63946'; cx.fillRect(-s * 0.95, -s * 0.7, s * 1.9, s * 0.18); break;
      case 'bookworm': cx.strokeStyle = '#222'; cx.lineWidth = 1.4; cx.beginPath(); cx.arc(-s * 0.18, -s * 0.15, s * 0.22, 0, 7); cx.stroke(); break;
      case 'gardener': cx.fillStyle = '#ffd166'; cx.beginPath(); cx.arc(-s * 0.5, -s * 0.75, 3.5, 0, 7); cx.fill(); break;
    }
  }

  // ---------- furniture ----------
  function itemBox(h, it) {
    const p = G.itemPos(h, it);
    const big = it.len === 2;
    const w = big && it.axis === 'x' ? 0.9 : 0.42, d = big && it.axis === 'y' ? 0.9 : 0.42;
    return { x: p.x - w / 2, y: p.y - d / 2, z: FZ, w, d, cx: p.x, cy: p.y };
  }
  function drawItem(h, it, inUse) {
    const b = itemBox(h, it), c = it.c, t = it.t, X = b.x, Y = b.y, Z = FZ;
    const side = it.axis === 'y' ? 'R' : 'L'; // the face that looks into the room
    const along = side === 'L' ? b.w : b.d;
    switch (t) {
      case 'bed': case 'big_bed': {
        const big = t === 'big_bed';
        box(X, Y, Z, b.w, b.d, 0.16, '#8b5e34');
        box(X + 0.02, Y + 0.02, Z + 0.16, b.w - 0.04, b.d - 0.04, big ? 0.16 : 0.09, '#f5f5f5');
        const bx = side === 'L' ? { x: X + b.w * 0.35, y: Y + 0.02, w: b.w * 0.63, d: b.d - 0.04 } : { x: X + 0.02, y: Y + b.d * 0.35, w: b.w - 0.04, d: b.d * 0.63 };
        box(bx.x, bx.y, Z + (big ? 0.32 : 0.25), bx.w, bx.d, 0.04, big ? '#cddafd' : c);
        if (side === 'L') { box(X + 0.05, Y + 0.06, Z + (big ? 0.32 : 0.25), 0.18, b.d - 0.12, 0.07, '#fff'); box(X - 0.02, Y, Z, 0.05, b.d, 0.55, '#6d4425'); }
        else { box(X + 0.06, Y + 0.05, Z + (big ? 0.32 : 0.25), b.w - 0.12, 0.18, 0.07, '#fff'); box(X, Y - 0.02, Z, b.w, 0.05, 0.55, '#6d4425'); }
        if (big) { for (let k = 0; k < 3; k++) circleAt(X + 0.2 + k * 0.08, Y + 0.2, Z + 0.45, 6, '#ffffffcc'); }
        break;
      }
      case 'battlestation': case 'triple_desk': case 'desk_pc': case 'laptop_desk': case 'crt': {
        const dz = 0.42;
        box(X, Y, Z + dz, b.w, b.d, 0.05, t === 'battlestation' ? '#1a1a1a' : t === 'crt' ? '#a0703f' : '#c49a6c');
        box(X + 0.03, Y + 0.03, Z, 0.05, 0.05, dz, '#555'); box(X + b.w - 0.08, Y + b.d - 0.08, Z, 0.05, 0.05, dz, '#555');
        const on = inUse || G.S.netHealth > 20 && Math.sin(time * 0.7 + it.seed * 10) > 0.6;
        const n = t === 'triple_desk' || t === 'battlestation' ? 3 : 1;
        for (let k = 0; k < n; k++) {
          const u = along / (n + 1) * (k + 1);
          const mw = t === 'crt' ? 0.3 : t === 'laptop_desk' ? 0.22 : 0.24, mh = t === 'crt' ? 0.26 : t === 'laptop_desk' ? 0.15 : 0.2;
          let m;
          if (side === 'L') m = { x: X + u - mw / 2, y: Y + 0.04, z: Z + dz + 0.05, w: mw, d: t === 'crt' ? 0.22 : 0.03 };
          else m = { x: X + 0.04, y: Y + u - mw / 2, z: Z + dz + 0.05, w: t === 'crt' ? 0.22 : 0.03, d: mw };
          box(m.x, m.y, m.z + 0.04, m.w, m.d, mh, t === 'crt' ? '#e8e2d0' : '#222');
          const scr = { x: m.x, y: m.y, z: m.z + 0.04, w: m.w, d: m.d };
          const glow = on ? (t === 'battlestation' ? G.hsl((time * 60 + k * 90) % 360, 80, 60) : t === 'crt' ? '#7CFC00' : '#7fdcff') : '#1d2733';
          faceRect(scr, side, 0.02, mw - 0.02, 0.02, mh - 0.02, glow);
          if (on) {
            for (let l = 0; l < 3; l++) { const lw = (0.3 + hash(l + Math.floor(time * 2) + k * 9) * 0.6) * (mw - 0.06); faceRect(scr, side, 0.03, 0.03 + lw, mh - 0.06 - l * 0.045, mh - 0.04 - l * 0.045, '#ffffffaa'); }
            light(b.cx, b.cy, Z + dz + 0.2, 34, t === 'battlestation' ? '180,80,255' : '120,220,255', 0.7);
          }
          box(m.x + (side === 'L' ? mw / 2 - 0.02 : 0), m.y + (side === 'R' ? mw / 2 - 0.02 : 0), m.z, 0.04, 0.04, 0.05, '#333');
        }
        if (t === 'battlestation') { box(side === 'L' ? X + b.w - 0.16 : X + 0.05, side === 'L' ? Y + 0.06 : Y + b.d - 0.16, Z, 0.12, 0.25, 0.32, '#111'); const hue = (time * 80) % 360; faceRect({ x: X, y: Y, z: Z + dz - 0.03, w: b.w, d: b.d }, side, 0, along, 0, 0.025, G.hsl(hue, 90, 60)); }
        if (t === 'triple_desk') { box(side === 'L' ? X + 0.08 : X + 0.06, side === 'L' ? Y + 0.06 : Y + 0.08, Z, 0.12, 0.12, 0.6, '#2b2d42'); }
        // keyboard + chair
        const kb = side === 'L' ? [X + along / 2 - 0.12, Y + b.d - 0.2] : [X + b.w - 0.2, Y + along / 2 - 0.12];
        box(kb[0], kb[1], Z + dz + 0.05, side === 'L' ? 0.24 : 0.08, side === 'L' ? 0.08 : 0.24, 0.02, '#ddd');
        const ch = side === 'L' ? [X + along / 2 - 0.1, Y + b.d + 0.12] : [X + b.w + 0.12, Y + along / 2 - 0.1];
        box(ch[0], ch[1], Z + 0.22, 0.2, 0.2, 0.05, t === 'battlestation' ? '#e63946' : '#3d405b');
        box(ch[0] + 0.08, ch[1] + 0.08, Z, 0.04, 0.04, 0.22, '#444');
        break;
      }
      case 'server_rack': {
        box(X + 0.04, Y + 0.04, Z, b.w - 0.08, b.d - 0.08, 1.1, '#1f2933');
        const r = { x: X + 0.04, y: Y + 0.04, z: Z, w: b.w - 0.08, d: b.d - 0.08 };
        for (let k = 0; k < 6; k++) { faceRect(r, 'L', 0.03, 0.3, 0.1 + k * 0.16, 0.2 + k * 0.16, '#2d3a45'); const on = Math.sin(time * 6 + k * 2 + it.seed * 20) > 0; faceRect(r, 'L', 0.25, 0.3, 0.13 + k * 0.16, 0.17 + k * 0.16, on ? '#4ade80' : '#14532d'); }
        light(b.cx, b.cy, Z + 0.6, 26, '74,222,128', 0.5);
        break;
      }
      case 'bookshelf': {
        box(X, Y, Z, b.w, b.d, 1.05, '#7f5539');
        const bs = { x: X, y: Y, z: Z, w: b.w, d: b.d };
        for (let row = 0; row < 4; row++) {
          let u = 0.04;
          while (u < along - 0.06) { const bw = 0.035 + hash(Math.floor(u * 100) + row * 31 + it.seed * 1000) * 0.04; const bh = 0.15 + hash(Math.floor(u * 77) + row) * 0.07; faceRect(bs, side, u, u + bw, 0.06 + row * 0.25, 0.06 + row * 0.25 + bh, ['#e63946', '#457b9d', '#e9c46a', '#2a9d8f', '#f4a261', '#6d597a'][Math.floor(hash(Math.floor(u * 300) + row) * 6)]); u += bw + 0.01; }
          faceRect(bs, side, 0, along, 0.04 + row * 0.25, 0.06 + row * 0.25, '#5c3d24');
        }
        break;
      }
      case 'plant': case 'big_plant': case 'herbs': {
        const big = t === 'big_plant';
        box(X + 0.12, Y + 0.12, Z, 0.18, 0.18, 0.18, t === 'herbs' ? '#c97b4a' : c);
        const [sx, sy] = P(b.cx, b.cy, Z + (big ? 0.6 : 0.3));
        const leaves = big ? 7 : 5;
        for (let k = 0; k < leaves; k++) { const a = k / leaves * Math.PI * 2 + Math.sin(time + it.seed * 9) * 0.1; cx.beginPath(); cx.ellipse(sx + Math.cos(a) * (big ? 9 : 5), sy + Math.sin(a) * (big ? 6 : 3) - (big ? 6 : 2), big ? 8 : 5, big ? 4 : 3, a, 0, 7); cx.fillStyle = k % 2 ? '#2e7d32' : '#43a047'; cx.fill(); }
        if (big) line(P(b.cx, b.cy, Z + 0.18), [sx, sy], '#3e6b2a', 2);
        break;
      }
      case 'planter': box(X + 0.02, Y + 0.08, Z, 0.38, 0.26, 0.14, '#8d6e63'); for (let k = 0; k < 4; k++) circleAt(X + 0.08 + k * 0.08, Y + 0.2, Z + 0.2, 3, '#7ed957'); break;
      case 'easel': {
        const top = P(b.cx, b.cy, Z + 0.9);
        line(P(X + 0.05, b.cy, Z), top, '#8b5e34', 2); line(P(X + 0.37, b.cy, Z), top, '#8b5e34', 2); line(P(b.cx, Y + 0.05, Z), top, '#8b5e34', 2);
        const cv2 = { s: 'N', x: X + 0.05, y: b.cy + 0.05 };
        planeRect(cv2, 0, 0.34, Z + 0.4, Z + 0.82, '#fffdf5', '#8b5e34', 1.5);
        for (let k = 0; k < 4; k++) planeEllipse(cv2, 0.06 + hash(k + it.seed * 50) * 0.22, Z + 0.48 + hash(k * 3 + it.seed * 40) * 0.26, 0.05, 0.05, ['#f15bb5', '#00bbf9', '#fee440', '#00f5d4'][k]);
        break;
      }
      case 'piano': {
        box(X, Y, Z, b.w, b.d, 0.5, '#111');
        const pb = { x: X, y: Y, z: Z, w: b.w, d: b.d };
        faceRect(pb, side, 0.03, along - 0.03, 0.28, 0.36, '#f5f5f5');
        for (let k = 0; k < 10; k++) faceRect(pb, side, 0.06 + k * (along - 0.12) / 10, 0.08 + k * (along - 0.12) / 10, 0.31, 0.36, '#111');
        if (side === 'L') box(X, Y, Z + 0.5, b.w, 0.12, 0.35, '#1b1b1b'); else box(X, Y, Z + 0.5, 0.12, b.d, 0.35, '#1b1b1b');
        break;
      }
      case 'guitar': {
        const [sx, sy] = P(b.cx, b.cy, Z);
        cx.save(); cx.translate(sx, sy - 4); cx.rotate(-0.25);
        cx.fillStyle = '#c0392b'; cx.beginPath(); cx.ellipse(0, -9, 7, 9, 0, 0, 7); cx.fill(); cx.beginPath(); cx.ellipse(0, -21, 5, 6, 0, 0, 7); cx.fill();
        cx.fillStyle = '#222'; cx.beginPath(); cx.arc(0, -13, 2.4, 0, 7); cx.fill(); cx.fillStyle = '#6d4425'; cx.fillRect(-1.5, -44, 3, 22); cx.restore();
        break;
      }
      case 'drums': { for (const [dx, dy, r] of [[0.1, 0.1, 7], [0.3, 0.12, 6], [0.2, 0.3, 9]]) { const [sx, sy] = P(X + dx, Y + dy, Z + 0.25); cx.fillStyle = '#e63946'; cx.fillRect(sx - r, sy, r * 2, 8); cx.beginPath(); cx.ellipse(sx, sy, r, r * 0.5, 0, 0, 7); cx.fillStyle = '#eee'; cx.fill(); } break; }
      case 'speaker': { box(X + 0.08, Y + 0.08, Z, 0.26, 0.26, 0.6, '#222'); const sb = { x: X + 0.08, y: Y + 0.08, z: Z, w: 0.26, d: 0.26 }; const pump = 1 + (G.S.party ? Math.abs(Math.sin(time * 10)) * 0.3 : 0); for (const [v, r] of [[0.42, 0.07], [0.18, 0.09]]) { const pl = { s: 'S', x: sb.x, y: sb.y + sb.d + 0.002 }; planeEllipse(pl, 0.13, Z + v, r * pump, r * pump, '#555', '#111'); } break; }
      case 'records': { box(X + 0.05, Y + 0.05, Z, 0.32, 0.32, 0.35, '#6d4425'); ellAt(b.cx, b.cy, Z + 0.37, 9, 4.5, '#111'); const [sx, sy] = P(b.cx, b.cy, Z + 0.38); line([sx, sy], [sx + Math.cos(time * 4) * 7, sy + Math.sin(time * 4) * 3], '#e63946', 1.5); break; }
      case 'fridge': { box(X + 0.03, Y + 0.03, Z, b.w - 0.06, b.d - 0.06, 1.05, c === '#3d405b' ? '#e9ecef' : '#f1f3f5'); const fb = { x: X + 0.03, y: Y + 0.03, z: Z, w: b.w - 0.06, d: b.d - 0.06 }; faceRect(fb, side, 0.02, 0.34, 0.62, 0.635, '#adb5bd'); faceRect(fb, side, 0.28, 0.3, 0.7, 0.9, '#868e96'); faceRect(fb, side, 0.06, 0.12, 0.8, 0.86, c); break; }
      case 'stove': { box(X + 0.02, Y + 0.02, Z, b.w - 0.04, b.d - 0.04, 0.48, '#343a40'); for (const [dx, dy] of [[0.12, 0.12], [0.28, 0.12], [0.12, 0.28], [0.28, 0.28]]) ellAt(X + dx, Y + dy, Z + 0.49, 4, 2, inUse || Math.sin(time + it.seed) > 0 ? '#ff6b35' : '#555'); box(X + 0.08, Y + 0.08, Z + 0.49, 0.14, 0.14, 0.12, '#adb5bd'); light(b.cx, b.cy, Z + 0.5, 22, '255,107,53', 0.5); break; }
      case 'table': { box(X, Y, Z + 0.38, b.w, b.d, 0.05, '#b08968'); box(X + 0.04, Y + 0.04, Z, 0.05, 0.05, 0.38, '#7f5539'); box(X + b.w - 0.09, Y + b.d - 0.09, Z, 0.05, 0.05, 0.38, '#7f5539'); box(X + b.w - 0.09, Y + 0.04, Z, 0.05, 0.05, 0.38, '#7f5539'); box(X + 0.04, Y + b.d - 0.09, Z, 0.05, 0.05, 0.38, '#7f5539'); ellAt(b.cx, b.cy, Z + 0.45, 7, 3.5, '#c47a3d'); ellAt(b.cx, b.cy, Z + 0.47, 5, 2.5, '#8e1b3a'); break; }
      case 'armchair': case 'couch': {
        const L = t === 'couch';
        box(X, Y, Z, b.w, b.d, 0.22, c);
        if (side === 'L') box(X, Y, Z + 0.22, b.w, 0.12, 0.3, shade(c, 0.9)); else box(X, Y, Z + 0.22, 0.12, b.d, 0.3, shade(c, 0.9));
        if (side === 'L') { box(X, Y, Z + 0.22, 0.08, b.d, 0.14, shade(c, 0.85)); box(X + b.w - 0.08, Y, Z + 0.22, 0.08, b.d, 0.14, shade(c, 0.85)); }
        else { box(X, Y, Z + 0.22, b.w, 0.08, 0.14, shade(c, 0.85)); box(X, Y + b.d - 0.08, Z + 0.22, b.w, 0.08, 0.14, shade(c, 0.85)); }
        if (L) circleAt(b.cx, b.cy, Z + 0.32, 4, '#ffd166');
        break;
      }
      case 'beanbag': { const [sx, sy] = P(b.cx, b.cy, Z); cx.beginPath(); cx.ellipse(sx, sy - 7, 14, 10, 0, 0, 7); cx.fillStyle = c; cx.fill(); cx.beginPath(); cx.ellipse(sx - 3, sy - 11, 7, 4, 0, 0, 7); cx.fillStyle = '#ffffff30'; cx.fill(); break; }
      case 'console': {
        box(X + 0.02, Y + 0.02, Z, 0.38, 0.38, 0.2, '#3d405b');
        const tv = side === 'L' ? { x: X + 0.04, y: Y + 0.06, z: Z + 0.2, w: 0.34, d: 0.03 } : { x: X + 0.06, y: Y + 0.04, z: Z + 0.2, w: 0.03, d: 0.34 };
        box(tv.x, tv.y, tv.z, tv.w, tv.d, 0.24, '#111');
        const on = inUse || Math.sin(time * 0.5 + it.seed * 7) > 0;
        faceRect(tv, side, 0.02, 0.32, 0.02, 0.22, on ? G.hsl((time * 40) % 360, 70, 55) : '#1d2733');
        if (on) light(b.cx, b.cy, Z + 0.35, 30, '150,150,255', 0.6);
        box(X + 0.15, Y + 0.25, Z + 0.2, 0.1, 0.07, 0.03, '#eee');
        break;
      }
      case 'lamp': { line(P(b.cx, b.cy, Z), P(b.cx, b.cy, Z + 0.8), '#555', 2); box(b.cx - 0.1, b.cy - 0.1, Z + 0.78, 0.2, 0.2, 0.15, '#ffe8a3'); light(b.cx, b.cy, Z + 0.75, 50, '255,220,150', 0.9); break; }
      case 'lava_lamp': { box(b.cx - 0.05, b.cy - 0.05, Z, 0.1, 0.1, 0.06, '#666'); const [sx, sy] = P(b.cx, b.cy, Z + 0.06); cx.fillStyle = c + 'aa'; cx.beginPath(); cx.ellipse(sx, sy - 10, 5, 11, 0, 0, 7); cx.fill(); for (let k = 0; k < 2; k++) { cx.beginPath(); cx.arc(sx, sy - 6 - ((time * 6 + k * 9) % 14), 2.4, 0, 7); cx.fillStyle = '#ffffffcc'; cx.fill(); } light(b.cx, b.cy, Z + 0.3, 30, '255,111,174', 0.7); break; }
      case 'nightlight': { const [sx, sy] = P(b.cx, b.cy, Z + 0.15); cx.fillStyle = '#fff3b0'; star(sx, sy, 6); light(b.cx, b.cy, Z + 0.15, 40, '255,240,170', 0.8); break; }
      case 'candles': { for (let k = 0; k < 3; k++) { const px = X + 0.12 + k * 0.09, py = Y + 0.18 + (k % 2) * 0.08; box(px, py, Z, 0.04, 0.04, 0.12 + k * 0.04, '#fffbe6'); const [fx, fy] = P(px + 0.02, py + 0.02, Z + 0.15 + k * 0.04); cx.beginPath(); cx.ellipse(fx, fy - 2 + Math.sin(time * 9 + k) * 0.6, 1.8, 3.2, 0, 0, 7); cx.fillStyle = '#ffb703'; cx.fill(); } light(b.cx, b.cy, Z + 0.25, 40, '255,183,3', 0.8); break; }
      case 'aquarium': {
        box(X, Y, Z, b.w, b.d, 0.35, '#5c4033');
        box(X + 0.02, Y + 0.02, Z + 0.35, b.w - 0.04, b.d - 0.04, 0.32, '#4fc3f7', { left: '#4fc3f799', right: '#29b6f699', top: '#b3e5fc88' });
        for (let k = 0; k < 3; k++) { const u = (Math.sin(time * 0.8 + k * 2 + it.seed * 9) + 1) / 2; const fx = side === 'L' ? X + 0.1 + u * (b.w - 0.2) : b.cx, fy = side === 'L' ? b.cy : Y + 0.1 + u * (b.d - 0.2); circleAt(fx, fy, Z + 0.45 + k * 0.06, 2.6, ['#ff9f1c', '#ffbf69', '#e71d36'][k]); }
        light(b.cx, b.cy, Z + 0.5, 34, '79,195,247', 0.5);
        break;
      }
      case 'telescope': { const base = P(b.cx, b.cy, Z); line([base[0] - 8, base[1]], P(b.cx, b.cy, Z + 0.5), '#555', 2); line([base[0] + 8, base[1]], P(b.cx, b.cy, Z + 0.5), '#555', 2); const tp = P(b.cx, b.cy, Z + 0.5); line([tp[0] - 10, tp[1] + 6], [tp[0] + 14, tp[1] - 12], '#c9a227', 6); break; }
      case 'globe': { box(b.cx - 0.08, b.cy - 0.08, Z, 0.16, 0.16, 0.25, '#6d4425'); const [sx, sy] = P(b.cx, b.cy, Z + 0.45); cx.beginPath(); cx.arc(sx, sy, 8, 0, 7); cx.fillStyle = '#4ea8de'; cx.fill(); cx.beginPath(); cx.ellipse(sx + Math.sin(time) * 3, sy - 1, 4, 3, 0, 0, 7); cx.fillStyle = '#80b918'; cx.fill(); break; }
      case 'trophy': { box(b.cx - 0.07, b.cy - 0.07, Z, 0.14, 0.14, 0.12, '#6d4425'); const [sx, sy] = P(b.cx, b.cy, Z + 0.12); cx.fillStyle = '#ffd166'; cx.beginPath(); cx.moveTo(sx - 7, sy - 16); cx.lineTo(sx + 7, sy - 16); cx.lineTo(sx + 3, sy - 6); cx.lineTo(sx + 2, sy); cx.lineTo(sx - 2, sy); cx.lineTo(sx - 3, sy - 6); cx.fill(); break; }
      case 'crystal_ball': { box(b.cx - 0.09, b.cy - 0.09, Z, 0.18, 0.18, 0.3, '#3c096c'); const [sx, sy] = P(b.cx, b.cy, Z + 0.45); const g = cx.createRadialGradient(sx - 3, sy - 3, 1, sx, sy, 10); g.addColorStop(0, '#fff'); g.addColorStop(1, '#b56cff'); cx.beginPath(); cx.arc(sx, sy, 9, 0, 7); cx.fillStyle = g; cx.fill(); light(b.cx, b.cy, Z + 0.45, 44, '181,108,255', 0.8 + Math.sin(time * 2) * 0.2); break; }
      case 'crystals': { const [sx, sy] = P(b.cx, b.cy, Z); for (let k = 0; k < 3; k++) { const ox = (k - 1) * 6, hh = 12 + k * 4; poly([[sx + ox - 3, sy], [sx + ox, sy - hh], [sx + ox + 3, sy]], ['#c77dff', '#72efdd', '#e0aaff'][k]); } light(b.cx, b.cy, Z + 0.2, 28, '199,125,255', 0.6); break; }
      case 'weights': { const p1 = P(X + 0.08, b.cy, Z + 0.08), p2 = P(X + 0.36, b.cy, Z + 0.08); line(p1, p2, '#888', 3); for (const p of [p1, p2]) { cx.beginPath(); cx.ellipse(p[0], p[1], 4, 7, 0, 0, 7); cx.fillStyle = '#333'; cx.fill(); } break; }
      case 'treadmill': { box(X, Y, Z, b.w, b.d, 0.08, '#333'); box(X + 0.03, Y + 0.03, Z + 0.08, b.w - 0.06, b.d - 0.06, 0.02, '#555'); if (side === 'L') { line(P(X + 0.1, Y + 0.05, Z), P(X + 0.1, Y + 0.05, Z + 0.6), '#999', 2); line(P(X + 0.1, Y + 0.05, Z + 0.6), P(X + 0.1, Y + b.d - 0.05, Z + 0.6), '#999', 2); } else { line(P(X + 0.05, Y + 0.1, Z), P(X + 0.05, Y + 0.1, Z + 0.6), '#999', 2); line(P(X + 0.05, Y + 0.1, Z + 0.6), P(X + b.w - 0.05, Y + 0.1, Z + 0.6), '#999', 2); } break; }
      case 'arcade': {
        box(X + 0.04, Y + 0.04, Z, b.w - 0.08, b.d - 0.08, 1.0, c);
        const ab = { x: X + 0.04, y: Y + 0.04, z: Z, w: b.w - 0.08, d: b.d - 0.08 };
        faceRect(ab, side, 0.04, 0.3, 0.5, 0.78, G.hsl((time * 90) % 360, 80, 55));
        faceRect(ab, side, 0.02, 0.32, 0.86, 0.96, '#ffd166');
        faceRect(ab, side, 0.06, 0.12, 0.38, 0.44, '#e63946');
        light(b.cx, b.cy, Z + 0.7, 36, '255,100,200', 0.7);
        break;
      }
      case 'jack_box': { box(b.cx - 0.1, b.cy - 0.1, Z, 0.2, 0.2, 0.2, '#e63946'); const [sx, sy] = P(b.cx, b.cy, Z + 0.2); const up = Math.max(0, Math.sin(time * 1.3 + it.seed * 5)) * 14; line([sx, sy], [sx, sy - up], '#999', 1.5); cx.beginPath(); cx.arc(sx, sy - up - 4, 5, 0, 7); cx.fillStyle = '#ffd166'; cx.fill(); break; }
      case 'robot': { box(b.cx - 0.08, b.cy - 0.08, Z, 0.16, 0.16, 0.2, '#adb5bd'); box(b.cx - 0.06, b.cy - 0.06, Z + 0.2, 0.12, 0.12, 0.12, '#ced4da'); const [sx, sy] = P(b.cx, b.cy + 0.07, Z + 0.27); cx.beginPath(); cx.arc(sx, sy, 2, 0, 7); cx.fillStyle = Math.sin(time * 3) > 0 ? '#ff3b3b' : '#4ade80'; cx.fill(); break; }
      case 'sculpture': { box(b.cx - 0.1, b.cy - 0.1, Z, 0.2, 0.2, 0.3, '#e9ecef'); const [sx, sy] = P(b.cx, b.cy, Z + 0.3); cx.beginPath(); cx.moveTo(sx - 6, sy); cx.bezierCurveTo(sx - 12, sy - 18, sx + 12, sy - 8, sx + 2, sy - 26); cx.strokeStyle = c; cx.lineWidth = 4; cx.stroke(); break; }
      case 'paint_pots': { ['#f15bb5', '#00bbf9', '#fee440'].forEach((col, k) => { box(X + 0.08 + k * 0.1, Y + 0.18, Z, 0.08, 0.08, 0.08, col); }); break; }
      case 'watering': { box(b.cx - 0.07, b.cy - 0.05, Z, 0.14, 0.1, 0.12, '#6c757d'); line(P(b.cx + 0.07, b.cy, Z + 0.08), P(b.cx + 0.18, b.cy, Z + 0.16), '#6c757d', 2); break; }
      case 'tea': case 'mug': { box(b.cx - 0.1, b.cy - 0.1, Z, 0.2, 0.2, 0.25, '#b08968'); circleAt(b.cx - 0.03, b.cy, Z + 0.29, 3, '#fff'); circleAt(b.cx + 0.05, b.cy + 0.03, Z + 0.29, 3, t === 'mug' ? c : '#fff'); const [sx, sy] = P(b.cx, b.cy, Z + 0.35); cx.strokeStyle = '#ffffff66'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(sx, sy); cx.quadraticCurveTo(sx + 3 * Math.sin(time * 2), sy - 6, sx, sy - 11); cx.stroke(); break; }
      case 'cat': { const u = Math.sin(time * 0.6 + it.seed * 9) * 0.12; const [sx, sy] = P(b.cx + u, b.cy - u, Z); cx.beginPath(); cx.ellipse(sx, sy - 4, 7, 5, 0, 0, 7); cx.fillStyle = '#2b9348'; cx.fill(); cx.beginPath(); cx.arc(sx + 6, sy - 5, 3, 0, 7); cx.fillStyle = '#1b4332'; cx.fill(); line([sx - 3, sy - 8], [sx - 3, sy - 1], '#1b4332', 1); break; }
      case 'pillow': { const [sx, sy] = P(b.cx, b.cy, Z); ['#ffc8dd', '#bde0fe', '#cdb4db', '#fff'].forEach((col, k) => { cx.beginPath(); cx.ellipse(sx + (k % 2 ? 5 : -5), sy - 4 - k * 4, 9, 5, 0, 0, 7); cx.fillStyle = col; cx.fill(); }); break; }
      case 'pie': { box(b.cx - 0.08, b.cy - 0.08, Z, 0.16, 0.16, 0.25, '#e9ecef'); ellAt(b.cx, b.cy, Z + 0.28, 7, 3.5, '#c47a3d'); ellAt(b.cx, b.cy, Z + 0.3, 5, 2.5, '#8e1b3a'); break; }
      case 'tent': { const a = P(X, Y + b.d, Z), bb = P(X + b.w, Y + b.d, Z), top = side === 'L' ? P(X + b.w / 2, Y + b.d / 2, Z + 0.55) : P(X + b.w / 2, Y + b.d / 2, Z + 0.55), r = P(X + b.w, Y, Z); poly([a, bb, top], '#bc6c25'); poly([bb, r, top], '#99582a'); break; }
      case 'fossil': { box(b.cx - 0.12, b.cy - 0.08, Z, 0.24, 0.16, 0.18, '#d6ccc2'); const [sx, sy] = P(b.cx, b.cy + 0.08, Z + 0.09); cx.strokeStyle = '#7f5539'; cx.lineWidth = 1.5; cx.beginPath(); for (let a = 0; a < 12; a += 0.4) cx.lineTo(sx + Math.cos(a) * a * 0.5, sy + Math.sin(a) * a * 0.35); cx.stroke(); break; }
      default: box(X + 0.1, Y + 0.1, Z, 0.22, 0.22, 0.22, c);
    }
  }
  function star(x, y, r) { cx.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; cx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } cx.closePath(); cx.fill(); }

  // wall decorations on the two back walls
  function drawWallItem(h, it) {
    const pl = it.wall === 'N' ? { s: 'N', x: h.x, y: h.y + 0.001 } : { s: 'W', x: h.x + 0.001, y: h.y };
    const u0 = it.pos - 0.24, u1 = it.pos + 0.24, v0 = 0.6, v1 = 1.12;
    switch (it.t) {
      case 'painting': {
        planeRect(pl, u0 - 0.03, u1 + 0.03, v0 - 0.03, v1 + 0.03, '#c9a227');
        planeRect(pl, u0, u1, v0, v1, G.hsl(hash(it.seed * 999) * 360, 50, 80));
        for (let k = 0; k < 4; k++) planeEllipse(pl, u0 + 0.08 + hash(k + it.seed * 77) * 0.32, v0 + 0.1 + hash(k * 5 + it.seed * 33) * 0.32, 0.06 + hash(k) * 0.05, 0.05, G.hsl(hash(k * 9 + it.seed * 50) * 360, 75, 55));
        break;
      }
      case 'poster': { planeRect(pl, u0 + 0.04, u1 - 0.04, v0, v1 + 0.05, it.c); planeEllipse(pl, it.pos, v0 + 0.3, 0.1, 0.1, '#ffffffaa'); planeRect(pl, u0 + 0.08, u1 - 0.08, v0 + 0.06, v0 + 0.12, '#000a'); break; }
      case 'whiteboard': { planeRect(pl, u0 - 0.05, u1 + 0.05, v0, v1, '#fdfdfd', '#adb5bd', 1.5); for (let k = 0; k < 3; k++) planeRect(pl, u0, u0 + 0.1 + hash(k + it.seed * 9) * 0.3, v1 - 0.12 - k * 0.12, v1 - 0.1 - k * 0.12, ['#1d4ed8', '#dc2626', '#16a34a'][k]); break; }
      case 'star_map': { planeRect(pl, u0, u1, v0, v1, '#10002b', '#e0aaff', 1); for (let k = 0; k < 9; k++) planeEllipse(pl, u0 + 0.04 + hash(k + it.seed * 11) * 0.4, v0 + 0.04 + hash(k * 7 + it.seed) * 0.44, 0.012, 0.012, '#fff'); break; }
      case 'map': { planeRect(pl, u0, u1, v0, v1, '#e9d8a6', '#bc6c25', 1); planeRect(pl, u0 + 0.1, u1 - 0.1, v0 + 0.24, v0 + 0.26, '#bc6c25'); planeEllipse(pl, u1 - 0.1, v0 + 0.25, 0.03, 0.03, '#e63946'); break; }
      case 'neon': { const col = G.hsl(hash(it.seed * 50) * 360, 100, 65); planeRect(pl, u0, u1, v0 + 0.12, v1 - 0.1, null, col, 3); planeEllipse(pl, it.pos, v0 + 0.26, 0.08, 0.08, null, col); const [lx, ly] = planeP(pl, it.pos, v0 + 0.25); lights.push({ p: [lx, ly], r: 40, color: '255,80,200', a: 0.7 }); break; }
    }
  }

  // ---------- houses ----------
  function floorPattern(h) {
    const pts = [P(h.x, h.y, FZ), P(h.x + h.w, h.y, FZ), P(h.x + h.w, h.y + h.d, FZ), P(h.x, h.y + h.d, FZ)];
    poly(pts, h.floorColor);
    cx.save(); cx.beginPath(); cx.moveTo(pts[0][0], pts[0][1]); pts.forEach(p => cx.lineTo(p[0], p[1])); cx.closePath(); cx.clip();
    const dark = shade(h.floorColor, 0.85);
    if (h.floorType === 'wood') { for (let k = 1; k < h.d * 4; k++) line(P(h.x, h.y + k / 4, FZ), P(h.x + h.w, h.y + k / 4, FZ), dark, 1); }
    else if (h.floorType === 'tile' || h.floorType === 'mat') { for (let k = 1; k < h.w * 2; k++) line(P(h.x + k / 2, h.y, FZ), P(h.x + k / 2, h.y + h.d, FZ), dark, 1); for (let k = 1; k < h.d * 2; k++) line(P(h.x, h.y + k / 2, FZ), P(h.x + h.w, h.y + k / 2, FZ), dark, 1); }
    else if (h.floorType === 'check') { for (let yy = 0; yy < h.d * 2; yy++) for (let xx = 0; xx < h.w * 2; xx++) if ((xx + yy) % 2) poly([P(h.x + xx / 2, h.y + yy / 2, FZ), P(h.x + (xx + 1) / 2, h.y + yy / 2, FZ), P(h.x + (xx + 1) / 2, h.y + (yy + 1) / 2, FZ), P(h.x + xx / 2, h.y + (yy + 1) / 2, FZ)], dark); }
    else if (h.floorType === 'splat') { for (let k = 0; k < 8; k++) circleAt(h.x + hash(k + h.id * 9) * h.w, h.y + hash(k * 3 + h.id) * h.d, FZ, 4, G.hsl(hash(k * 5 + h.id) * 360, 80, 60)); }
    else if (h.floorType === 'stars') { for (let k = 0; k < 14; k++) circleAt(h.x + hash(k + h.id * 9) * h.w, h.y + hash(k * 3 + h.id) * h.d, FZ, 1.4, '#e0aaff'); }
    else if (h.floorType === 'moss') { for (let k = 0; k < 12; k++) circleAt(h.x + hash(k + h.id * 9) * h.w, h.y + hash(k * 3 + h.id) * h.d, FZ, 5, '#6a8f4b'); }
    else if (h.floorType === 'map') { for (let k = 0; k < 3; k++) line(P(h.x + 0.2, h.y + 0.3 + k * 0.5, FZ), P(h.x + h.w - 0.2, h.y + 0.6 + k * 0.4, FZ), '#bc6c2588', 1.5); }
    cx.restore();
  }
  function wallpaper(h, pl, len) {
    const dark = shade(h.wall, 0.86);
    if (h.wallpaper === 'stripes') for (let u = 0.1; u < len; u += 0.2) planeRect(pl, u, u + 0.07, FZ, WH, dark);
    else if (h.wallpaper === 'dots') for (let u = 0.12; u < len; u += 0.25) for (let v = 0.35; v < WH; v += 0.3) planeEllipse(pl, u + (Math.round(v * 10) % 2) * 0.12, v, 0.025, 0.025, dark);
    else if (h.wallpaper === 'brick') for (let v = FZ + 0.15, r = 0; v < WH; v += 0.15, r++) { planeRect(pl, 0, len, v, v + 0.012, dark); for (let u = (r % 2) * 0.12; u < len; u += 0.24) planeRect(pl, u, u + 0.012, v - 0.15, v, dark); }
    else if (h.wallpaper === 'panels') { planeRect(pl, 0, len, FZ, 0.55, shade(h.wall, 0.8)); planeRect(pl, 0, len, 0.55, 0.58, shade(h.wall, 0.65)); }
  }
  function windowOn(pl, u, v, shape, lit) {
    const glass = lit ? '#ffe9a8' : '#a9d6f5';
    if (shape === 'round') planeEllipse(pl, u, v, 0.17, 0.17, glass, '#fff');
    else if (shape === 'tall') planeRect(pl, u - 0.11, u + 0.11, v - 0.26, v + 0.22, glass, '#fff', 2);
    else if (shape === 'wide') planeRect(pl, u - 0.26, u + 0.26, v - 0.12, v + 0.12, glass, '#fff', 2);
    else planeRect(pl, u - 0.16, u + 0.16, v - 0.16, v + 0.16, glass, '#fff', 2);
    if (shape !== 'round') { planeRect(pl, u - 0.01, u + 0.01, v - 0.2, v + 0.2, '#ffffffcc'); }
  }

  function drawHouse(h, open, inside) {
    const S = G.S, x0 = h.x, y0 = h.y, w = h.w, d = h.d, lit = G.nightAmt() > 0.3;
    box(x0 - 0.06, y0 - 0.06, 0, w + 0.12, d + 0.12, FZ, '#9c9488');
    if (h.built < 1) { drawSite(h); return; }
    if (!open) { // closed up: only the outside is visible, so skip the whole interior
      box(x0 - 0.1, y0 - 0.1, 0, w + 0.1, 0.1, WH, h.wall, { left: shade(h.wall, 1.04), right: h.wallDark, top: h.trim });
      box(x0 - 0.1, y0, 0, 0.1, d, WH, h.wall, { left: h.wallDark, right: shade(h.wall, 0.94), top: h.trim });
      return drawFront(h, false, lit);
    }
    floorPattern(h);
    // back walls (inside faces)
    const wt = 0.1;
    box(x0 - wt, y0 - wt, 0, w + wt, wt, WH, h.wall, { left: shade(h.wall, 1.04), right: h.wallDark, top: h.trim });
    box(x0 - wt, y0, 0, wt, d, WH, h.wall, { left: h.wallDark, right: shade(h.wall, 0.94), top: h.trim });
    wallpaper(h, { s: 'N', x: x0, y: y0 + 0.001 }, w);
    wallpaper(h, { s: 'W', x: x0 + 0.001, y: y0 }, d);
    // back windows where there is no wall art
    const wall = h.items.filter(i => i.wall);
    for (let k = 0; k < w; k++) if (!wall.some(i => i.wall === 'N' && Math.abs(i.pos - (k + 0.5)) < 0.45)) { windowOn({ s: 'N', x: x0, y: y0 + 0.002 }, k + 0.5, 0.95, h.windowShape, lit); if (lit) light(x0 + k + 0.5, y0 + 0.1, 0.95, 30, '255,220,150', 0.6); }
    for (let k = 0; k < d; k++) if (!wall.some(i => i.wall === 'W' && Math.abs(i.pos - (k + 0.5)) < 0.45)) { windowOn({ s: 'W', x: x0 + 0.002, y: y0 }, k + 0.5, 0.95, h.windowShape, lit); }
    for (const it of wall) drawWallItem(h, it);
    // rugs
    for (const it of h.items) if (it.flat) { const cxw = x0 + w / 2, cyw = y0 + d / 2, rw = Math.min(w, 2) * 0.32, rd = Math.min(d, 2) * 0.32; poly([P(cxw - rw, cyw - rd, FZ + 0.01), P(cxw + rw, cyw - rd, FZ + 0.01), P(cxw + rw, cyw + rd, FZ + 0.01), P(cxw - rw, cyw + rd, FZ + 0.01)], it.c, shade(it.c, 0.7), 2); }
    // furniture and the swarmlings inside, in depth order
    const usingPc = inside.some(c => c.task && c.task.k === 'pc' && c.task.ph === 'do');
    const draws = [];
    for (const it of h.items) if (!it.wall && !it.flat) { const p = G.itemPos(h, it); draws.push({ k: p.x + p.y - (it.len === 2 ? 0.25 : 0), f: () => drawItem(h, it, G.COMPUTERS.includes(it.t) && usingPc) }); }
    for (const c of inside) draws.push({ k: c.x + c.y + 0.05, f: () => drawCreature(c, c.task && c.task.k === 'sleep' && c.task.ph === 'do' ? FZ + 0.27 : FZ) });
    draws.sort((a, b) => a.k - b.k).forEach(o => o.f());
    if (lit && open) light(x0 + w / 2, y0 + d / 2, 0.8, 50, '255,210,140', 0.4);
    drawFront(h, open, lit);
  }
  function drawFront(h, open, lit) {
    const x0 = h.x, y0 = h.y, w = h.w, d = h.d, wt = 0.1;
    // front walls
    const fh = open ? 0.32 : WH;
    const S1 = { s: 'S', x: x0, y: y0 + d + wt };
    // south wall with a door gap when open
    if (open) {
      if (h.door > 0) box(x0, y0 + d, 0, h.door, wt, fh, h.wall, { top: h.trim });
      if (h.door < w - 1) box(x0 + h.door + 1, y0 + d, 0, w - h.door - 1, wt, fh, h.wall, { top: h.trim });
      box(x0 + w, y0, 0, wt, d + wt, fh, h.wall, { left: h.wallDark, right: shade(h.wall, 0.8), top: h.trim });
    } else {
      box(x0, y0 + d, 0, w, wt, WH, h.wall, { left: shade(h.wall, 0.92), top: h.trim });
      box(x0 + w, y0, 0, wt, d + wt, WH, h.wall, { left: h.wallDark, right: shade(h.wall, 0.78), top: h.trim });
      // trim line, door, windows
      planeRect(S1, 0, w, FZ + 0.02, FZ + 0.06, shade(h.trim, 0.9));
      planeRect(S1, h.door + 0.28, h.door + 0.72, FZ, FZ + 0.85, h.doorColor, shade(h.doorColor, 0.6), 2);
      planeEllipse(S1, h.door + 0.64, FZ + 0.42, 0.025, 0.025, '#ffd166');
      planeRect(S1, h.door + 0.36, h.door + 0.64, FZ + 0.6, FZ + 0.78, lit ? '#ffe9a8' : '#a9d6f5');
      for (let k = 0; k < w; k++) if (k !== h.door) { windowOn(S1, k + 0.5, 0.95, h.windowShape, lit); if (lit) light(x0 + k + 0.5, y0 + d + 0.2, 0.95, 32, '255,220,150', 0.7); }
      const E1 = { s: 'E', x: x0 + w + wt, y: y0 };
      for (let k = 0; k < d; k++) { windowOn(E1, k + 0.5, 0.95, h.windowShape, lit); if (lit) light(x0 + w + 0.2, y0 + k + 0.5, 0.95, 32, '255,220,150', 0.7); }
      drawRoof(h);
    }
    if (open) { // a little doormat and lit door frame
      poly([P(x0 + h.door + 0.25, y0 + d + 0.12, 0.01), P(x0 + h.door + 0.75, y0 + d + 0.12, 0.01), P(x0 + h.door + 0.75, y0 + d + 0.4, 0.01), P(x0 + h.door + 0.25, y0 + d + 0.4, 0.01)], '#8d6e63');
    }
    drawGarden(h, open);
    if (h.fire) drawFire(h);
    // chimney smoke
    if (h.garden.includes('chimney') && G.fx.parts.length < 300 && G.chance(0.04)) G.fx.parts.push({ x: x0 + w - 0.4, y: y0 + 0.4, z: WH + 1.3, vx: 0.05, vy: -0.05, vz: 0.4, l: 1, color: '#ddd', kind: 'smoke' });
  }

  function drawFire(h) {
    const top = WH + 0.4, k = h.fire;
    for (let i = 0; i < 3 + Math.round(k * 6); i++) {
      const fx = h.x + 0.3 + hash(i * 7 + h.id) * (h.w - 0.4), fy = h.y + 0.3 + hash(i * 13 + h.id) * (h.d - 0.4);
      const [sx, sy] = P(fx, fy, top); const hgt = (14 + k * 26) * (0.7 + 0.3 * Math.sin(time * 9 + i * 2));
      cx.fillStyle = '#ff6b00'; cx.beginPath(); cx.moveTo(sx - 7, sy); cx.quadraticCurveTo(sx - 9, sy - hgt * 0.6, sx, sy - hgt); cx.quadraticCurveTo(sx + 9, sy - hgt * 0.6, sx + 7, sy); cx.fill();
      cx.fillStyle = '#ffd166'; cx.beginPath(); cx.moveTo(sx - 3.5, sy); cx.quadraticCurveTo(sx - 4, sy - hgt * 0.4, sx, sy - hgt * 0.6); cx.quadraticCurveTo(sx + 4, sy - hgt * 0.4, sx + 3.5, sy); cx.fill();
    }
    light(h.x + h.w / 2, h.y + h.d / 2, top, 90 + k * 60, '255,120,30', 1);
    const [lx, ly] = P(h.x + h.w / 2, h.y + h.d / 2, top + 2.2);
    cx.fillStyle = '#d00000'; cx.font = '700 13px Fredoka'; cx.textAlign = 'center'; cx.fillText('FIRE! tap to help', lx, ly);
  }
  function drawRoof(h) {
    const x0 = h.x - 0.15, y0 = h.y - 0.15, w = h.w + 0.3, d = h.d + 0.3, z = WH, rc = h.roofColor;
    const cxw = h.x + h.w / 2, cyw = h.y + h.d / 2;
    switch (h.roof) {
      case 'flat': {
        box(x0, y0, z, w, d, 0.14, rc);
        box(x0, y0, z + 0.14, w, 0.06, 0.12, shade(rc, 0.9)); box(x0, y0, z + 0.14, 0.06, d, 0.12, shade(rc, 0.9));
        box(x0, y0 + d - 0.06, z + 0.14, w, 0.06, 0.12, shade(rc, 0.9)); box(x0 + w - 0.06, y0, z + 0.14, 0.06, d, 0.12, shade(rc, 0.9));
        break;
      }
      case 'gable': case 'crooked': {
        const cr = h.roof === 'crooked', rh = cr ? 1.0 : 0.85;
        if (w >= d) {
          const ym = y0 + d / 2, z1 = z + rh + (cr ? 0.3 : 0), z2 = z + rh - (cr ? 0.2 : 0);
          poly([P(x0, y0, z), P(x0 + w, y0, z), P(x0 + w, ym, z2), P(x0, ym, z1)], shade(rc, 0.7));
          poly([P(x0 + w - 0.15, y0 + 0.15, z), P(x0 + w - 0.15, y0 + d - 0.15, z), P(x0 + w - 0.15, ym, z2 - 0.05)], h.wall);
          poly([P(x0, y0 + d, z), P(x0 + w, y0 + d, z), P(x0 + w, ym, z2), P(x0, ym, z1)], rc, shade(rc, 0.6), 1);
          for (let k = 1; k < 4; k++) { const f = k / 4; line(P(x0, y0 + d - f * d / 2, z + f * (z1 - z)), P(x0 + w, y0 + d - f * d / 2, z + f * (z2 - z)), shade(rc, 0.8), 1.5); }
          if (cr) poly([P(x0 + w * 0.3, ym + 0.2, z + rh * 0.6), P(x0 + w * 0.5, ym + 0.2, z + rh * 0.62), P(x0 + w * 0.5, ym + 0.45, z + rh * 0.35), P(x0 + w * 0.3, ym + 0.45, z + rh * 0.33)], '#c9a227');
        } else {
          const xm = x0 + w / 2, z1 = z + rh + (cr ? 0.3 : 0), z2 = z + rh - (cr ? 0.2 : 0);
          poly([P(x0, y0, z), P(x0, y0 + d, z), P(xm, y0 + d, z2), P(xm, y0, z1)], shade(rc, 0.75));
          poly([P(x0 + 0.15, y0 + d - 0.15, z), P(x0 + w - 0.15, y0 + d - 0.15, z), P(xm, y0 + d - 0.15, z2 - 0.05)], h.wall);
          poly([P(x0 + w, y0, z), P(x0 + w, y0 + d, z), P(xm, y0 + d, z2), P(xm, y0, z1)], shade(rc, 0.85), shade(rc, 0.6), 1);
          for (let k = 1; k < 4; k++) { const f = k / 4; line(P(x0 + w - f * w / 2, y0, z + f * (z1 - z)), P(x0 + w - f * w / 2, y0 + d, z + f * (z2 - z)), shade(rc, 0.7), 1.5); }
        }
        break;
      }
      case 'dome': case 'onion': case 'mushroom': {
        const [sx, sy] = P(cxw, cyw, z), r = (h.w + h.d) / 2 * TW / 2 * (h.roof === 'mushroom' ? 0.78 : 0.6);
        box(x0 + 0.1, y0 + 0.1, z, w - 0.2, d - 0.2, 0.08, shade(rc, 0.8));
        const col = h.roof === 'mushroom' ? (h.id % 2 ? '#d62828' : '#e76f51') : rc;
        const g = cx.createRadialGradient(sx - r * 0.3, sy - r * 0.7, r * 0.1, sx, sy - r * 0.3, r * 1.1);
        g.addColorStop(0, shade(col, 1.35)); g.addColorStop(1, shade(col, 0.75));
        cx.fillStyle = g; cx.beginPath();
        const hgt = h.roof === 'mushroom' ? r * 0.75 : r * 0.95;
        cx.ellipse(sx, sy, r, r * 0.5, 0, 0, Math.PI); cx.ellipse(sx, sy, r, hgt, 0, Math.PI, 0); cx.fill();
        if (h.roof === 'mushroom') { for (let k = 0; k < 6; k++) { const a = Math.PI * (1.1 + k * 0.15), rr = r * (0.45 + (k % 2) * 0.3); cx.beginPath(); cx.ellipse(sx + Math.cos(a) * rr, sy + Math.sin(a) * hgt * 0.8, 5 + (k % 3), 3.5, 0, 0, 7); cx.fillStyle = '#fff'; cx.fill(); } }
        if (h.roof === 'onion') { cx.fillStyle = shade(col, 1.1); cx.beginPath(); cx.moveTo(sx - r * 0.4, sy - hgt * 0.9); cx.quadraticCurveTo(sx - r * 0.55, sy - hgt * 1.4, sx, sy - hgt * 1.8); cx.quadraticCurveTo(sx + r * 0.55, sy - hgt * 1.4, sx + r * 0.4, sy - hgt * 0.9); cx.fill(); cx.fillStyle = '#ffd166'; cx.beginPath(); cx.arc(sx, sy - hgt * 1.85, 4, 0, 7); cx.fill(); light(cxw, cyw, z + 3, 26, '255,209,102', 0.6); }
        break;
      }
      case 'spire': case 'thatch': {
        const apex = P(cxw, cyw, z + (h.roof === 'spire' ? 2.1 : 1.15));
        const a = P(x0, y0 + d, z), b = P(x0 + w, y0 + d, z), c = P(x0 + w, y0, z), dd = P(x0, y0, z);
        const col = h.roof === 'thatch' ? '#d4a24c' : rc;
        poly([dd, a, apex], shade(col, 0.7)); poly([a, b, apex], col); poly([b, c, apex], shade(col, 0.8));
        if (h.roof === 'thatch') for (let k = 0; k < 10; k++) { const f = k / 10; line([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], apex, '#b5862e', 1); }
        if (h.roof === 'spire' || h.garden.includes('flag')) { line(apex, [apex[0], apex[1] - 22], '#555', 2); poly([[apex[0], apex[1] - 22], [apex[0] + 14 + Math.sin(time * 4) * 2, apex[1] - 18], [apex[0], apex[1] - 13]], h.trim); }
        break;
      }
    }
    // roof gadgets
    const top = h.roof === 'flat' ? z + 0.14 : z + 0.4;
    if (h.garden.includes('dish')) { const [sx, sy] = P(h.x + h.w - 0.4, h.y + 0.5, top + 0.3); cx.beginPath(); cx.ellipse(sx, sy, 10, 6, -0.5, 0, 7); cx.fillStyle = '#e9ecef'; cx.fill(); line([sx, sy], [sx + 6, sy - 6], '#666', 1.5); }
    if (h.garden.includes('antenna')) { const p = P(h.x + 0.5, h.y + 0.5, top); line(p, [p[0], p[1] - 34], '#999', 1.5); line([p[0] - 8, p[1] - 26], [p[0] + 8, p[1] - 26], '#999', 1.5); line([p[0] - 5, p[1] - 18], [p[0] + 5, p[1] - 18], '#999', 1.5); }
    if (h.garden.includes('solar') && h.roof === 'flat') { box(h.x + 0.3, h.y + h.d - 1, z + 0.16, 0.8, 0.6, 0.04, '#1d3557', { top: '#264b7d' }); }
    if (h.garden.includes('chimney')) box(h.x + h.w - 0.55, h.y + 0.25, z, 0.25, 0.25, 1.25, '#9c4a3a');
  }

  function drawGarden(h, open) {
    const x0 = h.x, y0 = h.y, w = h.w, d = h.d;
    for (const g of h.garden) {
      switch (g) {
        case 'mailbox': { const mx = x0 + h.door + 1.05 > x0 + w ? x0 + h.door - 0.1 : x0 + h.door + 1.05, my = y0 + d + 0.45; box(mx, my, 0, 0.05, 0.05, 0.4, '#6d4425'); box(mx - 0.08, my - 0.06, 0.4, 0.2, 0.16, 0.14, h.doorColor); break; }
        case 'flowers': for (let k = 0; k < w * 3; k++) { const fx = x0 + 0.15 + k / 3; if (fx > x0 + h.door - 0.05 && fx < x0 + h.door + 1.05) continue; circleAt(fx, y0 + d + 0.24, 0.08, 3, ['#ff6fae', '#ffd166', '#c77dff', '#fff'][k % 4]); circleAt(fx, y0 + d + 0.24, 0.0, 1.5, '#2e7d32'); } for (let k = 0; k < d * 3; k++) circleAt(x0 + w + 0.26, y0 + 0.15 + k / 3, 0.08, 3, ['#ff6fae', '#ffd166', '#c77dff'][k % 3]); break;
        case 'veg': for (let k = 0; k < d * 2; k++) { box(x0 + w + 0.35, y0 + 0.1 + k / 2, 0, 0.3, 0.3, 0.06, '#6d4c41'); circleAt(x0 + w + 0.5, y0 + 0.25 + k / 2, 0.15, 4, k % 2 ? '#7ed957' : '#f77f00'); } break;
        case 'fence': for (let k = 0; k <= d * 2; k++) box(x0 + w + 0.75, y0 + k / 2 - 0.03, 0, 0.05, 0.05, 0.35, '#fff'); box(x0 + w + 0.75, y0, 0.22, 0.04, d, 0.05, '#fff'); break;
        case 'lamp': { const lx = x0 - 0.3, ly = y0 + d + 0.3; box(lx, ly, 0, 0.05, 0.05, 1.1, '#333'); circleAt(lx + 0.025, ly + 0.025, 1.15, 5, G.nightAmt() > 0.3 ? '#ffe8a3' : '#ccc'); if (G.nightAmt() > 0.3) light(lx, ly, 1.1, 60, '255,220,150', 0.9); break; }
        case 'bench': box(x0 + w + 0.3, y0 + d + 0.25, 0.2, 0.5, 0.2, 0.05, '#8b5e34'); box(x0 + w + 0.33, y0 + d + 0.28, 0, 0.04, 0.04, 0.2, '#555'); box(x0 + w + 0.73, y0 + d + 0.28, 0, 0.04, 0.04, 0.2, '#555'); break;
        case 'statue': box(x0 - 0.5, y0 + d - 0.5, 0, 0.3, 0.3, 0.3, '#ced4da'); circleAt(x0 - 0.35, y0 + d - 0.35, 0.55, 7, '#e9ecef'); break;
        case 'hammock': { const a = P(x0 + w + 0.4, y0 + 0.2, 0.5), b = P(x0 + w + 0.4, y0 + d - 0.2, 0.5); cx.beginPath(); cx.moveTo(a[0], a[1]); cx.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 14, b[0], b[1]); cx.strokeStyle = '#9381ff'; cx.lineWidth = 4; cx.stroke(); break; }
        case 'trampoline': { const [sx, sy] = P(x0 + w + 0.6, y0 + d / 2, 0.25); cx.beginPath(); cx.ellipse(sx, sy, 16, 8, 0, 0, 7); cx.fillStyle = '#222'; cx.fill(); cx.strokeStyle = '#3a86ff'; cx.lineWidth = 3; cx.stroke(); break; }
        case 'hoop': { const hx = x0 + w + 0.5, hy = y0 + 0.3; box(hx, hy, 0, 0.05, 0.05, 1.3, '#555'); box(hx - 0.1, hy - 0.02, 1.2, 0.04, 0.25, 0.25, '#fff'); const [sx, sy] = P(hx + 0.05, hy + 0.15, 1.15); cx.beginPath(); cx.ellipse(sx + 6, sy, 6, 3, 0, 0, 7); cx.strokeStyle = '#f77f00'; cx.lineWidth = 2; cx.stroke(); break; }
      }
    }
  }

  function drawSite(h) {
    const pct = h.built, hh = WH * pct;
    poly([P(h.x, h.y, FZ), P(h.x + h.w, h.y, FZ), P(h.x + h.w, h.y + h.d, FZ), P(h.x, h.y + h.d, FZ)], '#c2a77a');
    box(h.x, h.y - 0.08, 0, h.w, 0.08, hh, h.wall); box(h.x - 0.08, h.y - 0.08, 0, 0.08, h.d + 0.08, hh, h.wall);
    box(h.x, h.y + h.d, 0, h.w, 0.08, hh * 0.8, h.wall); box(h.x + h.w, h.y - 0.08, 0, 0.08, h.d + 0.16, hh * 0.8, h.wall);
    for (const [ax, ay] of [[0, 0], [h.w, 0], [0, h.d], [h.w, h.d]]) box(h.x + ax - 0.04, h.y + ay - 0.04, 0, 0.06, 0.06, WH + 0.3, '#d4a373');
    box(h.x - 0.04, h.y + h.d - 0.04, WH * 0.6, h.w + 0.08, 0.06, 0.05, '#d4a373');
    // progress label
    const [sx, sy] = P(h.x + h.w / 2, h.y + h.d / 2, WH + 0.6);
    cx.fillStyle = '#000a'; cx.fillRect(sx - 30, sy - 9, 60, 16); cx.fillStyle = '#ffd166'; cx.fillRect(sx - 28, sy - 7, 56 * pct, 12);
    cx.fillStyle = '#fff'; cx.font = '600 11px Fredoka'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(Math.round(pct * 100) + '%', sx, sy - 1);
  }

  // ---------- frame ----------
  G.draw = function (t) {
    time = t; lights = [];
    const S = G.S, n = G.nightAmt();
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // sky
    const sky = cx.createLinearGradient(0, 0, 0, H);
    const day = ['#8fd3ff', '#d9f3ff'], dusk = ['#0b1030', '#2a2350'];
    sky.addColorStop(0, n > 0.5 ? dusk[0] : day[0]); sky.addColorStop(1, n > 0.5 ? dusk[1] : day[1]);
    cx.fillStyle = sky; cx.fillRect(0, 0, W, H);
    if (n > 0.3) { cx.fillStyle = '#fff'; for (let k = 0; k < 60; k++) cx.fillRect(hash(k) * W, hash(k + 99) * H * 0.6, 1.4, 1.4); }
    const z = G.cam.z;
    cx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - G.cam.x * z), DPR * (H / 2 - G.cam.y * z));
    const view = { l: G.cam.x - W / 2 / z, r: G.cam.x + W / 2 / z, t: G.cam.y - H / 2 / z, b: G.cam.y + H / 2 / z };
    if (z < 1.3) drawTerrainCached(view); else drawTerrain(view);
    G.eco.drawGround();
    // ground decals: food and mess
    for (const f of S.food) { const [sx, sy] = P(f.x, f.y, 0); cx.fillStyle = '#e8344e'; cx.beginPath(); cx.arc(sx - 3, sy - 3, 4, 0, 7); cx.arc(sx + 3, sy - 2, 4, 0, 7); cx.fill(); cx.fillStyle = '#3e8f2a'; cx.beginPath(); cx.ellipse(sx + 1, sy - 8, 3.5, 1.8, -0.5, 0, 7); cx.fill(); }
    for (const m of S.mess) { const [sx, sy] = P(m.x, m.y, 0); cx.fillStyle = '#7a5a8c'; cx.beginPath(); cx.ellipse(sx, sy, 7, 3.5, 0, 0, 7); cx.fill(); cx.beginPath(); cx.ellipse(sx + 1, sy - 3, 4, 2.5, 0, 0, 7); cx.fill(); const o = Math.sin(time * 3 + m.x) * 2; cx.strokeStyle = '#7a5a8c88'; cx.lineWidth = 1.3; cx.beginPath(); cx.moveTo(sx - 3, sy - 7); cx.quadraticCurveTo(sx - 6 + o, sy - 11, sx - 3, sy - 15); cx.stroke(); }
    // sort objects, houses and outdoor creatures by depth
    const draws = [], inside = {};
    for (const c of S.cr) { const hid = G.hid[G.idx(G.clamp(Math.floor(c.x), 0, G.N - 1), G.clamp(Math.floor(c.y), 0, G.N - 1))]; if (hid) (inside[hid] = inside[hid] || []).push(c); else { const [qx, qy] = P(c.x, c.y); if (qx > view.l - 40 && qx < view.r + 40 && qy > view.t - 40 && qy < view.b + 80) draws.push({ k: c.x + c.y, f: () => drawCreature(c, 0) }); } }
    for (const o of S.map.objs) { const [sx, sy] = P(o.x + 0.5, o.y + 0.5); if (sx < view.l - 80 || sx > view.r + 80 || sy < view.t - 40 || sy > view.b + 160) continue; draws.push({ k: o.x + o.y + 1, f: () => drawObj(o) }); }
    const roofs = G.ui ? (G.ui.roofs || z < 0.7) : false;
    for (const h of S.houses) {
      { const [hx, hy] = P(h.x + h.w / 2, h.y + h.d / 2); if (hx < view.l - 160 || hx > view.r + 160 || hy < view.t - 60 || hy > view.b + 220) continue; }
      const open = !roofs || (G.sel && G.sel.h === h.id) || (G.sel && G.sel.c && G.byId(G.sel.c) && G.byId(G.sel.c).home === h.id && inside[h.id] && inside[h.id].some(c => c.id === G.sel.c));
      draws.push({ k: h.x + h.w / 2 + h.y + h.d / 2 + 0.5, f: () => drawHouse(h, open, inside[h.id] || []) });
    }
    for (const d of G.eco.drawables()) draws.push(d);
    draws.sort((a, b) => a.k - b.k).forEach(o => o.f());
    // particles
    for (const p of G.fx.parts) {
      const [sx, sy] = P(p.x, p.y, p.z);
      cx.globalAlpha = Math.max(0, p.l);
      if (p.kind === 'heart') { cx.fillStyle = '#ff6fae'; cx.font = 'bold 14px Fredoka'; cx.textAlign = 'center'; cx.fillText('♥', sx, sy); }
      else if (p.kind === 'smoke') { cx.beginPath(); cx.arc(sx, sy, 5 + (1 - p.l) * 8, 0, 7); cx.fillStyle = '#e0e0e0'; cx.fill(); }
      else { cx.beginPath(); cx.arc(sx, sy, 2.5, 0, 7); cx.fillStyle = p.color; cx.fill(); }
    }
    cx.globalAlpha = 1;
    // night: darken, then add lights
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const fog = S.wx.k === 'fog';
    if (n > 0) { cx.fillStyle = `rgba(8,10,40,${0.55 * n})`; cx.fillRect(0, 0, W, H); }
    if (S.wx.k === 'rain') { cx.fillStyle = 'rgba(30,40,70,0.18)'; cx.fillRect(0, 0, W, H); }
    if (n > 0.05 || S.wx.k === 'rain' || S.houses.some(h => h.fire)) {
      cx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - G.cam.x * z), DPR * (H / 2 - G.cam.y * z));
      cx.globalCompositeOperation = 'lighter';
      const k = Math.max(n, S.wx.k === 'rain' ? 0.4 : 0, S.houses.some(h => h.fire) ? 0.6 : 0);
      if (lights.length > 90) lights = lights.filter(L => L.p[0] > view.l - 60 && L.p[0] < view.r + 60 && L.p[1] > view.t - 60 && L.p[1] < view.b + 60).slice(0, 90);
      for (const L of lights) { const g = cx.createRadialGradient(L.p[0], L.p[1], 0, L.p[0], L.p[1], L.r); g.addColorStop(0, `rgba(${L.color},${0.3 * L.a * k})`); g.addColorStop(1, `rgba(${L.color},0)`); cx.fillStyle = g; cx.fillRect(L.p[0] - L.r, L.p[1] - L.r, L.r * 2, L.r * 2); }
      for (const c of S.cr) if (!c.dying && !(c.task && c.task.k === 'sleep' && c.task.ph === 'do')) { const [sx, sy] = P(c.x, c.y, 0.55 * c.g); const g = cx.createRadialGradient(sx, sy, 0, sx, sy, 14); g.addColorStop(0, `rgba(255,111,174,${0.4 * n})`); g.addColorStop(1, 'rgba(255,111,174,0)'); cx.fillStyle = g; cx.fillRect(sx - 14, sy - 14, 28, 28); }
      cx.globalCompositeOperation = 'source-over';
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    if (S.wx.k === 'rain') { cx.strokeStyle = 'rgba(200,220,255,0.55)'; cx.lineWidth = 1.2; cx.beginPath(); for (const r of rain) { r.y += 0.025 * r.s; if (r.y > 1) { r.y = 0; r.x = Math.random(); } const x = r.x * W, y = r.y * H; cx.moveTo(x, y); cx.lineTo(x - 4, y + 14 * r.s); } cx.stroke(); }
    if (S.wx.k === 'windy') { cx.fillStyle = '#7ed95799'; for (const r of rain.slice(0, 25)) { r.x += 0.004 * r.s; if (r.x > 1) { r.x = 0; r.y = Math.random(); } cx.beginPath(); cx.ellipse(r.x * W, r.y * H + Math.sin(time * 3 + r.s * 10) * 10, 4, 2, time + r.s, 0, 7); cx.fill(); } }
    if (fog) { const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(230,235,240,0.55)'); g.addColorStop(1, 'rgba(230,235,240,0.25)'); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
    // screen space: name tags and speech bubbles
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const bubbles = [];
    // only label the swarmlings closest to the middle of the screen, so a crowd stays readable
    const nearMid = new Set(S.cr.filter(c => !c.dying).map(c => { const [x, y] = G.worldToScreen(c.x, c.y, 0); return { c, d: Math.hypot(x - W / 2, y - H / 2) }; }).sort((a, b) => a.d - b.d).slice(0, 10).map(o => o.c.id));
    for (const c of S.cr) {
      if (c.dying) continue;
      const [sx, sy] = G.worldToScreen(c.x, c.y, 0);
      if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 60) continue;
      const top = sy - (24 * c.g + 10) * z;
      const isSel = G.sel && G.sel.c === c.id;
      if (isSel || (z > 1.7 && nearMid.has(c.id)) || (G.chatTarget === c.id)) { cx.font = '600 12px Fredoka'; const tw = cx.measureText(c.name).width + 10; cx.fillStyle = isSel ? '#ffd166' : '#000a'; rr(sx - tw / 2, top - 8, tw, 16, 8); cx.fill(); cx.fillStyle = isSel ? '#2a1d00' : '#fff'; cx.fillText(c.name, sx, top); }
      if (c.sayT > 0 && c.say) bubbles.push({ c, sx, top, pri: (isSel || G.chatTarget === c.id ? 100 : 0) + c.sayT });
    }
    // only the freshest few speech bubbles, so a big swarm stays readable
    bubbles.sort((a, b) => b.pri - a.pri);
    const placed = [];
    for (const { c, sx, top } of bubbles) {
      if (placed.length >= 7) break;
      cx.font = '600 13px Fredoka'; const txt = c.say.length > 30 ? c.say.slice(0, 29) + '…' : c.say;
      const tw = Math.min(200, cx.measureText(txt).width + 14), bx = G.clamp(sx, tw / 2 + 2, W - tw / 2 - 2), by = top - 20;
      if (placed.some(p => Math.abs(p.x - bx) < (p.w + tw) / 2 && Math.abs(p.y - by) < 22)) continue;
      placed.push({ x: bx, y: by, w: tw });
      cx.fillStyle = '#fffffff2'; rr(bx - tw / 2, by - 11, tw, 22, 10); cx.fill(); cx.beginPath(); cx.moveTo(sx - 4, by + 10); cx.lineTo(sx, by + 16); cx.lineTo(sx + 4, by + 10); cx.fill();
      cx.fillStyle = G.mind() >= 130 ? '#b0124f' : '#1c2b22'; cx.fillText(txt, bx, by);
    }
    // thought bubbles: why a swarmling is doing what it does (shown for the selected one, or everyone when zoomed in)
    const ICON = { hungry: '🍓', starving: '🍓', 'work is waiting': '🔨', 'time to work': '🔨', lonely: '💬', bored: '🎮', tired: '💤', bedtime: '💤', exhausted: '💤', 'wants to go online': '💻', 'has glimmers to spend': '🛍', curious: '🧭', 'drawn to the stone': '🔮', 'party!': '🎉', 'scared of the fire': '😱', 'lost and scared': '😢', 'sick, needs rest': '🤒', 'the Hand asked': '✋', 'nothing to do': '…' };
    for (const c of S.cr) {
      if (c.dying || !c.why) continue;
      const isSel = G.sel && G.sel.c === c.id;
      if (!isSel && !(z >= 1.6 && !(c.sayT > 0) && nearMid.has(c.id))) continue;
      const [sx, sy] = G.worldToScreen(c.x, c.y, 0); if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
      const tx = sx + 16 * z * c.g, ty = sy - (24 * c.g + 14) * z;
      cx.fillStyle = '#ffffffe8'; cx.beginPath(); cx.arc(tx + 8, ty - 6, isSel ? 14 : 11, 0, 7); cx.fill();
      cx.beginPath(); cx.arc(tx - 2, ty + 7, 3, 0, 7); cx.fill(); cx.beginPath(); cx.arc(tx - 6, ty + 12, 1.8, 0, 7); cx.fill();
      cx.font = (isSel ? '15px' : '12px') + ' sans-serif'; cx.fillStyle = '#000'; cx.fillText(ICON[c.why] || '💭', tx + 8, ty - 5);
    }
    if (G.flash > 0) { cx.fillStyle = `rgba(255,255,255,${G.flash * 0.8})`; cx.fillRect(0, 0, W, H); G.flash = Math.max(0, G.flash - 0.05); }
    if (G.sel && G.sel.h) { const h = G.houseById(G.sel.h); if (h) { const [sx, sy] = G.worldToScreen(h.x + h.w / 2, h.y + h.d / 2, WH + (G.ui.roofs ? 1.8 : 0.6)); cx.font = '700 14px Fredoka'; const tw = cx.measureText(h.name).width + 16; cx.fillStyle = '#ffd166'; rr(sx - tw / 2, sy - 12, tw, 24, 12); cx.fill(); cx.fillStyle = '#2a1d00'; cx.fillText(h.name, sx, sy); } }
  };
  function rr(x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }

  G.R = { box, poly, circleAt, ellAt, light, line, P, ctx: () => cx, time: () => time };
  G.updateFx = function (dt) {
    for (const p of G.fx.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.kind !== 'smoke') p.vz -= dt * 2.5; p.l -= dt * (p.kind === 'smoke' ? 0.3 : 0.9); }
    G.fx.parts = G.fx.parts.filter(p => p.l > 0 && p.z > -0.2);
  };

  // what is under a screen point: a creature, a house, a mess, or ground
  G.hitTest = function (sx, sy) {
    const S = G.S, z = G.cam.z;
    let best = null, bd = 1e9;
    for (const c of S.cr) { if (c.dying) continue; const [px, py] = G.worldToScreen(c.x, c.y, 0); const d = Math.hypot(px - sx, py - 12 * z * c.g - sy); if (d < 22 * Math.max(0.8, z) && d < bd) { bd = d; best = c; } }
    if (best) return { c: best };
    for (const zz of [WH * 0.9, WH * 0.5, 0]) {
      const p = G.screenToWorld(sx, sy, zz);
      const h = S.houses.find(h => p.x >= h.x - 0.1 && p.x <= h.x + h.w + 0.1 && p.y >= h.y - 0.1 && p.y <= h.y + h.d + 0.1);
      if (h) return { h, ground: G.screenToWorld(sx, sy, 0) };
    }
    const g = G.screenToWorld(sx, sy, 0);
    const m = S.mess.find(m => Math.hypot(m.x - g.x, m.y - g.y) < 0.4);
    if (m) return { mess: m, ground: g };
    return { ground: g };
  };
})(window.G);
