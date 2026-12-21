// Shared helpers. Everything lives on the global G object so the files can share it.
window.G = window.G || {};
(function (G) {
  G.rnd = (a, b) => a + Math.random() * (b - a);
  G.ri = (a, b) => Math.floor(G.rnd(a, b + 1));
  G.pick = a => a[Math.floor(Math.random() * a.length)];
  G.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  G.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
  G.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  G.$ = id => document.getElementById(id);
  G.chance = p => Math.random() < p;
  // fill {slots} in a template string from an object
  G.fill = (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined ? o[k] : m));
  G.hsl = (h, s, l, a) => a === undefined ? `hsl(${h},${s}%,${l}%)` : `hsla(${h},${s}%,${l}%,${a})`;
  // seeded RNG for world generation
  G.seeded = seed => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
  G.timeAgo = t => { const d = (G.S ? G.S.t : 0) - t; if (d < 60) return 'just now'; if (d < 3600) return Math.floor(d / 60) + 'm ago'; return Math.floor(d / 3600) + 'h ago'; };
  G.dayLabel = t => 'Day ' + (Math.floor(t / G.DAY) + 1);
})(window.G);
