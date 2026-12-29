// "Ask the AI" chat. Runs an open AI model on YOUR device, two ways:
//  - phone / no graphics card: llama.cpp in WebAssembly (wllama) on the processor, works in any modern browser incl. iPhone Safari
//  - graphics card: WebLLM on WebGPU (faster, bigger models)
// Plus an exact calculator, a safe JS runner, voice in/out, saved chats and a "free up space" button.
const $ = id => document.getElementById(id);
const HF = 'https://huggingface.co/';
const MODELS = [
  // id, label, engine, size in MB, mode it fits best
  { id: 'cpu-qwen05', name: 'Phone · Helper 0.5B (490 MB)', eng: 'cpu', mb: 491, url: HF + 'Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf' },
  { id: 'cpu-coder05', name: 'Phone · Coder 0.5B (490 MB)', eng: 'cpu', mb: 491, url: HF + 'Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-0.5b-instruct-q4_k_m.gguf' },
  { id: 'cpu-smol', name: 'Phone · Tiny & fast 360M (270 MB)', eng: 'cpu', mb: 271, url: HF + 'bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf' },
  { id: 'cpu-qwen15', name: 'Phone · Smarter 1.5B (1.1 GB, newer phones)', eng: 'cpu', mb: 1117, url: HF + 'Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf' },
  { id: 'Qwen2.5-Coder-0.5B-Instruct-q4f16_1-MLC', name: 'Graphics card · Coder 0.5B (~0.9 GB)', eng: 'gpu', mb: 900 },
  { id: 'Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC', name: 'Graphics card · Coder 1.5B (~1.6 GB)', eng: 'gpu', mb: 1600 },
  { id: 'Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC', name: 'Graphics card · Coder 3B (~2.5 GB)', eng: 'gpu', mb: 2500 },
  { id: 'Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC', name: 'Graphics card · Coder 7B (6 GB+ cards)', eng: 'gpu', mb: 5500 },
];
const SAFE = `Everyone who uses this app may be a child, so keep every answer safe and friendly for kids: no swearing, no violence, scary or grown-up content, and no personal questions. If asked for something unsafe, kindly say you can't help with that and suggest asking a trusted grown-up.`;
const PROMPTS = {
  helper: `You are 6D Brain's helper, a friendly, smart assistant. Answer clearly and correctly in plain words, short first, then details if useful. Use simple lists or steps when they help. If you are not sure, say "I'm not sure" instead of guessing. ${SAFE}`,
  coder: `You are an expert software engineer: Python, JavaScript/TypeScript, C/C++, C#, Java, Rust, Go, SQL, HTML/CSS, Luau (Roblox), Linux/Windows, networking and machine learning.
Answer directly and correctly. Put code in fenced code blocks with the language name. Explain briefly why it works, and point out bugs or edge cases. Explain in plain words for beginners. If unsure, say so. Never invent library functions or flags. ${SAFE}`,
};
const mobile = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
let eng = null, engKind = '', loadedId = '', loading = false, busy = false, abort = null, stopFlag = false;
let mode = 'helper';
let history = [];
const KEY = 'xl-chat-v2';

// ---------- settings + saved chat
const sel = $('cModel');
sel.innerHTML = MODELS.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
sel.value = (!navigator.gpu || mobile) ? 'cpu-qwen05' : 'Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC';
try { const s = JSON.parse(localStorage.getItem(KEY) || '{}');
  if (s.model && MODELS.some(m => m.id === s.model)) sel.value = s.model;
  if (s.mode) mode = s.mode; if (Array.isArray(s.history)) history = s.history.slice(-40); } catch (e) {}
