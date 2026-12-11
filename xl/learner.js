// 6D Brain XL - learning in the browser (TensorFlow.js: your graphics card via WebGPU, or the CPU).
// Same growth rules as the PC trainer: new links grow where they'd help most, new thinking
// neurons grow on a schedule, and growing never changes what the brain already knows.
(function (root) {
'use strict';
const NAMES = (L) => {
  const n = ['emb.weight', 'pos.weight', 'nf.weight', 'nf.bias'];
  for (let l = 0; l < L; l++) for (const k of ['n1.weight', 'n1.bias', 'qkv.weight', 'qkv.bias', 'o.weight', 'o.bias', 'n2.weight', 'n2.bias',
    'up.weight', 'up.bias', 'dn.weight', 'dn.bias', 'p6.weight', 'p6.bias', 'pull']) n.push(`layers.${l}.${k}`);
  return n;
};

function gridShape(n) { const f = []; let m = n; for (let p = 2; p * p <= m; p++) while (m % p === 0) { f.push(p); m /= p; } if (m > 1) f.push(m);
  const d = [1,1,1,1,1,1]; f.sort((a, b) => b - a).forEach(p => { let k = 0; for (let i = 1; i < 6; i++) if (d[i] < d[k]) k = i; d[k] *= p; }); return d.sort((a, b) => b - a); }
function gridSpot(i, s) { const g = []; for (let k = 5; k >= 0; k--) { g[k] = i % s[k]; i = Math.floor(i / s[k]); } return g; }
function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283185 * Math.random()); }
// new thinking neurons h0..h0+n-1: home = grid spot of (h % W), linked to its closest `density` share
function homeMask(h0, n, W, density) {
  const s = gridShape(W), P = []; for (let i = 0; i < W; i++) P.push(gridSpot(i, s).map((v, k) => s[k] > 1 ? v / (s[k] - 1) * 2 - 1 : 0));
  const k = Math.max(1, Math.round(density * W)), M = new Float32Array(n * W);
  for (let r = 0; r < n; r++) { const c = P[(h0 + r) % W].map(v => v + 0.15 * gauss());
    const d = P.map((p, i) => [p.reduce((a, v, j) => a + (v - c[j]) ** 2, 0) + Math.random() * 1e-3, i]).sort((a, b) => a[0] - b[0]);
    for (let j = 0; j < k; j++) M[r * W + d[j][1]] = 1; }
  return M;
}

