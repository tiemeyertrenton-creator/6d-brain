// Growth panel: a side drawer that shows how the brain has grown (from the PC trainer's diary,
// this device's own learning, and what changed since your last visit).
{
const $ = id => document.getElementById(id);
const css = document.createElement('style');
css.textContent = `
#grBtn{position:absolute;left:14px;top:max(262px,calc(env(safe-area-inset-top) + 262px));z-index:3;border:2px solid var(--amb);border-radius:999px;background:rgba(7,10,24,.85);color:var(--amb);font:700 16px 'Space Grotesk';padding:9px 18px;min-height:46px}
#grBtn[aria-expanded=true]{background:var(--amb);color:#2b1a00}
#grPanel{position:fixed;top:0;right:0;bottom:0;width:min(400px,100vw);z-index:12;background:rgba(7,10,24,.97);border-left:1px solid var(--line);transform:translateX(100%);transition:transform .25s;display:flex;flex-direction:column;box-shadow:-12px 0 30px rgba(0,0,0,.5)}
#grPanel.open{transform:none}
#grPanel header{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 6px}
#grPanel h2{margin:0;font-size:22px}
#grX{border:0;background:rgba(255,255,255,.1);color:var(--ink);border-radius:10px;min-width:44px;min-height:44px;font:700 18px 'Space Grotesk'}
#grBody{overflow-y:auto;padding:0 16px 30px;flex:1}
.grSince{background:rgba(255,197,107,.12);border:1px solid rgba(255,197,107,.4);border-radius:14px;padding:10px 12px;margin:6px 0 10px;font-size:14px}
.grBig{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}
.grBig div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 10px}
.grBig b{display:block;font:700 22px 'JetBrains Mono';color:var(--ink)}
.grBig span{font-size:12px;color:var(--dim)} .grBig i{font-style:normal;color:var(--teal);font-size:12px}
.grH{font-size:15px;margin:14px 0 4px;color:var(--ink)}
.grChart{width:100%;height:110px;display:block;background:var(--well);border-radius:10px}
.grFloor{display:grid;grid-template-columns:62px 1fr 74px;gap:6px;align-items:center;font-size:12px;color:var(--dim);margin:3px 0}
.grFloor em{display:block;height:9px;border-radius:4px;background:var(--well);overflow:hidden}.grFloor em i{display:block;height:100%;background:var(--amb)}
.grEv{font:12.5px/1.45 'JetBrains Mono';color:var(--dim);margin:0;padding-left:16px}.grEv li{margin:3px 0}.grEv b{color:var(--ink);font-weight:600}
`;
document.head.appendChild(css);
const btn = document.createElement('button'); btn.id = 'grBtn'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'grPanel'); btn.textContent = '📈 Growth';
$('fig').appendChild(btn);
const panel = document.createElement('aside'); panel.id = 'grPanel'; panel.setAttribute('aria-label', 'Brain growth');
panel.innerHTML = `<header><h2>Brain growth</h2><button id="grX" aria-label="Close growth panel">✕</button></header><div id="grBody"><p class="hint">Loading…</p></div>`;
document.body.appendChild(panel);

let man = null, pcHist = [], dev = [], live = null, hid = [], links = 0, since = null;
const LS = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const SS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
function setOpen(o) { panel.classList.toggle('open', o); btn.setAttribute('aria-expanded', o); SS('xl-growth-open', o); if (o) render(); }
btn.onclick = () => setOpen(!panel.classList.contains('open')); $('grX').onclick = () => setOpen(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('open')) setOpen(false); });

const fmt = n => n == null ? '—' : Math.round(n).toLocaleString();
const delta = (a, b) => b == null || a == null ? '' : (a - b > 0 ? `+${fmt(a - b)}` : a - b < 0 ? `−${fmt(b - a)}` : 'no change');
function snapNow() { return { step: (live && live.step) || (man && man.step) || 0, links: links || (man && man.links) || 0, neurons: (hid.length ? hid : (man && man.cfg.hid) || []).reduce((a, b) => a + b, 0),
  params: man ? man.params : 0, test: (live && live.avg) || lastTest(), when: Date.now() }; }
function lastTest() { for (let i = pcHist.length - 1; i >= 0; i--) if (pcHist[i].test) return pcHist[i].test; return null; }

