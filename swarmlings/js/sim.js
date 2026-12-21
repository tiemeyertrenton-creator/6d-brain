// The simulation: swarmling needs, daily routines, jobs, births, building, weather, dilemmas.
(function (G) {

  // ---------- world state ----------
  G.freshState = function () {
    const seed = (Math.random() * 1e9) | 0;
    G.setWorldSize(28);
    const S = G.S = {
      v: 2, N: 28, t: 30, seed, landPts: 0, expansions: 0, map: G.genWorld(seed), houses: [], cr: [], food: [], mess: [],
      words: ['hi'], kind: 0, bonus: 0, ms: 0, nextDil: 110, dilOrder: G.shuffle([...G.DIL.keys()]), dilIdx: 0,
      nextHouse: 1, nextC: 1, born: 0, faded: 0, ended: false, log: [], wx: { k: 'clear', until: G.DAY * 0.8 },
      party: 0, netHealth: 100, chatCount: 0, flags: {}, styleUsed: [], glimmers: 50,
      net: { posts: [], nextPost: 1, guest: {}, forum: [], dms: {}, visits: {}, news: [], oracle: [] },
      chats: {}, camera: null
    };
    G.rebuildGrid();
    // start with four swarmlings in three very different homes
    const P = G.PLAZA;
    const starters = G.shuffle([...G.PKEYS]).slice(0, 4);
    const a = G.newCreature(starters[0], P.x + 1.5, P.y + 1.5);
    const b = G.newCreature(starters[1], P.x + 2.5, P.y + 1.5);
    const c = G.newCreature(starters[2], P.x + 1.5, P.y + 2.5);
    const d = G.newCreature(starters[3], P.x + 2.5, P.y + 2.5);
    a.job = 'builder';
    for (const [own, extra, size] of [[a, null, [3, 2]], [b, null, [2, 3]], [c, d, [3, 3]]]) {
      const h = G.makeHouse(own, null, size);
      if (!h) continue;
      h.built = 1; G.rebuildGrid(); G.carvePath(G.doorOut[h.id]); G.joinHouse(h, own);
      if (extra) G.joinHouse(h, extra);
    }
    G.rebuildGrid();
    for (const x of S.cr) { x.g = 1; x.age = 80; }
    G.eco.init(S);
    G.dir.init(S);
    G.seedNet();
    G.log('Four swarmlings woke up in a brand new world.', 'start');
    return S;
  };

  G.usedNames = () => new Set(G.S.cr.map(c => c.name));
  G.newCreature = function (pers, x, y, parent) {
    const S = G.S, used = G.usedNames();
    let name = G.pick(G.NAMES.filter(n => !used.has(n)));
    // when the name list runs out, invent new swarm names from syllables
    for (let k = 0; !name && k < 50; k++) { const n = G.pick(['Bo', 'Zi', 'Mu', 'Ka', 'Lo', 'Fi', 'Ne', 'Ta', 'Ru', 'Pi', 'Sa', 'Wo', 'Yu', 'Gli', 'Pra', 'Tro']) + G.pick(['b', 'm', 'z', 'k', 'l', 'p', 'x', 'nn', 'rr', 'sh', '']) + G.pick(['o', 'i', 'a', 'u', 'y', 'ix', 'el', 'oo', 'an']); if (!used.has(n)) name = n; }
    if (!name) name = G.pick(G.NAMES) + ' ' + S.nextC;
    const P = G.PERS[pers];
    const c = {
      id: S.nextC++, name, pers, job: G.pick(P.jobs), hue: parent ? G.clamp(parent.hue + G.rnd(-18, 18), 0, 360) : G.rnd(0, 360),
      x, y, path: [], task: null, h: 25, j: 75, e: 90, soc: 20, age: 0, g: parent ? 0.5 : 1, glim: G.ri(5, 20),
      home: null, fr: {}, mem: [], say: '', sayT: 0, alpha: 1, dying: false, starve: 0, dir: 1, moving: false,
      blink: Math.random() * 4, posts: 0, parent: parent ? parent.id : null, bornT: S.t, voice: P.voice,
      fav: G.pick(S.words), likes: G.pick(P.likes), carry: 0, mood: 'happy', inv: {}
    };
    if (G.chance(0.12)) c.job = 'cleaner';
    S.cr.push(c);
    G.ensureCreature(c);
    if (parent) { parent.kids = parent.kids || []; parent.kids.push(c.id); }
    return c;
  };
  G.byId = id => G.S.cr.find(c => c.id === id);
  G.alive = () => G.S.cr.filter(c => !c.dying);
  G.remember = (c, m) => { c.mem.unshift(m); c.mem = c.mem.slice(0, 12); };
  G.befriend = (a, b, n) => { a.fr[b.id] = (a.fr[b.id] || 0) + n; b.fr[a.id] = (b.fr[a.id] || 0) + n; };
  G.bestFriend = c => { let best = null, s = -1; for (const k in c.fr) { const o = G.byId(+k); if (o && !o.dying && c.fr[k] > s) { s = c.fr[k]; best = o; } } return best; };

  G.log = function (text, kind) {
    const S = G.S; S.log.unshift({ t: S.t, text, kind: kind || '' }); S.log = S.log.slice(0, 120);
    if (['birth', 'build', 'fade', 'milestone', 'dilemma', 'weather', 'party', 'find', 'start'].includes(kind)) {
      S.net.news.unshift({ t: S.t, text, kind }); S.net.news = S.net.news.slice(0, 60);
    }
    G.ui && G.ui.logChanged && G.ui.logChanged();
  };

  // ---------- time ----------
  G.phase = () => (G.S.t % G.DAY) / G.DAY;
  G.nightAmt = function () { const p = G.phase(); if (p < 0.06) return 1 - p / 0.06; if (p < 0.68) return 0; if (p < 0.76) return (p - 0.68) / 0.08; return 1; };
  G.isNight = () => G.nightAmt() > 0.5;
  G.mind = function () {
    const S = G.S;
    return Math.floor(G.alive().length * 2 + S.words.length * 6 + S.bonus + S.net.posts.length / 4 + S.chatCount * 1.5 + S.houses.filter(h => h.built >= 1).length * 3);
  };

  // ---------- speech ----------
  G.speak = function (c) {
    const S = G.S, m = G.mind(), w = S.words, a = G.pick(w);
    if (m < 30) return G.pick([a + '?', a + '!', a.slice(0, Math.max(1, Math.ceil(a.length / 2))) + '..', 'mip!', 'bloop']);
    if (m < 70) return G.pick([a, a + '!', 'i ' + G.pick(['like', 'want', 'see']) + ' ' + a, c.likes + '?']);
    const b = G.pick(w), f = G.bestFriend(c);
    const lines = [a + ' ' + b, 'i love ' + c.likes, f ? f.name + ' is my friend' : 'hello Hand', 'my home is cozy', 'more berries please'];
    if (m >= 130) lines.push('we ' + (S.kind >= 0 ? 'love' : 'want') + ' ' + b, 'we see you', 'the net says ' + a);
    return G.pick(lines);
  };
  G.bubble = (c, s, t) => { c.say = s; c.sayT = t || 2.6; };

  // ---------- movement ----------
  G.goTo = function (c, x, y) {
    const p = G.findPath(Math.floor(c.x), Math.floor(c.y), Math.floor(x), Math.floor(y));
    if (!p) return false;
    c.path = p.map(([cx, cy]) => ({ x: cx + 0.5, y: cy + 0.5 }));
    const tc = G.idx(Math.floor(x), Math.floor(y));
    if (G.S.map.tiles[tc] !== 2 && !G.block[tc]) c.path.push({ x, y });
    return true;
  };
  function moveAlong(c, dt) {
    if (!c.path.length) { c.moving = false; return true; }
    const wp = c.path[0], dx = wp.x - c.x, dy = wp.y - c.y, d = Math.hypot(dx, dy);
    const sp = (c.task && c.task.run ? 2.6 : 1.4) * ((c.genes && c.genes.speed) || 1) * (c.sick ? 0.6 : 1) * (c.h > 85 ? 0.6 : 1) * (G.S.party ? 1.3 : 1) * (0.7 + 0.3 * c.g);
    c.moving = true;
    if (d < 0.04 || d < sp * dt) { c.x = wp.x; c.y = wp.y; c.path.shift(); return !c.path.length; }
    c.x += dx / d * sp * dt; c.y += dy / d * sp * dt;
    const sdx = dx - dy; if (Math.abs(sdx) > 0.01) c.dir = Math.sign(sdx);
    return false;
  }

  // ---------- tasks ----------
  // A task: {k: kind, ph: 'go'|'do', t: seconds left, ...target}
  function setTask(c, k, x, y, dur, extra) {
    c.task = Object.assign({ k, ph: 'go', t: dur || 5, x, y }, extra || {});
    if (x === undefined || !G.goTo(c, x, y)) { c.path = []; c.task.ph = 'do'; }
  }
  G.setTask = (...a) => setTask(...a);
  const nearest = (c, list) => { let b = null, bd = 1e9; for (const o of list) { const d = Math.hypot(o.x + 0.5 - c.x, o.y + 0.5 - c.y); if (d < bd) { bd = d; b = o; } } return b; };

  // Utility AI: every option gets a score from the swarmling's needs, personality, genes and trained habits.
  const curve = (v, lo, hi) => G.clamp((v - lo) / (hi - lo), 0, 1);
  function decide(c) {
    const S = G.S, night = G.isNight(), home = G.houseOf(c), P = G.PLAZA, g = c.genes || {};
    if (c.forced) { const f = c.forced; c.forced = null; if (doForced(c, f)) { c.why = 'the Hand asked'; return; } }
    if (c.lost) { c.why = 'lost and scared'; const p = G.randomOpenCell(c, 1); setTask(c, 'wander', p.x + 0.5, p.y + 0.5, 3); if (G.chance(0.3)) G.bubble(c, G.pick(['help!', 'Hand? where are you?', 'i want to go home']), 2.5); return; }
    if (c.panic > S.t) { c.why = 'scared of the fire'; setTask(c, 'wander', P.x + G.rnd(0.3, 3.7), P.y + G.rnd(0.3, 3.7), 3, { run: 1 }); return; }
    if (c.sick > 0.15 && home && home.built >= 1) { c.why = 'sick, needs rest'; sleepTask(c); c.task.t = 20; return; }
    if (S.party > 0 && !night && c.h < 80) { c.why = 'party!'; setTask(c, 'dance', P.x + G.rnd(0.3, 3.7), P.y + G.rnd(0.3, 3.7), G.rnd(5, 9)); return; }
    if ((night && c.h < 75) || c.e < 10) { c.why = night ? 'bedtime' : 'exhausted'; sleepTask(c); return; }
    const opts = [], H = h => G.habitBoost(c, h), rain = S.wx.k === 'rain' && !!home;
    const add = (k, s, fn, why) => opts.push({ k, s: s + Math.random() * 0.18, fn, why });
    add('eat', curve(c.h, 30, 85) * 1.7 * H('eat') + (S.food.length && c.h > 30 ? 0.25 : 0), () => G.eco.eat(c) || eatTask(c), c.h > 70 ? 'starving' : 'hungry');
    const urgent = G.eco.urgent(c);
    add('work', (0.5 + (urgent ? 0.4 : 0)) * (g.work || 1) * H('work') * (rain ? 0.6 : 1), () => workTask(c), urgent ? 'work is waiting' : 'time to work');
    add('social', curve(c.soc, 35, 90) * 1.2 * (g.social || 1) * H('social'), () => socialTask(c), 'lonely');
    if (home && home.built >= 1) {
      add('fun', curve(100 - c.fun, 25, 85) * 1.3 * H('fun') * (rain ? 1.5 : 1), () => homeIdle(c, home, 'fun'), 'bored');
      add('rest', curve(100 - c.e, 45, 90) * 1.2 * H('sleep'), () => homeIdle(c, home, 'energy'), 'tired');
      add('pc', (0.28 + curve(100 - c.fun, 20, 90) * 0.3 + curve(c.soc, 30, 90) * 0.2) * H('pc') * (rain ? 1.4 : 1), () => { pcTask(c, home); return true; }, 'wants to go online');
      if (c.glim > 20) add('shop', 0.22 * H('shop') + curve(c.glim, 20, 120) * 0.3, () => shopTask(c, home), 'has glimmers to spend');
    }
    add('explore', 0.14 * (g.curious || 1) * H('explore'), () => { const p = G.randomOpenCell(c, 6); setTask(c, 'wander', p.x + G.rnd(0.2, 0.8), p.y + G.rnd(0.2, 0.8), G.rnd(1, 4)); return true; }, 'curious');
    const shrine = G.objsOf('shrine')[0];
    if (shrine) add('pray', (c.pers === 'mystic' ? 0.5 : 0.12) * H('pray'), () => { setTask(c, 'pray', shrine.x + 0.5, shrine.y + 1.3, 6); return true; }, 'drawn to the stone');
    opts.sort((a, b) => b.s - a.s);
    for (const o of opts) if (o.fn()) { c.why = o.why; c.choice = o.k; return; }
    c.why = 'nothing to do'; const p = G.randomOpenCell(c, 5);
    setTask(c, 'wander', p.x + G.rnd(0.2, 0.8), p.y + G.rnd(0.2, 0.8), G.rnd(1, 4));
  }

  function doForced(c, f) {
    const home = G.houseOf(c), P = G.PLAZA;
    switch (f) {
      case 'go_home': if (home) { homeIdle(c, home); return true; } return false;
      case 'sleep': sleepTask(c); return true;
      case 'eat': return eatTask(c);
      case 'use_computer': if (home) { pcTask(c, home); return true; } return false;
      case 'work': return workTask(c);
      case 'visit_friend': return socialTask(c);
      case 'dance': setTask(c, 'dance', c.x, c.y, 6); return true;
      case 'party': setTask(c, 'dance', P.x + G.rnd(0.3, 3.7), P.y + G.rnd(0.3, 3.7), 8); return true;
      case 'explore': setTask(c, 'explore', G.ri(0, 1) ? G.rnd(0.5, 2) : G.rnd(G.N - 2, G.N - 0.5), G.rnd(1, G.N - 1), 5, { run: 1 }); return true;
      case 'come_here': setTask(c, 'wave', P.x + 2, P.y + 4.2, 6); return true;
      case 'gift': setTask(c, 'gift', P.x + 2, P.y + 4.2, 4); return true;
    }
    return G.eco.forced(c, f);
  }

  function eatTask(c) {
    const S = G.S;
    if (S.food.length) { const f = nearest(c, S.food.map(o => ({ x: o.x - 0.5, y: o.y - 0.5, o }))); setTask(c, 'eat', f.o.x, f.o.y, 0.8, { food: f.o, run: 1 }); return true; }
    const pt = G.objsOf('pietable')[0];
    if (pt && pt.pies > 0 && G.chance(0.6)) { setTask(c, 'eat', pt.x + 0.5, pt.y + 0.5, 1.5, { src: pt }); return true; }
    const bushes = G.objsOf('bush').filter(b => b.berries > 0);
    const pan = G.objsOf('pantry')[0];
    const b = nearest(c, bushes);
    if (b && (!pan || pan.berries < 1 || Math.hypot(b.x - c.x, b.y - c.y) < 7)) { setTask(c, 'eat', b.x + 0.5, b.y + 0.5, 1.5, { src: b }); return true; }
    if (pan && pan.berries > 0) { setTask(c, 'eat', pan.x + 0.5, pan.y + 0.5, 1.5, { src: pan }); return true; }
    if (b) { setTask(c, 'eat', b.x + 0.5, b.y + 0.5, 1.5, { src: b }); return true; }
    return false;
  }
  function sleepTask(c) {
    const home = G.houseOf(c);
    if (home && home.built >= 1) { const bed = G.houseBed(home, c); if (bed) { const p = G.itemPos(home, bed); setTask(c, 'sleep', p.x, p.y, 999, { bed: 1 }); return; } }
    // homeless: curl up under the nearest tree
    const tr = nearest(c, G.S.map.objs.filter(o => o.type === 'tree' || o.type === 'pine'));
    if (tr) setTask(c, 'sleep', tr.x + 0.5, tr.y + 1.4, 999); else setTask(c, 'sleep', undefined, undefined, 999);
  }
  function pcTask(c, h) {
    const pc = G.houseComputer(h);
    if (!pc || h.built < 1) { homeIdle(c, h); return; }
    const s = G.useSpot(h, pc);
    setTask(c, 'pc', s.x, s.y, G.rnd(10, 18), { house: h.id, page: G.pick(['buzz', 'own', 'friend', 'game', 'forum', 'news']) });
  }
  function homeIdle(c, h, need) {
    if (!h || h.built < 1) { const p = G.randomOpenCell(c, 3); setTask(c, 'wander', p.x + 0.5, p.y + 0.5, 2); return true; }
    // every item "advertises" how good it is for this need; pick one of the best (smart objects)
    const items = h.items.filter(i => !i.wall && !i.flat);
    const scored = items.map(i => ({ i, s: (need ? G.adOf(i.t, need) : 1) + Math.random() * 1.5 })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    const it = (scored[0] && scored[0].i) || G.pick(items) || null;
    const s = it ? G.useSpot(h, it) : { x: h.x + h.w / 2, y: h.y + h.d / 2 };
    setTask(c, 'chill', s.x, s.y, G.rnd(5, 10), { item: it ? it.t : null, house: h.id });
    return true;
  }
  function socialTask(c) {
    const others = G.alive().filter(o => o !== c && !(o.task && o.task.k === 'sleep'));
    if (!others.length) return false;
    const f = G.bestFriend(c);
    const o = f && !(f.task && f.task.k === 'sleep') && G.chance(0.6) ? f : G.pick(others);
    setTask(c, 'social', o.x, o.y, 5, { other: o.id });
    return true;
  }
  function shopTask(c, h) {
    const P = G.PERS[c.pers];
    const want = G.pick([...P.extra, ...P.extra, G.pick(Object.keys(G.ITEMS))]);
    const def = G.ITEMS[want];
    if (!def || def.price > c.glim || def.price === 0) return false;
    if (h.items.filter(i => i.t === want).length >= 2) return false;
    const b = G.objsOf('board')[0];
    setTask(c, 'shop', b.x + 0.5, b.y + 1.4, 2, { item: want, house: h.id });
    return true;
  }

  function workTask(c) {
    const S = G.S;
    let job = c.job;
    const sites = S.houses.filter(h => h.built < 1);
    if (sites.length && (job === 'builder' || !G.alive().some(o => o.job === 'builder') && G.chance(0.4))) job = 'builder';
    if (job !== 'builder' && G.eco.work(c, job)) return true;
    switch (job) {
      case 'farmer': {
        const b = nearest(c, G.objsOf('bush').filter(x => x.berries > 1));
        if (!b) return false;
        setTask(c, 'harvest', b.x + 0.5, b.y + 0.5, 2.5, { src: b }); return true;
      }
      case 'builder': {
        // spread builders across sites: go to the one with the fewest helpers
        const helpers = h => G.alive().filter(o => o.task && o.task.k === 'build' && o.task.house === h.id).length;
        let site = sites.slice().sort((a, b) => helpers(a) - helpers(b) || b.built - a.built)[0];
        // start another site if more swarmlings are waiting than the sites in progress can hold (up to 3 at once)
        const waiting = G.alive().filter(o => !o.home && o.g >= 0.8 && !S.houses.some(h => h.owner === o.id && h.built < 1));
        const room = sites.reduce((t, h) => t + G.houseCap(h) - h.residents.length, 0);
        if (site && waiting.length > room && sites.length < 3 && S.houses.length < 70) site = null;
        if (!site && S.houses.length < 70) {
          // a rich swarmling in a crowded home orders its own dream home
          const mover = G.alive().find(o => o.home && o.glim >= 45 && o.g >= 1 && (G.houseOf(o)?.residents.length || 0) >= 3 && !S.houses.some(h => h.owner === o.id && h.built < 1));
          if (mover && G.chance(0.5)) {
            const big = G.chance(0.4) ? [3, 3] : [G.ri(2, 3), G.ri(2, 3)];
            site = G.makeHouse(mover, null, big);
            if (site) { mover.glim -= 40; site.built = 0.02; site.mover = 1; G.rebuildGrid(); G.log(mover.name + ' paid 40 glimmers to build a dream home: ' + site.name + '.', 'build'); G.post(mover, 'saving up finally paid off. building my OWN home!!'); }
          }
        }
        if (!site) {
          const homeless = waiting;
          if (homeless.length && S.houses.length < 70) {
            const who = homeless[0];
            site = G.makeHouse(who);
            if (site) { site.built = 0.02; G.rebuildGrid(); G.log(c.name + ' started building a new home for ' + who.name + '.', 'build'); G.remember(who, c.name + ' is building me a home'); }
          }
        }
        if (!site) return false;
        setTask(c, 'build', site.x + site.door + 0.5, site.y + site.d + 0.6, 3.5, { house: site.id }); return true;
      }
      case 'coder': { const t = G.objsOf('tower')[0]; setTask(c, 'code', t.x + 0.5, t.y + 1.5, G.rnd(9, 14)); return true; }
      case 'artist': { const p = G.randomOpenCell(c, 6); setTask(c, 'paint', p.x + 0.5, p.y + 0.5, 8); return true; }
      case 'chef': {
        const pan = G.objsOf('pantry')[0], pt = G.objsOf('pietable')[0];
        if (pan.berries < 3 || pt.pies >= 8) return false;
        setTask(c, 'fetch', pan.x + 1.5, pan.y + 0.5, 1.5); return true;
      }
      case 'explorer': { const ru = S.map.objs.find(o => o.type === 'ruin' && o.loot > 0); if (ru && G.chance(0.35)) { setTask(c, 'explore', ru.x + 0.5, ru.y + 1.5, 5); return true; } const edge = G.pick([[G.rnd(0.5, 2), G.rnd(1, G.N - 1)], [G.rnd(G.N - 2, G.N - 0.5), G.rnd(1, G.N - 1)], [G.rnd(1, G.N - 1), G.rnd(0.5, 2)], [G.rnd(1, G.N - 1), G.rnd(G.N - 2, G.N - 0.5)]]); setTask(c, 'explore', edge[0], edge[1], 5); return true; }
      case 'cleaner': { const m = nearest(c, S.mess.map(m => ({ x: m.x - 0.5, y: m.y - 0.5, m }))); if (!m) return false; setTask(c, 'clean', m.m.x, m.m.y, 1.5, { mess: m.m }); return true; }
    }
    return false;
  }

  function pay(c, n) { c.glim += n; }

  // runs once when a creature finishes walking and starts the "do" part
  function arrive(c) {
    const S = G.S, T = c.task;
    if (G.eco.arrive(c, T)) return;
    switch (T.k) {
      case 'eat':
        if (T.food) { const i = S.food.indexOf(T.food); if (i < 0) { c.task = null; return; } S.food.splice(i, 1); c.h = Math.max(0, c.h - 45); c.j = G.clamp(c.j + 5, 0, 100); if (G.chance(0.3)) G.bubble(c, 'yum!', 1.4); }
        else if (T.src) {
          const s = T.src;
          if (s.type === 'pietable' && s.pies > 0) { s.pies--; c.h = Math.max(0, c.h - 75); c.j = G.clamp(c.j + 12, 0, 100); G.bubble(c, 'pie!!', 1.6); }
          else if (s.type === 'pantry' && s.berries > 0) { s.berries--; c.h = Math.max(0, c.h - 40); c.j = G.clamp(c.j + 4, 0, 100); }
          else if (s.type === 'bush' && s.berries > 0) { s.berries--; c.h = Math.max(0, c.h - 35); c.j = G.clamp(c.j + 4, 0, 100); }
        }
        break;
      case 'harvest': { const b = T.src; const n = Math.min(2, b.berries); b.berries -= n; c.carry = n; T.ph = 'go'; const pan = G.objsOf('pantry')[0]; T.k = 'deliver'; T.t = 1; if (!G.goTo(c, pan.x + 1.5, pan.y + 0.5)) { c.task = null; } return; }
      case 'deliver': { const pan = G.objsOf('pantry')[0]; pan.berries = Math.min(60, pan.berries + c.carry); c.carry = 0; pay(c, 2); break; }
      case 'fetch': { const pan = G.objsOf('pantry')[0], pt = G.objsOf('pietable')[0]; if (pan.berries >= 3) { pan.berries -= 3; T.k = 'bake'; T.t = 6; T.ph = 'go'; if (!G.goTo(c, pt.x + 1.5, pt.y + 0.5)) c.task = null; } else c.task = null; return; }
      case 'bake': G.bubble(c, 'baking...', 2); break;
      case 'social': {
        const o = G.byId(T.other);
        if (!o || o.dying || Math.hypot(o.x - c.x, o.y - c.y) > 2.2) { c.task = null; return; }
        if (!(o.task && (o.task.k === 'sleep' || o.task.k === 'pc'))) { o.task = { k: 'chat', ph: 'do', t: T.t, other: c.id }; o.path = []; }
        T.k = 'chat';
        chatLine(c, o);
        G.eco.socialTrade(c, o);
        break;
      }
      case 'shop': {
        const h = G.houseById(T.house), def = G.ITEMS[T.item];
        if (h && def && c.glim >= def.price) {
          if (G.addItem(h, T.item)) {
            c.glim -= def.price; G.remember(c, 'bought a ' + def.name.toLowerCase());
            G.post(c, G.pick(['just bought a ' + def.name.toLowerCase() + ' for my home!!', 'new ' + def.name.toLowerCase() + ' who dis', 'treated myself to a ' + def.name.toLowerCase()]));
            G.log(c.name + ' bought a ' + def.name.toLowerCase() + ' for ' + h.name + '.', 'buy');
          }
        }
        // walk home to admire it
        homeIdle(c, h || G.houseOf(c) || { built: 0 });
        return;
      }
      case 'gift': G.bubble(c, 'for you, Hand! ✿', 3); S.glimmers += 3; G.log(c.name + ' brought you a flower. (+3 glimmers)', 'gift'); G.ui && G.ui.toast(c.name + ' brought you a flower!'); break;
      case 'wave': G.bubble(c, 'hi Hand!', 3); break;
      case 'pray': G.bubble(c, G.pick(['hmmmm', 'the stone hums', '...']), 3); break;
    }
    T.ph = 'do';
  }

  // runs when the "do" timer ends
  function finish(c) {
    const S = G.S, T = c.task;
    c.lastAct = { k: T.k, t: S.t };
    if (G.eco.finish(c, T)) { c.task = null; return; }
    switch (T.k) {
      case 'sleep': break;
      case 'build': {
        const h = G.houseById(T.house);
        if (h && h.built < 1) {
          h.built = Math.min(1, h.built + 0.3 * ((c.genes && c.genes.work) || 1) + (S.flags.funded ? 0.1 : 0)); pay(c, 3);
          if (h.built >= 1) {
            G.rebuildGrid(); G.carvePath(G.doorOut[h.id]);
            const own = G.byId(h.owner);
            if (own && h.mover && own.home) { const old = G.houseOf(own); if (old) old.residents = old.residents.filter(id => id !== own.id); own.home = null; }
            if (own && !own.home) { G.joinHouse(h, own); G.remember(own, 'moved into ' + h.name); G.post(own, 'moved into my new home!! it is called ' + h.name); }
            // gardeners and cooks get a little garden
            if (['gardener', 'chef', 'mystic', 'sleepy'].includes(h.pers)) G.eco.gardenFor(h);
            // fill spare beds with other homeless swarmlings
            for (const o of G.alive()) if (!o.home && h.residents.length < G.houseCap(h)) G.joinHouse(h, o);
            G.rebuildGrid();
            G.log(h.name + ' is finished! Built by ' + c.name + '.', 'build');
          }
        }
        break;
      }
      case 'code': S.netHealth = Math.min(100, S.netHealth + 30); pay(c, 3); if (G.chance(0.25)) G.post(c, G.pick(G.POSTS.coder)); break;
      case 'paint': {
        pay(c, 2);
        const targets = S.houses.filter(h => h.built >= 1);
        const h = G.chance(0.5) ? G.houseOf(c) : G.pick(targets);
        if (h && G.addItem(h, 'painting')) {
          const ownerName = h.ownerName;
          G.post(c, h.owner === c.id ? 'hung a new painting in my home' : 'painted something for ' + ownerName + "'s home :)");
          if (h.owner !== c.id) { const o = G.byId(h.owner); if (o) { G.befriend(c, o, 2); G.remember(o, c.name + ' painted art for my home'); } }
        }
        break;
      }
      case 'bake': { const pt = G.objsOf('pietable')[0]; pt.pies = Math.min(8, pt.pies + 2); pay(c, 2); if (G.chance(0.3)) G.post(c, G.pick(G.POSTS.chef)); break; }
      case 'explore': {
        pay(c, 1);
        // exploring the edge earns "land points"; enough of them and the island grows
        const crowded = !G.findHouseSpot(2, 2) || G.alive().length > G.N * 1.3;
        S.landPts = (S.landPts || 0) + (crowded ? 2 : 1);
        const need = 8 + (S.expansions || 0) * 5;
        if (S.landPts >= need && G.N < 52) {
          S.landPts = 0;
          if (G.expandWorld(6)) {
            G.log(c.name + ' discovered NEW LAND past the edge of the world! The island grew to ' + G.N + '×' + G.N + '.', 'find');
            G.post(c, 'I FOUND NEW LAND!!! the edge was not the end!!!');
            G.remember(c, 'discovered new land past the edge');
            G.ui && G.ui.toast(c.name + ' discovered new land! The world got bigger.');
            S.bonus += 15;
          }
          break;
        }
        const ruin = S.map.objs.find(o => o.type === 'ruin' && o.loot > 0 && Math.hypot(o.x - c.x, o.y - c.y) < 8);
        if (ruin) { const g = Math.min(ruin.loot, G.ri(5, 12)); ruin.loot -= g; c.glim += g; G.log(c.name + ' dug ' + g + ' glimmers out of the ancient ruins.', 'find'); if (G.chance(0.4)) G.eco.add(G.S.eco.store, G.pick(['seed_glowshroom', 'seed_pumpkin', 'seed_sunflower']), 2); break; }
        const r = Math.random();
        if (r < 0.25) { c.glim += 8; G.bubble(c, 'shiny!', 2); G.log(c.name + ' found 8 glimmers at the edge of the world.', 'find'); }
        else if (r < 0.38) { const h = G.houseOf(c); const it = G.pick(['fossil', 'crystals', 'map', 'globe']); if (h && G.addItem(h, it)) { G.log(c.name + ' found a ' + G.ITEMS[it].name.toLowerCase() + ' and took it home.', 'find'); G.post(c, 'FOUND A ' + G.ITEMS[it].name.toUpperCase() + ' at the edge!!'); } }
        else if (r < 0.45) { G.post(c, G.pick(G.POSTS.explorer)); }
        break;
      }
      case 'clean': { const i = S.mess.indexOf(T.mess); if (i >= 0) { S.mess.splice(i, 1); pay(c, 2); } break; }
      case 'pc': {
        const h = G.houseById(T.house);
        if (G.chance(0.55)) G.post(c);
        if (T.page === 'friend') { const f = G.bestFriend(c); if (f) { S.net.visits[f.id] = (S.net.visits[f.id] || 0) + 1; } }
        if (T.page === 'forum' && S.net.forum.length && G.chance(0.5)) { const th = G.pick(S.net.forum); th.replies.push({ by: c.id, name: c.name, text: forumReply(c, th), t: S.t }); }
        c.soc = Math.max(0, c.soc - 20); c.fun = Math.min(100, c.fun + 18); c.j = G.clamp(c.j + 6, 0, 100);
        break;
      }
      case 'chat': c.soc = 0; c.fun = Math.min(100, c.fun + 8); c.j = G.clamp(c.j + 8, 0, 100); break;
      case 'dance': c.j = G.clamp(c.j + 10, 0, 100); c.fun = Math.min(100, c.fun + 20); break;
      case 'chill': { const t = T.item; c.fun = Math.min(100, c.fun + 10 + G.adOf(t, 'fun') * 7); c.e = Math.min(100, c.e + 4 + G.adOf(t, 'energy') * 5); c.soc = Math.max(0, c.soc - G.adOf(t, 'social') * 5); c.j = G.clamp(c.j + 5, 0, 100); if (t && G.adOf(t, 'fun') >= 4 && G.chance(0.3)) G.bubble(c, G.pick(['so fun!', 'one more round', 'i love my ' + G.ITEMS[t].name.toLowerCase()]), 1.8); break; }
      case 'pray': c.j = G.clamp(c.j + 8, 0, 100); S.bonus += 0.5; break;
    }
    c.task = null;
  }

  function forumReply(c, th) {
    const w = G.pick(G.S.words);
    return G.pick(['i agree with ' + (G.byId(th.by)?.name || 'this'), 'no way', 'the Hand is real, it feeds us', 'my bush is the best bush', w + ' ' + w, 'has anyone tried the pie?', 'the edge is just more ' + w, 'this thread is ' + G.pick(['cursed', 'great', 'weird']), 'i saw a giant eye once']);
  }

  function chatLine(a, b) {
    const S = G.S, w = G.pick(S.words);
    const lines = G.mind() < 30 ? [w + '?', w + '!', 'mip', 'bloop'] : ['hi ' + b.name + '!', 'i like ' + a.likes, 'want berries?', 'the Hand fed me today', w + '!', 'nice home', 'did you see the net?', 'race you'];
    G.bubble(a, G.pick(lines), 2.4);
    setTimeout(() => { if (!b.dying) G.bubble(b, G.pick(lines), 2.4); }, 1100);
    G.befriend(a, b, 1);
    const key = [a.id, b.id].sort((x, y) => x - y).join('-');
    const t = S.net.dms[key] = S.net.dms[key] || [];
    t.push({ by: a.id, text: G.pick(lines) }, { by: b.id, text: G.pick(lines) });
    S.net.dms[key] = t.slice(-24);
  }

  // ---------- SwarmNet posting ----------
  G.post = function (c, text) {
    const S = G.S;
    if (!text) {
      const w = G.pick(S.words), f = G.bestFriend(c), h = G.houseOf(c);
      const it = h ? G.ITEMS[G.pick(h.items).t].name.toLowerCase() : 'nothing';
      const pool = G.mind() < 30 ? [w + '!', w + ' ' + w, 'berry?', 'mip mip ' + w] : [...G.POSTS.any, ...(G.POSTS[c.pers] || []), ...(G.POSTS[c.pers] || [])];
      text = G.fill(G.pick(pool), { w, f: f ? f.name : 'nobody', i: it, wx: S.wx.k, l: c.likes, n: G.ri(1, 9) });
    }
    const p = { id: S.net.nextPost++, by: c.id, name: c.name, text, t: S.t, likes: G.ri(0, 3), likedByYou: false, replies: [] };
    S.net.posts.unshift(p); S.net.posts = S.net.posts.slice(0, 180);
    c.posts++;
    // friends sometimes reply
    if (G.chance(0.3)) { const f = G.bestFriend(c); if (f) p.replies.push({ by: f.id, name: f.name, text: G.pick(['lol', 'same', 'so true', '!!!', 'omg', 'hi ' + c.name, G.pick(S.words)]) }); }
    G.ui && G.ui.netChanged && G.ui.netChanged();
    return p;
  };

  G.seedNet = function () {
    const S = G.S;
    for (const c of S.cr) G.post(c, G.pick(['hello world', 'first post!', 'is this thing on', 'i have a home and a computer!!']));
    for (const f of G.FORUM_SEED) {
      const by = S.cr.find(c => c.pers === f.by) || G.pick(S.cr);
      S.net.forum.push({ id: S.net.forum.length + 1, title: f.title, by: by.id, name: by.name, t: S.t, replies: [] });
    }
  };

  // ---------- births and endings ----------
  function maybeBirth(c, dt) {
    const S = G.S, pop = G.alive().length;
    if (G.isNight() || c.h > 40 || c.j < 55 || c.e < 35 || c.age < 50 || c.g < 1 || pop >= 80) return;
    const homeless = G.alive().filter(o => !o.home).length;
    if (homeless >= 2 + Math.floor(pop / 12) || !G.chance(dt * 0.02)) return;
    // swarmlings only split when the storehouse can feed another mouth
    if (pop > 12 && G.eco.foodStock() < pop * 0.5) return;
    const pers = G.chance(0.6) ? c.pers : G.pick(G.PKEYS);
    const b = G.newCreature(pers, c.x + G.rnd(-0.3, 0.3), c.y + G.rnd(-0.3, 0.3), c);
    b.h = 40; c.h += 30; c.age = 0; S.born++;
    const h = G.houseOf(c);
    if (h && h.residents.length < G.houseCap(h)) G.joinHouse(h, b);
    else { const any = S.houses.find(x => x.built >= 1 && x.residents.length < G.houseCap(x)); if (any) G.joinHouse(any, b); }
    G.befriend(c, b, 5);
    G.remember(c, 'had a baby named ' + b.name); G.remember(b, 'born to ' + c.name);
    G.bubble(c, '!', 1.2);
    G.fx && G.fx.burst(c.x, c.y, '#fff6a8', 8);
    G.log(c.name + ' split in two! Say hi to ' + b.name + ' the ' + G.PERS[pers].label.toLowerCase() + '.', 'birth');
    if (G.mind() >= 30 && G.chance(0.7)) G.post(c, 'welcome to the world ' + b.name + '!!');
  }

  function fade(c, why) {
    const S = G.S;
    c.dying = true;
    for (const o of G.alive()) if (o.fr[c.id] > 3) G.remember(o, 'my friend ' + c.name + ' faded away');
    const h = G.houseOf(c);
    if (h) { h.residents = h.residents.filter(id => id !== c.id); }
    G.log(c.name + ' faded away' + (why ? ' (' + why + ')' : '') + '.', 'fade');
  }

  // ---------- the main tick ----------
  let dilWait = 0;
  G.update = function (dt) {
    const S = G.S;
    S.t += dt;
    const night = G.isNight();
    if (G.stare > 0) { G.stare -= dt; return; }
    if (S.party > 0) S.party = Math.max(0, S.party - dt);
    S.netHealth = Math.max(0, S.netHealth - dt * 0.35);
    // weather
    if (S.t > S.wx.until) {
      const k = G.pick(G.WEATHER);
      if (k !== S.wx.k) G.log(k === 'clear' ? 'The sky cleared up.' : k === 'rain' ? 'It started raining.' : k === 'fog' ? 'A thick fog rolled in.' : 'The wind picked up.', 'weather');
      S.wx = { k, until: S.t + G.rnd(0.4, 1.1) * G.DAY };
    }
    G.eco.update(dt);
    G.dir.update(dt);
    // bushes regrow
    for (const b of S.map.objs) if (b.type === 'bush' && b.berries < 5) { b.regrow = (b.regrow || 0) + dt * (S.wx.k === 'rain' ? 2.5 : 1); if (b.regrow > 18) { b.regrow = 0; b.berries++; } }
    const births = [];
    for (const c of S.cr) {
      if (c.dying) { c.alpha -= dt * 0.35; continue; }
      c.age += dt; c.g = Math.min(1, c.g + dt / 90);
      const T = c.task, sleeping = T && T.k === 'sleep' && T.ph === 'do';
      const gn = c.genes || {};
      c.h = Math.min(100, c.h + dt * (sleeping ? 0.22 : 0.6) * (gn.metab || 1) * (c.sick ? 1.4 : 1));
      c.fun = Math.max(0, (c.fun ?? 70) - dt * (sleeping ? 0.05 : 0.32));
      c.e = G.clamp(c.e + dt * (sleeping ? 2.4 : -0.38), 0, 100);
      c.soc = Math.min(100, c.soc + dt * 0.3);
      let mess = 0; for (const m of S.mess) if (Math.abs(m.x - c.x) + Math.abs(m.y - c.y) < 2) mess++;
      const home = G.houseOf(c), inside = G.hid[G.idx(Math.floor(c.x), Math.floor(c.y))] === c.home && c.home;
      c.j = G.clamp(c.j - dt * (0.1 + (c.h > 70 ? 0.6 : 0) + (c.soc > 85 ? 0.3 : 0) + Math.min(mess, 3) * 0.1 + (!home && night ? 0.25 : 0) + (S.wx.k === 'rain' && !inside ? 0.2 : 0) + (c.fun < 20 ? 0.2 : 0) + (c.sick ? 0.25 : 0) + (c.lost ? 0.4 : 0)) + (inside ? dt * 0.12 : 0), 0, 100);
      c.mood = c.sick ? 'sick' : c.lost ? 'scared' : c.h > 75 ? 'hungry' : c.e < 20 ? 'tired' : c.j < 30 ? 'sad' : c.j > 75 ? 'happy' : 'okay';
      if (c.h >= 100) { c.starve += dt; if (c.starve > 35) { fade(c, 'hunger'); continue; } } else c.starve = 0;
      // wake up in the morning
      if (sleeping && !night && c.e > 70) c.task = null;
      if (!c.task) decide(c);
      const t = c.task;
      if (t) {
        if (t.ph === 'go') {
          if (t.k === 'social') { const o = G.byId(t.other); if (o && Math.hypot(o.x - c.x, o.y - c.y) < 1.2) { c.path = []; arrive(c); } else if (moveAlong(c, dt)) arrive(c); }
          else if (moveAlong(c, dt)) arrive(c);
        } else {
          c.moving = false;
          t.t -= dt;
          if (t.k === 'build' || t.k === 'paint' || t.k === 'code' || t.k === 'bake') { if (G.chance(dt * 0.5)) G.fx && G.fx.burst(c.x, c.y - 0.2, t.k === 'paint' ? G.pick(['#f15bb5', '#00bbf9', '#fee440']) : '#ffd166', 2); }
          if (t.t <= 0 && c.task === t) finish(c);
        }
      }
      // chatter
      c.sayT -= dt;
      if (c.sayT <= 0 && !(t && t.k === 'sleep') && G.chance(dt * 0.025 * Math.min(1, 8 / S.cr.length))) G.bubble(c, G.speak(c));
      // mess (only outdoors)
      if (!night && !inside && G.chance(dt * 0.0035 * G.clamp(1 + ((c.habits && c.habits.mess) || 0) * 0.18, 0.1, 2)) && S.mess.length < 40) { S.mess.push({ x: c.x + G.rnd(-0.2, 0.2), y: c.y + 0.1 }); c.lastMess = S.t; }
      maybeBirth(c, dt);
    }
    const before = S.cr.length; S.cr = S.cr.filter(c => c.alpha > 0); S.faded += before - S.cr.length;
    if (!G.alive().length) { const P = G.PLAZA; const n = G.newCreature(G.pick(G.PKEYS), P.x + 2, P.y + 2); G.log('A single new swarmling sprouts from the plaza. Try again.', 'birth'); const h = S.houses.find(h => h.built >= 1); if (h) G.joinHouse(h, n); }
    // milestones
    const m = G.mind();
    // remember the last moment shown by its mind level, so older saves don't repeat ones they've seen
    if (S.msAt === undefined) S.msAt = [0, 40, 70, 130, 210, 300, 420][Math.min(S.ms || 0, 6)];
    const nextMs = G.MS.find(x => x.at > S.msAt);
    if (nextMs && m >= nextMs.at) { G.ui.showHive(nextMs); S.msAt = nextMs.at; return; }
    // dilemmas
    S.nextDil -= dt;
    if (S.nextDil <= 0 && G.alive().length >= 4 && !G.ui.busy()) {
      S.nextDil = G.rnd(110, 170);
      if (S.dilIdx >= S.dilOrder.length) { S.dilOrder = G.shuffle([...G.DIL.keys()]); S.dilIdx = 0; }
      G.ui.dilemma(G.DIL[S.dilOrder[S.dilIdx++]]);
    }
  };

  // ---------- outcomes of the player's choices ----------
  G.applyChoice = function (code, delta, text, title) {
    const S = G.S; S.kind += delta;
    const all = G.alive(), weakest = all.slice().sort((a, b) => b.h - a.h)[0];
    const P = G.PLAZA;
    switch (code) {
      case 'share': G.dropFood(8); break;
      case 'fight': S.bonus += 8; for (let i = 0; i < 2; i++) { const c = G.pick(all); c.h = Math.min(100, c.h + 40); c.j = Math.max(0, c.j - 30); } break;
      case 'welcome': { const g = G.newCreature(G.pick(G.PKEYS), 1.5, G.rnd(5, 20)); g.hue = 0; g.grey = true; G.remember(g, 'the Hand let me join'); break; }
      case 'chase': S.bonus += 5; break;
      case 'shrine': { if (!G.objsOf('shrine').length) { const p = G.randomOpenCell({ x: P.x + 2, y: P.y - 3 }, 3); S.map.objs.push({ id: S.map.oid++, type: 'shrine', x: p.x, y: p.y }); G.rebuildGrid(); } S.bonus += 15; break; }
      case 'nostone': all.forEach(c => c.j = Math.max(0, c.j - 15)); break;
      case 'heal': if (weakest) { weakest.h = 0; weakest.j = 100; G.remember(weakest, 'the Hand saved me'); } break;
      case 'fade': S.bonus += 8; if (weakest) fade(weakest, 'left behind'); break;
      case 'truth': S.bonus += 30; S.flags.knowsPlayer = true; break;
      case 'nothing': all.forEach(c => c.j = Math.min(100, c.j + 10)); break;
      case 'fund': S.flags.funded = true; all.filter(c => c.job === 'builder').forEach(c => c.glim += 10); break;
      case 'cram': for (const c of all) if (!c.home) { const h = G.pick(S.houses.filter(h => h.built >= 1)); if (h) { G.joinHouse(h, c); c.j = Math.max(0, c.j - 10); } } break;
      case 'smile': S.bonus += 10; break;
      case 'kick': S.bonus += 10; all.forEach(c => c.j = Math.max(0, c.j - 20)); break;
      case 'mod': S.net.posts = S.net.posts.filter(p => !p.drama); break;
      case 'drama': S.bonus += 10; { const a = G.pick(all), b = G.pick(all); if (a !== b) { G.post(a, b.name + ' is SO annoying').drama = true; G.post(b, 'at least my home is not ugly ' + a.name).drama = true; a.fr[b.id] = -5; b.fr[a.id] = -5; } } break;
      case 'door': S.bonus += 20; S.flags.door = true; break;
      case 'seal': S.bonus += 5; break;
    }
    for (const c of all) G.remember(c, title.toLowerCase() + ': the Hand chose to ' + text.toLowerCase());
    G.log(text, 'dilemma');
  };

  G.dropFood = function (n, at) {
    const S = G.S;
    for (let i = 0; i < n && S.food.length < 60; i++) {
      const p = at ? { x: at.x + G.rnd(-1, 1), y: at.y + G.rnd(-1, 1) } : G.randomOpenCell(null);
      const x = (at ? p.x : p.x + G.rnd(0.2, 0.8)), y = (at ? p.y : p.y + G.rnd(0.2, 0.8));
      const c = G.idx(G.clamp(Math.floor(x), 0, G.N - 1), G.clamp(Math.floor(y), 0, G.N - 1));
      if (S.map.tiles[c] === 2 || G.block[c]) continue;
      S.food.push({ x, y });
    }
  };

  // chat replies can ask a swarmling (or everyone) to do something
  G.command = function (c, action) {
    const S = G.S;
    if (!action || action === 'none') return;
    if (action === 'party') { S.party = 40; G.log('Party at the plaza!', 'party'); for (const o of G.alive()) { o.task = null; o.path = []; } return; }
    if (action === 'build' && !c.home) { c.job = 'builder'; }
    c.forced = action; c.task = null; c.path = [];
  };
})(window.G);
