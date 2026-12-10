// "Ask the coder" chat: an open coding model running on your own GPU (WebLLM) + an exact calculator + a safe JS runner.
const $ = id => document.getElementById(id);
const MODELS = [
  ['Qwen2.5-Coder-0.5B-Instruct-q4f16_1-MLC', 'Small – 0.5B (phones, ~0.9 GB)'],
  ['Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC', 'Medium – 1.5B (most PCs, ~1.6 GB)'],
  ['Qwen2.5-Coder-3B-Instruct-q4f16_1-MLC', 'Large – 3B (gaming PCs, ~2.5 GB)'],
  ['Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC', 'Huge – 7B (6 GB+ graphics cards)'],
];
const SYSTEM = `You are an expert software engineer and tech engineer: senior-level in Python, JavaScript/TypeScript, C/C++, C#, Java, Rust, Go, SQL, HTML/CSS, Linux/Windows, networking, PC hardware, GPUs, and machine learning.
Answer directly and correctly. Put code in fenced code blocks with the language name. Explain briefly why the code works and point out bugs, edge cases or security problems you notice.
When the user is a beginner, explain in plain words. If you are not sure about something, say so plainly instead of guessing. Never invent library functions or command flags.`;
const mobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
let engine = null, loading = false, busy = false, stopFlag = false;
const history = [];

const sel = $('cModel');
sel.innerHTML = MODELS.map(([id, n]) => `<option value="${id}">${n}</option>`).join('');
sel.value = MODELS[mobile ? 0 : 1][0];
try { const s = localStorage.getItem('xl-coder-model'); if (s && MODELS.some(m => m[0] === s)) sel.value = s; } catch (e) {}
if (!navigator.gpu) $('cState').innerHTML = 'This browser has no <b>WebGPU</b>, so the coding model can’t run here (use Chrome or Edge on a PC, or Safari on iOS 26+). The <b>calculator</b> still works: type any math.';

// ---------- exact calculator
const FN = { sqrt: 'Math.sqrt', cbrt: 'Math.cbrt', sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', asin: 'Math.asin', acos: 'Math.acos', atan: 'Math.atan',
  log: 'Math.log10', ln: 'Math.log', log2: 'Math.log2', abs: 'Math.abs', round: 'Math.round', floor: 'Math.floor', ceil: 'Math.ceil', exp: 'Math.exp', pi: 'Math.PI', e: 'Math.E' };