function saveState() { try { localStorage.setItem(KEY, JSON.stringify({ model: sel.value, mode, history: history.slice(-40) })); } catch (e) {} }
const M = () => MODELS.find(m => m.id === sel.value);
function setMode(m) { mode = m; $('mHelp').setAttribute('aria-pressed', m === 'helper'); $('mCode').setAttribute('aria-pressed', m === 'coder'); saveState(); }
$('mHelp').onclick = () => { setMode('helper'); if (M().id === 'cpu-coder05') sel.value = 'cpu-qwen05'; };
$('mCode').onclick = () => { setMode('coder'); if (M().id === 'cpu-qwen05' || M().id === 'cpu-smol') sel.value = 'cpu-coder05'; };
setMode(mode);
sel.onchange = () => { saveState(); hint(); };
function hint() {
  const m = M();
  if (m.eng === 'gpu' && !navigator.gpu) $('cState').innerHTML = 'This browser has no <b>WebGPU</b> graphics, so pick a <b>Phone</b> model. They run on the processor, no graphics card needed.';
  else $('cState').innerHTML = `${m.eng === 'cpu' ? 'Runs on your <b>processor</b> (no graphics card needed).' : 'Runs on your <b>graphics card</b>.'} Downloads <b>${m.mb >= 1000 ? (m.mb / 1000).toFixed(1) + ' GB' : m.mb + ' MB'}</b> once, then works offline. Math works instantly.`;
  space();
}
async function space() {
  try { const e = await navigator.storage.estimate(); const free = (e.quota - e.usage) / 1e6, used = e.usage / 1e6;
    $('cSpace').textContent = `Storage: this app uses ${used >= 1000 ? (used / 1000).toFixed(1) + ' GB' : Math.round(used) + ' MB'}` + (isFinite(free) ? `, about ${free >= 1000 ? (free / 1000).toFixed(1) + ' GB' : Math.round(free) + ' MB'} more allowed.` : '.');
    return free; } catch (e) { $('cSpace').textContent = ''; return Infinity; }
}
hint();

// ---------- exact calculator
const FN = { sqrt: 'Math.sqrt', cbrt: 'Math.cbrt', sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', asin: 'Math.asin', acos: 'Math.acos', atan: 'Math.atan',
  log: 'Math.log10', ln: 'Math.log', log2: 'Math.log2', abs: 'Math.abs', round: 'Math.round', floor: 'Math.floor', ceil: 'Math.ceil', exp: 'Math.exp', pi: 'Math.PI', e: 'Math.E' };
function mathOnly(text) {
  let t = text.trim().replace(/^(what('?s| is)|calculate|calc|compute|solve|evaluate)\s+/i, '').replace(/[?=\s]+$/, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,(?=\d{3}\b)/g, '');
  t = t.replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/gi, '($1/100*$2)');           // "15% of 80"
  if (!t || !/\d/.test(t)) return null;
  const words = t.match(/[a-z]+/gi) || []; if (words.some(w => !(w.toLowerCase() in FN))) return null;
  if (!/^[\d\s+\-*/^%().a-z]+$/i.test(t)) return null;
  return t;
}
function calc(t) {
  if (/^[\d\s+\-*^()]+$/.test(t) && !/\^\s*-/.test(t)) {
    try { const js = t.replace(/\^/g, '**').replace(/\d+/g, d => d + 'n'); const v = Function('"use strict";return (' + js + ')')(); return v.toLocaleString('en-US'); } catch (e) {}
  }
  const js = t.replace(/\^/g, '**').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)').replace(/[a-z]+/gi, w => FN[w.toLowerCase()]);
  const v = Function('"use strict";return (' + js + ')')();
  if (typeof v !== 'number' || !isFinite(v)) throw new Error('not a number');
  return +v.toPrecision(15) + '';
}

// ---------- chat log
function esc(s) { return s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
function render(md) {
  const parts = md.split(/```/); let h = '';
  parts.forEach((p, i) => {
    if (i % 2) { const nl = p.indexOf('\n'), lang = nl > 0 ? p.slice(0, nl).trim() : '', code = nl > 0 ? p.slice(nl + 1) : p;
      const run = /^(js|javascript)$/i.test(lang) ? '<button data-run>Run</button>' : '';
      h += `<div class="code"><div class="bar"><span>${esc(lang || 'code')}</span><span><button data-copy>Copy</button>${run}</span></div><pre>${esc(code.replace(/\n$/, ''))}</pre><pre class="ran" hidden></pre></div>`; }
    else h += esc(p).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  });
  return h;
}
function bubble(who, html, text) {
  const d = document.createElement('div'); d.className = 'msg ' + who; d.innerHTML = html;
  if (who === 'bot' && text != null) addSpeak(d, text);
  $('cLog').appendChild(d); $('cLog').scrollTop = 1e9; return d;
}
function addSpeak(d, text) {
  if (!('speechSynthesis' in window) || !text) return;
  const b = document.createElement('button'); b.className = 'say'; b.textContent = '🔊'; b.title = 'Read it out loud';
  b.onclick = () => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g, ' (code) ').replace(/[*`#]/g, '')); speechSynthesis.speak(u); };
  d.appendChild(b);
}
$('cLog').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !b.closest('.code')) return; const box = b.closest('.code'), code = box.querySelector('pre').textContent;
  if (b.hasAttribute('data-copy')) { navigator.clipboard.writeText(code); b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1200); }
  if (b.hasAttribute('data-run')) runJS(code, box.querySelector('.ran'));
});
function runJS(code, out) {
  out.hidden = false; out.textContent = 'running…';
  const src = `const L=[];const f=(...a)=>L.push(a.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' '));console.log=console.info=console.warn=console.error=f;
onmessage=async e=>{try{const r=await (async()=>{${'\n'}return eval(e.data)})();if(r!==undefined)L.push('→ '+(typeof r==='object'?JSON.stringify(r):String(r)));}catch(err){L.push('Error: '+err.message)}postMessage(L.join('\\n')||'(no output)')}`;
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const t = setTimeout(() => { w.terminate(); out.textContent = 'Stopped: took longer than 4 seconds (maybe an endless loop).'; }, 4000);
  w.onmessage = e => { clearTimeout(t); w.terminate(); out.textContent = e.data; };
  w.postMessage(code);
}
history.forEach(m => m.role === 'user' ? bubble('you', esc(m.content).replace(/\n/g, '<br>')) : bubble('bot', render(m.content), m.content));

