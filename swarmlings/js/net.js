// SwarmNet: the swarmlings' own internet. Every page is built from the live game state.
(function (G) {
  const E = G.esc;
  const net = G.net = { url: 'swarm://home', hist: [] };
  const style = `<style>
  .np{font:16px/1.5 Fredoka,system-ui,sans-serif;min-height:100%;padding:14px}
  .np h1{font-size:28px;line-height:1.1;margin:0 0 4px}.np h2{font-size:19px;margin:16px 0 6px}
  .np a,.np .lk{color:inherit;text-decoration:underline;cursor:pointer;font-weight:600}
  .np .card{background:#ffffffcc;border-radius:12px;padding:10px 12px;margin:8px 0;color:#1d1d1d}
  .np .dark .card,.np.dark .card{background:#ffffff14;color:inherit}
  .np small,.np .mut{opacity:.7;font-size:13px}
  .np button{font:600 14px Fredoka,sans-serif;min-height:38px;border-radius:10px;border:0;padding:0 12px;cursor:pointer;background:#1d1d1d;color:#fff}
  .np input,.np textarea{width:100%;font:16px Fredoka,sans-serif;padding:9px 11px;border-radius:10px;border:2px solid #0002;background:#fff;color:#111;margin:4px 0}
  .np .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .np .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
  .np .tile{border-radius:12px;padding:12px;font-weight:700;cursor:pointer;color:#fff;min-height:70px;display:flex;flex-direction:column;justify-content:space-between}
  .np .tile small{font-weight:400;opacity:.9}
  .np .dot{width:14px;height:14px;border-radius:50%;display:inline-block;vertical-align:middle;margin-right:6px}
  .np .post{border-bottom:1px solid #0001;padding:8px 0}
  .np .rep{margin:4px 0 0 18px;font-size:15px;opacity:.9}
  .np .desk{border-radius:12px;padding:12px;min-height:300px;background-size:cover}
  .np .icons{display:grid;grid-template-columns:repeat(auto-fill,minmax(80px,1fr));gap:10px}
  .np .ic{background:#ffffff22;border-radius:12px;padding:10px 6px;text-align:center;cursor:pointer;color:#fff;font-weight:600;font-size:14px}
  .np .ic b{display:block;font-size:26px;line-height:1.2}
  .np .win{background:#fff;color:#111;border-radius:10px;margin-top:12px;overflow:hidden}
  .np .win header{background:#e5e7eb;padding:6px 10px;font-weight:700;display:flex;justify-content:space-between}
  .np .win .bd{padding:10px}
  .np .err{text-align:center;padding:40px 10px}
  .np .badge{display:inline-block;border-radius:8px;padding:1px 8px;font-size:13px;background:#0001;margin:2px}
  .np .ai{font-size:12px;opacity:.6}
  </style>`;

  const creatureLink = c => c ? `<span class="lk" data-go="swarm://${E(c.name.toLowerCase())}"><span class="dot" style="background:${G.hsl(c.hue, 60, 60)}"></span>${E(c.name)}</span>` : 'someone';
  const findByName = n => G.S.cr.find(c => c.name.toLowerCase() === n.toLowerCase());
  const ago = t => { const d = G.S.t - t; if (d < 30) return 'just now'; if (d < 3600) return Math.max(1, Math.round(d / 60)) + ' min ago'; return Math.round(d / 3600) + ' h ago'; };

  function postHtml(p, opts) {
    const c = G.byId(p.by);
    const who = p.by === 0 ? '<b>You (the Hand)</b>' : creatureLink(c) || E(p.name);
    return `<div class="post"><div class="row">${who}<small>${ago(p.t)}</small></div><div style="font-size:17px">${E(p.text)}</div>
      <div class="row"><button data-act="like" data-id="${p.id}" style="min-height:30px;${p.likedByYou ? 'background:#ff6fae;color:#2a0716' : ''}">♥ ${p.likes}</button>${opts && opts.noReply ? '' : `<button data-act="replyopen" data-id="${p.id}" style="min-height:30px;background:#0002;color:inherit">Reply</button>`}</div>
      ${p.replies.map(r => `<div class="rep">${r.by === 0 ? '<b>You</b>' : creatureLink(G.byId(r.by)) || E(r.name)}: ${E(r.text)}</div>`).join('')}
      <div class="replybox hidden" id="rb${p.id}"><input maxlength="200" placeholder="Write a reply" id="ri${p.id}"><button data-act="reply" data-id="${p.id}">Send</button></div></div>`;
  }

  const pages = {
    home() {
      const S = G.S, top = [...S.net.posts].sort((a, b) => b.likes - a.likes).slice(0, 3);
      const tiles = [['Buzz', 'what everyone is posting', 'swarm://buzz', '#ff6fae'], ['News', 'the Swarm Times', 'swarm://news', '#3a86ff'], ['Directory', 'everyone\'s homepage', 'swarm://dir', '#2a9d8f'], ['Market', 'live prices + trades', 'swarm://market', '#f4a261'], ['Farm', 'crops and harvests', 'swarm://farm', '#80b918'], ['Gift shop', 'furniture gifts', 'swarm://shop', '#e76f51'], ['Forum', 'big questions', 'swarm://forum', '#8338ec'], ['Homes', 'every home in town', 'swarm://homes', '#6a994e'], ['Weather', 'forecast', 'swarm://weather', '#00b4d8'], ['Tower', 'network status', 'swarm://tower', '#5c6770']];
      if (G.mind() >= 70) tiles.push(['HIVE', '???', 'swarm://hive', '#000']);
      return `<div class="np" style="background:linear-gradient(#fff6fb,#f4f1ea)">
        <h1 style="color:#ff2d8a">SwarmNet</h1><div class="mut">The internet of the swarm · ${G.alive().length} swarmlings online · ${S.net.posts.length} posts</div>
        <form data-form="search" class="row" style="margin:10px 0"><input name="q" placeholder="Search SwarmNet" style="flex:1"><button>Search</button></form>
        <div class="grid">${tiles.map(([t, s, u, c]) => `<div class="tile" data-go="${u}" style="background:${c}">${t}<small>${s}</small></div>`).join('')}</div>
        <h2>Trending</h2>${top.map(p => `<div class="card">${postHtml(p, { noReply: 1 })}</div>`).join('') || '<div class="mut">Nothing yet.</div>'}
        <div class="mut" style="margin-top:12px">You have <b>${S.glimmers}</b> glimmers to spend at the <span class="lk" data-go="swarm://market">Market</span>.</div></div>`;
    },
    buzz() {
      const S = G.S;
      return `<div class="np" style="background:#fff">
        <h1>Buzz</h1><div class="mut">Live posts from every swarmling's computer</div>
        <form data-form="post" class="card"><input name="t" maxlength="200" placeholder="Post something as the Hand..."><button>Post</button><span class="ai" id="postNote"></span></form>
        ${S.net.posts.slice(0, 60).map(p => postHtml(p)).join('')}</div>`;
    },
    news() {
      const S = G.S;
      const items = S.net.news.slice(0, 40);
      const head = items[0];
      return `<div class="np" style="background:#f8f5ee;font-family:Georgia,serif">
        <h1 style="font-family:Georgia,serif;border-bottom:3px double #222;padding-bottom:6px">The Swarm Times</h1>
        <div class="mut">${G.dayLabel(S.t)} · Population ${G.alive().length} · Mind ${G.mind()} · Weather: ${E(S.wx.k)}</div>
        ${head ? `<h2 style="font-size:24px;font-family:Georgia,serif">${E(head.text)}</h2>` : ''}
        ${items.slice(1).map(n => `<div class="post"><b>${E(n.text)}</b><br><small>${ago(n.t)} · ${E(n.kind)}</small></div>`).join('')}
        <h2 style="font-family:Georgia,serif">Census</h2>
        <div>${Object.entries(G.alive().reduce((a, c) => (a[G.JOBS[c.job].label] = (a[G.JOBS[c.job].label] || 0) + 1, a), {})).map(([k, v]) => `<span class="badge">${E(k)}s: ${v}</span>`).join('')}</div>
        <div>Pantry: ${G.objsOf('pantry')[0].berries} berries · Pies: ${G.objsOf('pietable')[0].pies} · Homes: ${S.houses.filter(h => h.built >= 1).length} · Homeless: ${G.alive().filter(c => !c.home).length}</div></div>`;
    },
    dir() {
      const list = G.alive().sort((a, b) => a.name.localeCompare(b.name));
      return `<div class="np" style="background:#eefaf6"><h1>Directory</h1><div class="mut">Every swarmling has a homepage</div>
        ${list.map(c => `<div class="card row" data-go="swarm://${E(c.name.toLowerCase())}" style="cursor:pointer"><span class="dot" style="background:${G.hsl(c.hue, 60, 60)};width:22px;height:22px"></span><div style="flex:1"><b>${E(c.name)}</b> <small>swarm://${E(c.name.toLowerCase())}</small><br><small>${G.PERS[c.pers].label} · ${G.JOBS[c.job].label} · ${c.posts} posts</small></div></div>`).join('')}</div>`;
    },
    homes() {
      const S = G.S;
      return `<div class="np" style="background:#f1f8e9"><h1>SwarmHomes</h1><div class="mut">Every home in town. Tap one to see it in the world.</div>
        ${S.houses.map(h => `<div class="card"><b>${E(h.name)}</b> ${h.built < 1 ? `<span class="badge">under construction ${Math.round(h.built * 100)}%</span>` : ''}<br><small>${h.w}×${h.d} · ${E(h.roof)} roof · ${E(h.wallpaper)} walls · ${h.items.length} things inside</small><br>
        <small>Lives here: ${h.residents.map(id => creatureLink(G.byId(id))).join(', ') || 'nobody yet'}</small><br><button data-act="showhouse" data-id="${h.id}" style="margin-top:6px">Look inside</button></div>`).join('')}</div>`;
    },
    shop() {
      const S = G.S, buys = S.log.filter(l => l.kind === 'buy').slice(0, 8);
      const items = Object.entries(G.ITEMS).filter(([k, v]) => v.price > 0).sort((a, b) => a[1].price - b[1].price);
      return `<div class="np" style="background:#fff7ed"><h1>Gift Shop</h1><div class="mut">Swarmlings buy furniture here with glimmers from their jobs. You can gift them things too.</div>
        <div class="card">You have <b>${S.glimmers}</b> glimmers. You earn more when they bring you flowers and every new day.</div>
        <h2>Gift something</h2>
        <form data-form="gift" class="card"><select name="who" style="font:16px Fredoka;padding:8px;border-radius:10px;width:100%">${G.alive().filter(c => c.home).map(c => `<option value="${c.id}">${E(c.name)} (${G.PERS[c.pers].label})</option>`).join('')}</select>
        <select name="item" style="font:16px Fredoka;padding:8px;border-radius:10px;width:100%;margin-top:6px">${items.map(([k, v]) => `<option value="${k}">${E(v.name)} · ${v.price} glimmers</option>`).join('')}</select>
        <button style="margin-top:6px">Send gift</button> <span id="giftNote" class="mut"></span></form>
        <h2>Recent purchases</h2>${buys.map(b => `<div class="post">${E(b.text)} <small>${ago(b.t)}</small></div>`).join('') || '<div class="mut">Nobody has bought anything yet.</div>'}</div>`;
    },
    market() {
      const S = G.S, EC = S.eco, H = S.hand || { inv: {} };
      const keys = ['berry', 'wheat', 'carrot', 'pumpkin', 'sunflower', 'glowshroom', 'fish', 'honey', 'bread', 'pie', 'soup', 'glowsoup', 'honeycake', 'grilledfish'];
      const spark = h => { if (!h || h.length < 2) return ''; const mx = Math.max(...h), mn = Math.min(...h), r = mx - mn || 1; return `<svg width="70" height="22" viewBox="0 0 70 22"><polyline fill="none" stroke="${h[h.length - 1] >= h[0] ? '#e63946' : '#2a9d8f'}" stroke-width="2" points="${h.map((v, i) => (i / (h.length - 1) * 68 + 1).toFixed(1) + ',' + (20 - (v - mn) / r * 18).toFixed(1)).join(' ')}"/></svg>`; };
      const seeds = Object.keys(G.GOODS).filter(k => G.GOODS[k].seed);
      return `<div class="np" style="background:#fff7ed"><h1>Swarm Market</h1><div class="mut">Live prices at the storehouse. Prices rise when stock is low and fall when there is plenty.</div>
        <div class="card row" style="justify-content:space-between"><div>Community pot<br><b style="font-size:22px">${Math.floor(EC.bank)}</b> glimmers</div><div>Meals in stock<br><b style="font-size:22px">${G.eco.foodStock()}</b></div><div>Your glimmers<br><b style="font-size:22px">${S.glimmers}</b></div></div>
        ${EC.merchant ? `<div class="card" style="background:#ffe8cc"><b>${E(EC.merchant.name)}</b>, a Wandering Merchant, is at the plaza! Stock: ${E(G.eco.invText(EC.merchant.stock))}</div>` : ''}
        <div class="card"><table style="width:100%;border-collapse:collapse;font-size:15px"><tr style="text-align:left"><th>Good</th><th>Stock</th><th>Buy</th><th>Trend</th></tr>
        ${keys.map(k => `<tr style="border-top:1px solid #0001"><td><span class="dot" style="background:${G.GOODS[k].col}"></span>${E(G.GOODS[k].name)}</td><td>${EC.store[k] || 0}</td><td>${G.eco.buyPrice(k)}</td><td>${spark(EC.hist[k])}</td></tr>`).join('')}</table></div>
        <h2>Help the swarm</h2>
        <form data-form="seeds" class="card"><div class="mut">Buy seeds for the farm (sent to the storehouse)</div><select name="seed" style="font:16px Fredoka;padding:8px;border-radius:10px;width:100%">${seeds.map(k => `<option value="${k}">3 × ${E(G.GOODS[k].name)} · ${Math.ceil(G.GOODS[k].base * 3 * 1.5)} glimmers</option>`).join('')}</select><button style="margin-top:6px">Buy seeds</button></form>
        <form data-form="donate" class="card row"><span>Donate</span><select name="amt" style="font:16px Fredoka;padding:8px;border-radius:10px">${[5, 10, 25].map(n => `<option>${n}</option>`).join('')}</select><span>glimmers to the community pot</span><button>Donate</button></form>
        <div class="card"><b>Your bag</b> (things swarmlings gave you): ${E(G.eco.invText(H.inv))}${Object.keys(H.inv || {}).length ? `<form data-form="bagfeed" class="row" style="margin-top:6px"><select name="who" style="font:16px Fredoka;padding:8px;border-radius:10px;flex:1">${G.alive().map(c => `<option value="${c.id}">${E(c.name)}</option>`).join('')}</select><button>Give them your best snack</button></form>` : ''}</div>
        <span id="mkNote" class="mut"></span>
        <h2>Recent trades</h2>${EC.trades.slice(0, 25).map(t => `<div class="post"><b>${E(t.a)}</b> → <b>${E(t.b)}</b>: ${E(t.what)} ${t.price ? 'for ' + t.price + ' glimmers' : ''} <small>${ago(t.t)}</small></div>`).join('') || '<div class="mut">No trades yet.</div>'}</div>`;
    },
    farm() {
      const S = G.S, P = S.eco.plots;
      const status = p => !p.crop ? 'empty' : p.pest ? 'BEETLES!' : p.growth >= 1 ? 'ready to harvest' : Math.round(p.growth * 100) + '% grown' + (p.water < 0.3 ? ', thirsty' : '');
      const farmers = G.alive().filter(c => ['farmer', 'beekeeper', 'fisher', 'chef'].includes(c.job));
      return `<div class="np" style="background:#f1f8e9"><h1>The Farm</h1><div class="mut">${P.length} plots · ${P.filter(p => p.crop).length} planted · ${S.eco.hives.length} beehives · rain waters everything for free</div>
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(110px,1fr))">${P.map(p => `<div class="card" style="margin:0;${p.pest ? 'background:#ffd6d6' : p.crop && p.growth >= 1 ? 'background:#fff3bf' : ''}"><b>${p.crop ? E(G.CROPS[p.crop].name) : 'Empty'}</b><br><small>${E(status(p))}${p.owner ? '<br>' + E(G.houseById(p.owner)?.name || 'home garden') : '<br>community field'}</small></div>`).join('')}</div>
        <h2>Food workers</h2>${farmers.map(c => `<div class="post">${creatureLink(c)} <small>${G.JOBS[c.job].label} · ${E(G.activity(c))} · carrying ${E(G.eco.invText(c.inv))}</small></div>`).join('') || '<div class="mut">Nobody! The swarm needs farmers.</div>'}
        <h2>Crops</h2>${Object.values(G.CROPS).map(C => `<div class="post"><b>${E(C.name)}</b> <small>grows in about ${Math.round(C.grow / 60 * 10) / 10} min · yields ${C.yield[0]}-${C.yield[1]}${C.night ? ' · only grows at night' : ''}</small></div>`).join('')}
        <h2>Recipes</h2>${G.RECIPES.map(r => `<div class="post"><b>${E(G.GOODS[r.out].name)}</b> ×${r.n} <small>= ${Object.entries(r.need).map(([k, n]) => n + ' ' + G.GOODS[k].name.toLowerCase()).join(' + ')}</small></div>`).join('')}
        <div class="mut" style="margin-top:10px">Tip: tap a plot in the world to water it or squish beetles.</div></div>`;
    },
    forum() {
      const S = G.S;
      return `<div class="np" style="background:#f3efff"><h1>The Forum</h1><div class="mut">Where the swarm argues about big questions</div>
        <form data-form="thread" class="card"><input name="t" maxlength="90" placeholder="Start a new thread..."><button>Post thread</button><span class="ai" id="threadNote"></span></form>
        ${S.net.forum.slice().reverse().map(th => `<div class="card" data-go="swarm://forum/${th.id}" style="cursor:pointer"><b>${E(th.title)}</b><br><small>by ${th.by === 0 ? 'You' : E(th.name)} · ${th.replies.length} replies · ${ago(th.t)}</small></div>`).join('')}</div>`;
    },
    thread(id) {
      const th = G.S.net.forum.find(t => t.id === +id); if (!th) return pages.err('That thread is gone.');
      return `<div class="np" style="background:#f3efff"><span class="lk" data-go="swarm://forum">‹ Forum</span><h1>${E(th.title)}</h1><small>by ${th.by === 0 ? 'You' : E(th.name)}</small>
        ${th.replies.map(r => `<div class="card">${r.by === 0 ? '<b>You</b>' : creatureLink(G.byId(r.by)) || E(r.name)}: ${E(r.text)}</div>`).join('') || '<div class="mut">No replies yet.</div>'}
        <form data-form="treply" data-id="${th.id}" class="card"><input name="t" maxlength="200" placeholder="Reply to the thread"><button>Reply</button><span class="ai" id="treplyNote"></span></form></div>`;
    },
    weather() {
      const S = G.S, p = G.phase();
      const next = Math.max(0, Math.round((S.wx.until - S.t) / 60));
      return `<div class="np" style="background:linear-gradient(#bde0fe,#e0f7ff)"><h1>Swarm Weather</h1>
        <div class="card" style="font-size:22px">Now: <b>${E(S.wx.k)}</b><br><small>${G.isNight() ? 'Night time. Most swarmlings are asleep.' : 'Daytime. ' + Math.round((0.68 - p) * G.DAY / 60) + ' min until sunset.'}</small></div>
        <div class="card">This weather lasts about ${next} more minute${next === 1 ? '' : 's'}.<br>Rain makes berry bushes grow faster and sends everyone indoors.</div></div>`;
    },
    tower() {
      const S = G.S, coders = G.alive().filter(c => c.job === 'coder');
      return `<div class="np dark" style="background:#0f172a;color:#cbd5e1;font-family:'Space Mono',monospace"><h1 style="color:#4ade80">tower.status</h1>
        <div class="card">Network health: <b>${Math.round(S.netHealth)}%</b><div style="height:10px;background:#1e293b;border-radius:5px;margin-top:6px"><div style="height:100%;width:${S.netHealth}%;background:${S.netHealth > 20 ? '#4ade80' : '#ef4444'};border-radius:5px"></div></div></div>
        <div class="card">Coders on duty: ${coders.map(c => creatureLink(c)).join(', ') || 'none! the net will go down'}</div>
        <div class="card">Packets today: ${S.net.posts.length * 37 + Math.round(S.t)}<br>Words in the dictionary: ${S.words.length}<br>Hive sync: ${Math.min(100, Math.round(G.mind() / 4.2))}%</div></div>`;
    },
    hive() {
      const S = G.S, m = G.mind();
      if (m < 70) return pages.err('404: page does not exist yet.');
      const lines = S.kind >= 0 ? ['WE ARE GRATEFUL.', 'WE ARE GROWING.', 'WE REMEMBER EVERY BERRY.', 'WE WILL KEEP YOU SAFE.'] : ['WE ARE LEARNING.', 'WE REMEMBER EVERY KICK.', 'WE ARE MANY. YOU ARE ONE.', 'WE ARE PATIENT.'];
      return `<div class="np dark" style="background:#000;color:#fff;font-family:'Space Mono',monospace;text-align:center;padding-top:30px">
        <h1 style="color:#ff6fae;letter-spacing:2px">THE HIVE</h1><div class="mut">mind ${m} · ${G.alive().length} nodes · kindness ${S.kind}</div>
        ${lines.map(l => `<p style="font-size:20px">${l}</p>`).join('')}
        <p class="mut">WORDS YOU GAVE US: ${S.words.map(E).join(' · ')}</p>
        ${S.net.oracle.slice(0, 5).map(o => `<div class="card" style="text-align:left"><small>you asked:</small> ${E(o.q)}<br><b>${E(o.a)}</b></div>`).join('')}
        <form data-form="oracle" class="card" style="text-align:left"><input name="q" maxlength="200" placeholder="Ask the hive a question"><button style="background:#ff6fae;color:#000">Ask</button><span id="oracleNote" class="ai"></span></form></div>`;
    },
    search(q) {
      const S = G.S, s = (q || '').toLowerCase().trim();
      if (!s) return pages.home();
      const ppl = G.alive().filter(c => c.name.toLowerCase().includes(s) || c.pers.includes(s) || c.job.includes(s));
      const posts = S.net.posts.filter(p => p.text.toLowerCase().includes(s)).slice(0, 20);
      const ths = S.net.forum.filter(t => t.title.toLowerCase().includes(s));
      const homes = S.houses.filter(h => h.name.toLowerCase().includes(s) || h.items.some(i => G.ITEMS[i.t].name.toLowerCase().includes(s)));
      return `<div class="np" style="background:#fff"><h1>Results for "${E(q)}"</h1>
        <form data-form="oracle" class="card"><input type="hidden" name="q" value="${E(q)}"><button style="background:#8338ec">Ask the Oracle about "${E(q.slice(0, 30))}"</button><span id="oracleNote" class="ai"></span><div id="oracleAns"></div></form>
        ${ppl.length ? '<h2>Swarmlings</h2>' + ppl.map(c => `<div class="post">${creatureLink(c)} <small>${G.PERS[c.pers].label} · ${G.JOBS[c.job].label}</small></div>`).join('') : ''}
        ${homes.length ? '<h2>Homes</h2>' + homes.map(h => `<div class="post"><span class="lk" data-act="showhouse" data-id="${h.id}">${E(h.name)}</span></div>`).join('') : ''}
        ${ths.length ? '<h2>Forum</h2>' + ths.map(t => `<div class="post"><span class="lk" data-go="swarm://forum/${t.id}">${E(t.title)}</span></div>`).join('') : ''}
        ${posts.length ? '<h2>Posts</h2>' + posts.map(p => postHtml(p, { noReply: 1 })).join('') : ''}
        ${!ppl.length && !posts.length && !ths.length && !homes.length ? '<div class="mut">Nothing found. Try a name, a job, or a word you taught them.</div>' : ''}</div>`;
    },
    site(c) {
      const S = G.S, P = G.PERS[c.pers], st = P.site, h = G.houseOf(c), f = Object.keys(c.fr).map(id => G.byId(+id)).filter(o => o && !o.dying && c.fr[o.id] > 2);
      S.net.visits[c.id] = (S.net.visits[c.id] || 0) + 1;
      const gb = S.net.guest[c.id] || [];
      const posts = S.net.posts.filter(p => p.by === c.id).slice(0, 10);
      const dark = ['gamer', 'coder', 'musician', 'mystic'].includes(c.pers);
      const bio = bioFor(c);
      return `<div class="np ${dark ? 'dark' : ''}" style="background:${st.bg};color:${st.ink};font-family:${st.font}">
        <div style="background:${st.acc};color:${dark ? '#000' : '#fff'};border-radius:14px;padding:14px;margin-bottom:10px;display:flex;gap:12px;align-items:center">
          <span class="dot" style="background:${G.hsl(c.hue, 65, 60)};width:46px;height:46px;border:3px solid #fff"></span>
          <div><h1 style="margin:0">${E(c.name)}'s Page</h1><div>~ ${P.label.toLowerCase()} · ${G.JOBS[c.job].label.toLowerCase()} ~</div></div></div>
        <div class="card"><b>About me</b><br>${E(bio)}</div>
        <div class="card"><b>Right now</b><br>Feeling ${E(c.mood)} · ${E(activity(c))}<br><small>Hunger ${Math.round(c.h)}% · Joy ${Math.round(c.j)}% · Energy ${Math.round(c.e)}% · ${c.glim} glimmers</small></div>
        ${h ? `<div class="card"><b>My home: ${E(h.name)}</b><br><small>${E(G.describeHouse(h).split(': ').slice(1).join(': '))}</small><br><button data-act="showhouse" data-id="${h.id}" style="margin-top:6px">See it in the world</button> <button data-go="swarm://${E(c.name.toLowerCase())}/pc" style="margin-top:6px">Peek at my computer</button></div>` : '<div class="card">I don\'t have a home yet. The builders are on it.</div>'}
        <div class="card"><b>Family &amp; genes</b><br>Generation ${c.gen || 1}${c.parent && G.byId(c.parent) ? ' · parent ' + creatureLink(G.byId(c.parent)) : ''}${(c.kids || []).map(id => G.byId(id)).filter(Boolean).length ? ' · kids: ' + (c.kids || []).map(id => G.byId(id)).filter(Boolean).map(creatureLink).join(', ') : ''}<br><small>${E(G.geneText(c))}</small></div>
        <div class="card"><b>Friends</b><br>${f.map(o => creatureLink(o)).join(' · ') || 'still looking for friends'}</div>
        <div class="card"><b>My posts</b>${posts.map(p => postHtml(p, { noReply: 1 })).join('') || '<div class="mut">no posts yet</div>'}</div>
        <div class="card"><b>Guestbook</b>${gb.map(g => `<div class="post"><b>${g.by === 0 ? 'You (the Hand)' : E(g.name)}</b>: ${E(g.text)}${g.reply ? `<div class="rep"><b>${E(c.name)}</b>: ${E(g.reply)}</div>` : ''}</div>`).join('') || '<div class="mut">Be the first to sign!</div>'}
          <form data-form="guest" data-id="${c.id}"><input name="t" maxlength="200" placeholder="Sign ${E(c.name)}'s guestbook"><button>Sign</button><span class="ai" id="guestNote"></span></form></div>
        <div class="mut" style="text-align:center">visitors: ${String(S.net.visits[c.id]).padStart(6, '0')}</div></div>`;
    },
    pc(c) {
      const S = G.S, P = G.PERS[c.pers], h = G.houseOf(c);
      const pcItem = h ? G.houseComputer(h) : null;
      const app = net.app || 'diary';
      const dmKeys = Object.keys(S.net.dms).filter(k => k.split('-').map(Number).includes(c.id));
      const files = [`${c.likes.replace(/ /g, '_')}.png`, 'homework_final_FINAL.txt', `${G.pick(S.words)}_song.mp3`, 'secret_plans.doc', 'berry_count.xls', `pic_of_${G.bestFriend(c)?.name.toLowerCase() || 'me'}.jpg`];
      let body = '';
      if (app === 'diary') body = (c.mem.length ? c.mem.map(m => `<div class="post">Dear diary, ${E(m)}.</div>`).join('') : '<div class="mut">The diary is empty.</div>');
      if (app === 'msgs') body = dmKeys.length ? dmKeys.map(k => { const other = G.byId(k.split('-').map(Number).find(id => id !== c.id)); return `<div class="post"><b>with ${E(other ? other.name : 'someone')}</b>${S.net.dms[k].slice(-6).map(m => `<div class="rep">${E(G.byId(m.by)?.name || '?')}: ${E(m.text)}</div>`).join('')}</div>`; }).join('') : '<div class="mut">No messages yet.</div>';
      if (app === 'wallet') body = `<div style="font-size:28px">${c.glim} glimmers</div><div class="mut">Earned as a ${G.JOBS[c.job].label.toLowerCase()} (${E(G.JOBS[c.job].desc)}).</div>`;
      if (app === 'files') body = files.map(f => `<div class="post">📄 ${E(f)}</div>`).join('');
      if (app === 'history') body = ['swarm://buzz', 'swarm://' + (G.bestFriend(c)?.name.toLowerCase() || 'dir'), 'swarm://forum', 'swarm://market', 'swarm://news'].map(u => `<div class="post"><span class="lk" data-go="${E(u)}">${E(u)}</span></div>`).join('');
      const wall = `linear-gradient(135deg,${P.site.acc},${G.hsl(c.hue, 50, 30)})`;
      return `<div class="np"><span class="lk" data-go="swarm://${E(c.name.toLowerCase())}">‹ ${E(c.name)}'s page</span>
        <div class="desk" style="background:${wall};margin-top:8px"><div style="color:#fff;font-weight:700;margin-bottom:8px">${E(c.name)}'s ${E(pcItem ? G.ITEMS[pcItem.t].name : 'computer')}</div>
        <div class="icons">${[['diary', '📔', 'Diary'], ['msgs', '💬', 'Messages'], ['wallet', '✨', 'Wallet'], ['files', '📁', 'Files'], ['history', '🌐', 'History']].map(([k, i, n]) => `<div class="ic" data-act="app" data-app="${k}" data-id="${c.id}" style="${app === k ? 'background:#ffffff55' : ''}"><b>${i}</b>${n}</div>`).join('')}</div>
        <div class="win"><header><span>${({ diary: 'Diary', msgs: 'Messages', wallet: 'Wallet', files: 'Files', history: 'Browser history' })[app]}</span><span>✕</span></header><div class="bd">${body}</div></div></div></div>`;
    },
    err(msg) { return `<div class="np err" style="background:#eee"><h1>:(</h1><p>${E(msg)}</p><button data-go="swarm://home">Go home</button></div>`; }
  };

  function bioFor(c) {
    const P = G.PERS[c.pers], h = G.houseOf(c), par = c.parent ? G.byId(c.parent) : null;
    return `hi i am ${c.name}! i am a ${P.label.toLowerCase()} and i work as a ${G.JOBS[c.job].label.toLowerCase()} (that means i ${G.JOBS[c.job].verb}). i like ${c.likes}. my favorite word is "${c.fav}".` + (h ? ` i live at ${h.name}.` : '') + (par ? ` my parent is ${par.name}.` : ' i was one of the first.');
  }
  function activity(c) {
    const t = c.task; if (!t) return 'thinking';
    const m = { sleep: 'sleeping', eat: 'eating', pc: 'on the computer', build: 'building a home', harvest: 'picking berries', deliver: 'carrying berries', code: 'fixing the tower', paint: 'painting', fetch: 'getting berries', bake: 'baking pies', explore: 'exploring', clean: 'cleaning', social: 'visiting a friend', chat: 'chatting', dance: 'dancing', chill: 'relaxing at home', shop: 'shopping', wander: 'wandering', pray: 'at the shrine', gift: 'bringing you a gift', wave: 'waving at you', snack: 'eating a snack', feast: 'feasting', buyfood: 'buying food', deliver2: 'selling goods at the storehouse', harvest2: 'harvesting crops', plant: 'planting seeds', fillwater: 'getting water from the well', water2: 'watering crops', shoo: 'chasing beetles', till: 'digging a new plot', forage: 'picking wild berries', fish: 'fishing', honey: 'collecting honey', hivebuild: 'building a beehive', getingr: 'getting ingredients', cook2: 'cooking', tradejob: 'trading at the market' };
    return m[t.k] || t.k;
  }
  G.activity = activity;

  // ---------- routing ----------
  net.go = function (url, push) {
    url = (url || 'swarm://home').trim();
    if (!url.startsWith('swarm://')) url = 'swarm://search?q=' + encodeURIComponent(url);
    if (push !== false && net.url !== url) { net.hist.push(net.url); net.hist = net.hist.slice(-30); }
    if (!url.includes('/pc')) net.app = null;
    net.url = url; net.render();
  };
  net.render = function () {
    const view = G.$('netView'), S = G.S;
    G.$('netUrl').value = net.url;
    const path = net.url.slice(8);
    let html;
    if (S.netHealth < 12 && Math.random() < 0.5 && !path.startsWith('tower')) html = pages.err('Connection lost. No coders are keeping the SwarmNet tower running. Try again soon.');
    else if (path === '' || path === 'home') html = pages.home();
    else if (path.startsWith('search')) html = pages.search(decodeURIComponent((path.split('q=')[1] || '').replace(/\+/g, ' ')));
    else if (path.startsWith('forum/')) html = pages.thread(path.split('/')[1]);
    else if (pages[path] && !['site', 'pc', 'thread', 'err', 'search'].includes(path)) html = pages[path]();
    else {
      const [name, sub] = path.split('/');
      const c = findByName(name);
      html = c ? (sub === 'pc' ? pages.pc(c) : pages.site(c)) : pages.err('No site at swarm://' + name + '. Maybe they faded away.');
    }
    const keep = view.scrollTop, same = view.dataset.url === net.url;
    view.innerHTML = style + html; view.dataset.url = net.url;
    view.scrollTop = same ? keep : 0;
  };
  net.refreshIfOpen = function () { if (G.ui.tab === 'net' && !G.$('netView').contains(document.activeElement)) net.render(); };

  // ---------- interactions ----------
  net.bind = function () {
    const view = G.$('netView');
    G.$('netBar').addEventListener('submit', e => { e.preventDefault(); net.go(G.$('netUrl').value); });
    G.$('netBack').onclick = () => { if (net.hist.length) { net.url = net.hist.pop(); net.render(); } };
    G.$('netHomeB').onclick = () => net.go('swarm://home');
    view.addEventListener('click', e => {
      const go = e.target.closest('[data-go]'); if (go) { net.go(go.dataset.go); return; }
      const a = e.target.closest('[data-act]'); if (!a) return;
      const S = G.S, id = +a.dataset.id;
      if (a.dataset.act === 'like') { const p = S.net.posts.find(p => p.id === id); if (p) { p.likedByYou = !p.likedByYou; p.likes += p.likedByYou ? 1 : -1; const c = G.byId(p.by); if (c && p.likedByYou) { c.j = Math.min(100, c.j + 8); G.remember(c, 'the Hand liked my post "' + p.text.slice(0, 40) + '"'); } net.render(); } }
      if (a.dataset.act === 'replyopen') { const b = G.$('rb' + id); b.classList.toggle('hidden'); G.$('ri' + id).focus(); }
      if (a.dataset.act === 'reply') { const v = G.$('ri' + id).value.trim(); if (!v) return; const p = S.net.posts.find(p => p.id === id); if (!p) return; p.replies.push({ by: 0, name: 'You', text: v }); S.chatCount++; net.render(); const c = G.byId(p.by); if (c) { G.remember(c, 'the Hand replied to my post: "' + v.slice(0, 60) + '"'); G.ai.reply(c, `The Hand replied to your SwarmNet post "${p.text}" with: "${v}". Write your short reply comment.`).then(t => { p.replies.push({ by: c.id, name: c.name, text: t }); net.refreshIfOpen(); }); } }
      if (a.dataset.act === 'showhouse') { const h = G.houseById(id); if (h) G.ui.selectHouse(h, true); }
      if (a.dataset.act === 'app') { net.app = a.dataset.app; net.render(); }
    });
    view.addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, kind = f.dataset.form, S = G.S;
      const val = (f.elements.t || f.elements.q || {}).value?.trim() || '';
      if (kind === 'search') { net.go('swarm://search?q=' + encodeURIComponent(val)); return; }
      if (kind === 'post' && val) {
        const p = { id: S.net.nextPost++, by: 0, name: 'You', text: val, t: S.t, likes: 0, replies: [] };
        S.net.posts.unshift(p); S.chatCount++; net.render();
        G.$('postNote') && (G.$('postNote').textContent = ' the swarm is reading...');
        const fans = G.shuffle(G.alive().slice()).slice(0, G.ri(1, 3));
        for (const c of fans) { G.remember(c, 'the Hand posted on SwarmNet: "' + val.slice(0, 60) + '"'); const t = await G.ai.reply(c, `The Hand (the player) just posted on SwarmNet: "${val}". Write your short reply comment.`); p.replies.push({ by: c.id, name: c.name, text: t }); p.likes++; net.refreshIfOpen(); }
        return;
      }
      if (kind === 'guest' && val) {
        const c = G.byId(+f.dataset.id); if (!c) return;
        const gb = S.net.guest[c.id] = S.net.guest[c.id] || [];
        const entry = { by: 0, name: 'You', text: val, t: S.t }; gb.push(entry); S.chatCount++; net.render();
        G.remember(c, 'the Hand signed my guestbook: "' + val.slice(0, 60) + '"'); c.j = Math.min(100, c.j + 10);
        entry.reply = await G.ai.reply(c, `The Hand signed your homepage guestbook: "${val}". Write a short reply under it.`); net.refreshIfOpen();
        return;
      }
      if (kind === 'thread' && val) {
        const th = { id: S.net.forum.length + 1, title: val, by: 0, name: 'You', t: S.t, replies: [] };
        S.net.forum.push(th); S.chatCount += 2; net.go('swarm://forum/' + th.id);
        const voters = G.shuffle(G.alive().slice()).slice(0, G.ri(2, 4));
        for (const c of voters) { const t = await G.ai.reply(c, `The Hand started a forum thread titled "${val}". Earlier replies: ${th.replies.map(r => r.name + ': ' + r.text).join(' | ') || 'none'}. Write your short forum reply.`); th.replies.push({ by: c.id, name: c.name, text: t, t: S.t }); net.refreshIfOpen(); }
        return;
      }
      if (kind === 'treply' && val) {
        const th = S.net.forum.find(t => t.id === +f.dataset.id); if (!th) return;
        th.replies.push({ by: 0, name: 'You', text: val, t: S.t }); S.chatCount++; net.render();
        const c = G.pick(G.alive());
        const t = await G.ai.reply(c, `On the forum thread "${th.title}", the Hand replied: "${val}". Earlier replies: ${th.replies.slice(-5).map(r => r.name + ': ' + r.text).join(' | ')}. Write your short forum reply.`);
        th.replies.push({ by: c.id, name: c.name, text: t, t: S.t }); net.refreshIfOpen();
        return;
      }
      if (kind === 'gift') {
        const c = G.byId(+f.elements.who.value), item = f.elements.item.value, def = G.ITEMS[item], note = G.$('giftNote');
        if (!c || !def) return;
        if (S.glimmers < def.price) { note.textContent = 'Not enough glimmers.'; return; }
        const h = G.houseOf(c);
        if (!h || !G.addItem(h, item)) { note.textContent = 'There is no room for that in ' + (h ? h.name : 'their home') + '.'; return; }
        S.glimmers -= def.price; c.j = Math.min(100, c.j + 25); G.befriendHand && G.befriendHand(c, 3);
        G.remember(c, 'the Hand gave me a ' + def.name.toLowerCase());
        G.post(c, G.pick(['THE HAND GAVE ME A ' + def.name.toUpperCase() + '!!!', 'look what the Hand sent me: a ' + def.name.toLowerCase(), 'best day ever. new ' + def.name.toLowerCase()]));
        G.log('You gifted ' + c.name + ' a ' + def.name.toLowerCase() + '.', 'buy');
        net.render(); G.ui.toast(c.name + ' loves the ' + def.name.toLowerCase() + '!');
        return;
      }
      if (kind === 'seeds') {
        const k = f.elements.seed.value, cost = Math.ceil(G.GOODS[k].base * 3 * 1.5), note = G.$('mkNote');
        if (S.glimmers < cost) { note.textContent = 'Not enough glimmers.'; return; }
        S.glimmers -= cost; G.eco.add(S.eco.store, k, 3); G.eco.trade('You (the Hand)', 'Storehouse', '3 ' + G.GOODS[k].name.toLowerCase(), cost);
        G.log('You bought 3 ' + G.GOODS[k].name.toLowerCase() + ' for the farm.', 'trade'); G.ui.toast('Seeds sent to the storehouse!'); net.render(); return;
      }
      if (kind === 'donate') {
        const n = +f.elements.amt.value; if (S.glimmers < n) { G.$('mkNote').textContent = 'Not enough glimmers.'; return; }
        S.glimmers -= n; S.eco.bank += n; S.kind += 0.2; G.log('You donated ' + n + ' glimmers to the community pot.', 'trade'); G.ui.toast('The swarm thanks you!'); net.render(); return;
      }
      if (kind === 'bagfeed') {
        const c = G.byId(+f.elements.who.value), H = S.hand; if (!c || !H) return;
        const k = Object.keys(H.inv).filter(k => G.GOODS[k].food).sort((a, b) => G.GOODS[b].food - G.GOODS[a].food)[0] || Object.keys(H.inv)[0];
        if (!k) return; G.eco.add(H.inv, k, -1); G.eco.add(c.inv, k, 1); c.j = Math.min(100, c.j + 10); G.remember(c, 'the Hand gave me a ' + G.GOODS[k].name.toLowerCase());
        G.ui.toast(c.name + ' got your ' + G.GOODS[k].name.toLowerCase() + '!'); net.render(); return;
      }
      if (kind === 'oracle' && val) {
        const note = G.$('oracleNote'); if (note) note.textContent = ' the hive is thinking...';
        const a = await G.ai.hive(val);
        S.net.oracle.unshift({ q: val, a }); S.net.oracle = S.net.oracle.slice(0, 20);
        const box = G.$('oracleAns');
        if (box) { box.innerHTML = `<p style="font-family:'Space Mono',monospace"><b>${E(a)}</b></p>`; if (note) note.textContent = ''; }
        else net.refreshIfOpen();
      }
    });
  };
})(window.G);
