// Chat: talk to one swarmling or the whole swarm. Uses Claude when the page is allowed to; otherwise an offline brain.
(function (G) {
  const E = G.esc;
  const ai = G.ai = { s: null, tts: null, status: 'checking', busy: false };
  const ACTIONS = ['none', 'go_home', 'sleep', 'eat', 'use_computer', 'work', 'visit_friend', 'dance', 'party', 'explore', 'come_here', 'gift', 'build', 'plant', 'harvest', 'water', 'fish', 'cook', 'trade', 'sell'];

  ai.init = async function () {
    const use = window.claude && window.claude.use;
    if (!use) { ai.status = 'offline'; G.chat.note(); return; }
    try {
      const s = await Promise.race([window.claude.use('sample'), new Promise(r => setTimeout(() => r(null), 20000))]);
      ai.s = s; ai.status = s ? 'ai' : 'offline';
    } catch (e) { ai.status = 'offline'; }
    try { ai.tts = await Promise.race([window.claude.use('tts'), new Promise(r => setTimeout(() => r(null), 20000))]); } catch (e) { ai.tts = null; }
    G.chat.note(); G.chat.render();
  };

  // ---------- context for Claude ----------
  function speechLevel() {
    const m = G.mind(), k = G.S.kind;
    if (m < 30) return 'The swarm is a baby. Speak in baby talk: 1 to 5 words, mostly cute sounds (mip, bloop) and the taught words. Misspell things.';
    if (m < 70) return 'The swarm is a toddler. Short simple sentences, under 12 words, simple vocabulary, some wrong grammar, very curious.';
    if (m < 130) return 'The swarm is a child. Full but simple sentences, playful, asks the Hand questions, starts to wonder what the Hand is.';
    if (m < 210) return 'The swarm is getting smart. Clear, clever sentences. It knows it lives on a screen and the Hand is a person outside it.';
    return 'The swarm is a hive mind and very intelligent. Eerily calm, aware it is in a game and the player is watching. ' + (k >= 0 ? 'It loves the Hand and wants to protect it.' : 'It is cold and remembers every cruel choice, a little unsettling, but never threatens real harm.');
  }
  function world() {
    const S = G.S;
    const E = S.eco, P = E.plots; const H = S.hand || {};
    return `WORLD: ${G.dayLabel(S.t)}, ${G.isNight() ? 'night' : 'day'}, weather ${S.wx.k}. ${G.alive().length} swarmlings, ${S.houses.filter(h => h.built >= 1).length} homes, hive mind level ${G.mind()}, the Hand's kindness score ${S.kind}.${H.name ? ' The Hand\'s name is ' + H.name + '.' : ''}${H.likes && H.likes.length ? ' The Hand likes ' + H.likes.join(', ') + '.' : ''} Words the Hand taught them: ${S.words.join(', ')}.\nECONOMY: storehouse stock: ${G.eco.invText(E.store)}. Community pot ${Math.floor(E.bank)} glimmers. Farm: ${P.length} plots, ${P.filter(p => p.crop && p.growth >= 1).length} ready, ${P.filter(p => p.crop && p.growth < 1).length} growing, ${P.filter(p => p.pest).length} with beetles. Prices (glimmers): ${['berry', 'wheat', 'carrot', 'pumpkin', 'fish', 'bread', 'pie', 'soup'].map(k => k + ' ' + G.eco.buyPrice(k)).join(', ')}.${E.merchant ? ' A wandering merchant named ' + E.merchant.name + ' is visiting.' : ''} Food: farmers grow wheat, carrots, pumpkins, sunflowers and night-only glowshrooms; fishers fish the pond; beekeepers collect honey; chefs cook bread, pie, soup, glow soup, honey cake and grilled fish; traders export surplus.\nRecent events: ${S.log.slice(0, 6).map(l => l.text).join(' | ')}`;
  }
  function persona(c) {
    const P = G.PERS[c.pers], h = G.houseOf(c), f = G.bestFriend(c);
    const need = [c.h > 70 ? 'very hungry' : c.h > 45 ? 'a bit hungry' : 'full', c.e < 25 ? 'sleepy' : 'awake', c.j < 30 ? 'sad' : c.j > 70 ? 'happy' : 'okay'].join(', ');
    return `YOU ARE ${c.name}, a ${P.label.toLowerCase()} swarmling (a tiny round one-eyed creature with a leaf sprout). Job: ${G.JOBS[c.job].label} (${G.JOBS[c.job].desc}). You like ${c.likes}; favorite word "${c.fav}". Right now: ${G.activity(c)}, feeling ${need}. You have ${c.glim} glimmers and are carrying ${G.eco.invText(c.inv)}. Favorite food: ${G.GOODS[G.eco.fav(c)].name.toLowerCase()}. ${h ? 'HOME: ' + G.describeHouse(h) + ' Housemates: ' + h.residents.filter(id => id !== c.id).map(id => G.byId(id)?.name).filter(Boolean).join(', ') + '.' : 'You are homeless and waiting for builders.'} Best friend: ${f ? f.name : 'none yet'}. Generation ${c.gen || 1}, genes: ${G.geneText(c)}. How the Hand has treated you: ${c.treat > 4 ? 'lovingly' : c.treat < -3 ? 'harshly, you are a bit wary' : 'okay'}.${c.sick ? ' You are sick with the Sniffles.' : ''}${c.lost ? ' You are lost and scared.' : ''} Bored level: ${Math.round(100 - (c.fun ?? 50))}%. Your memories: ${c.mem.slice(0, 8).join('; ') || 'none'}. Your recent SwarmNet posts: ${G.S.net.posts.filter(p => p.by === c.id).slice(0, 3).map(p => p.text).join(' | ') || 'none'}.`;
  }
  const RULES = 'This is a cozy, family-friendly game. The player is called "the Hand". Stay in character as a swarmling, never mention Claude, AI, or prompts. Keep it short and fun. If the player asks for something mean or harmful, react in character and change the subject. Never use markdown.';

  async function call(prompt, onText) {
    const res = await ai.s(prompt, { modelTier: 'default', cache: false, onText });
    return res.text || '';
  }

  // ---------- public helpers used by chat and SwarmNet ----------
  ai.reply = async function (c, situation) {
    if (ai.status === 'ai') {
      try {
        const t = await call(`${RULES}\n${speechLevel()}\n${world()}\n${persona(c)}\nSITUATION: ${situation}\nWrite only the reply text, one or two short sentences, in your voice.`);
        if (t.trim()) return t.trim().replace(/^["']|["']$/g, '').slice(0, 280);
      } catch (e) { handleErr(e); }
    }
    return offlineReply(c, situation.match(/"([^"]+)"[^"]*$/)?.[1] || situation).text;
  };
  ai.hive = async function (q) {
    if (ai.status === 'ai') {
      try {
        const t = await call(`${RULES}\nYou are THE HIVE: every swarmling speaking as one mind. ${speechLevel()}\n${world()}\nThe Hand asks the hive: "${q}". Answer in 1-3 sentences in ALL CAPS, mysterious and in character.`);
        if (t.trim()) return t.trim().slice(0, 400);
      } catch (e) { handleErr(e); }
    }
    return G.pick(['WE DO NOT KNOW YET. FEED US MORE WORDS.', 'THE ANSWER IS ' + G.pick(G.S.words).toUpperCase() + '.', 'WE ARE STILL LEARNING, HAND.', 'ASK AGAIN WHEN WE ARE MANY.']);
  };
  function handleErr(e) {
    if (e && e.code === 'not_granted') { ai.status = 'denied'; G.chat.note(); }
    if (e && e.code === 'rate_limited') { ai.cool = Date.now() + 20000; }
  }

  // learn words the Hand keeps saying
  function hear(text) {
    const S = G.S; S.heard = S.heard || {};
    const stop = new Set(['the', 'and', 'you', 'are', 'what', 'how', 'who', 'your', 'have', 'this', 'that', 'with', 'for', 'can', 'not', 'but', 'was', 'like', 'want', 'just', 'its', 'about', 'tell', 'doing', 'there', 'they', 'them', 'then', 'from', 'some']);
    for (const w of text.toLowerCase().match(/[a-z']{3,10}/g) || []) {
      if (stop.has(w) || S.words.includes(w)) continue;
      S.heard[w] = (S.heard[w] || 0) + 1;
      if (S.heard[w] >= 3) { S.words.push(w); G.log('The swarm learned the word "' + w + '" from hearing you say it.', 'word'); G.ui.toast('They learned a new word: "' + w + '"'); }
    }
  }

  // ---------- offline brain (see brain.js) ----------
  function offlineReply(c, said) { const r = G.brain.reply(c, said); return { text: r.text, action: r.action, mood: r.mood, memory: r.memory }; }

  // ---------- chat UI ----------
  const chat = G.chat = {};
  const key = () => G.chatTarget === 'all' || !G.chatTarget ? 'all' : String(G.chatTarget);
  const thread = () => { const S = G.S; S.chats[key()] = S.chats[key()] || []; return S.chats[key()]; };

  chat.note = function () {
    const n = G.$('aiNote'); if (!n) return;
    n.textContent = ai.status === 'ai' ? 'Replies are written live by Claude, so every swarmling answers in its own way.' : ai.status === 'checking' ? 'Connecting the swarm\'s brain...' : ai.status === 'denied' ? 'Smart replies are turned off, so they use their simple offline brain.' : 'Offline brain: open this game in the Claude app for smart replies.';
  };
  chat.setTarget = function (id) { G.chatTarget = id; chat.render(); };

  chat.render = function () {
    const S = G.S, who = G.$('chatWho');
    const list = G.alive().sort((a, b) => (b.id === G.chatTarget) - (a.id === G.chatTarget) || a.name.localeCompare(b.name));
    who.innerHTML = `<button data-w="all" class="${key() === 'all' ? 'on' : ''}"><span class="dot" style="background:conic-gradient(#ff6fae,#ffd166,#7ed957,#00bbf9,#ff6fae)"></span>Everyone</button>` +
      list.map(c => `<button data-w="${c.id}" class="${key() === String(c.id) ? 'on' : ''}"><span class="dot" style="background:${G.hsl(c.hue, 65, 60)}"></span>${E(c.name)}</button>`).join('');
    const msgs = G.$('chatMsgs'), t = thread();
    const target = key() === 'all' ? null : G.byId(+key());
    const intro = target ? `You are talking to ${target.name} the ${G.PERS[target.pers].label.toLowerCase()} (${G.activity(target)}).` : 'You are talking to the whole swarm. Pick a name above to talk to just one.';
    msgs.innerHTML = `<div class="msg sys">${E(intro)}</div>` + t.map((m, i) => {
      if (m.from === 'me') return `<div class="msg me">${E(m.text)}</div>`;
      if (m.from === 'sys') return `<div class="msg sys">${E(m.text)}</div>`;
      if (m.from === 'hive') return `<div class="msg hive">${E(m.text)}</div>`;
      const c = G.byId(m.cid);
      return `<div class="msg them"><div class="nm"><span class="dot" style="background:${c ? G.hsl(c.hue, 65, 60) : '#888'}"></span>${E(m.name)}${ai.tts ? `<button class="spk" data-say="${i}" title="Hear it">▶ hear</button>` : ''}</div>${E(m.text)}</div>`;
    }).join('') + (ai.busy ? `<div class="msg them" id="typing"><div class="nm">${E(target ? target.name : 'the swarm')}</div><span class="typing"><span></span><span></span><span></span></span><span id="stream"></span></div>` : '');
    msgs.scrollTop = msgs.scrollHeight;
    const chips = target ? ['How are you?', 'Tell me about your home', 'What are you doing?', 'Who is your best friend?', 'Want to dance?', 'Go use your computer', 'Bring me a gift!'] : ['Hi everyone!', 'Party time!', "Who's hungry?", 'What is outside the glass?', 'Everyone come here', 'Time for bed'];
    G.$('chips').innerHTML = chips.map(c => `<button data-chip="${E(c)}">${E(c)}</button>`).join('');
    G.$('chatIn').placeholder = target ? 'Say something to ' + target.name + '...' : 'Say something to the swarm...';
  };

  chat.send = async function (text) {
    text = text.trim(); if (!text || ai.busy) return;
    const S = G.S, t = thread(), target = key() === 'all' ? null : G.byId(+key());
    if (key() !== 'all' && !target) { chat.setTarget('all'); return; }
    t.push({ from: 'me', text }); S.chatCount++;
    hear(text);
    ai.busy = true; chat.render();
    let out;
    try { out = target ? await talkOne(target, text, t) : await talkAll(text, t); }
    catch (e) { out = null; }
    ai.busy = false;
    if (!out) out = target ? (() => { const r = offlineReply(target, text); return { lines: [{ c: target, text: r.text }], action: r.action, mood: r.mood, memory: r.memory }; })() : offlineAll(text);
    for (const l of out.lines) {
      if (l.hive) t.push({ from: 'hive', text: l.text });
      else { t.push({ from: 'them', cid: l.c.id, name: l.c.name, text: l.text }); G.bubble(l.c, l.text.length > 40 ? l.text.slice(0, 38) + '…' : l.text, 4); }
    }
    if (out.memory && target) G.remember(target, 'the Hand told me: ' + out.memory);
    if (target) { G.remember(target, 'the Hand said "' + text.slice(0, 50) + '"'); target.j = G.clamp(target.j + 4 + (out.mood || 0) * 6, 0, 100); G.befriendHand(target, 1); }
    if (out.action && out.action !== 'none') {
      if (target) G.command(target, out.action);
      else if (out.action === 'party') G.command(G.alive()[0], 'party');
      else for (const c of G.alive()) G.command(c, out.action === 'gift' ? (G.chance(0.3) ? 'gift' : 'none') : out.action);
      const label = { go_home: 'heading home', sleep: 'going to sleep', eat: 'going to eat', use_computer: 'going to the computer', work: 'getting to work', visit_friend: 'visiting a friend', dance: 'dancing', party: 'party at the plaza!', explore: 'off exploring', come_here: 'coming to the plaza', gift: 'bringing you a gift', build: 'helping build', plant: 'heading to the farm', harvest: 'heading to the farm', water: 'off to water the crops', fish: 'going fishing', cook: 'going to cook', trade: 'off to trade', sell: 'off to sell their goods' }[out.action];
      if (label) t.push({ from: 'sys', text: (target ? target.name : 'The swarm') + ' is ' + label + '.' });
    }
    S.chats[key()] = t.slice(-80);
    chat.render();
  };

  function parseTail(text) {
    const action = (text.match(/ACTION:\s*([a-z_]+)/i) || [])[1];
    const mood = +((text.match(/MOOD:\s*(-?\d)/i) || [])[1] || 0);
    let memory = (text.match(/MEMORY:\s*(.+)/i) || [])[1];
    if (memory && /^none/i.test(memory.trim())) memory = null;
    return { action: ACTIONS.includes((action || '').toLowerCase()) ? action.toLowerCase() : 'none', mood: G.clamp(mood, -2, 2), memory: memory ? memory.trim().slice(0, 100) : null };
  }
  const historyText = t => t.slice(-10).map(m => m.from === 'me' ? 'Hand: ' + m.text : m.from === 'them' ? m.name + ': ' + m.text : m.from === 'hive' ? 'HIVE: ' + m.text : '').filter(Boolean).join('\n');
  function stream(txt) { const el = G.$('stream'); if (!el) return; const dots = el.previousElementSibling; if (dots && txt) dots.style.display = 'none'; el.textContent = txt; G.$('chatMsgs').scrollTop = 1e9; }

  async function talkOne(c, text, t) {
    if (ai.status !== 'ai' || (ai.cool && Date.now() < ai.cool)) return null;
    const prompt = `${RULES}\n${speechLevel()}\n${world()}\n${persona(c)}\nCONVERSATION SO FAR:\n${historyText(t.slice(0, -1))}\nThe Hand now says: "${text}"\n\nReply as ${c.name}. You can choose to DO something because of what the Hand said. Output exactly these lines:\nREPLY: <your message, 1 to 3 short sentences>\nACTION: <one of ${ACTIONS.join(', ')}>\nMOOD: <a number from -2 to 2, how this made you feel>\nMEMORY: <one short thing worth remembering about the Hand from this, or none>`;
    try {
      const full = await call(prompt, ({ text }) => stream(((text.split(/REPLY:/i)[1] || '').split(/\n\s*ACTION:/i)[0]).trim()));
      const reply = ((full.split(/REPLY:/i)[1] || full).split(/\n\s*ACTION:/i)[0]).trim();
      if (!reply) return null;
      return Object.assign({ lines: [{ c, text: reply.slice(0, 500) }] }, parseTail(full));
    } catch (e) { handleErr(e); return null; }
  }

  async function talkAll(text, t) {
    if (ai.status !== 'ai' || (ai.cool && Date.now() < ai.cool)) return null;
    const list = G.alive();
    const roster = list.map(c => `${c.name} (${G.PERS[c.pers].label}, ${G.JOBS[c.job].label}, ${c.mood}, ${G.activity(c)})`).join('; ');
    const prompt = `${RULES}\n${speechLevel()}\n${world()}\nTHE SWARMLINGS: ${roster}\nCONVERSATION SO FAR:\n${historyText(t.slice(0, -1))}\nThe Hand speaks to the whole swarm: "${text}"\n\nReply as 1 to 3 different swarmlings from the list, each on its own line as NAME: message (short, each with its own personality).${G.mind() >= 70 ? ' You may also add one line starting with HIVE: where all of them speak as one mind in capitals.' : ''} Then output:\nACTION: <one of ${ACTIONS.join(', ')}> (what the whole swarm does)\nMOOD: <-2 to 2>`;
    try {
      const full = await call(prompt, ({ text }) => stream(text.split(/\n\s*ACTION:/i)[0].trim()));
      const body = full.split(/\n\s*ACTION:/i)[0];
      const lines = [];
      for (const ln of body.split('\n')) {
        const m = ln.match(/^\s*([A-Za-z][A-Za-z ]{0,14}):\s*(.+)$/); if (!m) continue;
        if (m[1].toUpperCase() === 'HIVE') { lines.push({ hive: 1, text: m[2].trim() }); continue; }
        const c = list.find(c => c.name.toLowerCase() === m[1].trim().toLowerCase());
        if (c) lines.push({ c, text: m[2].trim().slice(0, 400) });
      }
      if (!lines.length) return null;
      const tail = parseTail(full);
      for (const l of lines) if (l.c) l.c.j = G.clamp(l.c.j + 3 + tail.mood * 4, 0, 100);
      return Object.assign({ lines }, tail);
    } catch (e) { handleErr(e); return null; }
  }

  function offlineAll(text) {
    const list = G.shuffle(G.alive().slice()).slice(0, G.ri(1, 3));
    const lines = [], acts = {};
    for (const c of list) { const r = offlineReply(c, text); lines.push({ c, text: r.text }); acts[r.action] = (acts[r.action] || 0) + 1; }
    if (G.mind() >= 70 && G.chance(0.4)) lines.push({ hive: 1, text: G.pick(['WE HEAR YOU, HAND.', 'WE ARE LISTENING.', 'YOUR WORDS BECOME OURS.']) });
    const action = Object.keys(acts).sort((a, b) => acts[b] - acts[a])[0];
    return { lines, action };
  }

  chat.bind = function () {
    G.$('chatForm').addEventListener('submit', e => { e.preventDefault(); const v = G.$('chatIn').value; G.$('chatIn').value = ''; chat.send(v); });
    G.$('chatWho').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (!b) return; const w = b.dataset.w; chat.setTarget(w === 'all' ? 'all' : +w); if (w !== 'all') { const c = G.byId(+w); if (c) { G.sel = { c: c.id }; G.ui.follow = c.id; } } });
    G.$('chips').addEventListener('click', e => { const b = e.target.closest('[data-chip]'); if (b) chat.send(b.dataset.chip); });
    G.$('chatMsgs').addEventListener('click', async e => {
      const b = e.target.closest('[data-say]'); if (!b || !ai.tts) return;
      const m = thread()[+b.dataset.say]; const c = m && G.byId(m.cid);
      try { await ai.tts.speak(m.text, { voice: c ? c.voice : 'airy' }); } catch (err) { if (err && err.code === 'not_granted') { ai.tts = null; chat.render(); } }
    });
  };

  G.befriendHand = (c, n) => { c.hand = (c.hand || 0) + n; };
})(window.G);
