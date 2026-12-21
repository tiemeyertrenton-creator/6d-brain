// Boot, the game loop, and saving (in this browser, plus a cloud save when the page allows it).
(function (G) {
  const KEY = 'swarmlings-v2';
  let cloud = null, cloudId = null, lastCloud = 0, lastDay = -1;

  function serialize() { G.S.savedAt = Date.now(); return JSON.stringify(G.S); }
  function valid(d) { return d && d.v === 2 && d.cr && d.map && d.houses; }
  function loadLocal() { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return valid(d) ? d : null; } catch (e) { return null; } }
  function saveLocal() { try { localStorage.setItem(KEY, serialize()); } catch (e) { } }

  async function initCloud() {
    try {
      const use = window.claude && window.claude.use; if (!use) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return;
      cloudId = await user.id(); if (!cloudId) return;
      cloud = db;
      const snap = await db.doc('data/users/' + cloudId + '/save').get();
      if (snap.exists && !snap.metadata?.fromCache) {
        const d = snap.data(), remote = JSON.parse(d.json || 'null');
        if (valid(remote) && (remote.savedAt || 0) > (G.S.savedAt || 0) + 10000) { adopt(remote); G.ui.toast('Loaded your swarm from the cloud.'); }
      }
    } catch (e) { cloud = null; }
  }
  async function saveCloud() {
    if (!cloud || !cloudId) return;
    try { await cloud.doc('data/users/' + cloudId + '/save').set({ json: serialize(), t: Date.now() }); } catch (e) { }
  }

  function adopt(state) {
    G.S = state;
    G.setWorldSize(state.N || 28); G.S.N = G.N;
    G.rebuildGrid(); G.eco.init(G.S); G.dir.init(G.S); for (const c of G.S.cr) G.ensureCreature(c);
    G.sel = null; G.ui.follow = null; G.chatTarget = 'all';
    G.centerOn(G.PLAZA.x + 2, G.PLAZA.y + 2);
    G.chat.render(); G.ui.renderCard();
    if (G.ui.tab === 'net') G.net.render();
  }
  G.restart = function () { G.freshState(); adopt(G.S); saveLocal(); saveCloud(); G.ui.toast('A brand new world.'); };

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const S = G.S;
    if (!G.ui.busy()) { G.update(dt * (G.speed || 1)); G.updateFx(dt); }
    // follow camera
    if (G.ui.follow) { const c = G.byId(G.ui.follow); if (c && !c.dying) { const [px, py] = G.P(c.x, c.y, 0.4); G.cam.x += (px - G.cam.x) * Math.min(1, dt * 4); G.cam.y += (py - G.cam.y) * Math.min(1, dt * 4); } else G.ui.follow = null; }
    G.draw(now / 1000);
    acc += dt; slow += dt;
    if (acc > 0.5) { acc = 0; G.ui.stats(); if (G.sel) G.ui.renderCard(); }
    if (slow > 2) { slow = 0; if (G.ui.tab === 'swarm') G.ui.renderSwarm(); if (G.ui.tab === 'net' && /tower|weather|news|homes|dir/.test(G.net.url)) G.net.refreshIfOpen(); }
    // a new day brings the Hand some glimmers
    const day = Math.floor(S.t / G.DAY);
    if (day !== lastDay) { if (lastDay >= 0) { S.glimmers += 10; G.log('A new day! You got 10 glimmers.', 'day'); } lastDay = day; }
    save += dt; if (save > 5) { save = 0; saveLocal(); }
    if (Date.now() - lastCloud > 30000) { lastCloud = Date.now(); saveCloud(); }
    requestAnimationFrame(frame);
  }
  let last = 0, acc = 0, slow = 0, save = 0;

  function boot() {
    const cv = G.$('c');
    G.initRender(cv);
    const hot = window.claude && window.claude.hot;
    const saved = (hot && hot.data && valid(hot.data.S) ? hot.data.S : null) || loadLocal();
    if (saved) { G.S = saved; G.setWorldSize(saved.N || 28); G.S.N = G.N; G.rebuildGrid(); G.eco.init(G.S); G.dir.init(G.S); for (const c of G.S.cr) G.ensureCreature(c); } else G.freshState();
    lastDay = Math.floor(G.S.t / G.DAY);
    G.chatTarget = 'all';
    G.ui.bind(cv); G.chat.bind(); G.net.bind();
    G.centerOn(G.PLAZA.x + 2, G.PLAZA.y + 2);
    G.cam.z = window.innerWidth < 600 ? 0.8 : 1.1;
    G.clampCam();
    G.chat.render(); G.chat.note();
    if (!G.S.chats.all || !G.S.chats.all.length) G.S.chats.all = [{ from: 'sys', text: 'Say hi! Everything you say teaches them. Tap a name above to talk to just one swarmling.' }];
    G.chat.render();
    try { hot && hot.snapshot && hot.snapshot(() => ({ S: G.S })); } catch (e) { }
    window.addEventListener('resize', () => { G.resize(); G.clampCam(); });
    new ResizeObserver(() => G.resize()).observe(cv);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { saveLocal(); saveCloud(); } });
    requestAnimationFrame(t => { last = t; frame(t); });
    G.ai.init();
    initCloud();
  }
  boot();
})(window.G);
