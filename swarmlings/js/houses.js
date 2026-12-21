// Homes: every home is generated from its owner's personality, so no two look alike.
(function (G) {
  const BIG = { bed: 1, big_bed: 1, battlestation: 1, triple_desk: 1, desk_pc: 1, laptop_desk: 1, crt: 1, piano: 1, couch: 1, table: 1, treadmill: 1, bookshelf: 1, aquarium: 1, server_rack: 0, stove: 0, fridge: 0, arcade: 0, tent: 1 };
  const AGAINST_WALL = { bed: 1, big_bed: 1, battlestation: 1, triple_desk: 1, desk_pc: 1, laptop_desk: 1, crt: 1, piano: 1, bookshelf: 1, server_rack: 1, fridge: 1, stove: 1, arcade: 1, aquarium: 1, couch: 1 };
  const ITEM_COLORS = ['#e76f51', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#8ecae6', '#ffb703', '#9b5de5', '#f15bb5', '#00bbf9', '#6a994e', '#bc4749', '#ffffff', '#3d405b'];

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = G.clamp(Math.round(r * f), 0, 255); g = G.clamp(Math.round(g * f), 0, 255); b = G.clamp(Math.round(b * f), 0, 255);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  function jitter(hex, amt) { return shade(hex, 1 + G.rnd(-amt, amt)); }
  G.shade = shade;

  G.houseCap = h => Math.max(2, Math.floor(h.w * h.d / 2));

  G.makeHouse = function (owner, spot, size) {
    const S = G.S, P = G.PERS[owner.pers];
    let w = size ? size[0] : G.ri(2, 3), d = size ? size[1] : G.ri(2, 3);
    spot = spot || G.findHouseSpot(w, d);
    if (!spot) { w = 2; d = 2; spot = G.findHouseSpot(2, 2); }
    if (!spot) return null;
    // pick a roof + wall combo nobody else has
    S.styleUsed = S.styleUsed || [];
    let roof, wall, k = 0;
    do { roof = G.pick(P.roofs); wall = jitter(G.pick(P.walls), 0.12); k++; } while (k < 12 && S.styleUsed.includes(roof + '|' + wall.slice(0, 4)));
    S.styleUsed.push(roof + '|' + wall.slice(0, 4));
    const [ft, fc] = G.pick(P.floor).split(':');
    const h = {
      id: S.nextHouse++, x: spot.x, y: spot.y, w, d, door: G.ri(0, w - 1), built: 0,
      pers: owner.pers, owner: owner.id, ownerName: owner.name,
      name: owner.name + "'s " + G.pick(P.adj) + ' ' + G.pick(P.noun),
      residents: [], wall, wallDark: shade(wall, 0.72), trim: P.trim, roof, roofColor: shade(G.pick(P.walls), G.rnd(0.55, 0.85)),
      doorColor: G.pick(ITEM_COLORS), floorType: ft, floorColor: jitter(fc, 0.06), items: [], garden: [], lit: true,
      windowShape: G.pick(['square', 'round', 'tall', 'wide']), number: S.nextHouse + 100, born: S.t,
      wallpaper: G.pick(['plain', 'stripes', 'dots', 'plain', 'brick', 'panels'])
    };
    // clear trees and rocks under the house
    S.map.objs = S.map.objs.filter(o => !(o.x >= h.x && o.x < h.x + w && o.y >= h.y && o.y < h.y + d && (o.type === 'tree' || o.type === 'pine' || o.type === 'rock')));
    const fr = G.objAt(h.x + h.door, h.y + d); if (fr) S.map.objs.splice(S.map.objs.indexOf(fr), 1);
    // furniture: the personality's must-haves, then a few random extras
    const list = [...P.must, ...G.shuffle([...P.extra]).slice(0, G.ri(2, 4))];
    if (!list.some(t => G.COMPUTERS.includes(t))) list.push('laptop_desk');
    if (G.chance(0.6)) list.push('rug');
    for (const t of list) G.addItem(h, t);
    // garden + roof extras
    h.garden = [...new Set([...P.garden, G.pick(['mailbox', 'mailbox', 'flowers', 'lamp', 'fence', 'bench'])])];
    if (!h.garden.includes('mailbox')) h.garden.push('mailbox');
    if (G.chance(0.4)) h.garden.push('fence');
    S.houses.push(h);
    return h;
  };

  // Place one piece of furniture in a free slot. Slots are half-cells.
  G.addItem = function (h, t, color) {
    const def = G.ITEMS[t]; if (!def) return false;
    const c = color || G.pick(ITEM_COLORS);
    if (def.wall) {
      const used = h.items.filter(i => i.wall);
      if (used.length >= h.w + h.d) return false;
      let side, pos, k = 0;
      do { side = G.chance(0.5) ? 'N' : 'W'; const len = side === 'N' ? h.w : h.d; pos = (G.ri(0, len * 2 - 1) + 0.5) / 2; k++; }
      while (k < 20 && used.some(u => u.wall === side && Math.abs(u.pos - pos) < 0.6));
      h.items.push({ t, wall: side, pos, c, seed: Math.random() });
      return true;
    }
    if (def.flat) { if (h.items.some(i => i.t === t)) return false; h.items.push({ t, flat: true, c, sx: h.w - 0.5, sy: h.d - 0.5, seed: Math.random() }); return true; }
    const sw = h.w * 2, sd = h.d * 2;
    const occ = new Set();
    // keep the door cell and the cell behind it clear as a walkway
    const dx = h.door * 2, dy = (h.d - 1) * 2;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) occ.add((dx + a) + ',' + (dy + b));
    for (const i of h.items) if (!i.wall && !i.flat) { occ.add(i.sx + ',' + i.sy); if (i.len === 2) occ.add((i.axis === 'x' ? i.sx + 1 : i.sx) + ',' + (i.axis === 'y' ? i.sy + 1 : i.sy)); }
    const big = !!BIG[t], wallish = !!AGAINST_WALL[t];
    const cands = [];
    for (let sy = 0; sy < sd; sy++) for (let sx = 0; sx < sw; sx++) {
      for (const axis of big ? ['x', 'y'] : ['x']) {
        const sx2 = big && axis === 'x' ? sx + 1 : sx, sy2 = big && axis === 'y' ? sy + 1 : sy;
        if (sx2 >= sw || sy2 >= sd) continue;
        if (occ.has(sx + ',' + sy) || occ.has(sx2 + ',' + sy2)) continue;
        let score = Math.random();
        if (wallish) { if (axis === 'x' && sy === 0) score += 3; else if (axis === 'y' && sx === 0) score += 3; else score -= 2; }
        cands.push({ sx, sy, axis, score });
      }
    }
    if (!cands.length) return false;
    cands.sort((a, b) => b.score - a.score);
    const p = cands[0];
    h.items.push({ t, sx: p.sx, sy: p.sy, len: big ? 2 : 1, axis: p.axis, c, seed: Math.random() });
    return true;
  };

  // Where an item sits, in world cells (center of its footprint).
  G.itemPos = function (h, it) {
    const ex = it.len === 2 && it.axis === 'x' ? 1 : 0, ey = it.len === 2 && it.axis === 'y' ? 1 : 0;
    return { x: h.x + (it.sx + 0.5 + ex / 2) / 2, y: h.y + (it.sy + 0.5 + ey / 2) / 2 };
  };
  // A spot to stand next to an item (in front of it, toward the room).
  G.useSpot = function (h, it) {
    const p = G.itemPos(h, it);
    const ox = it.axis === 'y' ? 0.45 : 0, oy = it.axis === 'x' ? 0.45 : 0;
    return { x: G.clamp(p.x + ox, h.x + 0.2, h.x + h.w - 0.2), y: G.clamp(p.y + oy, h.y + 0.2, h.y + h.d - 0.2) };
  };
  G.houseComputer = h => h.items.find(i => G.COMPUTERS.includes(i.t));
  G.houseBed = (h, c) => {
    const beds = h.items.filter(i => i.t === 'bed' || i.t === 'big_bed');
    const k = Math.max(0, h.residents.indexOf(c.id));
    return beds[k % Math.max(1, beds.length)] || beds[0];
  };

  G.joinHouse = function (h, c) {
    if (!h.residents.includes(c.id)) h.residents.push(c.id);
    c.home = h.id;
    const beds = h.items.filter(i => i.t === 'bed' || i.t === 'big_bed').length;
    if (beds < h.residents.length) G.addItem(h, 'bed');
    if (h.residents.length > 1) { const P = G.PERS[c.pers]; G.addItem(h, G.pick(P.must.filter(t => !G.COMPUTERS.includes(t) && t !== 'bed'))); }
  };

  G.houseOf = c => c && c.home ? G.S.houses.find(h => h.id === c.home) : null;
  G.houseById = id => G.S.houses.find(h => h.id === id);

  G.describeHouse = function (h) {
    const names = h.items.map(i => G.ITEMS[i.t].name.toLowerCase());
    const counts = {}; for (const n of names) counts[n] = (counts[n] || 0) + 1;
    const list = Object.entries(counts).map(([n, k]) => k > 1 ? k + ' ' + n + 's' : 'a ' + n).join(', ');
    return `${h.name}: a ${h.w}x${h.d} home with a ${h.roof} roof and ${h.wallpaper} walls. Inside: ${list}.`;
  };
})(window.G);
