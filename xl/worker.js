const V = self.location.search || '?v=0';
importScripts('engine.js' + V, 'learner.js' + V);
let tok, brain, man, ids = [], stop = false, busy = false;
let masks = null;                 // which links exist (per floor)
let learner = null, learning = false, learnData = null, backend = '', localSteps = 0, dirty = false;

async function getChunk(url, cache) {
  if (cache) { const hit = await cache.match(url); if (hit) return hit.arrayBuffer(); }
  const r = await fetch(url); if (!r.ok) throw new Error('could not download ' + url);
  if (cache) await cache.put(url, r.clone());
  return r.arrayBuffer();
}

// ---------- saving what it learned on this device (IndexedDB)
function db() { return new Promise((ok, no) => { const r = indexedDB.open('xl-learn', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function dbGet() { return Promise.race([dbGet0(), new Promise(ok => setTimeout(() => ok(null), 3000))]); }
async function dbGet0() { try { const d = await db(); return await new Promise(ok => { const q = d.transaction('s').objectStore('s').get('brain'); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); } catch (e) { return null; } }
async function dbPut(v) { try { const d = await db(); await new Promise(ok => { const t = d.transaction('s', 'readwrite'); v == null ? t.objectStore('s').delete('brain') : t.objectStore('s').put(v, 'brain'); t.oncomplete = ok; t.onerror = ok; }); } catch (e) {} }

function hidOf() { return brain.hid.slice(); }
function linkCount() { let n = 0; for (const k in masks) { const a = masks[k].data; for (let i = 0; i < a.length; i++) n += a[i]; } return n; }

async function load(safe) {
  const r = await fetch('manifest.json', { cache: 'no-store' });
  if (!r.ok) { postMessage({ type: 'untrained' }); return; }
  man = await r.json();
  let cache = null;
  if (!safe) try {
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
  brain = new XL.Brain(man, all.buffer); masks = brain.maskArrays();
  // anything this device learned on top of this exact brain?
  const saved = safe ? null : await dbGet(); let note = safe ? 'Loaded in safe mode (fresh download, without this device’s saved learning).' : null;
  if (saved && saved.base === man.built) {
    brain = new XL.Brain(Object.assign({}, man, { cfg: saved.cfg }), null, saved.floats); masks = saved.masks; localSteps = saved.local || 0;
    man.cfg = saved.cfg; man.step = saved.step;
  } else if (saved) { await dbPut(null); note = 'A newer brain came from your PC, so it replaced what this device had learned on the old one.'; }
  const pts = [];
  for (let id = 257; id < man.cfg.V && pts.length < 1400; id++) {
    const s = tok.decode([id]);
    if (/^ ?[A-Za-z]{2,}$/.test(s)) pts.push({ id, w: s.trim(), c: brain.spot(id) });
  }
  postMessage({ type: 'ready', man, pts, hid: hidOf(), links: linkCount(), localSteps, note });
}

const tick = () => new Promise(r => setTimeout(r, 0));
function syncFromLearner() {
  if (!learner || !dirty) return;
  const ex = learner.export(); brain = new XL.Brain(Object.assign({}, man, { cfg: learner.cfg }), null, ex.floats); masks = ex.masks;
  man.cfg = learner.cfg; dirty = false;
}
async function write(prompt, n, temp, topk, seed) {
  let z = seed || 0; const rnd = z ? () => (z = (z * 16807) % 2147483647) / 2147483647 : undefined;
  if (busy) return; busy = true; stop = false;
  syncFromLearner();
  const T = brain.cfg.T;
  ids = tok.encode(prompt); if (!ids.length) ids = [tok.eot];
  brain.reset(); let lg = brain.feed(ids.slice(-T + 1));
  const t0 = performance.now(); let made = 0;
  for (let k = 0; k < n && !stop; k++) {
    const { id, top } = XL.pick(lg, temp, topk, rnd);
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

// ---------- learning (switch on / off)
function checkLearner() {
  const T = 16, o = Math.floor(learnData.length / 3), seq = Array.from(learnData.subarray(o, o + T + 1));
  brain.reset(); let ref = 0;
  for (let t = 0; t < T; t++) { const lg = brain.step(seq[t], true); let mx = -1e30; for (const v of lg) mx = Math.max(mx, v);
    let z = 0; for (const v of lg) z += Math.exp(v - mx); ref += -(lg[seq[t + 1]] - mx - Math.log(z)); }
  ref /= T; brain.reset();
  const got = tf.tidy(() => learner.loss(tf.tensor([seq.slice(0, T)], [1, T], 'int32'), tf.tensor([seq.slice(1)], [1, T], 'int32')).dataSync()[0]);
  const linksOk = learner.links === linkCount();
  return isFinite(got) && Math.abs(got - ref) < 0.02 * Math.max(1, ref) && linksOk;
}
async function startLearning() {
  if (learning) return; learning = true; postMessage({ type: 'learnState', on: true, msg: 'Getting ready to learn…' });
  try {
    if (!self.tf) {
      importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js');
      try { importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-webgpu@4.22.0/dist/tf-backend-webgpu.min.js'); } catch (e) {}
    }
    if (!backend) { backend = 'cpu';
      const phone = /iPhone|iPad|iPod|Android/i.test(self.navigator ? navigator.userAgent : '');
      try { if (!phone && self.navigator && navigator.gpu && await tf.setBackend('webgpu')) backend = 'webgpu'; } catch (e) {}
      if (backend === 'cpu') await tf.setBackend('cpu');
      await tf.ready(); }
    if (!learnData) { const r = await fetch('learn.bin?v=' + encodeURIComponent(man.built)); if (!r.ok) throw new Error('no practice stories found');
      learnData = new Uint16Array(await r.arrayBuffer()); }
    if (!learner) {
      const mk = () => new XLLearn.Learner(tf, JSON.parse(JSON.stringify(man.cfg)), brain.floats(), masks, man.grow, { step: man.step, lr: 3e-4 });
      learner = mk();
      // safety check: the graphics card must give the same answer as the plain CPU brain, or we use the CPU
      if (!checkLearner()) { learner.dispose(); learner = null;
        if (backend !== 'cpu') { backend = 'cpu'; await tf.setBackend('cpu'); await tf.ready(); learner = mk(); }
        if (!learner || !checkLearner()) throw new Error('learning gave wrong numbers on this device'); }
    }
  } catch (e) { learning = false; postMessage({ type: 'learnState', on: false, msg: 'Could not start learning: ' + (e.message || e) }); return; }
  const big = man.cfg.W >= 384, gpu = backend === 'webgpu';
  const B = gpu ? (big ? 8 : 16) : 2, T = gpu ? Math.min(128, man.cfg.T) : 32;
  postMessage({ type: 'learnState', on: true, msg: `Learning on your ${gpu ? 'graphics card (WebGPU)' : 'processor (slow: no usable WebGPU graphics in this browser)'} · ${B}×${T} word-pieces per step` });
  const xs = new Int32Array(B * T), ys = new Int32Array(B * T); let avg = null, tSave = Date.now(), tLinks = Date.now();
  while (learning) {
    if (busy) { await new Promise(r => setTimeout(r, 200)); continue; }
    for (let b = 0; b < B; b++) { const o = Math.floor(Math.random() * (learnData.length - T - 1));
      for (let t = 0; t < T; t++) { xs[b * T + t] = learnData[o + t]; ys[b * T + t] = learnData[o + t + 1]; } }
    const t0 = performance.now(), r = learner.learn(xs, ys, B, T);
    if (!isFinite(r.loss) || r.loss <= 0) {        // something went wrong: throw this learning away, keep the saved brain
      learning = false; learner.dispose(); learner = null; dirty = false;
      postMessage({ type: 'learnState', on: false, msg: 'Learning stopped: this device gave broken numbers. Nothing bad was saved.' }); return; }
    localSteps++; dirty = true;
    avg = avg == null ? r.loss : avg * 0.95 + r.loss * 0.05;
    postMessage({ type: 'learnStat', step: learner.step, local: localSteps, loss: r.loss, avg, ms: performance.now() - t0, hid: learner.hid.slice(), links: learner.links, backend });
    if (r.note || Date.now() - tLinks > 60000) {
      tLinks = Date.now(); postMessage({ type: 'grew', note: r.note, layers: learner.linkMap(8), hid: learner.hid.slice(), links: learner.links });
    }
    if (Date.now() - tSave > 120000) { tSave = Date.now(); await save(); }
    await tick();
  }
  await save(); syncFromLearner();
  postMessage({ type: 'learnState', on: false, msg: `Learning is off. Saved on this device (${localSteps.toLocaleString()} steps learned here).` });
}
async function save() {
  if (!learner) return; const ex = learner.export();
  await dbPut({ base: man.built, step: learner.step, local: localSteps, cfg: JSON.parse(JSON.stringify(learner.cfg)), floats: ex.floats, masks: ex.masks });
}

onmessage = e => {
  const m = e.data;
  if (m.type === 'load') load(m.safe).catch(err => postMessage({ type: 'error', msg: String((err && err.message) || err), safe: !!m.safe }));
  if (m.type === 'write') write(m.prompt, m.n, m.temp, m.topk, m.seed).catch(err => { busy = false; postMessage({ type: 'error', msg: String(err.message || err) }); });
  if (m.type === 'stop') stop = true;
  if (m.type === 'learn') { if (m.on) startLearning(); else learning = false; }
  if (m.type === 'forget') { learning = false; if (learner) { learner.dispose(); learner = null; } localSteps = 0; dbPut(null).then(() => load()); }
};
