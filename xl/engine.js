// 6D Brain XL - runs the trained brain in plain JavaScript (no libraries).
// Works in a browser Web Worker and in node (for testing).
(function (root) {
'use strict';

// ---------------- word-pieces (GPT-2 style byte-level BPE)
function bytesToUnicode() {
  const bs = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = bs.slice(); let n = 0;
  for (let b = 0; b < 256; b++) if (!bs.includes(b)) { bs.push(b); cs.push(256 + n); n++; }
  const enc = {}, dec = {};
  bs.forEach((b, i) => { const ch = String.fromCharCode(cs[i]); enc[b] = ch; dec[ch] = b; });
  return { enc, dec };
}
const PAT = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;
const EOT = '<|endoftext|>';

function Tokenizer(tj) {
  this.vocab = tj.vocab; this.inv = [];
  for (const k in tj.vocab) this.inv[tj.vocab[k]] = k;
  this.ranks = new Map(); tj.merges.forEach((m, i) => this.ranks.set(m, i));
  const b = bytesToUnicode(); this.benc = b.enc; this.bdec = b.dec;
  this.cache = new Map(); this.eot = tj.vocab[EOT];
  this.te = new TextEncoder(); this.td = new TextDecoder();
}
Tokenizer.prototype.bpe = function (word) {
  if (this.cache.has(word)) return this.cache.get(word);
  let parts = Array.from(word);
  while (parts.length > 1) {
    let best = -1, bestRank = Infinity;
    for (let i = 0; i < parts.length - 1; i++) {
      const r = this.ranks.get(parts[i] + ' ' + parts[i + 1]);
      if (r !== undefined && r < bestRank) { bestRank = r; best = i; }
    }
    if (best < 0) break;
    const a = parts[best], c = parts[best + 1], out = [];
    for (let i = 0; i < parts.length; i++) {
      if (i < parts.length - 1 && parts[i] === a && parts[i + 1] === c) { out.push(a + c); i++; }
      else out.push(parts[i]);
    }
    parts = out;
  }
  const ids = parts.map(p => this.vocab[p]).filter(x => x !== undefined);
  this.cache.set(word, ids); return ids;
};
Tokenizer.prototype.encode = function (text) {
  const ids = [];
  text.split(EOT).forEach((seg, si) => {
    if (si > 0) ids.push(this.eot);
    for (const m of seg.matchAll(PAT)) {
      let s = ''; for (const by of this.te.encode(m[0])) s += this.benc[by];
      ids.push(...this.bpe(s));
    }
  });
  return ids;
};
Tokenizer.prototype.piece = function (id) {   // readable text of one piece
  const s = this.inv[id] || ''; if (id === this.eot) return '';
  const bytes = []; for (const ch of s) bytes.push(this.bdec[ch]);
  return bytes;
};
Tokenizer.prototype.decode = function (ids) {
  const bytes = []; for (const id of ids) bytes.push(...this.piece(id));
  return this.td.decode(new Uint8Array(bytes));
};

// ---------------- the brain
function Brain(man, buf, floats) {
  this.cfg = man.cfg; this.man = man; const t = {}; this.masks = {};
  if (floats) for (const k in floats) { const f = floats[k]; t[k] = { f: f.data, rows: f.shape[0], cols: f.shape.length > 1 ? f.shape[1] : 1, shape: f.shape }; }
  else for (const e of man.tensors) {
    if (e.type === 'bits') { this.masks[e.name] = { bits: new Uint8Array(buf, e.off, Math.ceil(e.shape[0] * e.shape[1] / 8)), shape: e.shape }; continue; }
    const rows = e.shape[0], cols = e.shape.length > 1 ? e.shape[1] : 1;
    if (e.type === 'q8') t[e.name] = { q: new Int8Array(buf, e.qoff, rows * cols), s: new Float32Array(buf, e.off, rows), rows, cols, shape: e.shape };
    else t[e.name] = { f: new Float32Array(buf, e.off, rows * cols), rows, cols, shape: e.shape };
  }
  this.t = t;
  const { L, W, H, T } = this.cfg; this.hd = W / H;
  this.pull = []; for (let l = 0; l < L; l++) this.pull.push(Array.from(t[`layers.${l}.pull`].f, v => Math.log1p(Math.exp(v))));
  this.kc = []; this.vc = []; this.cc = []; this.c2 = [];
  for (let l = 0; l < L; l++) { this.kc.push(new Float32Array(T * W)); this.vc.push(new Float32Array(T * W)); this.cc.push(new Float32Array(T * 6)); this.c2.push(new Float32Array(T)); }
  this.n = 0;
  this.hid = []; for (let l = 0; l < L; l++) this.hid.push(t[`layers.${l}.up.weight`].rows);
  this.h = new Float32Array(W); this.x = new Float32Array(W); this.tmp = new Float32Array(Math.max(...this.hid));
  this.qkv = new Float32Array(3 * W); this.att = new Float32Array(W); this.c6 = new Float32Array(6);
  this.sc = new Float32Array(T); this.logits = new Float32Array(this.cfg.V);
  this.acts = new Float32Array(this.cfg.L * this.cfg.W); this.last6 = []; // 6D spot of the newest piece in every layer
}
function matvec(w, x, out, bias) {   // out = W x (+ b)   W is (rows, cols)
  const { rows, cols } = w;
  if (w.q) {
    const q = w.q, s = w.s;
    for (let r = 0; r < rows; r++) {
      let a = 0; const o = r * cols;
      for (let c = 0; c < cols; c++) a += q[o + c] * x[c];
      out[r] = a * s[r] + (bias ? bias[r] : 0);
    }
  } else {
    const f = w.f;
    for (let r = 0; r < rows; r++) {
      let a = 0; const o = r * cols;
      for (let c = 0; c < cols; c++) a += f[o + c] * x[c];
      out[r] = a + (bias ? bias[r] : 0);
    }
  }
}
function row(w, r, out, add) {
  const cols = w.cols, o = r * cols;
  if (w.q) { const s = w.s[r]; for (let c = 0; c < cols; c++) out[c] = (add ? out[c] : 0) + w.q[o + c] * s; }
  else for (let c = 0; c < cols; c++) out[c] = (add ? out[c] : 0) + w.f[o + c];
}
function layerNorm(x, g, b, out) {
  const n = x.length; let m = 0; for (let i = 0; i < n; i++) m += x[i]; m /= n;
  let v = 0; for (let i = 0; i < n; i++) { const d = x[i] - m; v += d * d; } v /= n;
  const r = 1 / Math.sqrt(v + 1e-5);
  for (let i = 0; i < n; i++) out[i] = (x[i] - m) * r * g[i] + b[i];
}
function erf(x) { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }

Brain.prototype.floats = function () {
  const out = {};
  for (const k in this.t) { const w = this.t[k], n = w.rows * w.cols, f = new Float32Array(n);
    if (w.q) { for (let r = 0; r < w.rows; r++) { const s = w.s[r], o = r * w.cols; for (let c = 0; c < w.cols; c++) f[o + c] = w.q[o + c] * s; } } else f.set(w.f.subarray(0, n));
    out[k] = { data: f, shape: w.shape.slice() }; }
  return out;
};
Brain.prototype.maskArrays = function () {   // which links exist, as 0/1 bytes per floor
  const out = {};
  for (const k in this.masks) { const m = this.masks[k], n = m.shape[0] * m.shape[1], a = new Uint8Array(n);
    for (let i = 0; i < n; i++) a[i] = (m.bits[i >> 3] >> (i & 7)) & 1; out[k] = { data: a, shape: m.shape }; }
  return out;
};
Brain.prototype.reset = function () { this.n = 0; };
// feed one piece; returns logits for the next one
Brain.prototype.step = function (id, wantLogits) {
  const { L, W, H, T, V } = this.cfg, hd = this.hd, t = this.t, p = this.n;
  if (p >= T) throw new Error('context full');
  const x = this.x, h = this.h; row(t['emb.weight'], id, x, false); row(t['pos.weight'], p, x, true);
  this.last6 = [];
  for (let l = 0; l < L; l++) {
    const P = `layers.${l}.`;
    layerNorm(x, t[P + 'n1.weight'].f, t[P + 'n1.bias'].f, h);
    matvec(t[P + 'qkv.weight'], h, this.qkv, t[P + 'qkv.bias'].f);
    matvec(t[P + 'p6.weight'], h, this.c6, t[P + 'p6.bias'].f);
    const K = this.kc[l], Vc = this.vc[l], C = this.cc[l], C2 = this.c2[l];
    K.set(this.qkv.subarray(W, 2 * W), p * W); Vc.set(this.qkv.subarray(2 * W, 3 * W), p * W);
    C.set(this.c6, p * 6); let cn = 0; for (let i = 0; i < 6; i++) cn += this.c6[i] * this.c6[i]; C2[p] = cn;
    this.last6.push(Array.from(this.c6));
    const att = this.att, sc = this.sc, inv = 1 / Math.sqrt(hd);
    for (let hh = 0; hh < H; hh++) {
      const st = this.pull[l][hh], qo = hh * hd; let mx = -Infinity;
      for (let j = 0; j <= p; j++) {
        let a = 0; const ko = j * W + qo;
        for (let d = 0; d < hd; d++) a += this.qkv[qo + d] * K[ko + d];
        let cd = 0; for (let i = 0; i < 6; i++) cd += this.c6[i] * C[j * 6 + i];
        a = a * inv + 2 * st * cd - st * C2[j];
        sc[j] = a; if (a > mx) mx = a;
      }
      let sum = 0; for (let j = 0; j <= p; j++) { sc[j] = Math.exp(sc[j] - mx); sum += sc[j]; }
      for (let d = 0; d < hd; d++) att[qo + d] = 0;
      for (let j = 0; j <= p; j++) { const w = sc[j] / sum, vo = j * W + qo; for (let d = 0; d < hd; d++) att[qo + d] += w * Vc[vo + d]; }
    }
    matvec(t[P + 'o.weight'], att, h, t[P + 'o.bias'].f);
    for (let i = 0; i < W; i++) x[i] += h[i];
    layerNorm(x, t[P + 'n2.weight'].f, t[P + 'n2.bias'].f, h);
    const u = this.tmp; matvec(t[P + 'up.weight'], h, u, t[P + 'up.bias'].f);
    for (let i = 0; i < this.hid[l]; i++) u[i] = 0.5 * u[i] * (1 + erf(u[i] * Math.SQRT1_2));
    matvec(t[P + 'dn.weight'], u, h, t[P + 'dn.bias'].f);
    for (let i = 0; i < W; i++) x[i] += h[i];
    this.acts.set(x, l * W);
  }
  this.n++;
  if (!wantLogits) return null;
  layerNorm(x, t['nf.weight'].f, t['nf.bias'].f, h);
  matvec(t['emb.weight'], h, this.logits);
  return this.logits;
};
Brain.prototype.feed = function (ids) { let lg = null; ids.forEach((id, i) => { lg = this.step(id, i === ids.length - 1); }); return lg; };
// 6D spot of a word-piece on its own (first layer) - used for the map
Brain.prototype.spot = function (id) {
  const t = this.t, W = this.cfg.W, x = new Float32Array(W), h = new Float32Array(W), c = new Float32Array(6);
  row(t['emb.weight'], id, x, false);
  layerNorm(x, t['layers.0.n1.weight'].f, t['layers.0.n1.bias'].f, h);
  matvec(t['layers.0.p6.weight'], h, c, t['layers.0.p6.bias'].f);
  return Array.from(c);
};
function pick(logits, temp, topk, rnd) {
  const V = logits.length, idx = [];
  for (let i = 0; i < V; i++) idx.push(i);
  idx.sort((a, b) => logits[b] - logits[a]);
  const k = Math.max(1, Math.min(topk, V)), mx = logits[idx[0]];
  if (temp <= 0.01) return { id: idx[0], top: idx.slice(0, 5).map(i => [i, 1]) };
  const p = []; let s = 0;
  for (let i = 0; i < k; i++) { const v = Math.exp((logits[idx[i]] - mx) / temp); p.push(v); s += v; }
  let r = (rnd || Math.random)() * s, ch = idx[0];
  for (let i = 0; i < k; i++) { r -= p[i]; if (r <= 0) { ch = idx[i]; break; } }
  return { id: ch, top: idx.slice(0, 5).map((i, j) => [i, p[j] / s]) };
}

root.XL = { Tokenizer, Brain, pick };
})(typeof self !== 'undefined' ? self : globalThis);
