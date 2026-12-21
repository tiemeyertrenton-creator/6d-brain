// Interface: tabs, the inspector card, touch controls, modals, the swarm list and the log.
(function (G) {
  const E = G.esc, $ = G.$;
  const ui = G.ui = { tab: 'chat', roofs: false, mode: 'feed', follow: null };
  let modalOpen = false, hiveOpen = false, toastT = null;
  ui.busy = () => modalOpen || hiveOpen;

  ui.toast = function (msg) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => t.style.opacity = 0, 2600); };

  // ---------- tabs ----------
  ui.setTab = function (t) {
    ui.tab = t;
    for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.t === t);
    for (const p of ['chat', 'net', 'swarm', 'log']) $('p-' + p).classList.toggle('hidden', p !== t);
    if (t === 'net') G.net.render();
    if (t === 'swarm') ui.renderSwarm();
    if (t === 'log') ui.renderLog();
    if (t === 'chat') G.chat.render();
  };

  // ---------- modal ----------
  ui.modal = function (title, body, btns, input) {
    modalOpen = true;
    $('mTitle').textContent = title; $('mBody').textContent = body;
    const inp = $('mInput'); inp.classList.toggle('hidden', !input); inp.value = ''; inp.placeholder = input || '';
    $('mBtns').innerHTML = btns.map((b, i) => `<button data-i="${i}" class="${i === 0 ? 'pri' : ''}">${E(b.t)}</button>`).join('');
    $('mBtns').onclick = e => { const b = e.target.closest('button'); if (!b) return; const r = btns[+b.dataset.i].fn(inp.value); if (r === false) return; $('modal').classList.add('hidden'); modalOpen = false; };
    $('modal').classList.remove('hidden');
    if (input) setTimeout(() => inp.focus(), 60);
  };
  ui.dilemma = function (D) {
    ui.modal(D.t, D.b, D.o.map(([t, delta, text, code]) => ({ t, fn: () => G.applyChoice(code, delta, text, D.t) })));
  };
  ui.showHive = function (M) {
    G.stare = 5; hiveOpen = true;
    $('hiveText').textContent = M.m(G.S);
    $('hive').classList.remove('hidden'); $('hive').dataset.end = M.end ? '1' : '';
    G.log('The swarm spoke with one voice: "' + M.m(G.S).replace(/\n/g, ' ') + '"', 'milestone');
    G.S.chats.all = G.S.chats.all || []; G.S.chats.all.push({ from: 'hive', text: M.m(G.S).replace(/\n/g, ' ') });
  };

  // ---------- inspector card ----------
  const bar = (label, v, col) => `<div class="bar"><small>${label}</small><div class="meter"><i style="width:${Math.round(v)}%;background:${col}"></i></div></div>`;
  function habitLine(c) { const h = Object.entries(c.habits || {}).filter(([, v]) => v).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3); return h.length ? ' · trained: ' + h.map(([k, v]) => (v > 0 ? 'loves ' : 'avoids ') + G.HABIT_LABEL[k]).join(', ') : ''; }
  ui.selectCreature = function (c, follow) {
    G.sel = { c: c.id }; if (follow) ui.follow = c.id;
    ui.renderCard();
  };
  ui.selectHouse = function (h, fly) {
    G.sel = { h: h.id }; ui.follow = null;
    if (fly) { G.centerOn(h.x + h.w / 2, h.y + h.d / 2); G.cam.z = Math.max(G.cam.z, 1.8); G.cam.y += 60 / G.cam.z; G.clampCam(); }
    ui.renderCard();
  };
  ui.renderCard = function () {
    const card = $('card'), S = G.S;
    if (!G.sel) { card.classList.add('hidden'); return; }
    if (G.sel.c) {
      const c = G.byId(G.sel.c); if (!c || c.dying) { G.sel = null; card.classList.add('hidden'); return; }
      const h = G.houseOf(c), f = G.bestFriend(c);
      card.innerHTML = `<h3><span class="dot" style="background:${G.hsl(c.hue, 65, 60)}"></span>${E(c.name)}<small style="font-weight:400;color:var(--mute);font-size:14px">${G.PERS[c.pers].label} · ${G.JOBS[c.job].label}</small><button class="x" data-a="close" aria-label="Close">×</button></h3>
        <div class="acts"><button class="pri" data-a="talk">Talk</button><button data-a="pet" title="Reward what they are doing">Pet</button><button data-a="scold" title="Discourage what they are doing">Scold</button><button data-a="feed">Feed</button>${h ? '<button data-a="home">Home</button>' : ''}<button data-a="site">Website</button><button data-a="follow" class="${ui.follow === c.id ? 'on' : ''}">Follow</button></div>
        <div class="bars">${bar('Fed', 100 - c.h, c.h > 70 ? '#ff5c5c' : '#7ed957')}${bar('Joy', c.j, '#ff6fae')}${bar('Energy', c.e, '#ffd166')}${bar('Social', 100 - c.soc, '#00bbf9')}${bar('Fun', c.fun ?? 50, '#c77dff')}</div>
        <div class="sub">${E(G.activity(c))} · feeling ${E(c.mood)} · ${c.glim} glimmers${h ? ' · lives at ' + E(h.name) : ' · no home yet'}${f ? ' · best friend ' + E(f.name) : ''}</div>
        <div class="sub">Carrying: ${E(G.eco.invText(c.inv))} · favorite food: ${E(G.GOODS[G.eco.fav(c)].name.toLowerCase())}</div>
        <div class="sub">💭 ${E(c.why || 'thinking')}${c.sick ? ' · <b style="color:#7ed957">has the Sniffles, tap them to heal</b>' : ''}${c.lost ? ' · <b>LOST</b>' : ''} · gen ${c.gen || 1} · ${E(G.geneText(c))}${habitLine(c)}</div>`;
    } else if (G.sel.h) {
      const h = G.houseById(G.sel.h); if (!h) { G.sel = null; card.classList.add('hidden'); return; }
      const res = h.residents.map(id => G.byId(id)).filter(Boolean);
      const counts = {}; for (const i of h.items) { const n = G.ITEMS[i.t].name; counts[n] = (counts[n] || 0) + 1; }
      card.innerHTML = `<h3>${E(h.name)}<button class="x" data-a="close" aria-label="Close">×</button></h3>
        <div class="sub">${h.built < 1 ? 'Under construction: ' + Math.round(h.built * 100) + '%' : h.w + '×' + h.d + ' · ' + h.roof + ' roof · ' + h.wallpaper + ' walls · ' + h.floorType + ' floor'} · ${res.length ? 'Home of ' + res.map(c => E(c.name)).join(', ') : 'nobody lives here yet'}</div>
        <div class="sub" style="max-height:40px;overflow:auto">${Object.entries(counts).map(([n, k]) => E(n) + (k > 1 ? ' ×' + k : '')).join(' · ')}</div>
        <div class="acts">${res.map(c => `<button data-a="who" data-id="${c.id}">${E(c.name)}</button>`).join('')}${res[0] ? `<button data-a="pc" data-id="${res[0].id}">Their computer</button>` : ''}</div>`;
    }
    card.classList.remove('hidden');
  };
  function cardClick(e) {
    const b = e.target.closest('[data-a]'); if (!b || !G.sel) return;
    const a = b.dataset.a, S = G.S;
    if (a === 'close') { G.sel = null; ui.follow = null; ui.renderCard(); return; }
    const c = G.sel.c ? G.byId(G.sel.c) : null;
    if (a === 'talk' && c) { G.chat.setTarget(c.id); ui.setTab('chat'); ui.expand(true); setTimeout(() => $('chatIn').focus(), 100); }
    if (a === 'pet' && c) { pet(c); const h = G.train(c, true); ui.toast(h ? c.name + ' will do more ' + G.HABIT_LABEL[h] + '.' : c.name + ' feels loved.'); }
    if (a === 'scold' && c) { const h = G.train(c, false); c.j = Math.max(0, c.j - 8); G.bubble(c, G.pick(['sorry...', 'okay okay', 'hmph']), 1.6); ui.toast(h ? c.name + ' will do less ' + G.HABIT_LABEL[h] + '.' : c.name + ' looks confused. Scold them while they are doing something.'); }
    if (a === 'feed' && c) { G.dropFood(4, { x: c.x, y: c.y + 0.6 }); ui.toast('Berries for ' + c.name + '!'); }
    if (a === 'home' && c) { const h = G.houseOf(c); if (h) ui.selectHouse(h, true); return; }
    if (a === 'site' && c) { ui.setTab('net'); G.net.go('swarm://' + c.name.toLowerCase()); ui.expand(true); }
    if (a === 'follow' && c) { ui.follow = ui.follow === c.id ? null : c.id; }
    if (a === 'who') { const o = G.byId(+b.dataset.id); if (o) { ui.selectCreature(o, true); return; } }
    if (a === 'pc') { const o = G.byId(+b.dataset.id); if (o) { ui.setTab('net'); G.net.go('swarm://' + o.name.toLowerCase() + '/pc'); ui.expand(true); } }
    if (a === 'roof') { ui.roofs = !ui.roofs; $('tRoof').classList.toggle('on', ui.roofs); }
    ui.renderCard();
  }
  function pet(c) {
    c.j = Math.min(100, c.j + 20); G.befriendHand(c, 1); G.bubble(c, '♥', 1.5);
    G.fx.burst(c.x, c.y, '#ff6fae', 3, 'heart');
    if (G.chance(0.2)) G.remember(c, 'the Hand petted me');
  }

  // ---------- touch / mouse ----------
  const ptrs = new Map(); let moved = false, pinch0 = null, last = null;
  function bindInput(cv) {
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false; last = { x: e.clientX, y: e.clientY }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), z: G.cam.z }; } });
    cv.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      const p = ptrs.get(e.pointerId); const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (ptrs.size === 1) {
        if (!moved && Math.hypot(e.clientX - last.x, e.clientY - last.y) > 8) moved = true;
        if (moved) { G.cam.x -= dx / G.cam.z; G.cam.y -= dy / G.cam.z; ui.follow = null; G.clampCam(); }
      } else if (ptrs.size === 2 && pinch0) {
        moved = true; p.x = e.clientX; p.y = e.clientY;
        const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        G.cam.z = pinch0.z * d / pinch0.d; G.clampCam(); return;
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    const up = e => { if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch0 = null; if (!moved && ptrs.size === 0) { const r = cv.getBoundingClientRect(); tap(e.clientX - r.left, e.clientY - r.top); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch0 = null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); G.cam.z *= e.deltaY < 0 ? 1.1 : 0.9; G.clampCam(); }, { passive: false });
  }
  function tap(sx, sy) {
    if (ui.busy()) return;
    const S = G.S, hit = G.hitTest(sx, sy);
    if (ui.mode === 'build') {
      const g = hit.ground; if (!g) return;
      const homeless = G.alive().filter(c => !c.home && !S.houses.some(h => h.owner === c.id && h.built < 1));
      if (S.glimmers < 15) { ui.toast('A new home costs 15 glimmers. You have ' + S.glimmers + '.'); return; }
      const spot = G.findHouseSpot(2, 2, g);
      if (!spot) { ui.toast('No room there. Try an open grassy spot away from other homes.'); return; }
      const owner = homeless[0];
      const h = G.makeHouse(owner || { pers: G.pick(G.PKEYS), id: 0, name: 'Guest' }, spot, [2, 2]);
      if (!h) { ui.toast('No room there.'); return; }
      if (!owner) { h.owner = 0; h.ownerName = 'Guest'; h.name = 'The ' + h.name.split("'s ")[1] + ' (spare home)'; }
      h.built = 0.05; S.glimmers -= 15; G.rebuildGrid();
      G.log('You ordered a new home: ' + h.name + '.', 'build');
      ui.toast('Builders will start on ' + h.name + '!');
      ui.setMode('feed');
      return;
    }
    if (hit.c && hit.c.sick) { G.dir.rescue('sick', hit.c); ui.selectCreature(hit.c); return; }
    if (hit.c && hit.c.lost) { G.dir.rescue('lost', hit.c); return; }
    if (hit.c) { ui.selectCreature(hit.c); pet(hit.c); return; }
    if (hit.h && hit.h.fire) { G.dir.rescue('fire', hit.h); return; }
    if (hit.h) { ui.selectHouse(hit.h); return; }
    if (hit.mess) { S.mess.splice(S.mess.indexOf(hit.mess), 1); G.fx.burst(hit.mess.x, hit.mess.y, '#ffffff', 4); return; }
    const g = hit.ground;
    if (G.sel) { G.sel = null; ui.follow = null; ui.renderCard(); }
    if (!g || !G.inB(Math.floor(g.x), Math.floor(g.y))) return;
    const plot = G.eco.plotAt(Math.floor(g.x), Math.floor(g.y));
    if (plot) { G.eco.tapPlot(plot); return; }
    const c = G.idx(Math.floor(g.x), Math.floor(g.y));
    if (S.map.tiles[c] === 2) { ui.toast('Splash! Berries sink in water.'); return; }
    if (G.block[c] || G.hid[c]) return;
    if (S.food.length >= 60) { ui.toast('That is plenty of berries for now.'); return; }
    S.food.push({ x: g.x, y: g.y });
  }
  ui.setMode = function (m) { ui.mode = m; $('tFeed').classList.toggle('on', m === 'feed'); $('tBuild').classList.toggle('on', m === 'build'); $('modeHint').textContent = m === 'build' ? 'Build mode: tap open grass to order a new home (15 glimmers)' : 'Tap ground: drop berries · Tap a swarmling or home to inspect · Drag to move · Pinch to zoom'; $('modeHint').style.opacity = 1; clearTimeout(ui.hintT); ui.hintT = setTimeout(() => $('modeHint').style.opacity = 0, 5000); };

  // ---------- the movable panel ----------
  const MINI = 76; // just the handle and the tabs
  const wide = () => window.innerWidth >= 960;
  let sheetH = null, lastOpen = null;
  try { const v = JSON.parse(localStorage.getItem('swarmlings-panel') || 'null'); if (v) { sheetH = v.h; lastOpen = v.open; } } catch (e) { }
  function savePanel() { try { localStorage.setItem('swarmlings-panel', JSON.stringify({ h: sheetH, open: lastOpen, side: $('app').classList.contains('side-off') })); } catch (e) { } }
  ui.setSheet = function (h, keep) {
    const max = Math.round(window.innerHeight * 0.88);
    h = G.clamp(Math.round(h), MINI, max);
    sheetH = h; if (h > MINI + 40 && !keep) lastOpen = h;
    const sh = $('sheet'); sh.style.height = h + 'px'; sh.classList.toggle('mini', h <= MINI + 4);
    $('hideSheet').textContent = h <= MINI + 4 ? '▴' : '▾';
    $('hideSheet').title = h <= MINI + 4 ? 'Show this panel' : 'Hide this panel';
    savePanel(); setTimeout(G.resize, 280);
  };
  ui.panelHidden = () => wide() ? $('app').classList.contains('side-off') : (sheetH !== null && sheetH <= MINI + 4);
  ui.hidePanel = function () {
    if (wide()) { $('app').classList.add('side-off'); $('openPanel').classList.remove('hidden'); savePanel(); setTimeout(G.resize, 50); return; }
    ui.setSheet(MINI, true);
  };
  ui.showPanel = function (big) {
    if (wide()) { $('app').classList.remove('side-off'); $('openPanel').classList.add('hidden'); savePanel(); setTimeout(G.resize, 50); return; }
    ui.setSheet(big ? window.innerHeight * 0.82 : (lastOpen || window.innerHeight * 0.46));
  };
  ui.expand = function (big) {
    if (wide()) { if (big !== false) ui.showPanel(); return; }
    if (big === undefined) { ui.panelHidden() ? ui.showPanel() : ui.hidePanel(); return; }
    if (big) ui.showPanel(true); else ui.setSheet(window.innerHeight * 0.46);
  };
  function bindPanel() {
    const grip = $('sheetGrip'), sh = $('sheet');
    let start = null;
    grip.addEventListener('pointerdown', e => { grip.setPointerCapture(e.pointerId); start = { y: e.clientY, h: sh.getBoundingClientRect().height, moved: false }; sh.classList.add('dragging'); });
    grip.addEventListener('pointermove', e => { if (!start) return; const dy = e.clientY - start.y; if (Math.abs(dy) > 6) start.moved = true; if (start.moved) { const h = G.clamp(start.h - dy, MINI, window.innerHeight * 0.88); sh.style.height = h + 'px'; sh.classList.toggle('mini', h <= MINI + 4); } });
    const end = e => {
      if (!start) return; sh.classList.remove('dragging');
      if (!start.moved) ui.expand();
      else { const h = sh.getBoundingClientRect().height; ui.setSheet(h < MINI + 50 ? MINI : h); }
      start = null;
    };
    grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    $('hideSheet').onclick = () => ui.panelHidden() ? ui.showPanel() : ui.hidePanel();
    $('openPanel').onclick = () => ui.showPanel();
    // tapping a tab while the panel is tucked away opens it again
    $('tabs').addEventListener('click', e => { if (e.target.closest('[data-t]') && ui.panelHidden() && !wide()) ui.showPanel(); });
    try { const v = JSON.parse(localStorage.getItem('swarmlings-panel') || 'null'); if (v && v.side && wide()) ui.hidePanel(); } catch (e) { }
    if (sheetH && !wide()) ui.setSheet(sheetH, true);
    window.addEventListener('resize', () => { if (!wide() && sheetH) ui.setSheet(Math.min(sheetH, window.innerHeight * 0.88), true); if (!wide()) $('openPanel').classList.add('hidden'); else if ($('app').classList.contains('side-off')) $('openPanel').classList.remove('hidden'); });
  }

  // ---------- swarm list + log ----------
  ui.renderSwarm = function () {
    const S = G.S, list = G.alive().sort((a, b) => a.name.localeCompare(b.name));
    const homeless = list.filter(c => !c.home).length;
    $('swarmHead').textContent = `${list.length} swarmlings · ${S.houses.filter(h => h.built >= 1).length} homes · ${homeless} without a home · ${S.born} born · ${S.faded} faded · you have ${S.glimmers} glimmers`;
    const mini = (v, c) => `<div class="meter"><i style="width:${Math.round(v)}%;background:${c}"></i></div>`;
    $('swarmList').innerHTML = list.map(c => `<div class="sw" data-id="${c.id}"><span class="dot" style="background:${G.hsl(c.hue, 65, 60)};width:22px;height:22px"></span><div><b>${E(c.name)}</b><small>${G.PERS[c.pers].label} · ${G.JOBS[c.job].label} · gen ${c.gen || 1} · ${E(G.activity(c))}${c.why ? ' (' + E(c.why) + ')' : ''}${c.sick ? ' · SICK' : ''}</small></div><div class="mini">${mini(100 - c.h, c.h > 70 ? '#ff5c5c' : '#7ed957')}${mini(c.j, '#ff6fae')}${mini(c.e, '#ffd166')}</div></div>`).join('');
  };
  ui.renderLog = function () {
    const S = G.S;
    $('logList').innerHTML = S.log.slice(0, 80).map(l => `<div><time>${G.dayLabel(l.t)}</time>${E(l.text)}</div>`).join('');
    $('words').innerHTML = 'Words they know: ' + S.words.map(w => `<span>${E(w)}</span>`).join('');
  };
  ui.logChanged = () => { if (ui.tab === 'log') ui.renderLog(); };
  ui.netChanged = () => { if (ui.tab === 'net' && /buzz|home|search/.test(G.net.url)) G.net.refreshIfOpen(); };

  ui.crisisBanner = function () {
    const el = $('crisis'), S = G.S;
    if (!S.crises || !S.crises.length) { el.classList.add('hidden'); return; }
    const icon = { fire: '🔥', sick: '🤒', plague: '🪲', lost: '😢' };
    el.innerHTML = S.crises.map((c, i) => `<div>${icon[c.type] || '!'} ${E(c.text)}<button data-cr="${i}">Show me</button></div>`).join('');
    el.classList.remove('hidden');
  };
  function showCrisis(i) {
    const cr = G.S.crises[i]; if (!cr) return;
    let p = null;
    if (cr.type === 'fire') { const h = G.houseById(cr.house); if (h) p = { x: h.x + h.w / 2, y: h.y + h.d / 2 }; }
    if (cr.type === 'lost') { const c = G.byId(cr.who); if (c) p = c; }
    if (cr.type === 'sick') { const c = G.alive().find(c => c.sick); if (c) p = c; }
    if (cr.type === 'plague') { const q = G.S.eco.plots.find(q => q.pest); if (q) p = { x: q.x + 0.5, y: q.y + 0.5 }; }
    if (p) { ui.follow = null; G.centerOn(p.x, p.y); G.cam.z = Math.max(G.cam.z, 1.6); G.clampCam(); }
  }
  ui.stats = function () {
    const S = G.S, a = G.alive(), k = a.length || 1;
    $('sPop').textContent = a.length;
    $('sFed').textContent = Math.round(100 - a.reduce((t, c) => t + c.h, 0) / k) + '%';
    $('sJoy').textContent = Math.round(a.reduce((t, c) => t + c.j, 0) / k) + '%';
    $('sMind').textContent = G.mind();
    $('sDay').textContent = G.dayLabel(S.t);
    $('sWx').textContent = (G.isNight() ? 'night · ' : '') + S.wx.k;
  };

  ui.bind = function (cv) {
    bindInput(cv);
    $('card').addEventListener('click', cardClick);
    $('crisis').addEventListener('click', e => { const b = e.target.closest('[data-cr]'); if (b) showCrisis(+b.dataset.cr); });
    const tel = $('teller'); tel.innerHTML = Object.entries(G.TELLERS).map(([k, t]) => `<option value="${k}">${E(t.name)}: ${E(t.desc)}</option>`).join(''); tel.value = G.S.dir.teller; tel.onchange = () => { G.S.dir.teller = tel.value; ui.toast(G.TELLERS[tel.value].name + ' is now telling your story.'); };
    ui.crisisBanner();
    $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) ui.setTab(b.dataset.t); });
    bindPanel();
    $('tFeed').onclick = () => ui.setMode('feed');
    $('tBuild').onclick = () => ui.setMode(ui.mode === 'build' ? 'feed' : 'build');
    $('tParty').onclick = () => { G.S.party = 45; for (const c of G.alive()) { if (!(c.task && c.task.k === 'sleep')) { c.task = null; c.path = []; } } G.log('You threw a party at the plaza!', 'party'); ui.toast('Party at the plaza!'); };
    $('tRoof').onclick = () => { ui.roofs = !ui.roofs; $('tRoof').classList.toggle('on', ui.roofs); ui.renderCard(); };
    $('tSpeed').onclick = () => { G.speed = G.speed === 4 ? 1 : (G.speed || 1) * 2; $('tSpeed').textContent = 'Speed ' + G.speed + '×'; $('tSpeed').classList.toggle('on', G.speed > 1); };
    $('tHome').onclick = () => { ui.follow = null; G.centerOn(G.PLAZA.x + 2, G.PLAZA.y + 2); G.cam.z = 1; };
    $('swarmList').addEventListener('click', e => { const r = e.target.closest('[data-id]'); if (!r) return; const c = G.byId(+r.dataset.id); if (c) ui.selectCreature(c, true); if (!wide() && !ui.panelHidden()) ui.setSheet(Math.min(sheetH || 9999, window.innerHeight * 0.46)); });
    $('hive').addEventListener('click', () => {
      $('hive').classList.add('hidden'); hiveOpen = false;
      if ($('hive').dataset.end) { G.S.ended = true; ui.modal('The hive is awake', G.S.kind >= 0 ? 'You raised a gentle mind. It is grateful, and it is watching over you now.' : 'You raised a hard mind. It learned from how you treated it.', [{ t: 'Keep playing', fn: () => { } }, { t: 'Start a new world', fn: () => G.restart() }]); }
    });
    $('bTeach').onclick = () => ui.modal('Teach a word', 'Type one word. They will start saying it, posting it, and putting words together as they get smarter. (They also learn words you say a lot in chat.)', [
      { t: 'Teach it', fn: v => { const w = v.trim().toLowerCase().replace(/[^a-z' -]/g, '').slice(0, 14); if (!w) return false; if (!G.S.words.includes(w)) G.S.words.push(w); G.log('You taught them "' + w + '".', 'word'); G.alive().slice(0, 8).forEach(c => G.bubble(c, w, 2.5)); ui.renderLog(); } },
      { t: 'Cancel', fn: () => { } }], 'a word, like "love" or "pizza"');
    $('bClean').onclick = () => { const n = G.S.mess.length; G.S.mess = []; G.alive().forEach(c => c.j = Math.min(100, c.j + (n ? 8 : 0))); ui.toast(n ? 'Cleaned up ' + n + ' messes.' : 'Already spotless.'); };
    let armed = 0;
    $('bReset').onclick = () => { if (armed > Date.now()) { G.restart(); $('bReset').textContent = 'Restart'; armed = 0; return; } armed = Date.now() + 3000; $('bReset').textContent = 'Tap again to wipe the world'; setTimeout(() => { $('bReset').textContent = 'Restart'; }, 3100); };
    $('mInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('mBtns').querySelector('button')?.click(); });
    setTimeout(() => $('modeHint').style.opacity = 0, 7000);
  };
})(window.G);
