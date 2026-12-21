// Ideas borrowed from classic life sims:
//  - genes that are inherited and mutate (Creatures)
//  - habits trained by petting and scolding (Black & White)
//  - furniture that advertises what it is good for (The Sims "smart objects")
//  - a storyteller that paces good and bad events (RimWorld)
//  - crises that only the Hand can fix, so the player always matters
(function (G) {
  // ---------- genes ----------
  const GENES = { size: [0.8, 1.25], speed: [0.8, 1.3], metab: [0.8, 1.25], social: [0.6, 1.4], curious: [0.5, 1.5], work: [0.7, 1.3] };
  G.GENE_LABEL = { size: 'size', speed: 'speed', metab: 'appetite', social: 'chattiness', curious: 'curiosity', work: 'work ethic' };
  G.initGenes = function (c, parent) {
    if (c.genes) return;
    c.genes = {};
    for (const [k, [lo, hi]] of Object.entries(GENES)) {
      const base = parent && parent.genes ? parent.genes[k] : G.rnd(lo, hi);
      // children are close to their parent, with a small random mutation
      c.genes[k] = Math.round(G.clamp(base + (parent ? G.rnd(-0.08, 0.08) + (G.chance(0.08) ? G.rnd(-0.2, 0.2) : 0) : 0), lo - 0.1, hi + 0.1) * 100) / 100;
    }
    c.gen = parent ? (parent.gen || 1) + 1 : 1;
  };
  G.ensureCreature = function (c) {
    const P = c.parent ? G.byId(c.parent) : null;
    G.initGenes(c, P);
    c.fun = c.fun ?? 70; c.habits = c.habits || {}; c.treat = c.treat || 0; c.inv = c.inv || {};
    c.kids = c.kids || [];
  };
  G.geneText = c => Object.entries(c.genes || {}).map(([k, v]) => `${G.GENE_LABEL[k]} ${v.toFixed(2)}`).join(' · ');

  // ---------- habits (pet = more of this, scold = less of this) ----------
  const HABIT_OF = { eat: 'eat', snack: 'eat', buyfood: 'eat', feast: 'eat', chill: 'fun', pc: 'pc', social: 'social', chat: 'social', wander: 'explore', explore: 'explore', shop: 'shop', pray: 'pray', dance: 'dance', sleep: 'sleep' };
  const WORK = ['harvest', 'deliver', 'build', 'code', 'paint', 'fetch', 'bake', 'clean', 'harvest2', 'deliver2', 'plant', 'fillwater', 'water2', 'shoo', 'till', 'forage', 'fish', 'honey', 'hivebuild', 'getingr', 'cook2', 'tradejob'];
  G.habitOf = k => WORK.includes(k) ? 'work' : HABIT_OF[k] || null;
  G.HABIT_LABEL = { eat: 'eating', fun: 'playing at home', pc: 'using the computer', social: 'visiting friends', explore: 'wandering', shop: 'shopping', pray: 'praying', dance: 'dancing', sleep: 'sleeping', work: 'working', mess: 'making messes' };
  // what the swarmling is doing right now, or did in the last 10 seconds
  G.recentHabit = c => {
    if (G.S.t - (c.lastMess || -99) < 8) return 'mess';
    const k = c.task ? G.habitOf(c.task.k) : null;
    if (k) return k;
    if (c.lastAct && G.S.t - c.lastAct.t < 10) return G.habitOf(c.lastAct.k);
    return null;
  };
  G.train = function (c, good) {
    const h = G.recentHabit(c);
    c.treat = G.clamp((c.treat || 0) + (good ? 1 : -1), -20, 20);
    if (!h) return null;
    c.habits[h] = G.clamp((c.habits[h] || 0) + (good ? 1 : -1), -5, 5);
    G.remember(c, (good ? 'the Hand petted me for ' : 'the Hand scolded me for ') + G.HABIT_LABEL[h]);
    return h;
  };
  G.habitBoost = (c, h) => 1 + G.clamp((c.habits && c.habits[h]) || 0, -5, 5) * 0.15;

  // ---------- smart objects: what each piece of furniture is good for ----------
  // fun = cures boredom, energy = rest, social = feels connected
  G.ADS = {
    bed: { energy: 5 }, big_bed: { energy: 7, fun: 1 }, couch: { energy: 3, fun: 1 }, beanbag: { energy: 2, fun: 2 }, armchair: { energy: 2, fun: 2 },
    console: { fun: 5 }, arcade: { fun: 6 }, battlestation: { fun: 5, social: 2 }, triple_desk: { fun: 3, social: 2 }, desk_pc: { fun: 3, social: 2 }, laptop_desk: { fun: 2, social: 2 }, crt: { fun: 3, social: 1 },
    bookshelf: { fun: 3 }, piano: { fun: 5 }, guitar: { fun: 4 }, drums: { fun: 5 }, speaker: { fun: 2 }, records: { fun: 3 }, aquarium: { fun: 2, energy: 1 },
    telescope: { fun: 4 }, globe: { fun: 2 }, crystal_ball: { fun: 3 }, crystals: { fun: 1 }, candles: { energy: 1 }, weights: { fun: 3 }, treadmill: { fun: 3 }, easel: { fun: 4 },
    plant: { energy: 1 }, big_plant: { energy: 1, fun: 1 }, cat: { fun: 3, social: 2 }, tea: { energy: 2, social: 1 }, robot: { fun: 3 }, jack_box: { fun: 3 }, tent: { fun: 2, energy: 1 },
    pillow: { energy: 3 }, table: { social: 2 }, sculpture: { fun: 1 }, fossil: { fun: 2 }, trophy: { fun: 1 }, server_rack: { fun: 1 }, lava_lamp: { fun: 2 }, stove: { fun: 1 }, records2: {}
  };
  // nicer (pricier) things do more for you, like in The Sims
  G.adOf = (t, need) => { const a = G.ADS[t]; if (!a || !a[need]) return 0; return a[need] * (1 + (G.ITEMS[t]?.price || 0) / 80); };

  // ---------- storyteller ----------
  G.TELLERS = {
    calm: { name: 'Calm Cleo', desc: 'mostly good surprises, rare small troubles', badChance: 0.25, gap: [200, 320] },
    classic: { name: 'Classic Cass', desc: 'calm stretches, then rising trouble, then a breather', badChance: 0.55, gap: [140, 240] },
    wild: { name: 'Wild Randy', desc: 'anything can happen at any time', badChance: 0.6, gap: [70, 200] }
  };
  const dir = G.dir = {};
  dir.init = function (S) {
    S.dir = S.dir || { teller: 'classic', tension: 0, next: S.t + 150, history: [] };
    S.crises = S.crises || [];
  };
  const active = k => G.S.crises.some(c => c.type === k);

  const GOOD = {
    berryRain: { w: 3, run() { G.dropFood(18); return 'A warm wind blew berries in from far away. Berry rain!'; } },
    shootingStar: { w: 2, run() { G.S.bonus += 10; G.S.glimmers += 5; return 'A shooting star crossed the sky. The swarm made a wish (+5 glimmers for you).'; } },
    bloom: { w: 2, run() { G.S.eco.plots.forEach(p => { if (p.crop) p.growth = Math.min(1, p.growth + 0.3); p.water = 1; }); return 'A golden morning dew made every crop grow faster.'; } },
    visitor: { w: 2, run() { if (G.alive().length >= 80) return null; const c = G.newCreature(G.pick(G.PKEYS), 1.5, G.rnd(3, G.N - 3)); G.remember(c, 'walked in from beyond the edge'); return 'A traveller named ' + c.name + ' walked in from beyond the edge and decided to stay.'; } },
    treasure: { w: 1, run() { const g = G.ri(10, 25); G.S.glimmers += g; return 'Someone found an old chest buried by the pond and gave it to the Hand: +' + g + ' glimmers.'; } },
    rainbow: { w: 2, run() { G.alive().forEach(c => c.j = Math.min(100, c.j + 20)); return 'A rainbow appeared over the island. Everyone cheered.'; } }
  };
  const BAD = {
    fire: { w: 3, ok: S => S.houses.some(h => h.built >= 1 && !h.fire), start: S => { const h = G.pick(S.houses.filter(h => h.built >= 1 && !h.fire)); h.fire = 0.15; return { type: 'fire', house: h.id, text: 'FIRE at ' + h.name + '! Tap the house to put it out.' }; } },
    sickness: { w: 2, ok: S => G.alive().length >= 6, start: S => { const c = G.pick(G.alive().filter(c => !c.immune || c.immune < S.t)); c.sick = 0.1; return { type: 'sick', text: c.name + ' caught the Sniffles and it spreads! Tap sick (green) swarmlings to heal them.' }; } },
    plague: { w: 2, ok: S => S.eco.plots.filter(p => p.crop).length >= 4, start: S => { S.eco.plots.forEach(p => { if (p.crop && G.chance(0.6)) { p.pest = 1; p.wilt = 30; } }); return { type: 'plague', text: 'A beetle swarm landed on the farm! Tap the plots with beetles to squish them.' }; } },
    lost: { w: 2, ok: S => G.alive().some(c => c.g < 1 || c.gen > 1), start: S => { const c = G.pick(G.alive().filter(c => c.g < 1 || c.gen > 1)); const edge = G.randomOpenCell({ x: G.chance(0.5) ? 1 : G.N - 2, y: G.ri(1, G.N - 2) }, 2); c.x = edge.x + 0.5; c.y = edge.y + 0.5; c.path = []; c.task = null; c.lost = S.t; G.bubble(c, 'help! where am i?', 5); return { type: 'lost', who: c.id, text: c.name + ' wandered off and got lost at the edge of the world! Find them and tap them.' }; } },
    storm: { w: 1, ok: S => S.houses.some(h => h.built >= 1 && !h.fire), start: S => { S.wx = { k: 'rain', until: S.t + 90 }; G.flash = 1; const h = G.pick(S.houses.filter(h => h.built >= 1 && !h.fire)); h.fire = 0.25; return { type: 'fire', house: h.id, text: 'Lightning struck ' + h.name + ' and set it on fire! Tap it to put it out.' }; } }
  };
  const pickW = obj => { const list = Object.entries(obj).filter(([, e]) => !e.ok || e.ok(G.S)); let t = list.reduce((a, [, e]) => a + e.w, 0) * Math.random(); for (const [k, e] of list) { t -= e.w; if (t <= 0) return [k, e]; } return list[0]; };

  dir.update = function (dt) {
    const S = G.S, T = G.TELLERS[S.dir.teller] || G.TELLERS.classic;
    if (!S.crises.length) S.dir.tension = Math.min(100, S.dir.tension + dt * 0.25);
    updateCrises(dt);
    if (S.t < S.dir.next || S.crises.length || G.ui.busy() || G.alive().length < 4) return;
    // classic storyteller: the longer it has been calm, the more likely trouble is
    const badP = S.dir.teller === 'classic' ? T.badChance * (0.3 + S.dir.tension / 70) : T.badChance;
    const struggling = G.alive().length < 8 || G.alive().reduce((a, c) => a + c.j, 0) / G.alive().length < 35;
    if (Math.random() < badP && !struggling) {
      const [k, e] = pickW(BAD);
      if (e) { const cr = e.start(S); cr.t = S.t; S.crises.push(cr); G.log(cr.text, 'crisis'); G.ui.toast(cr.text); G.ui.crisisBanner(); S.dir.tension = 0; S.dir.history.unshift({ t: S.t, k }); }
      S.dir.next = S.t + G.rnd(T.gap[0], T.gap[1]) * 1.3; // a breather after trouble
    } else {
      const [k, e] = pickW(GOOD); const msg = e.run();
      if (msg) { G.log(msg, 'good'); G.ui.toast(msg); S.dir.history.unshift({ t: S.t, k }); }
      S.dir.next = S.t + G.rnd(T.gap[0], T.gap[1]);
    }
    S.dir.history = S.dir.history.slice(0, 30);
  };

  function updateCrises(dt) {
    const S = G.S;
    // fires grow, and burn down homes nobody saves
    for (const h of S.houses) if (h.fire) {
      h.fire = Math.min(1, h.fire + dt / 70 * (S.wx.k === 'rain' ? 0.5 : 1));
      if (G.chance(dt * 2) && G.fx.parts.length < 260) G.fx.parts.push({ x: h.x + G.rnd(0.2, h.w), y: h.y + G.rnd(0.2, h.d), z: G.WH + 0.6, vx: G.rnd(-0.1, 0.1), vy: -0.1, vz: 0.6, l: 1, color: '#555', kind: 'smoke' });
      for (const c of G.alive()) if (c.home === h.id || Math.hypot(c.x - (h.x + h.w / 2), c.y - (h.y + h.d / 2)) < 3) { if (!c.panic || c.panic < S.t) { c.panic = S.t + 6; c.task = null; c.path = []; if (G.chance(0.3)) G.bubble(c, G.pick(['FIRE!!', 'help Hand!', 'aaah!']), 2); } }
      if (h.fire >= 1) {
        h.fire = 0; h.built = 0.35;
        const lost = h.items.filter(i => G.chance(0.4) && i.t !== 'bed');
        h.items = h.items.filter(i => !lost.includes(i));
        for (const c of S.cr) if (G.hid[G.idx(Math.floor(c.x), Math.floor(c.y))] === h.id) { c.x = h.x + h.door + 0.5; c.y = h.y + h.d + 0.6; c.path = []; c.task = null; }
        G.rebuildGrid();
        G.log(h.name + ' burned down. ' + lost.length + ' things were lost. The builders will rebuild it.', 'crisis');
        h.residents.forEach(id => { const c = G.byId(id); if (c) { c.j = Math.max(0, c.j - 40); G.remember(c, 'my home burned down'); } });
        S.kind -= 0.5;
      }
    }
    // the Sniffles: gets worse, spreads to anyone close
    for (const c of G.alive()) if (c.sick) {
      c.sick = Math.min(1, c.sick + dt / 220);
      for (const o of G.alive()) if (o !== c && !o.sick && !(o.immune > S.t) && Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < 1.2 && G.chance(dt * 0.05)) { o.sick = 0.05; G.bubble(o, 'achoo!', 1.5); }
      if (c.sick >= 1) { c.sick = 0; c.dying = true; G.log(c.name + ' faded away from the Sniffles.', 'fade'); }
    }
    // lost swarmlings find their own way back eventually
    for (const c of G.alive()) if (c.lost && S.t - c.lost > 200) { c.lost = 0; G.log(c.name + ' found their own way home after a scary night.', 'crisis'); c.j = Math.max(0, c.j - 25); }
    // which crises are over?
    for (const cr of S.crises.slice()) {
      let done = false;
      if (cr.type === 'fire') { const h = G.houseById(cr.house); done = !h || !h.fire; }
      if (cr.type === 'sick') done = !G.alive().some(c => c.sick);
      if (cr.type === 'plague') done = !S.eco.plots.some(p => p.pest) || S.t - cr.t > 240;
      if (cr.type === 'lost') { const c = G.byId(cr.who); done = !c || !c.lost; }
      if (done) S.crises.splice(S.crises.indexOf(cr), 1), G.ui.crisisBanner();
    }
  }

  // ---------- the Hand fixes things ----------
  dir.rescue = function (kind, target) {
    const S = G.S;
    if (kind === 'fire') {
      const h = target; h.fire = Math.max(0, h.fire - 0.3); G.fx.burst(h.x + h.w / 2, h.y + h.d / 2, '#8ecae6', 10);
      if (h.fire <= 0.02) { h.fire = 0; reward('You put out the fire at ' + h.name + '!', h.residents); }
      else G.ui.toast('Keep tapping! The fire is ' + Math.round(h.fire * 100) + '% strong.');
      return true;
    }
    if (kind === 'sick') { const c = target; c.sick = 0; c.immune = S.t + 400; c.j = Math.min(100, c.j + 15); G.fx.burst(c.x, c.y, '#7ed957', 8); G.bubble(c, 'i feel better!', 2); G.remember(c, 'the Hand cured my Sniffles'); if (!G.alive().some(o => o.sick)) reward('You cured the Sniffles!', []); else G.ui.toast(c.name + ' is cured! ' + G.alive().filter(o => o.sick).length + ' still sick.'); return true; }
    if (kind === 'lost') { const c = target; c.lost = 0; c.x = G.PLAZA.x + 2.5; c.y = G.PLAZA.y + 4.3; c.path = []; c.task = null; G.fx.burst(c.x, c.y, '#ffd166', 10); G.remember(c, 'the Hand found me when i was lost'); reward('You found ' + c.name + ' and carried them home!', [c.id]); return true; }
    return false;
  };
  function reward(msg, ids) {
    const S = G.S; S.glimmers += 10; S.kind += 0.5;
    for (const id of ids || []) { const c = G.byId(id); if (c) { c.treat += 2; c.j = Math.min(100, c.j + 20); } }
    G.log(msg + ' (+10 glimmers)', 'crisis'); G.ui.toast(msg);
    const who = G.pick(G.alive()); if (who) G.post(who, G.pick(['THE HAND SAVED US!!!', 'did everyone see that? the Hand helped us', 'thank you Hand. we will remember this.']));
  }
})(window.G);
