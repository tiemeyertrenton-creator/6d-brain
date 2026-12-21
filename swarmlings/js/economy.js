// The swarm economy: farming, cooking, fishing, bees, a storehouse with live prices, trading, and a travelling merchant.
(function (G) {
  const eco = G.eco = {};
  const SOIL = 6;

  // ---------- goods ----------
  G.GOODS = {
    berry: { name: 'Berry', food: 30, base: 2, col: '#e8344e' },
    wheat: { name: 'Wheat', food: 10, base: 2, col: '#e9c46a' },
    carrot: { name: 'Carrot', food: 35, base: 3, col: '#f77f00' },
    pumpkin: { name: 'Pumpkin', food: 45, base: 5, col: '#ff9f1c' },
    glowshroom: { name: 'Glowshroom', food: 25, base: 8, col: '#b56cff', mind: 1 },
    sunflower: { name: 'Sunflower seeds (snack)', food: 12, base: 2, col: '#ffd166' },
    fish: { name: 'Fish', food: 40, base: 4, col: '#8ecae6' },
    honey: { name: 'Honey', food: 20, base: 5, col: '#f4a261' },
    bread: { name: 'Bread', food: 55, base: 6, cooked: 1, col: '#d4a373' },
    pie: { name: 'Berry pie', food: 75, base: 9, cooked: 1, col: '#8e1b3a' },
    soup: { name: 'Veggie soup', food: 80, base: 10, cooked: 1, col: '#e76f51' },
    glowsoup: { name: 'Glow soup', food: 70, base: 16, cooked: 1, mind: 3, col: '#c77dff' },
    honeycake: { name: 'Honey cake', food: 70, base: 12, cooked: 1, col: '#f6bd60' },
    grilledfish: { name: 'Grilled fish', food: 65, base: 8, cooked: 1, col: '#adb5bd' },
    seed_wheat: { name: 'Wheat seeds', seed: 'wheat', base: 1, col: '#c9a227' },
    seed_carrot: { name: 'Carrot seeds', seed: 'carrot', base: 2, col: '#f77f00' },
    seed_pumpkin: { name: 'Pumpkin seeds', seed: 'pumpkin', base: 3, col: '#ff9f1c' },
    seed_glowshroom: { name: 'Glowshroom spores', seed: 'glowshroom', base: 6, col: '#b56cff' },
    seed_sunflower: { name: 'Sunflower seeds', seed: 'sunflower', base: 2, col: '#ffd166' }
  };
  G.CROPS = {
    wheat: { name: 'Wheat', grow: 80, yield: [3, 5], seeds: [1, 2], col: '#e9c46a', leaf: '#8ab34a' },
    carrot: { name: 'Carrots', grow: 100, yield: [2, 4], seeds: [1, 2], col: '#f77f00', leaf: '#4caf50' },
    pumpkin: { name: 'Pumpkins', grow: 160, yield: [1, 3], seeds: [1, 2], col: '#ff9f1c', leaf: '#3a7d44' },
    glowshroom: { name: 'Glowshrooms', grow: 120, yield: [2, 3], seeds: [1, 1], col: '#b56cff', leaf: '#5a189a', night: 1 },
    sunflower: { name: 'Sunflowers', grow: 110, yield: [2, 4], seeds: [1, 2], col: '#ffd166', leaf: '#4caf50', out: 'sunflower' }
  };
  G.RECIPES = [
    { out: 'glowsoup', n: 1, need: { glowshroom: 1, carrot: 1 } },
    { out: 'soup', n: 2, need: { carrot: 1, pumpkin: 1 } },
    { out: 'honeycake', n: 2, need: { honey: 1, wheat: 2 } },
    { out: 'pie', n: 2, need: { berry: 3, wheat: 1 } },
    { out: 'grilledfish', n: 1, need: { fish: 1 } },
    { out: 'bread', n: 2, need: { wheat: 2 } }
  ];
  const isFood = k => G.GOODS[k] && G.GOODS[k].food > 0;
  const isSeed = k => G.GOODS[k] && G.GOODS[k].seed;
  const foodStock = () => Object.entries(G.S.eco.store).reduce((t, [k, n]) => t + (isFood(k) && G.GOODS[k].food >= 20 ? n : 0), 0);
  eco.foodStock = foodStock;
  const add = (inv, k, n) => { inv[k] = (inv[k] || 0) + n; if (inv[k] <= 0) delete inv[k]; };
  eco.add = add;

  // ---------- prices ----------
  const TARGET = k => isSeed(k) ? 6 : G.GOODS[k].cooked ? 6 : 12;
  eco.price = function (k) {
    const g = G.GOODS[k], st = G.S.eco.store[k] || 0;
    return Math.max(1, Math.round(g.base * G.clamp(1.8 - st / TARGET(k), 0.5, 3) * 10) / 10);
  };
  eco.buyPrice = k => Math.max(1, Math.ceil(eco.price(k) * 1.15));
  eco.sellPrice = k => Math.max(1, Math.floor(eco.price(k) * (G.S.eco.bank < 20 ? 0.5 : 0.9)));

  // ---------- setup (also upgrades older saves) ----------
  eco.init = function (S) {
    if (S.eco) return;
    const pan = S.map.objs.find(o => o.type === 'pantry');
    S.eco = { store: { berry: pan ? pan.berries || 6 : 6, wheat: 4, seed_wheat: 6, seed_carrot: 4, seed_pumpkin: 2, seed_sunflower: 2, bread: 2 }, bank: 150, plots: [], hives: [], scare: [], hist: {}, trades: [], merchant: null, nextMerchant: S.t + G.DAY * 1.2, lastFest: -1e9, nextPlot: 1, sample: 0, festival: 0 };
    for (const c of S.cr) c.inv = c.inv || {};
    const P = G.PLAZA, N = G.N;
    // a 4x3 community field near the plaza
    const okCell = (x, y) => G.inB(x, y) && [0, 5].includes(S.map.tiles[G.idx(x, y)]) && !G.hid[G.idx(x, y)] && !(G.objAt(x, y) && !['tree', 'pine', 'rock'].includes(G.objAt(x, y).type)) && !(x >= P.x - 1 && x <= P.x + P.s && y >= P.y - 1 && y <= P.y + P.s);
    let best = null, bd = 1e9;
    for (let y = 1; y < N - 4; y++) for (let x = 1; x < N - 5; x++) {
      let ok = true;
      for (let yy = y - 1; yy <= y + 3 && ok; yy++) for (let xx = x - 1; xx <= x + 4 && ok; xx++) if (!(okCell(xx, yy) || (yy === y - 1 || yy === y + 3 || xx === x - 1 || xx === x + 4) && G.inB(xx, yy) && S.map.tiles[G.idx(xx, yy)] !== 2)) ok = false;
      if (!ok) continue;
      const d = Math.hypot(x + 2 - (P.x + 2), y + 1.5 - (P.y + 2));
      if (d < bd) { bd = d; best = { x, y }; }
    }
    if (best) for (let y = best.y; y < best.y + 3; y++) for (let x = best.x; x < best.x + 4; x++) eco.makePlot(x, y, 0);
    // home gardens for green thumbs
    for (const h of S.houses) if (['gardener', 'chef', 'mystic', 'sleepy'].includes(h.pers)) eco.gardenFor(h);
    // starting crops so the world is alive right away
    S.eco.plots.forEach((p, i) => { if (i % 3 !== 2) { p.crop = ['wheat', 'carrot', 'wheat', 'sunflower', 'pumpkin'][i % 5]; p.growth = G.rnd(0.1, 0.8); p.water = 0.8; } });
    // beehives near flowers
    for (let k = 0; k < 2; k++) { const s = G.randomOpenCell({ x: best ? best.x + 2 : P.x, y: best ? best.y - 2 : P.y - 3 }, 4); S.eco.hives.push({ x: s.x + 0.5, y: s.y + 0.5, honey: 1 }); }
    if (best) S.eco.scare.push({ x: best.x + 4.4, y: best.y + 1.5 });
    // make sure someone grows food
    if (!S.cr.some(c => c.job === 'farmer')) { const c = S.cr.find(c => c.job !== 'builder') || S.cr[0]; if (c) c.job = 'farmer'; }
    if (!S.cr.some(c => c.job === 'chef')) { const c = S.cr.find(c => c.job !== 'builder' && c.job !== 'farmer'); if (c) c.job = 'chef'; }
    G.rebuildGrid();
  };
  eco.makePlot = function (x, y, owner) {
    const S = G.S, i = G.idx(x, y);
    S.map.objs = S.map.objs.filter(o => !(o.x === x && o.y === y && ['tree', 'pine', 'rock'].includes(o.type)));
    S.map.tiles[i] = SOIL;
    const p = { id: S.eco.nextPlot++, x, y, crop: null, growth: 0, water: 0.5, pest: 0, owner: owner || 0, wilt: 0 };
    S.eco.plots.push(p); return p;
  };
  eco.gardenFor = function (h) {
    const S = G.S; let n = 0;
    for (let y = h.y; y < h.y + h.d && n < 2; y++) {
      const x = h.x + h.w + 1; if (!G.inB(x, y)) continue;
      const i = G.idx(x, y);
      if ([0, 5].includes(S.map.tiles[i]) && !G.hid[i] && !S.map.objs.some(o => o.x === x && o.y === y && !['tree', 'pine', 'rock'].includes(o.type)) && !S.eco.plots.some(p => p.x === x && p.y === y)) { eco.makePlot(x, y, h.id); n++; }
    }
  };
  eco.plotAt = (x, y) => G.S.eco.plots.find(p => p.x === x && p.y === y);

  // ---------- the economy tick ----------
  eco.update = function (dt) {
    const S = G.S, E = S.eco, night = G.isNight(), rain = S.wx.k === 'rain';
    const pan = store();
    if (pan) { if (E._pan !== undefined && pan.berries !== E._pan) add(E.store, 'berry', pan.berries - E._pan); pan.berries = E.store.berry || 0; E._pan = pan.berries; }
    for (const p of E.plots) {
      if (rain) p.water = 1; else p.water = Math.max(0, p.water - dt / (S.wx.k === 'windy' ? 160 : 260));
      if (!p.crop) continue;
      const C = G.CROPS[p.crop];
      const near = E.scare.some(s => Math.hypot(s.x - p.x, s.y - p.y) < 3.5);
      if (!p.pest && p.growth > 0.2 && p.growth < 1 && G.chance(dt * (near ? 0.0004 : 0.0018))) { p.pest = 1; if (G.chance(0.3)) G.log('Beetles are munching on the ' + C.name.toLowerCase() + ' at the farm!', 'farm'); }
      if (p.pest) { p.wilt += dt; if (p.wilt > 90) { p.crop = null; p.growth = 0; p.pest = 0; p.wilt = 0; G.log('Beetles ate a whole plot of ' + C.name.toLowerCase() + '.', 'farm'); continue; } }
      if (p.growth < 1 && p.water > 0 && (!C.night || night)) p.growth = Math.min(1, p.growth + dt / C.grow * (p.pest ? 0.3 : 1) * (p.owner ? 1.15 : 1) * (rain ? 1.2 : 1));
    }
    for (const h of E.hives) { const flowers = E.plots.filter(p => p.crop === 'sunflower' && Math.hypot(p.x - h.x, p.y - h.y) < 5).length; h.honey = Math.min(5, h.honey + dt / (70 - Math.min(flowers, 4) * 10) * (night || rain ? 0.2 : 1)); }
    // price history
    E.sample += dt;
    if (E.sample > 20) { E.sample = 0; for (const k of ['berry', 'wheat', 'carrot', 'pumpkin', 'fish', 'honey', 'bread', 'pie', 'soup', 'glowshroom']) { const h = E.hist[k] = E.hist[k] || []; h.push(eco.price(k)); if (h.length > 40) h.shift(); } }
    // travelling merchant
    if (!E.merchant && S.t > E.nextMerchant) eco.merchantArrives();
    if (E.merchant && S.t > E.merchant.until) { G.log('The Wandering Merchant packed up and left.', 'trade'); E.merchant = null; E.nextMerchant = S.t + G.DAY * G.rnd(1, 1.8); }
    // harvest festival when the storehouse overflows
    if (foodStock() > 25 + G.alive().length && S.t - E.lastFest > G.DAY * 2 && !night) {
      E.lastFest = S.t; S.party = 60; E.festival = 60;
      G.log('HARVEST FESTIVAL! The storehouse is overflowing, so there is a free feast at the plaza.', 'party');
      G.ui && G.ui.toast('Harvest festival! Free feast at the plaza');
      for (const c of G.alive()) { c.task = null; c.path = []; }
    }
    if (E.festival > 0) E.festival -= dt;
    // the community welfare pot slowly refills from taxes
    E.bank = Math.min(9999, E.bank + dt * 0.03 * G.alive().length);
    // every minute: share out a rich pot, and move workers to food jobs if the swarm is hungry
    E.tick = (E.tick || 0) + dt;
    if (E.tick > 60) {
      E.tick = 0;
      const a = G.alive();
      if (E.bank > 250) { const share = Math.floor((E.bank - 200) / Math.max(1, a.length)); if (share > 0) { a.forEach(c => c.glim += share); E.bank -= share * a.length; G.log('The community pot paid everyone ' + share + ' glimmers.', 'trade'); } }
      const foodJobs = a.filter(c => ['farmer', 'fisher', 'beekeeper'].includes(c.job)).length;
      const chefs = a.filter(c => c.job === 'chef');
      const cnt = j => a.filter(o => o.job === j).length;
      if (cnt('trader') > 2) { const c = a.find(o => o.job === 'trader'); c.job = G.pick(['coder', 'cleaner', 'artist']); }
      if (cnt('cleaner') < Math.ceil(a.length / 12)) { const c = a.find(o => ['explorer', 'artist', 'fisher'].includes(o.job)); if (c) c.job = 'cleaner'; }
      const homeless = a.filter(o => !o.home).length, wantB = Math.max(2, Math.ceil(a.length / 9) + (homeless > 2 ? 1 : 0));
      if (cnt('builder') < wantB) { const c = a.find(o => ['explorer', 'artist', 'cleaner', 'trader'].includes(o.job) && !(o.job === 'cleaner' && cnt('cleaner') <= 1)) || (foodStock() > a.length ? a.find(o => o.job === 'farmer' && cnt('farmer') > 3) : null); if (c) { G.log(c.name + ' became a builder to make homes for the growing swarm.', 'build'); c.job = 'builder'; } }
      if ((!G.findHouseSpot(2, 2) || a.length > G.N * 1.3) && G.N < 52 && cnt('explorer') < 2) { const c = a.find(o => ['artist', 'cleaner', 'fisher'].includes(o.job)); if (c) { c.job = 'explorer'; G.log(c.name + ' became an explorer to look for new land.', 'find'); } }
      if (cnt('trader') < 1 && a.length > 8) { const c = a.find(o => ['explorer', 'artist', 'fisher', 'cleaner'].includes(o.job)); if (c) c.job = 'trader'; }
      if (cnt('beekeeper') < 1 && a.length > 12) { const c = a.find(o => ['explorer', 'fisher', 'farmer'].includes(o.job) && o.pers !== 'gardener'); if (c) c.job = 'beekeeper'; }
      if (cnt('artist') < 1 && a.length > 16) { const c = a.find(o => ['explorer', 'cleaner'].includes(o.job)); if (c) c.job = 'artist'; }
      if (cnt('coder') < 2) { const c = a.find(o => ['explorer', 'artist', 'trader'].includes(o.job)); if (c) c.job = 'coder'; }
      if (chefs.length > Math.ceil(a.length * 0.12) + 1) { const c = G.pick(chefs); c.job = 'farmer'; G.log(c.name + ' switched from chef to farmer to grow more food.', 'farm'); }
      else if (foodStock() < a.length && foodJobs < Math.ceil(a.length * 0.4)) {
        const count = j => a.filter(o => o.job === j).length;
        const spare = a.filter(c => ['artist', 'cleaner', 'explorer', 'trader', 'coder', 'builder'].includes(c.job) && !(c.job === 'coder' && count('coder') <= 2) && !(c.job === 'trader' && count('trader') <= 1) && !(c.job === 'cleaner' && count('cleaner') <= a.length / 12) && !(c.job === 'builder' && count('builder') <= Math.max(2, Math.ceil(a.length / 9))) && !(c.job === 'artist' && count('artist') <= 1));
        if (spare.length) { const c = G.pick(spare); const j = G.chance(0.7) ? 'farmer' : 'fisher'; G.log(c.name + ' quit being a ' + G.JOBS[c.job].label.toLowerCase() + ' to become a ' + G.JOBS[j].label.toLowerCase() + '. The swarm needs food!', 'farm'); c.job = j; G.remember(c, 'became a ' + G.JOBS[j].label.toLowerCase()); }
      }
    }
  };

  eco.merchantArrives = function () {
    const S = G.S, P = G.PLAZA;
    const stock = { seed_glowshroom: G.ri(2, 4), seed_pumpkin: G.ri(2, 4), seed_sunflower: G.ri(2, 4), seed_carrot: G.ri(2, 5), honey: G.ri(1, 3), fish: G.ri(1, 4) };
    S.eco.merchant = { until: S.t + 80, x: P.x + P.s + 0.6, y: P.y + 1.5, stock, name: G.pick(['Old Mossback', 'Velvet Peddler', 'Zig the Wanderer', 'Captain Crumb']) };
    G.log(S.eco.merchant.name + ', a Wandering Merchant, rolled into the plaza with rare seeds!', 'trade');
    G.ui && G.ui.toast('A Wandering Merchant arrived!');
    // the storehouse buys rare seeds with the community pot
    for (const k of ['seed_glowshroom', 'seed_pumpkin']) {
      const cost = Math.ceil(G.GOODS[k].base * 1.5) * 2;
      if (S.eco.bank > cost + 30 && stock[k] >= 2) { S.eco.bank -= cost; stock[k] -= 2; add(S.eco.store, k, 2); eco.trade('Storehouse', S.eco.merchant.name, '2 ' + G.GOODS[k].name.toLowerCase(), cost); }
    }
  };

  eco.trade = function (a, b, what, price) {
    const S = G.S;
    S.eco.trades.unshift({ t: S.t, a, b, what, price });
    S.eco.trades = S.eco.trades.slice(0, 40);
  };

  // ---------- helpers for creatures ----------
  const store = () => G.S.map.objs.find(o => o.type === 'pantry');
  const oven = () => G.S.map.objs.find(o => o.type === 'pietable');
  const well = () => G.S.map.objs.find(o => o.type === 'well');
  const near = (c, list) => { let b = null, bd = 1e9; for (const o of list) { const d = Math.hypot(o.x + 0.5 - c.x, o.y + 0.5 - c.y); if (d < bd) { bd = d; b = o; } } return b; };
  const goodsList = inv => Object.entries(inv || {}).filter(([k, n]) => n > 0);
  eco.invText = inv => goodsList(inv).map(([k, n]) => n + ' ' + G.GOODS[k].name.toLowerCase()).join(', ') || 'nothing';
  const bestFood = inv => goodsList(inv).filter(([k]) => isFood(k)).sort((a, b) => G.GOODS[b[0]].food - G.GOODS[a[0]].food)[0];
  const fav = c => ({ gamer: 'pie', coder: 'bread', artist: 'honeycake', gardener: 'carrot', musician: 'honeycake', bookworm: 'bread', chef: 'soup', explorer: 'grilledfish', sleepy: 'honey', mystic: 'glowsoup', prankster: 'pie', athlete: 'fish' })[c.pers] || 'pie';
  eco.fav = fav;

  function eatItem(c, k) {
    const g = G.GOODS[k]; add(c.inv, k, -1);
    c.h = Math.max(0, c.h - g.food); c.j = G.clamp(c.j + (k === fav(c) ? 14 : g.cooked ? 8 : 3), 0, 100);
    if (g.mind) { G.S.bonus += g.mind; G.fx.burst(c.x, c.y, '#c77dff', 6); }
    if (k === fav(c) && G.chance(0.5)) G.bubble(c, 'my favorite!! ' + g.name.toLowerCase(), 2);
    else if (G.chance(0.25)) G.bubble(c, 'mmm ' + g.name.toLowerCase(), 1.6);
  }

  // Called when a swarmling gets hungry. Returns true if it found a plan.
  eco.eat = function (c) {
    const S = G.S; c.inv = c.inv || {};
    if (S.eco.festival > 0) { G.setTask(c, 'feast', oven().x + 0.5, oven().y + 1.4, 2); return true; }
    const own = bestFood(c.inv);
    if (own) { eatItem(c, own[0]); G.setTask(c, 'snack', undefined, undefined, 1.2, { item: own[0] }); return true; }
    if (S.food.length && G.chance(0.6)) return false; // let them chase berries the Hand dropped
    if (foodStock() > 0 || goodsList(S.eco.store).some(([k]) => isFood(k))) { const s = store(); G.setTask(c, 'buyfood', s.x + 1.5, s.y + 0.5, 1); return true; }
    return false;
  };

  // A job's work. Returns true if it set a task.
  eco.work = function (c, job) {
    const S = G.S, E = S.eco; c.inv = c.inv || {};
    const carrying = goodsList(c.inv).filter(([k]) => !(isFood(k) && G.GOODS[k].cooked)).reduce((t, [, n]) => t + n, 0);
    if (carrying >= 3 || (carrying > 0 && G.chance(0.4) && job !== 'chef')) { const s = store(); G.setTask(c, 'deliver2', s.x + 1.5, s.y + 0.5, 1); return true; }
    // anyone helps farm when food is running low
    const low = foodStock() < G.alive().length * 1.2;
    if (low && !['farmer', 'builder', 'chef', 'fisher'].includes(job) && G.chance(0.5)) job = G.chance(0.7) ? 'farmer' : 'fisher';
    switch (job) {
      case 'farmer': return farmWork(c);
      case 'chef': return cookWork(c);
      case 'fisher': { const spots = fishSpots(); const s = near(c, spots); if (!s) return false; G.setTask(c, 'fish', s.x + 0.5, s.y + 0.5, G.rnd(6, 10)); return true; }
      case 'beekeeper': {
        const h = E.hives.filter(h => h.honey >= 1).sort((a, b) => b.honey - a.honey)[0];
        if (h) { G.setTask(c, 'honey', h.x, h.y + 0.6, 3, { hive: E.hives.indexOf(h) }); return true; }
        if (E.hives.length < 5 && c.glim >= 8) { const sp = G.randomOpenCell(c, 4); G.setTask(c, 'hivebuild', sp.x + 0.5, sp.y + 0.5, 6, { at: sp }); return true; }
        return farmWork(c);
      }
      case 'trader': { const b = G.objsOf('board')[0]; G.setTask(c, 'tradejob', b.x + 0.5, b.y + 1.4, 6); return true; }
    }
    return false;
  };
  function fishSpots() {
    const S = G.S, N = G.N, out = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = G.idx(x, y); if (S.map.tiles[i] === 2 || G.block[i] || G.hid[i]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => G.inB(x + a, y + b) && S.map.tiles[G.idx(x + a, y + b)] === 2)) out.push({ x, y });
    }
    return out;
  }
  function farmWork(c) {
    const S = G.S, E = S.eco, h = G.houseOf(c);
    const mine = p => (h && p.owner === h.id) ? -3 : p.owner ? 4 : 0; // own garden first, others' gardens last
    const score = p => Math.hypot(p.x - c.x, p.y - c.y) + mine(p);
    const pick = list => list.sort((a, b) => score(a) - score(b))[0];
    for (const q of E.plots) if (q.claim && (S.t - (q.claimT || 0) > 45 || !G.byId(q.claim) || G.byId(q.claim).dying)) q.claim = 0;
    const claim = q => { q.claim = c.id; q.claimT = S.t; };
    let p = pick(E.plots.filter(p => p.crop && p.growth >= 1 && !p.claim));
    if (p) { claim(p); G.setTask(c, 'harvest2', p.x + 0.5, p.y + 0.5, 2, { plot: p.id }); return true; }
    p = pick(E.plots.filter(p => p.pest && !p.claim));
    if (p) { claim(p); G.setTask(c, 'shoo', p.x + 0.5, p.y + 0.5, 2, { plot: p.id, run: 1 }); return true; }
    const seeds = Object.keys(E.store).filter(k => isSeed(k) && E.store[k] > 0).concat(Object.keys(c.inv).filter(k => isSeed(k)));
    p = pick(E.plots.filter(p => !p.crop && !p.claim));
    if (p && seeds.length) { claim(p); G.setTask(c, 'plant', p.x + 0.5, p.y + 0.5, 2, { plot: p.id }); return true; }
    p = pick(E.plots.filter(p => p.crop && p.water < 0.35 && p.growth < 1 && !p.claim));
    if (p) { claim(p); const w = well(); G.setTask(c, 'fillwater', w.x + 0.5, w.y + 1.5, 1.5, { plot: p.id }); return true; }
    // grow the farm if food is short and every plot is busy
    if (!p && E.plots.length < 10 + G.alive().length * 0.6 && foodStock() < G.alive().length * 2 && G.chance(0.5)) {
      const base = pick(E.plots.slice()) || { x: G.PLAZA.x - 3, y: G.PLAZA.y };
      for (const [dx, dy] of G.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]])) {
        const x = base.x + dx, y = base.y + dy;
        if (!G.inB(x, y)) continue; const i = G.idx(x, y);
        if ([0, 5].includes(S.map.tiles[i]) && !G.hid[i] && !G.block[i] && !G.objAt(x, y) && !(x >= G.PLAZA.x - 1 && x <= G.PLAZA.x + G.PLAZA.s && y >= G.PLAZA.y - 1 && y <= G.PLAZA.y + G.PLAZA.s)) { G.setTask(c, 'till', x + 0.5, y + 0.5, 4, { at: { x, y }, owner: base.owner || 0 }); return true; }
      }
    }
    // otherwise pick wild berries like the old days
    const b = near(c, G.objsOf('bush').filter(x => x.berries > 1));
    if (b) { G.setTask(c, 'forage', b.x + 0.5, b.y + 0.5, 2, { src: b }); return true; }
    return false;
  }
  function bestRecipe() {
    const st = G.S.eco.store;
    return G.RECIPES.filter(r => Object.entries(r.need).every(([k, n]) => (st[k] || 0) >= n + (k === 'wheat' ? 0 : 0)) && (st[r.out] || 0) < 10).sort((a, b) => G.GOODS[b.out].base * b.n - G.GOODS[a.out].base * a.n)[0];
  }
  function cookWork(c) {
    const r = bestRecipe(); if (!r) return farmWork(c);
    const s = store(); G.setTask(c, 'getingr', s.x + 1.5, s.y + 0.5, 1, { recipe: r.out });
    return true;
  }

  // ---------- when a swarmling reaches the place ----------
  eco.arrive = function (c, T) {
    const S = G.S, E = S.eco, plot = T.plot ? E.plots.find(p => p.id === T.plot) : null;
    switch (T.k) {
      case 'snack': eatItem(c, T.item); T.ph = 'do'; return true;
      case 'feast': { const k = G.pick(['pie', 'soup', 'bread', 'honeycake']); c.h = Math.max(0, c.h - G.GOODS[k].food); c.j = G.clamp(c.j + 15, 0, 100); G.bubble(c, G.pick(['FEAST!!', 'yum ' + G.GOODS[k].name.toLowerCase(), 'best festival ever']), 2); T.ph = 'do'; return true; }
      case 'buyfood': {
        const opts = goodsList(E.store).filter(([k]) => isFood(k)).map(([k]) => k).sort((a, b) => (b === fav(c)) - (a === fav(c)) || G.GOODS[b].food / eco.buyPrice(b) - G.GOODS[a].food / eco.buyPrice(a));
        let got = opts.find(k => eco.buyPrice(k) <= c.glim);
        if (got) { const pr = eco.buyPrice(got); c.glim -= pr; E.bank += pr; add(E.store, got, -1); add(c.inv, got, 1); eatItem(c, got); eco.trade(c.name, 'Storehouse', '1 ' + G.GOODS[got].name.toLowerCase(), pr); }
        else if (opts.length) { got = opts[opts.length - 1]; add(E.store, got, -1); add(c.inv, got, 1); eatItem(c, got); c.j = G.clamp(c.j - 3, 0, 100); if (G.chance(0.3)) G.bubble(c, 'free ration... thanks swarm', 2); }
        // a rich swarmling buys a snack for later
        if (c.glim > 25) { const k = opts.find(k => (E.store[k] || 0) > 0 && eco.buyPrice(k) <= c.glim - 10); if (k) { const pr = eco.buyPrice(k); c.glim -= pr; E.bank += pr; add(E.store, k, -1); add(c.inv, k, 1); } }
        T.ph = 'do'; return true;
      }
      case 'deliver2': {
        let earned = 0, list = [];
        for (const [k, n] of goodsList(c.inv)) {
          if (isFood(k) && G.GOODS[k].cooked) continue; // keep cooked snacks
          if (isFood(k) && k === fav(c) && n === 1) continue; // keep one favorite
          const pr = isSeed(k) ? 1 : eco.sellPrice(k);
          earned += pr * n; add(E.store, k, n); add(c.inv, k, -n); list.push(n + ' ' + G.GOODS[k].name.toLowerCase());
        }
        earned = Math.min(earned, Math.max(0, Math.floor(E.bank)));
        E.bank -= earned; c.glim += earned;
        if (list.length) { eco.trade(c.name, 'Storehouse', list.join(', '), earned); if (G.chance(0.15)) G.post(c, 'sold ' + list.join(' and ') + ' to the storehouse for ' + earned + ' glimmers'); }
        T.ph = 'do'; return true;
      }
      case 'harvest2': {
        if (!plot || !plot.crop || plot.growth < 1) { if (plot) plot.claim = 0; c.task = null; return true; }
        const C = G.CROPS[plot.crop], n = G.ri(C.yield[0], C.yield[1]) + (plot.owner ? 1 : 0), sd = G.ri(C.seeds[0], C.seeds[1]);
        add(c.inv, C.out || plot.crop, n); add(c.inv, 'seed_' + plot.crop, sd);
        G.fx.burst(plot.x + 0.5, plot.y + 0.5, C.col, 6);
        if (G.chance(0.12)) G.post(c, G.pick(['harvested ' + n + ' ' + C.name.toLowerCase() + '!! farm life', 'the ' + C.name.toLowerCase() + ' came out SO good', 'my back hurts but look at these ' + C.name.toLowerCase()]));
        G.remember(c, 'harvested ' + C.name.toLowerCase());
        plot.crop = null; plot.growth = 0; plot.pest = 0; plot.wilt = 0; plot.claim = 0;
        c.glim += 1; T.ph = 'do'; return true;
      }
      case 'plant': {
        if (!plot || plot.crop) { if (plot) plot.claim = 0; c.task = null; return true; }
        const own = Object.keys(c.inv).filter(k => isSeed(k));
        let seed = own.length ? G.pick(own) : null, from = c.inv;
        if (!seed) { const st = Object.keys(E.store).filter(k => isSeed(k) && E.store[k] > 0); if (!st.length) { plot.claim = 0; c.task = null; return true; }
          // mystics love glowshrooms, gardeners love sunflowers
          seed = (c.pers === 'mystic' && st.includes('seed_glowshroom')) ? 'seed_glowshroom' : (c.pers === 'gardener' && st.includes('seed_sunflower') && G.chance(0.5)) ? 'seed_sunflower' : G.pick(st); from = E.store; }
        add(from, seed, -1); plot.crop = G.GOODS[seed].seed; plot.growth = 0; plot.water = Math.max(plot.water, 0.6); plot.claim = 0;
        G.bubble(c, 'planted ' + G.CROPS[plot.crop].name.toLowerCase(), 1.8);
        T.ph = 'do'; return true;
      }
      case 'fillwater': { T.k = 'water2'; T.ph = 'go'; T.t = 1.5; if (!plot || !G.goTo(c, plot.x + 0.5, plot.y + 0.5)) { if (plot) plot.claim = 0; c.task = null; } return true; }
      case 'water2': { if (plot) { plot.water = 1; plot.claim = 0; G.fx.burst(plot.x + 0.5, plot.y + 0.5, '#8ecae6', 5); } T.ph = 'do'; return true; }
      case 'shoo': { if (plot) { plot.pest = 0; plot.wilt = 0; plot.claim = 0; G.bubble(c, G.pick(['shoo beetles!', 'get out of my carrots!', 'go away bugs']), 1.8); } T.ph = 'do'; return true; }
      case 'till': { const a = T.at; if (a && !eco.plotAt(a.x, a.y) && !G.objAt(a.x, a.y) && !G.hid[G.idx(a.x, a.y)]) { eco.makePlot(a.x, a.y, T.owner); G.rebuildGrid(); if (G.chance(0.3)) G.log(c.name + ' dug a new farm plot.', 'farm'); } T.ph = 'do'; return true; }
      case 'forage': { const b = T.src; const n = Math.min(2, b.berries); b.berries -= n; add(c.inv, 'berry', n); T.ph = 'do'; return true; }
      case 'fish': { T.ph = 'do'; return true; }
      case 'honey': { const h = E.hives[T.hive]; if (h && h.honey >= 1) { const n = Math.floor(h.honey); h.honey -= n; add(c.inv, 'honey', n); G.bubble(c, 'sticky!', 1.5); } T.ph = 'do'; return true; }
      case 'hivebuild': { if (E.hives.length < 5 && c.glim >= 8) { c.glim -= 8; E.hives.push({ x: T.at.x + 0.5, y: T.at.y + 0.5, honey: 0 }); G.log(c.name + ' built a new beehive.', 'farm'); } T.ph = 'do'; return true; }
      case 'getingr': {
        const r = G.RECIPES.find(r => r.out === T.recipe);
        if (!r || !Object.entries(r.need).every(([k, n]) => (E.store[k] || 0) >= n)) { c.task = null; return true; }
        for (const [k, n] of Object.entries(r.need)) add(E.store, k, -n);
        T.k = 'cook2'; T.t = 6; T.ph = 'go'; const o = oven();
        if (!G.goTo(c, o.x + 1.5, o.y + 0.5)) { for (const [k, n] of Object.entries(r.need)) add(E.store, k, n); c.task = null; }
        return true;
      }
      case 'cook2': { G.bubble(c, 'cooking ' + G.GOODS[T.recipe].name.toLowerCase() + '...', 2.5); T.ph = 'do'; return true; }
      case 'tradejob': { T.ph = 'do'; return true; }
    }
    return false;
  };

  // ---------- when the work is done ----------
  eco.finish = function (c, T) {
    const S = G.S, E = S.eco;
    switch (T.k) {
      case 'fish': {
        const caught = Math.random() < 0.55 ? G.ri(1, 2) : 0;
        if (caught) { add(c.inv, 'fish', caught); G.bubble(c, caught > 1 ? 'two fish!!' : 'got one!', 1.6); G.fx.burst(c.x, c.y, '#8ecae6', 4); if (G.chance(0.05)) { G.post(c, 'caught a fish THIS big at the pond'); } if (G.chance(0.03)) { c.glim += 15; G.log(c.name + ' fished up a glimmering bottle with 15 glimmers inside!', 'find'); } }
        else if (G.chance(0.3)) G.bubble(c, 'nothing...', 1.4);
        c.glim += 1; return true;
      }
      case 'cook2': {
        const r = G.RECIPES.find(r => r.out === T.recipe);
        add(E.store, r.out, r.n); const pay = Math.min(4, Math.floor(E.bank)); E.bank -= pay; c.glim += pay;
        G.fx.burst(c.x, c.y, '#ffd166', 5);
        if (G.chance(0.15)) G.post(c, 'just cooked ' + r.n + ' ' + G.GOODS[r.out].name.toLowerCase() + '! get it at the storehouse');
        // keep the old pie table visual in sync
        const o = oven(); if (o) o.pies = Math.min(8, (E.store.pie || 0) + (E.store.bread || 0) + (E.store.soup || 0));
        return true;
      }
      case 'tradejob': {
        // the trader balances the storehouse: exports big surpluses, imports when the swarm is starving
        const pay = Math.min(3, Math.floor(E.bank)); E.bank -= pay; c.glim += pay;
        for (const [k, n] of goodsList(E.store)) if (!isSeed(k) && n > TARGET(k) * 2.5) { const x = n - TARGET(k) * 2; add(E.store, k, -x); const g = Math.round(x * G.GOODS[k].base * 0.6); E.bank += g; eco.trade(c.name, 'Faraway towns', x + ' ' + G.GOODS[k].name.toLowerCase(), g); G.post(c, 'exported ' + x + ' ' + G.GOODS[k].name.toLowerCase() + ' to faraway towns. the swarm is rich!'); break; }
        if (foodStock() < 3 && E.bank > 40) { add(E.store, 'berry', 8); E.bank -= 24; eco.trade('Faraway towns', c.name, '8 berries', 24); G.log(c.name + ' imported emergency berries for the swarm.', 'trade'); }
        if (E.merchant) { for (const k of Object.keys(E.merchant.stock)) if (E.merchant.stock[k] > 0 && E.bank > 30 && (E.store[k] || 0) < 3) { E.merchant.stock[k]--; add(E.store, k, 1); const pr = Math.ceil(G.GOODS[k].base * 1.5); E.bank -= pr; eco.trade(c.name, E.merchant.name, '1 ' + G.GOODS[k].name.toLowerCase(), pr); break; } }
        return true;
      }
      case 'harvest2': case 'plant': case 'water2': case 'shoo': case 'till': case 'forage': case 'honey': case 'hivebuild': case 'getingr': case 'deliver2': c.j = G.clamp(c.j + 4, 0, 100); return true;
      case 'snack': case 'feast': case 'buyfood': return true;
    }
    return false;
  };

  // two swarmlings meeting may trade food for glimmers
  eco.socialTrade = function (a, b) {
    for (const [seller, buyer] of [[a, b], [b, a]]) {
      if (buyer.h < 45) continue;
      const f = bestFood(seller.inv || {}); if (!f) continue;
      const k = f[0], pr = Math.max(1, Math.round(eco.price(k) * (seller.fr[buyer.id] > 5 ? 0.5 : 1)));
      if (buyer.glim < pr) { if (seller.fr[buyer.id] > 6 || seller.pers === 'chef') { add(seller.inv, k, -1); add(buyer.inv = buyer.inv || {}, k, 1); G.befriend(seller, buyer, 2); eco.trade(seller.name, buyer.name, '1 ' + G.GOODS[k].name.toLowerCase() + ' (gift)', 0); G.bubble(seller, 'here, have my ' + G.GOODS[k].name.toLowerCase(), 2); } continue; }
      add(seller.inv, k, -1); add(buyer.inv = buyer.inv || {}, k, 1); seller.glim += pr; buyer.glim -= pr;
      eco.trade(seller.name, buyer.name, '1 ' + G.GOODS[k].name.toLowerCase(), pr);
      G.bubble(seller, 'deal! ' + pr + ' glimmers', 2);
      return;
    }
  };

  // is there food work waiting for this swarmling?
  eco.urgent = function (c) {
    const E = G.S.eco;
    if (c.job === 'builder') return G.S.houses.some(h => h.built < 1) || G.alive().some(o => !o.home && o.g >= 0.8);
    if (c.job === 'chef') return !!bestRecipe();
    if (c.job === 'fisher' || c.job === 'beekeeper') return foodStock() < G.alive().length * 1.5;
    if (c.job === 'farmer') return E.plots.some(p => !p.claim && ((p.crop && (p.growth >= 1 || p.pest || p.water < 0.35)) || (!p.crop && Object.keys(E.store).some(k => isSeed(k) && E.store[k] > 0))));
    return false;
  };

  // player commands from chat
  eco.forced = function (c, f) {
    const S = G.S;
    if (f === 'plant' || f === 'harvest' || f === 'water') return farmWork(c);
    if (f === 'fish') { const s = near(c, fishSpots()); if (s) { G.setTask(c, 'fish', s.x + 0.5, s.y + 0.5, 8); return true; } return false; }
    if (f === 'cook') return cookWork(c);
    if (f === 'trade' || f === 'sell') { if (goodsList(c.inv).length) { const s = store(); G.setTask(c, 'deliver2', s.x + 1.5, s.y + 0.5, 1); return true; } const b = G.objsOf('board')[0]; G.setTask(c, 'tradejob', b.x + 0.5, b.y + 1.4, 5); return true; }
    return false;
  };

  // the Hand can tap a plot
  eco.tapPlot = function (p) {
    const S = G.S;
    if (p.pest) { p.pest = 0; p.wilt = 0; G.ui.toast('You squished the beetles!'); G.fx.burst(p.x + 0.5, p.y + 0.5, '#333', 5); return; }
    if (p.crop && p.water < 0.5) { p.water = 1; G.ui.toast('You watered the ' + G.CROPS[p.crop].name.toLowerCase() + '.'); G.fx.burst(p.x + 0.5, p.y + 0.5, '#8ecae6', 6); return; }
    if (!p.crop) { G.ui.toast('Empty plot. Farmers will plant here when they have seeds. Buy seeds at swarm://market'); return; }
    G.ui.toast(G.CROPS[p.crop].name + ': ' + Math.round(p.growth * 100) + '% grown' + (p.growth >= 1 ? ', ready to harvest!' : '') + (G.CROPS[p.crop].night ? ' (only grows at night)' : ''));
  };
  eco.stage = p => p.crop ? Math.min(4, Math.floor(p.growth * 4)) : -1;

  // ---------- drawing (uses the renderer's tools) ----------
  eco.drawGround = function () {
    const R = G.R, S = G.S, t = R.time();
    for (const p of S.eco.plots) {
      const wet = p.water > 0.35;
      R.poly([R.P(p.x + 0.06, p.y + 0.06, 0.02), R.P(p.x + 0.94, p.y + 0.06, 0.02), R.P(p.x + 0.94, p.y + 0.94, 0.02), R.P(p.x + 0.06, p.y + 0.94, 0.02)], wet ? '#5c3d24' : '#8b6340');
      for (let k = 1; k < 4; k++) R.line(R.P(p.x + 0.1, p.y + k / 4, 0.03), R.P(p.x + 0.9, p.y + k / 4, 0.03), wet ? '#4a3020' : '#7a5535', 1.5);
    }
  };
  eco.drawables = function () {
    const R = G.R, S = G.S, E = S.eco, out = [], t = R.time();
    for (const p of E.plots) if (p.crop) out.push({ k: p.x + p.y + 0.6, f: () => drawCrop(p, t) });
    for (const h of E.hives) out.push({ k: h.x + h.y, f: () => drawHive(h, t) });
    for (const s of E.scare) out.push({ k: s.x + s.y, f: () => drawScare(s, t) });
    if (E.merchant) out.push({ k: E.merchant.x + E.merchant.y, f: () => drawCart(E.merchant, t) });
    return out;
  };
  function drawCrop(p, t) {
    const R = G.R, cx = R.ctx(), C = G.CROPS[p.crop], st = eco.stage(p), ready = p.growth >= 1;
    const sway = Math.sin(t * 2 + p.x) * 1.2;
    for (let k = 0; k < 4; k++) {
      const ox = 0.25 + (k % 2) * 0.5, oy = 0.25 + Math.floor(k / 2) * 0.5;
      const [sx, sy] = R.P(p.x + ox, p.y + oy, 0.03);
      if (st === 0) { cx.fillStyle = C.leaf; cx.beginPath(); cx.ellipse(sx - 2, sy - 3, 2.5, 1.5, -0.6, 0, 7); cx.ellipse(sx + 2, sy - 3, 2.5, 1.5, 0.6, 0, 7); cx.fill(); continue; }
      const hgt = 4 + st * 4;
      if (p.crop === 'wheat') { cx.strokeStyle = ready ? '#d4a017' : C.leaf; cx.lineWidth = 1.6; for (let s = -1; s <= 1; s++) { cx.beginPath(); cx.moveTo(sx + s * 2, sy); cx.lineTo(sx + s * 3 + sway, sy - hgt * 1.4); cx.stroke(); if (st >= 3) { cx.fillStyle = C.col; cx.beginPath(); cx.ellipse(sx + s * 3 + sway, sy - hgt * 1.4 - 3, 1.8, 4, 0, 0, 7); cx.fill(); } } }
      else if (p.crop === 'carrot') { cx.fillStyle = C.leaf; for (let s = -1; s <= 1; s++) { cx.beginPath(); cx.ellipse(sx + s * 2.5 + sway * 0.5, sy - hgt * 0.7, 1.6, hgt * 0.5, s * 0.4, 0, 7); cx.fill(); } if (st >= 3) { cx.fillStyle = C.col; cx.beginPath(); cx.moveTo(sx - 3, sy - 1); cx.lineTo(sx + 3, sy - 1); cx.lineTo(sx, sy + 4); cx.fill(); } }
      else if (p.crop === 'pumpkin') { cx.strokeStyle = C.leaf; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(sx - 6, sy); cx.quadraticCurveTo(sx, sy - 4, sx + 6, sy); cx.stroke(); cx.fillStyle = C.leaf; cx.beginPath(); cx.ellipse(sx - 4, sy - 3, 3.5, 2.2, 0, 0, 7); cx.fill(); if (st >= 2) { const r = 2 + st * 1.4; cx.fillStyle = C.col; cx.beginPath(); cx.ellipse(sx + 2, sy - r * 0.7, r * 1.2, r * 0.9, 0, 0, 7); cx.fill(); cx.strokeStyle = '#c26a00'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(sx + 2, sy - r * 1.5); cx.lineTo(sx + 2, sy); cx.stroke(); } }
      else if (p.crop === 'glowshroom') { const r = 1.5 + st * 1.2; cx.fillStyle = '#e9ecef'; cx.fillRect(sx - 1, sy - r * 1.6, 2, r * 1.6); cx.fillStyle = C.col; cx.beginPath(); cx.ellipse(sx, sy - r * 1.6, r * 1.3, r * 0.8, 0, Math.PI, 0); cx.fill(); if (st >= 2) R.light(p.x + ox, p.y + oy, 0.2, 16 + st * 4, '181,108,255', 0.8); }
      else if (p.crop === 'sunflower') { cx.strokeStyle = C.leaf; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(sx, sy); cx.lineTo(sx + sway, sy - hgt * 1.8); cx.stroke(); if (st >= 2) { const r = st * 1.6; cx.fillStyle = C.col; cx.beginPath(); cx.arc(sx + sway, sy - hgt * 1.8, r + 1.5, 0, 7); cx.fill(); cx.fillStyle = '#6d4425'; cx.beginPath(); cx.arc(sx + sway, sy - hgt * 1.8, r * 0.55, 0, 7); cx.fill(); } }
    }
    if (ready) { const [sx, sy] = R.P(p.x + 0.5, p.y + 0.5, 0.9); cx.fillStyle = '#fff'; cx.font = 'bold 12px Fredoka'; cx.textAlign = 'center'; cx.fillText('✦', sx, sy + Math.sin(t * 3) * 2); }
    if (p.pest) { cx.fillStyle = '#1b1b1b'; for (let k = 0; k < 4; k++) { const [bx, by] = R.P(p.x + 0.3 + Math.sin(t * 2 + k) * 0.2, p.y + 0.3 + Math.cos(t * 2.3 + k * 2) * 0.2, 0.05); cx.beginPath(); cx.ellipse(bx, by, 2.4, 1.6, 0, 0, 7); cx.fill(); } }
    if (p.crop && p.water < 0.2 && !ready) { const [sx, sy] = R.P(p.x + 0.5, p.y + 0.5, 0.7); cx.fillStyle = '#8ecae6'; cx.beginPath(); cx.moveTo(sx, sy - 6); cx.quadraticCurveTo(sx + 5, sy + 1, sx, sy + 2); cx.quadraticCurveTo(sx - 5, sy + 1, sx, sy - 6); cx.fill(); }
  }
  function drawHive(h, t) {
    const R = G.R, cx = R.ctx();
    R.box(h.x - 0.05, h.y - 0.05, 0, 0.1, 0.1, 0.35, '#6d4425');
    const [sx, sy] = R.P(h.x, h.y, 0.35);
    for (let k = 0; k < 3; k++) { cx.fillStyle = k % 2 ? '#f6bd60' : '#e9a23b'; cx.beginPath(); cx.ellipse(sx, sy - 4 - k * 6, 10 - k * 2, 4, 0, 0, 7); cx.fill(); }
    cx.fillStyle = '#3d2c1e'; cx.beginPath(); cx.arc(sx, sy - 6, 2, 0, 7); cx.fill();
    if (!G.isNight()) for (let k = 0; k < 3; k++) { const a = t * 3 + k * 2.1; cx.fillStyle = '#222'; cx.beginPath(); cx.arc(sx + Math.cos(a) * 14, sy - 14 + Math.sin(a * 1.3) * 6, 1.6, 0, 7); cx.fill(); cx.fillStyle = '#ffd166'; cx.beginPath(); cx.arc(sx + Math.cos(a) * 14 + 1, sy - 14 + Math.sin(a * 1.3) * 6, 1, 0, 7); cx.fill(); }
    if (h.honey >= 1) { cx.fillStyle = '#f4a261'; cx.font = 'bold 10px Fredoka'; cx.textAlign = 'center'; cx.fillText('honey', sx, sy - 28); }
  }
  function drawScare(s, t) {
    const R = G.R, cx = R.ctx();
    R.box(s.x - 0.03, s.y - 0.03, 0, 0.06, 0.06, 1.0, '#8b5e34');
    const [sx, sy] = R.P(s.x, s.y, 0.8);
    cx.strokeStyle = '#8b5e34'; cx.lineWidth = 2.5; cx.beginPath(); cx.moveTo(sx - 14, sy + Math.sin(t) * 1); cx.lineTo(sx + 14, sy - Math.sin(t) * 1); cx.stroke();
    cx.fillStyle = '#bc4749'; cx.fillRect(sx - 7, sy - 2, 14, 12);
    cx.fillStyle = '#f1dca7'; cx.beginPath(); cx.arc(sx, sy - 9, 6, 0, 7); cx.fill();
    cx.fillStyle = '#c9a227'; cx.beginPath(); cx.moveTo(sx - 9, sy - 12); cx.lineTo(sx + 9, sy - 12); cx.lineTo(sx, sy - 22); cx.fill();
    cx.fillStyle = '#222'; cx.fillRect(sx - 3, sy - 10, 2, 2); cx.fillRect(sx + 1, sy - 10, 2, 2);
  }
  function drawCart(m, t) {
    const R = G.R, cx = R.ctx();
    R.box(m.x - 0.4, m.y - 0.3, 0.2, 0.8, 0.6, 0.35, '#7f5539');
    for (const [dx, dy] of [[-0.3, 0.32], [0.3, 0.32]]) { const [wx, wy] = R.P(m.x + dx, m.y + dy, 0.15); cx.fillStyle = '#3d2c1e'; cx.beginPath(); cx.ellipse(wx, wy, 5, 7, 0, 0, 7); cx.fill(); }
    const top = R.P(m.x, m.y, 1.3);
    cx.fillStyle = '#e63946'; cx.beginPath(); cx.moveTo(top[0] - 26, top[1] + 10); cx.quadraticCurveTo(top[0], top[1] - 12, top[0] + 26, top[1] + 10); cx.fill();
    cx.fillStyle = '#fff'; for (let k = 0; k < 3; k++) cx.fillRect(top[0] - 18 + k * 14, top[1] + 2 - (k === 1 ? 5 : 0), 5, 8);
    // the merchant: a tall grey hooded swarmling
    const [sx, sy] = R.P(m.x + 0.6, m.y + 0.4, 0);
    cx.fillStyle = '#6c757d'; cx.beginPath(); cx.ellipse(sx, sy - 12 + Math.sin(t * 2) * 1, 10, 13, 0, 0, 7); cx.fill();
    cx.fillStyle = '#495057'; cx.beginPath(); cx.moveTo(sx - 10, sy - 14); cx.lineTo(sx, sy - 32); cx.lineTo(sx + 10, sy - 14); cx.fill();
    cx.fillStyle = '#ffd166'; cx.beginPath(); cx.arc(sx, sy - 15, 3, 0, 7); cx.fill();
    R.light(m.x, m.y, 1, 50, '255,209,102', 0.7);
    const [lx, ly] = R.P(m.x, m.y, 1.9); cx.fillStyle = '#000a'; cx.fillRect(lx - 34, ly - 9, 68, 16); cx.fillStyle = '#ffd166'; cx.font = '600 11px Fredoka'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('MERCHANT', lx, ly);
  }
})(window.G);