// ---------- the models
const WL = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@4.1.0/esm/';
let wlMod = null;
async function wllamaMod() { if (!wlMod) { const [m, c] = await Promise.all([import(WL + 'index.js'), import(WL + 'wasm-from-cdn.js')]); wlMod = { Wllama: m.Wllama, paths: c.default }; } return wlMod; }
const bar = p => $('cBar').style.width = Math.round(p * 100) + '%';

async function unload() { try { if (eng) { engKind === 'cpu' ? await eng.exit() : await eng.unload(); } } catch (e) {} eng = null; engKind = ''; loadedId = ''; }
async function load() {
  const m = M();
  if (eng && loadedId === m.id) return eng; if (loading) return null;
  if (m.eng === 'gpu' && !navigator.gpu) { sel.value = 'cpu-qwen05'; hint(); return load(); }
  const free = await space();
  if (free < m.mb * 1.15) { $('cState').innerHTML = `Not enough space for this model (needs about ${m.mb} MB). Try a smaller one, or press <b>Free up space</b>.`; return null; }
  loading = true; $('cLoad').disabled = sel.disabled = true; await unload(); saveState();
  $('cState').textContent = 'Starting… (the first time downloads the model once, then it’s saved on this device)';
  try {
    if (m.eng === 'cpu') {
      const { Wllama, paths } = await wllamaMod();
      const w = new Wllama(paths, { allowOffline: true, suppressNativeLog: true });
      await w.loadModelFromUrl(m.url, { n_ctx: 2048, n_gpu_layers: 0, progressCallback: ({ loaded, total }) => {
        bar(total ? loaded / total : 0); $('cState').textContent = `Downloading ${Math.round(loaded / 1e6)} / ${Math.round(total / 1e6)} MB (only the first time)…`; } });
      eng = w; engKind = 'cpu';
    } else {
      const webllm = await import('https://esm.run/@mlc-ai/web-llm@0.2.89');
      const ad = await navigator.gpu.requestAdapter(); let id = m.id;
      if (ad && !ad.features.has('shader-f16')) id = id.replace('q4f16_1', 'q4f32_1');
      eng = await webllm.CreateWebWorkerMLCEngine(new Worker('coder-worker.js?v=3', { type: 'module' }), id, {
        initProgressCallback: p => { $('cState').textContent = p.text; bar(p.progress || 0); } });
      engKind = 'gpu';
    }
    loadedId = m.id; bar(1);
    $('cState').innerHTML = `Ready: <b>${m.name}</b> on your ${engKind === 'cpu' ? 'processor' : 'graphics card'}. Nothing you type leaves your device; it even works with Wi-Fi off.`;
  } catch (e) {
    await unload();
    if (m.eng === 'gpu') { $('cState').textContent = 'The graphics card model could not start (' + (e.message || e) + '). Switching to the phone model…';
      loading = false; $('cLoad').disabled = sel.disabled = false; sel.value = mode === 'coder' ? 'cpu-coder05' : 'cpu-qwen05'; return load(); }
    $('cState').textContent = 'Could not start the model: ' + (e.message || e) + '. Try the Tiny model, or close other apps and try again.';
  }
  loading = false; $('cLoad').disabled = sel.disabled = false; return eng;
}
$('cLoad').onclick = load;

