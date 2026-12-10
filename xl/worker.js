importScripts('engine.js');
let tok, brain, ids = [], stop = false, busy = false;

async function getChunk(url, cache) {
  if (cache) { const hit = await cache.match(url); if (hit) return hit.arrayBuffer(); }
  const r = await fetch(url); if (!r.ok) throw new Error('could not download ' + url);
  if (cache) await cache.put(url, r.clone());
  return r.arrayBuffer();
}

async function load() {
  const r = await fetch('manifest.json', { cache: 'no-store' });
  if (!r.ok) { postMessage({ type: 'untrained' }); return; }
  const man = await r.json();
  let cache = null;
  try {
    const name = 'xl-' + man.built; cache = await caches.open(name);
    for (const k of await caches.keys()) if (k.startsWith('xl-') && k !== name) caches.delete(k);
  } catch (e) { cache = null; }
  const all = new Uint8Array(man.bytes); let off = 0;
  for (let i = 0; i < man.chunks.length; i++) {
    postMessage({ type: 'progress', i, n: man.chunks.length, mb: man.bytes / 1e6 });
    const b = new Uint8Array(await getChunk(man.chunks[i] + '?v=' + encodeURIComponent(man.built), cache));
    all.set(b, off); off += b.length;
  }
  postMessage({ type: 'progress', i: man.chunks.length, n: man.chunks.length, mb: man.bytes / 1e6 });
  tok = new XL.Tokenizer(await (await fetch('tokenizer.json?v=' + encodeURIComponent(man.built))).json());
  brain = new XL.Brain(man, all.buffer);
  // the 6D map: word-like pieces, most common first (BPE ids roughly follow how common they are)
  const pts = [];
  for (let id = 257; id < man.cfg.V && pts.length < 1400; id++) {
    const s = tok.decode([id]);
    if (/^ ?[A-Za-z]{2,}$/.test(s)) pts.push({ id, w: s.trim(), c: brain.spot(id) });
  }
  postMessage({ type: 'ready', man, pts });
}

const tick = () => new Promise(r => setTimeout(r, 0));
async function write(prompt, n, temp, topk) {
  if (busy) return; busy = true; stop = false;
  const T = brain.cfg.T;
  ids = tok.encode(prompt); if (!ids.length) ids = [tok.eot];
  brain.reset(); let lg = brain.feed(ids.slice(-T + 1));
  const t0 = performance.now(); let made = 0;
  for (let k = 0; k < n && !stop; k++) {
    const { id, top } = XL.pick(lg, temp, topk);
    if (id === tok.eot) { postMessage({ type: 'end', why: 'The brain decided the story was over.' }); break; }
    ids.push(id); made++;
    if (brain.n >= T) { brain.reset(); lg = brain.feed(ids.slice(-Math.floor(T / 2))); }
    else lg = brain.step(id, true);
    postMessage({ type: 'piece', id, text: tok.decode([id]), six: brain.last6, acts: brain.acts.slice(),
      top: top.map(([i, p]) => [tok.decode([i]), p]), speed: made / ((performance.now() - t0) / 1000) });
    await tick();
  }
  busy = false; postMessage({ type: 'done' });
}

onmessage = e => {
  const m = e.data;
  if (m.type === 'load') load().catch(err => postMessage({ type: 'error', msg: String(err.message || err) }));
  if (m.type === 'write') write(m.prompt, m.n, m.temp, m.topk).catch(err => { busy = false; postMessage({ type: 'error', msg: String(err.message || err) }); });
  if (m.type === 'stop') stop = true;
};