function chart(svgId, pts, color, label) {
  const svg = $(svgId); if (!svg) return; const w = svg.clientWidth || 360, h = 110, p = 22;
  if (pts.length < 2) { svg.innerHTML = `<text x="${w / 2}" y="${h / 2}" fill="#9aa3bd" font-size="12" text-anchor="middle">not enough history yet</text>`; return; }
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = x => p + (x - x0) / Math.max(1e-9, x1 - x0) * (w - 2 * p), Y = y => h - p + 6 - (y - y0) / Math.max(1e-9, y1 - y0) * (h - 2 * p);
  const d = pts.map((q, i) => (i ? 'L' : 'M') + X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join(' ');
  const L = pts[pts.length - 1];
  svg.innerHTML = `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5"/><circle cx="${X(L[0])}" cy="${Y(L[1])}" r="4" fill="${color}"/>
    <text x="${p}" y="14" fill="#9aa3bd" font-size="11">${label}</text>
    <text x="${w - p}" y="14" fill="#eef1f7" font-size="11" text-anchor="end">${label.includes('error') ? L[1].toFixed(3) : fmt(L[1])}</text>
    <text x="${p}" y="${h - 4}" fill="#9aa3bd" font-size="10">step ${fmt(x0)}</text><text x="${w - p}" y="${h - 4}" fill="#9aa3bd" font-size="10" text-anchor="end">step ${fmt(x1)}</text>`;
}
function render() {
  if (!panel.classList.contains('open')) return;
  if (!man) { $('grBody').innerHTML = '<p class="hint">Waiting for the brain to load…</p>'; return; }
  const now = snapNow(), all = [...pcHist, ...dev].sort((a, b) => a.step - b.step);
  const cap = man.cfg.hcap || 4 * man.cfg.W, H = hid.length ? hid : (man.cfg.hid || []);
  const sinceHtml = since ? `<div class="grSince"><b>Since your last visit</b> (${new Date(since.when).toLocaleString()}):<br>
      ${delta(now.step, since.step)} learning steps · ${delta(now.links, since.links)} links · ${delta(now.neurons, since.neurons)} thinking neurons${since.test && now.test ? ` · error ${since.test.toFixed(3)} → ${now.test.toFixed(3)}` : ''}</div>`
    : `<div class="grSince">This is your first visit on this device. Next time you open this panel, it shows what grew in between.</div>`;
  const evs = all.filter(e => e.note).slice(-40).reverse();
  $('grBody').innerHTML = `${sinceHtml}
    <div class="grBig">
      <div><b>${fmt(now.links)}</b><span>links</span> <i>${man.grew_links ? '+' + fmt(man.grew_links) + ' grown' : ''}</i></div>
      <div><b>${fmt(now.neurons)}</b><span>thinking neurons</span> <i>${man.grew_neurons ? '+' + fmt(man.grew_neurons) + ' grown' : ''}</i></div>
      <div><b>${fmt(now.step)}</b><span>learning steps (${Math.min(100, 100 * now.step / (man.total || 1)).toFixed(0)}% of plan)</span></div>
      <div><b>${now.test ? now.test.toFixed(3) : '—'}</b><span>error (lower is better)</span></div>
    </div>
    <div class="grH">Links over time</div><svg class="grChart" id="grC1"></svg>
    <div class="grH">Thinking neurons over time</div><svg class="grChart" id="grC2"></svg>
    <div class="grH">Error over time</div><svg class="grChart" id="grC3"></svg>
    <div class="grH">Each floor (thinking neurons, up to ${fmt(cap)})</div>
    ${H.map((n, l) => `<div class="grFloor"><span>floor ${l + 1}</span><em><i style="width:${(100 * n / cap).toFixed(1)}%"></i></em><span>${fmt(n)}</span></div>`).join('')}
    <div class="grH">Growth diary</div>
    ${evs.length ? `<ul class="grEv">${evs.map(e => `<li><b>step ${fmt(e.step)}</b> ${e.dev ? '(this device) ' : ''}${String(e.note).replace(/[&<>]/g, '')}${e.time ? ` · ${String(e.time).replace(/[&<>]/g, '')}` : ''}</li>`).join('')}</ul>`
      : '<p class="hint">No growth yet. Turn learning on (here or in the PC trainer) and new links and neurons show up here.</p>'}
    <p class="hint" style="margin-top:12px">History comes from the PC trainer (every upload) plus learning done on this device.</p>`;
  chart('grC1', all.filter(e => e.links).map(e => [e.step, e.links]), '#b9a6ff', 'links');
  chart('grC2', all.filter(e => e.neurons).map(e => [e.step, e.neurons]), '#ffc56b', 'thinking neurons');
  chart('grC3', all.filter(e => e.test || e.train || e.avg).map(e => [e.step, e.test || e.avg || e.train]), '#5ff2d0', 'error');
}
let lastDevSave = 0;
addEventListener('xl', ev => {
  const m = ev.detail;
  if (m.type === 'ready') {
    man = m.man; hid = m.hid || []; links = m.links || man.links || 0; live = null;
    dev = LS('xl-growth-dev-' + man.built) || [];
    since = LS('xl-growth-seen');
    fetch('history.json?v=' + encodeURIComponent(man.built)).then(r => r.ok ? r.json() : { history: [] }).then(j => { pcHist = j.history || []; render(); }).catch(() => render());
    // remember this visit for next time (after a moment, so "since" shows the previous one)
    setTimeout(() => SS('xl-growth-seen', snapNow()), 4000);
  }
  if (m.type === 'learnStat') { live = m; hid = m.hid; links = m.links;
    if (m.step % 50 === 0 || Date.now() - lastDevSave > 60000) { lastDevSave = Date.now();
      dev.push({ step: m.step, links: m.links, neurons: m.hid.reduce((a, b) => a + b, 0), avg: m.avg, dev: true });
      if (dev.length > 2000) dev = dev.filter((_, i) => i % 2); SS('xl-growth-dev-' + man.built, dev); SS('xl-growth-seen', snapNow()); }
    if (panel.classList.contains('open') && m.step % 10 === 0) render(); }
  if (m.type === 'grew' && m.note && man) { dev.push({ step: (live && live.step) || 0, links: m.links, neurons: m.hid.reduce((a, b) => a + b, 0), note: m.note, dev: true, time: new Date().toLocaleString() });
    SS('xl-growth-dev-' + man.built, dev); render(); }
});
addEventListener('resize', () => render());
if (LS('xl-growth-open')) setOpen(true);
}