function mathOnly(text) {
  let t = text.trim().replace(/^(what('?s| is)|calculate|calc|compute|solve|evaluate)\s+/i, '').replace(/[?=\s]+$/, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,(?=\d{3}\b)/g, '');
  if (!t || !/\d/.test(t)) return null;
  const words = t.match(/[a-z]+/gi) || []; if (words.some(w => !(w.toLowerCase() in FN))) return null;
  if (!/^[\d\s+\-*/^%().a-z]+$/i.test(t)) return null;
  return t;
}
function calc(t) {
  if (/^[\d\s+\-*^()]+$/.test(t) && !/\^\s*-/.test(t)) {           // whole numbers: exact, any size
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
function bubble(who, html) { const d = document.createElement('div'); d.className = 'msg ' + who; d.innerHTML = html; $('cLog').appendChild(d); $('cLog').scrollTop = 1e9; return d; }
$('cLog').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const box = b.closest('.code'), code = box.querySelector('pre').textContent;
  if (b.hasAttribute('data-copy')) { navigator.clipboard.writeText(code); b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1200); }
  if (b.hasAttribute('data-run')) runJS(code, box.querySelector('.ran'));
});
function runJS(code, out) {   // sandboxed: own worker, no page access, 4 second limit
  out.hidden = false; out.textContent = 'running…';
  const src = `const L=[];const f=(...a)=>L.push(a.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' '));console.log=console.info=console.warn=console.error=f;
onmessage=async e=>{try{const r=await (async()=>{${'\n'}return eval(e.data)})();if(r!==undefined)L.push('→ '+(typeof r==='object'?JSON.stringify(r):String(r)));}catch(err){L.push('Error: '+err.message)}postMessage(L.join('\\n')||'(no output)')}`;
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const t = setTimeout(() => { w.terminate(); out.textContent = 'Stopped: took longer than 4 seconds (maybe an endless loop).'; }, 4000);
  w.onmessage = e => { clearTimeout(t); w.terminate(); out.textContent = e.data; };
  w.postMessage(code);
}

// ---------- the model
async function load() {
  if (engine || loading) return engine; if (!navigator.gpu) return null;
  loading = true; $('cLoad').disabled = true; sel.disabled = true;
  try { localStorage.setItem('xl-coder-model', sel.value); } catch (e) {}
  $('cState').textContent = 'Starting… (first time downloads the model once, then it’s saved in your browser)';
  try {
    const webllm = await import('https://esm.run/@mlc-ai/web-llm@0.2.89');
    const ad = await navigator.gpu.requestAdapter(); let id = sel.value;
    if (ad && !ad.features.has('shader-f16')) id = id.replace('q4f16_1', 'q4f32_1');   // older GPUs/phones without 16-bit maths
    engine = await webllm.CreateWebWorkerMLCEngine(new Worker('coder-worker.js?v=3', { type: 'module' }), id, {
      initProgressCallback: p => { $('cState').textContent = p.text; $('cBar').style.width = Math.round((p.progress || 0) * 100) + '%'; } });
    $('cState').innerHTML = `Ready: <b>${sel.options[sel.selectedIndex].text}</b> running on your graphics card. Nothing you type leaves your device. <b>Proof:</b> turn off your Wi-Fi now and ask something. It still answers.`;
    $('cBar').style.width = '100%';
  } catch (e) {
    engine = null; $('cState').textContent = 'Could not start the model: ' + (e.message || e) + '. Try a smaller size.';
    $('cLoad').disabled = false; sel.disabled = false;
  }
  loading = false; return engine;
}
$('cLoad').onclick = load;
async function send() {
  const q = $('cIn').value.trim(); if (!q || busy) return; $('cIn').value = '';
  bubble('you', esc(q).replace(/\n/g, '<br>'));
  const m = mathOnly(q);
  if (m) { try { const r = calc(m); bubble('bot', `<span class="tag">calculator</span><code>${esc(m)}</code> = <b>${esc(r)}</b>`);
    history.push({ role: 'user', content: q }, { role: 'assistant', content: `${m} = ${r}` }); return; } catch (e) {} }
  if (!engine) { if (!navigator.gpu) { bubble('bot', 'I can only do math in this browser (no WebGPU for the coding model).'); return; }
    bubble('bot', 'Loading the coding model first…'); await load(); if (!engine) return; }
  busy = true; stopFlag = false; $('cSend').disabled = true; $('cStop').disabled = false;
  history.push({ role: 'user', content: q });
  const msgs = [{ role: 'system', content: SYSTEM }, ...history.slice(-12)];
  const b = bubble('bot', '<span class="dots">thinking…</span>'); let text = '';
  try {
    const chunks = await engine.chat.completions.create({ messages: msgs, stream: true, temperature: 0.3, max_tokens: 1200 });
    for await (const c of chunks) { if (stopFlag) { engine.interruptGenerate(); break; }
      text += c.choices[0]?.delta?.content || ''; b.innerHTML = render(text); $('cLog').scrollTop = 1e9; }
  } catch (e) { text += '\n\n(Error: ' + (e.message || e) + ')'; b.innerHTML = render(text); }
  history.push({ role: 'assistant', content: text });
  busy = false; $('cSend').disabled = false; $('cStop').disabled = true;
}
$('cSend').onclick = send; $('cStop').onclick = () => stopFlag = true;
$('cIn').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
$('cClear').onclick = () => { history.length = 0; $('cLog').innerHTML = ''; if (engine) engine.resetChat(); };
