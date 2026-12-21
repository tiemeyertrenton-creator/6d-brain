// The map: terrain, trees, bushes, the plaza, and path finding.
(function (G) {
  let N = G.N = 28;
  G.setWorldSize = n => { N = n; G.N = n; };
  G.T = { GRASS: 0, PATH: 1, WATER: 2, SAND: 3, PLAZA: 4, FLOWER: 5 };
  const BLOCKS = { tree: 1, pine: 1, bush: 1, rock: 1, tower: 1, pantry: 1, pietable: 1, board: 1, shrine: 1, well: 1, ruin: 1 };
  G.PLAZA = { x: 12, y: 12, s: 4 };

  G.idx = (x, y) => y * N + x;
  G.inB = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

  G.genWorld = function (seed) {
    const r = G.seeded(seed);
    const tiles = new Array(N * N).fill(0);
    const objs = [];
    let oid = 1;
    const add = (type, x, y, extra) => { const o = Object.assign({ id: oid++, type, x, y }, extra || {}); objs.push(o); return o; };
    // pond
    const px = 5 + Math.floor(r() * 3), py = 19 + Math.floor(r() * 3);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot((x - px) * 1, (y - py) * 1.2);
      if (d < 2.6) tiles[G.idx(x, y)] = 2; else if (d < 3.5) tiles[G.idx(x, y)] = 3;
      else if (r() < 0.06) tiles[G.idx(x, y)] = 5;
    }
    // a little stream from the pond to the map edge
    let sx = px, sy = py;
    while (sy < N) { tiles[G.idx(sx, sy)] = 2; sy++; if (r() < 0.3 && sx > 1) sx--; }
    const P = G.PLAZA;
    for (let y = P.y; y < P.y + P.s; y++) for (let x = P.x; x < P.x + P.s; x++) tiles[G.idx(x, y)] = 4;
    add('pantry', P.x, P.y, { berries: 6 });
    add('tower', P.x + 3, P.y);
    add('pietable', P.x, P.y + 3, { pies: 0 });
    add('board', P.x + 3, P.y + 3);
    add('well', P.x + 1, P.y + 1);
    const nearPlaza = (x, y) => x >= P.x - 2 && x <= P.x + P.s + 1 && y >= P.y - 2 && y <= P.y + P.s + 1;
    const taken = new Set(objs.map(o => G.idx(o.x, o.y)));
    const free = (x, y) => G.inB(x, y) && tiles[G.idx(x, y)] !== 2 && tiles[G.idx(x, y)] !== 4 && !taken.has(G.idx(x, y)) && !nearPlaza(x, y);
    const scatter = (type, n, extra, edge) => {
      let k = 0, tries = 0;
      while (k < n && tries++ < 2000) {
        let x = Math.floor(r() * N), y = Math.floor(r() * N);
        if (edge && !(x < 4 || y < 4 || x > N - 5 || y > N - 5) && r() < 0.7) continue;
        if (!free(x, y)) continue;
        taken.add(G.idx(x, y)); add(type, x, y, typeof extra === 'function' ? extra() : extra); k++;
      }
    };
    scatter('tree', 26, () => ({ v: r() }), true);
    scatter('pine', 16, () => ({ v: r() }), true);
    scatter('bush', 14, () => ({ berries: 3 + Math.floor(r() * 3), regrow: 0 }));
    scatter('rock', 9, () => ({ v: r() }));
    return { seed, tiles, objs, oid };
  };

  // Explorers found new land: the island grows to the south-east (toward the viewer).
  G.expandWorld = function (by) {
    const S = G.S, old = N, nn = Math.min(52, old + by);
    if (nn <= old) return false;
    const t = new Array(nn * nn).fill(0);
    for (let y = 0; y < nn; y++) for (let x = 0; x < nn; x++) t[y * nn + x] = x < old && y < old ? S.map.tiles[y * old + x] : (Math.random() < 0.07 ? 5 : 0);
    // rivers keep flowing into the new land
    for (let x = 0; x < old; x++) if (S.map.tiles[(old - 1) * old + x] === 2) { let sx = x; for (let y = old; y < nn; y++) { t[y * nn + sx] = 2; if (Math.random() < 0.3 && sx > 1) sx--; } }
    for (let y = 0; y < old; y++) if (S.map.tiles[y * old + old - 1] === 2) { let sy = y; for (let x = old; x < nn; x++) { t[sy * nn + x] = 2; if (Math.random() < 0.3 && sy > 1) sy--; } }
    // sometimes a new lake
    if (Math.random() < 0.6) { const lx = G.ri(old, nn - 2), ly = G.ri(2, nn - 3); for (let y = 0; y < nn; y++) for (let x = 0; x < nn; x++) { if (x < old && y < old) continue; const d = Math.hypot(x - lx, (y - ly) * 1.2); if (d < 1.8) t[y * nn + x] = 2; else if (d < 2.6 && t[y * nn + x] !== 2) t[y * nn + x] = 3; } }
    S.map.tiles = t; G.setWorldSize(nn); S.N = nn;
    const isNew = (x, y) => x >= old || y >= old;
    const free = (x, y) => isNew(x, y) && t[y * nn + x] !== 2 && !S.map.objs.some(o => o.x === x && o.y === y);
    const add = (type, extra) => { for (let k = 0; k < 40; k++) { const x = G.ri(0, nn - 1), y = G.ri(0, nn - 1); if (free(x, y)) { S.map.objs.push(Object.assign({ id: S.map.oid++, type, x, y }, extra)); return; } } };
    const area = nn * nn - old * old;
    for (let k = 0; k < area / 14; k++) add(G.chance(0.5) ? 'tree' : 'pine', { v: Math.random() });
    for (let k = 0; k < area / 40; k++) add('bush', { berries: G.ri(2, 5), regrow: 0 });
    for (let k = 0; k < area / 60; k++) add('rock', { v: Math.random() });
    add('ruin', { loot: G.ri(15, 40) });
    S.expansions = (S.expansions || 0) + 1;
    G.rebuildGrid();
    return true;
  };

  // Rebuild the blocking grids after anything changes.
  G.rebuildGrid = function () {
    const S = G.S;
    G.block = new Uint8Array(N * N);
    G.hid = new Int32Array(N * N);
    G.doorIn = {}; G.doorOut = {};
    for (const o of S.map.objs) if (BLOCKS[o.type]) G.block[G.idx(o.x, o.y)] = 1;
    for (const h of S.houses) {
      for (let y = h.y; y < h.y + h.d; y++) for (let x = h.x; x < h.x + h.w; x++) {
        G.hid[G.idx(x, y)] = h.id;
        if (h.built < 1) G.block[G.idx(x, y)] = 1;
      }
      G.doorIn[h.id] = G.idx(h.x + h.door, h.y + h.d - 1);
      G.doorOut[h.id] = G.idx(h.x + h.door, h.y + h.d);
      // furniture that blocks inside: keep it walkable so they can reach beds and desks
    }
  };

  const walk = c => S().map.tiles[c] !== 2 && !G.block[c];
  const S = () => G.S;

  G.canStep = function (a, b) {
    if (!walk(b)) return false;
    const ha = G.hid[a], hb = G.hid[b];
    if (ha === hb) return true;
    if (!ha && hb) return G.doorOut[hb] === a && G.doorIn[hb] === b;
    if (ha && !hb) return G.doorIn[ha] === a && G.doorOut[ha] === b;
    return false;
  };

  // Breadth-first search on the grid. Returns a list of [x,y] cells, or null.
  G.findPath = function (fx, fy, tx, ty) {
    fx = G.clamp(Math.round(fx), 0, N - 1); fy = G.clamp(Math.round(fy), 0, N - 1);
    tx = G.clamp(Math.round(tx), 0, N - 1); ty = G.clamp(Math.round(ty), 0, N - 1);
    const start = G.idx(fx, fy), goal = G.idx(tx, ty);
    if (start === goal) return [];
    const goalOpen = walk(goal);
    const prev = new Int32Array(N * N).fill(-1);
    prev[start] = start;
    const q = [start];
    let found = -1;
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi], cx = c % N, cy = (c / N) | 0;
      if (c === goal || (!goalOpen && Math.abs(cx - tx) + Math.abs(cy - ty) === 1)) { found = c; break; }
      const nb = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
      for (const [nx, ny] of nb) {
        if (!G.inB(nx, ny)) continue;
        const n = G.idx(nx, ny);
        if (prev[n] !== -1) continue;
        // allow leaving a blocked start cell (e.g. a creature dropped onto a bush)
        if (!(G.canStep(c, n) || (c === start && walk(n) && G.hid[n] === G.hid[c]))) continue;
        prev[n] = c; q.push(n);
      }
    }
    if (found < 0) return null;
    const path = [];
    for (let c = found; c !== start; c = prev[c]) path.push([c % N, (c / N) | 0]);
    return path.reverse();
  };

  G.randomOpenCell = function (near, rad) {
    for (let i = 0; i < 60; i++) {
      const x = near ? Math.round(near.x + G.rnd(-rad, rad)) : G.ri(1, N - 2);
      const y = near ? Math.round(near.y + G.rnd(-rad, rad)) : G.ri(1, N - 2);
      if (!G.inB(x, y)) continue;
      const c = G.idx(x, y);
      if (walk(c) && !G.hid[c]) return { x, y };
    }
    return { x: G.PLAZA.x + 1, y: G.PLAZA.y + 2 };
  };

  G.objAt = (x, y) => G.S.map.objs.find(o => o.x === x && o.y === y);
  G.objsOf = t => G.S.map.objs.filter(o => o.type === t);

  // Find room for a w*d house with a free cell in front of its door.
  G.findHouseSpot = function (w, d, prefer) {
    const S = G.S, P = G.PLAZA;
    let best = null, bs = 1e9;
    if (prefer) {
      for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1]]) {
        const px = Math.round(prefer.x - w / 2) + ox, py = Math.round(prefer.y - d / 2) + oy;
        if (ok(px, py)) return { x: px, y: py };
      }
      return null;
    }
    for (let t = 0; t < 400; t++) {
      const x = G.ri(1, N - w - 2), y = G.ri(1, N - d - 2);
      if (!ok(x, y)) continue;
      const score = Math.hypot(x + w / 2 - (P.x + 2), y + d / 2 - (P.y + 2)) + G.rnd(0, 4);
      if (score < bs) { bs = score; best = { x, y }; }
      if (t > 120 && best) break;
    }
    return best;
    function ok(x, y) {
      if (x < 1 || y < 1 || x + w > N - 1 || y + d > N - 2) return false;
      for (let yy = y - 1; yy <= y + d; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
        if (!G.inB(xx, yy)) return false;
        const c = G.idx(xx, yy), tl = S.map.tiles[c];
        if (tl === 2 || tl === 4 || tl === 3 || tl === 6) return false;
        if (G.hid[c]) return false;
        const inside = xx >= x && xx < x + w && yy >= y && yy < y + d;
        const o = G.objAt(xx, yy);
        if (o && (inside ? (o.type !== 'tree' && o.type !== 'pine' && o.type !== 'rock') : (o.type !== 'tree' && o.type !== 'pine' && o.type !== 'rock' && o.type !== 'bush'))) return false;
      }
      return true;
    }
  };

  // Lay a dirt path from a door to the plaza.
  G.carvePath = function (fromCell) {
    const S = G.S, P = G.PLAZA;
    const fx = fromCell % N, fy = (fromCell / N) | 0;
    const tx = P.x + 1, ty = P.y + P.s;
    const prev = new Int32Array(N * N).fill(-1); prev[fromCell] = fromCell;
    const q = [fromCell]; let found = -1;
    const goal = G.idx(tx, ty);
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi]; if (S.map.tiles[c] === 4 || S.map.tiles[c] === 1 && c !== fromCell) { found = c; break; }
      const cx = c % N, cy = (c / N) | 0;
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
        if (!G.inB(nx, ny)) continue; const n = G.idx(nx, ny);
        if (prev[n] !== -1 || G.hid[n] || G.block[n] || S.map.tiles[n] === 2) continue;
        prev[n] = c; q.push(n);
      }
    }
    if (found < 0) found = goal;
    for (let c = prev[found] === -1 ? fromCell : prev[found]; c !== fromCell && c >= 0; c = prev[c]) {
      if (S.map.tiles[c] === 0 || S.map.tiles[c] === 5 || S.map.tiles[c] === 3) S.map.tiles[c] = 1;
      if (prev[c] === c) break;
    }
    if (S.map.tiles[fromCell] !== 4) S.map.tiles[fromCell] = 1;
  };
})(window.G);