function Learner(tf, cfg, floats, masks, grow, opts) {
  this.tf = tf; this.cfg = cfg; this.grow = grow; this.opts = opts || {};
  this.lr = this.opts.lr || 3e-4; this.step = this.opts.step || 0; this.local = 0;
  this.v = {}; this.m = {}; this.s = {}; this.pfx = 'xl' + (Learner.n = (Learner.n || 0) + 1) + '_';
  for (const k of NAMES(cfg.L)) { const f = floats[k]; const t0 = tf.tensor(f.data, f.shape); this.v[k] = tf.variable(t0, true, this.pfx + k); t0.dispose(); }
  this.mask = []; this.score = [];
  for (let l = 0; l < cfg.L; l++) { const mk = masks[`layers.${l}.mask`]; this.mask.push(tf.tensor(Float32Array.from(mk.data), mk.shape)); this.score.push(null); }
  this.hid = this.mask.map(m => m.shape[0]);
  this.links = this.mask.reduce((a, m) => a + tf.tidy(() => m.sum().dataSync()[0]), 0);
  for (const k in this.v) { this.m[k] = tf.zerosLike(this.v[k]); this.s[k] = tf.zerosLike(this.v[k]); }
  this.causal = {};
}
Learner.prototype.dispose = function () { const all = [...Object.values(this.v), ...Object.values(this.m), ...Object.values(this.s), ...this.mask, ...this.score.filter(Boolean)]; all.forEach(t => t.dispose()); };
Learner.prototype.loss = function (x, y) {
  const tf = this.tf, { L, W, H, V } = this.cfg, hd = W / H, v = this.v, [B, T] = x.shape;
  const ln = (z, g, b) => { const { mean, variance } = tf.moments(z, -1, true); return z.sub(mean).div(variance.add(1e-5).sqrt()).mul(g).add(b); };
  const lin = (z, w, b) => tf.matMul(z, w, false, true).add(b);
  if (!this.causal[T]) { const a = new Float32Array(T * T); for (let i = 0; i < T; i++) for (let j = i + 1; j < T; j++) a[i * T + j] = -1e9; this.causal[T] = tf.keep(tf.tensor(a, [1, 1, T, T])); }
  let h = tf.gather(v['emb.weight'], x.reshape([-1])).add(tf.tile(v['pos.weight'].slice([0, 0], [T, W]), [B, 1]));   // [B*T, W]
  for (let l = 0; l < L; l++) {
    const P = `layers.${l}.`, a = ln(h, v[P + 'n1.weight'], v[P + 'n1.bias']);
    const qkv = lin(a, v[P + 'qkv.weight'], v[P + 'qkv.bias']).reshape([B, T, 3, H, hd]).transpose([2, 0, 3, 1, 4]);
    const [q, k, val] = tf.unstack(qkv, 0);
    const c = lin(a, v[P + 'p6.weight'], v[P + 'p6.bias']).reshape([B, T, 6]);
    const st = tf.softplus(v[P + 'pull']).reshape([1, H, 1, 1]);
    const cc = tf.matMul(c, c, false, true).expandDims(1);                    // ci.cj   [B,1,T,T]
    const cn = c.square().sum(-1).reshape([B, 1, 1, T]);                     // |cj|^2
    const sc = tf.matMul(q, k, false, true).div(Math.sqrt(hd)).add(cc.mul(st.mul(2))).sub(cn.mul(st)).add(this.causal[T]);
    const y = tf.matMul(tf.softmax(sc), val).transpose([0, 2, 1, 3]).reshape([B * T, W]);
    h = h.add(lin(y, v[P + 'o.weight'], v[P + 'o.bias']));
    const u = lin(ln(h, v[P + 'n2.weight'], v[P + 'n2.bias']), v[P + 'up.weight'], v[P + 'up.bias']);
    const g = u.mul(0.5).mul(tf.erf(u.mul(Math.SQRT1_2)).add(1));
    h = h.add(lin(g, v[P + 'dn.weight'], v[P + 'dn.bias']));
  }
  const logits = tf.matMul(ln(h, v['nf.weight'], v['nf.bias']), v['emb.weight'], false, true);
  return tf.losses.softmaxCrossEntropy(tf.oneHot(y.reshape([-1]), V), logits);
};
// one learning step on a batch of word-pieces; returns {loss, note}
Learner.prototype.learn = function (xArr, yArr, B, T) {
  const tf = this.tf, G = this.grow, b1 = 0.9, b2 = 0.95, wd = 0.1;
  const scoring = (this.step % G.link_every) >= G.link_every - G.score_steps;
  this.step++; this.local++;
  const lr = this.lr * Math.min(1, this.local / 50);
  const out = tf.tidy(() => {
    const x = tf.tensor(xArr, [B, T], 'int32'), y = tf.tensor(yArr, [B, T], 'int32');
    const r = tf.variableGrads(() => this.loss(x, y), Object.values(this.v)), value = r.value, grads = {};
    for (const n in r.grads) grads[n.slice(this.pfx.length)] = r.grads[n];
    for (let l = 0; l < this.cfg.L; l++) {          // keep missing links at zero, score the ones that would help
      const P = `layers.${l}.`, mk = this.mask[l], gu = grads[P + 'up.weight'], gd = grads[P + 'dn.weight'];
      if (scoring) { const s = gu.abs().add(gd.abs().transpose()).mul(tf.scalar(1).sub(mk));
        const ns = this.score[l] ? this.score[l].add(s) : s; if (this.score[l]) this.score[l].dispose(); this.score[l] = tf.keep(ns); }
      grads[P + 'up.weight'] = gu.mul(mk); grads[P + 'dn.weight'] = gd.mul(mk.transpose());
    }
    const gn = tf.sqrt(tf.addN(Object.values(grads).map(g => g.square().sum()))), clip = tf.minimum(tf.scalar(1), tf.scalar(1).div(gn.add(1e-6)));
    const c1 = 1 - Math.pow(b1, this.local), c2 = 1 - Math.pow(b2, this.local);
    for (const k in grads) {
      const g = grads[k].mul(clip), m = this.m[k].mul(b1).add(g.mul(1 - b1)), s = this.s[k].mul(b2).add(g.square().mul(1 - b2));
      this.m[k].dispose(); this.s[k].dispose(); this.m[k] = tf.keep(m); this.s[k] = tf.keep(s);
      let p = this.v[k]; const decay = p.rank >= 2 ? wd : 0;
      this.v[k].assign(p.mul(1 - lr * decay).sub(m.div(c1).div(s.div(c2).sqrt().add(1e-8)).mul(lr)));
    }
    return value.dataSync()[0];
  });
  let note = null;
  if (this.step % G.link_every === 0) { const n = this.growLinks(); if (n) note = `grew ${n.toLocaleString()} new links`; }
  if (this.step % G.neuron_every === 0) { const n = this.growNeurons(Math.max(8, Math.floor(this.cfg.W / 8)));
    if (n) note = (note ? note + ' and ' : 'grew ') + `${n.toLocaleString()} new thinking neurons`; }
  return { loss: out, note };
};
Learner.prototype.growLinks = function () {
  const tf = this.tf; let added = 0;
  for (let l = 0; l < this.cfg.L; l++) {
    const sc = this.score[l]; if (!sc) continue;
    const mk = this.mask[l], n = mk.size, free = n - tf.tidy(() => mk.sum().dataSync()[0]), k = Math.min(free, Math.max(1, Math.floor(this.grow.link_frac * n)));
    if (k > 0) { const idx = tf.tidy(() => tf.topk(sc.reshape([-1]), k).indices.dataSync()), a = mk.dataSync().slice();
      for (const i of idx) a[i] = 1; const nm = tf.tensor(a, mk.shape); mk.dispose(); this.mask[l] = nm; added += k; }
    sc.dispose(); this.score[l] = null;
  }
  this.links += added; return added;
};
Learner.prototype.growNeurons = function (n) {
  const tf = this.tf, W = this.cfg.W, cap = this.cfg.hcap || 4 * W; let grown = 0;
  for (let l = 0; l < this.cfg.L; l++) {
    const P = `layers.${l}.`, old = this.hid[l], add = Math.min(n, cap - old); if (add <= 0) continue;
    const nm = homeMask(old, add, W, this.grow.density), nmT = tf.tensor(nm, [add, W]);
    const rnd = tf.tidy(() => tf.randomNormal([add, W], 0, 0.02).mul(nmT));
    if (this.score[l]) { this.score[l].dispose(); this.score[l] = null; }
    const swap = (k, extra, axis) => { const ov = this.v[k], nv = tf.concat([ov, extra], axis);
      ov.dispose(); this.v[k] = tf.variable(nv, true, this.pfx + k); nv.dispose(); extra.dispose();
      for (const st of [this.m, this.s]) { const z = tf.zeros(extra.shape), c = tf.concat([st[k], z], axis); st[k].dispose(); z.dispose(); st[k] = c; } };
    swap(P + 'up.weight', rnd, 0); swap(P + 'up.bias', tf.zeros([add]), 0); swap(P + 'dn.weight', tf.zeros([W, add]), 1);
    const m2 = tf.concat([this.mask[l], nmT], 0); this.mask[l].dispose(); this.mask[l] = m2; nmT.dispose();
    this.hid[l] = old + add; this.links += nm.reduce((a, v) => a + v, 0); grown += add;
  }
  this.cfg.hid = this.hid.slice(); return grown;
};
// copy everything back out (to save on this device and to let the writing brain use it)
Learner.prototype.export = function () {
  const floats = {}, masks = {};
  for (const k in this.v) floats[k] = { data: this.v[k].dataSync().slice(), shape: this.v[k].shape.slice() };
  this.mask.forEach((m, l) => masks[`layers.${l}.mask`] = { data: Uint8Array.from(m.dataSync()), shape: m.shape.slice() });
  return { floats, masks };
};
// strongest neuron-to-neuron links per floor (same as the PC's neurons.json), for drawing
Learner.prototype.linkMap = function (per = 8) {
  const tf = this.tf, W = this.cfg.W, layers = [];
  for (let l = 0; l < this.cfg.L; l++) { const P = `layers.${l}.`;
    const M = tf.tidy(() => { const up = this.v[P + 'up.weight'], dn = this.v[P + 'dn.weight'], qkv = this.v[P + 'qkv.weight'], o = this.v[P + 'o.weight'];
      return tf.matMul(dn, up).mul(0.5).add(tf.matMul(o, qkv.slice([2 * W, 0], [W, W]))).mul(tf.scalar(1).sub(tf.eye(W))); });
    const a = M.dataSync(); M.dispose(); const links = [], reach = new Float32Array(W);
    for (let i = 0; i < W; i++) { const col = []; for (let j = 0; j < W; j++) { const w = a[j * W + i]; col.push([Math.abs(w), j, w]); reach[i] += Math.abs(w); }
      col.sort((p, q) => q[0] - p[0]); for (let k = 0; k < per; k++) links.push([i, col[k][1], +col[k][2].toFixed(4)]); }
    const mx = Math.max(...reach) || 1; layers.push({ links, reach: Array.from(reach, r => +(r / mx).toFixed(3)), pull: Array.from(tf.softplus(this.v[P + 'pull']).dataSync(), x => +x.toFixed(3)) });
  }
  return layers;
};
root.XLLearn = { Learner, homeMask };
})(typeof self !== 'undefined' ? self : globalThis);