async function send() {
  const q = $('cIn').value.trim(); if (!q || busy) return; $('cIn').value = '';
  bubble('you', esc(q).replace(/\n/g, '<br>'));
  const mq = mathOnly(q);
  if (mq) { try { const r = calc(mq); bubble('bot', `<span class="tag">calculator</span><code>${esc(mq)}</code> = <b>${esc(r)}</b>`, `${mq} equals ${r}`);
    history.push({ role: 'user', content: q }, { role: 'assistant', content: `${mq} = ${r}` }); saveState(); return; } catch (e) {} }
  if (!eng || loadedId !== sel.value) { bubble('bot', 'Loading the AI model first…'); await load(); if (!eng) return; }
  busy = true; stopFlag = false; $('cSend').disabled = true; $('cStop').disabled = false;
  history.push({ role: 'user', content: q });
  const keep = engKind === 'cpu' ? 6 : 12;   // phones: keep the memory short so answers start fast
  const msgs = [{ role: 'system', content: PROMPTS[mode] }, ...history.slice(-keep)];
  const b = bubble('bot', '<span class="dots">thinking…</span>'); let text = '';
  const t0 = performance.now(); let n = 0;
  try {
    if (engKind === 'cpu') {
      abort = new AbortController();
      const it = await eng.createChatCompletion({ messages: msgs, stream: true, temperature: 0.4, top_p: 0.9, max_tokens: 700, abortSignal: abort.signal });
      for await (const c of it) { text += c.choices?.[0]?.delta?.content || ''; n++; b.innerHTML = render(text); $('cLog').scrollTop = 1e9; }
    } else {
      const chunks = await eng.chat.completions.create({ messages: msgs, stream: true, temperature: 0.3, max_tokens: 1200 });
      for await (const c of chunks) { if (stopFlag) { eng.interruptGenerate(); break; }
        text += c.choices[0]?.delta?.content || ''; n++; b.innerHTML = render(text); $('cLog').scrollTop = 1e9; }
    }
  } catch (e) { if (!/abort/i.test(String(e && (e.name + e.message)))) { text += '\n\n(Error: ' + (e.message || e) + ')'; } b.innerHTML = render(text); }
  abort = null;
  const s = (performance.now() - t0) / 1000; if (n > 4) $('cState').textContent = `${(n / s).toFixed(1)} word-pieces per second on your ${engKind === 'cpu' ? 'processor' : 'graphics card'}.`;
  addSpeak(b, text);
  history.push({ role: 'assistant', content: text }); saveState();
  busy = false; $('cSend').disabled = false; $('cStop').disabled = true;
}
$('cSend').onclick = send; $('cStop').onclick = () => { stopFlag = true; if (abort) abort.abort(); };
$('cIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !mobile) { e.preventDefault(); send(); } });
$('cClear').onclick = () => { history = []; $('cLog').innerHTML = ''; saveState(); if (eng && engKind === 'gpu') eng.resetChat(); };

// ---------- free up space: delete downloaded AI models (the 6D brain itself stays)
$('cFree').onclick = async () => {
  if (!confirm('Delete the downloaded AI models from this device? You can download them again later.')) return;
  await unload();
  try { const { Wllama, paths } = await wllamaMod(); const w = new Wllama(paths); await w.cacheManager.clear(); } catch (e) {}
  try { for (const k of await caches.keys()) if (/webllm/i.test(k)) await caches.delete(k); } catch (e) {}
  try { for (const n of ['webllm/model', 'webllm/config', 'webllm/wasm']) indexedDB.deleteDatabase(n); } catch (e) {}
  $('cState').textContent = 'Deleted the downloaded AI models.'; space();
};

// ---------- talk to it (voice typing), if this browser can
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR) {
  let rec = null;
  $('cMic').hidden = false;
  $('cMic').onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'en-US'; rec.interimResults = true;
    const before = $('cIn').value; $('cMic').textContent = '⏺ listening…';
    rec.onresult = e => { let t = ''; for (const r of e.results) t += r[0].transcript; $('cIn').value = (before ? before + ' ' : '') + t; };
    rec.onend = () => { rec = null; $('cMic').textContent = '🎤 Talk'; if ($('cIn').value.trim()) send(); };
    rec.onerror = () => { rec = null; $('cMic').textContent = '🎤 Talk'; };
    rec.start();
  };
}
