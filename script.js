/* ============ CONFIG ============ */
// Your FastAPI backend (uvicorn default port is 8000).
const API_BASE_URL = 'http://localhost:8000';
// Set both ONLY after verifying the target's score scale; otherwise no gauge is drawn.
const SCORE_MIN = null, SCORE_MAX = null;

/* ============ SCHEMA (mirrors backend StudentData) ============ */
const o = (a) => a;
const COUNTRIES = ['India','USA','Canada','Australia','UK','Germany','Mexico','Turkey','France'];
const SECTIONS = [
  { title: 'About you', fields: [
    { name: 'age', label: 'Age', type: 'number', min: 10, max: 100, step: 1, int: true, help: 'Whole years, between 10 and 100.' },
    { name: 'gender', label: 'Gender', type: 'radio', options: o(['Male','Female']), help: 'The model was trained with these two options.' },
    { name: 'country', label: 'Country', type: 'country', help: 'Pick a suggestion or type your own, spelled like the examples (e.g. "USA", "UK").' },
    { name: 'academic_level', label: 'Academic level', type: 'select', options: o(['High School','Undergraduate','Graduate']) } ] },
  { title: 'Social media', fields: [
    { name: 'most_used_platform', label: 'Most used platform', type: 'select', options: o(['Facebook','LinkedIn','Instagram','Snapchat','Twitter','YouTube','TikTok','LINE','KakaoTalk','VKontakte','WhatsApp','WeChat']) },
    { name: 'purpose_of_use', label: 'Main purpose of use', type: 'select', options: o(['Networking','Education','Entertainment','News']) },
    { name: 'avg_daily_usage_hours', label: 'Average daily usage (hours)', type: 'number', min: 0, max: 24, step: 0.5, help: 'Hours per day on social media, 0–24.' },
    { name: 'daily_unlocks', label: 'Daily phone unlocks', type: 'number', min: 0, step: 1, int: true, help: 'Roughly how many times you unlock your phone each day.' } ] },
  { title: 'Daily life', fields: [
    { name: 'study_hours', label: 'Study hours per day', type: 'number', min: 0, max: 24, step: 0.5 },
    { name: 'physical_activity_hours', label: 'Physical activity (hours per day)', type: 'number', min: 0, max: 24, step: 0.5 },
    { name: 'sleep_hours_per_night', label: 'Sleep per night (hours)', type: 'number', min: 0, max: 24, step: 0.5 },
    { name: 'stress_level', label: 'Stress level', type: 'radio', options: o(['Low','Medium','High','Very High']), help: 'Your own sense of how stressed you usually feel.' } ] }
];
const ALL = SECTIONS.flatMap((s) => s.fields);

/* ============ STATE (memory only: nothing stored in the browser) ============ */
let step = 0, values = {}, errors = {}, history = [];
const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k === 'class' ? (n.className = v) : n.setAttribute(k, v);
  kids.forEach((c) => n.append(c));
  return n;
};
const resetValues = () => { values = Object.fromEntries(ALL.map((f) => [f.name, ''])); errors = {}; step = 0; };
resetValues();

/* ============ ROUTER ============ */
function route() {
  let id = location.hash.slice(1) || 'home';
  if (!$(id)) id = 'home';
  if (id === 'results' && !history.length) { location.hash = '#assessment'; return; } // no prediction → no result page
  document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === id));
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + id));
  $('navLinks').classList.remove('open'); $('menuBtn').setAttribute('aria-expanded', 'false');
  if (id === 'assessment') renderForm();
  if (id === 'results') renderResults();
  if (id === 'dashboard') renderDashboard();
  if (id !== 'how') window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
$('menuBtn').onclick = () => { const o = $('navLinks').classList.toggle('open'); $('menuBtn').setAttribute('aria-expanded', o); };
document.querySelectorAll('[data-retake]').forEach((a) => a.addEventListener('click', resetValues));
// "Learn More" scrolls within Home without changing the route.
document.querySelector('a[href="#how"]').addEventListener('click', (e) => { e.preventDefault(); $('how').scrollIntoView({ behavior: 'smooth' }); });

/* ============ VALIDATION (mirrors Pydantic constraints) ============ */
function validate(f, raw) {
  const v = String(raw ?? '').trim();
  if (!v) return 'This field is required.';
  if (f.type === 'number') {
    const n = Number(v);
    if (Number.isNaN(n)) return 'Enter a number.';
    if (f.int && !Number.isInteger(n)) return 'Enter a whole number.';
    if (f.min !== undefined && n < f.min) return `Must be at least ${f.min}.`;
    if (f.max !== undefined && n > f.max) return `Must be at most ${f.max}.`;
  }
  return '';
}
const validateSection = (s) => {
  errors = {};
  s.fields.forEach((f) => { const e = validate(f, values[f.name]); if (e) errors[f.name] = e; });
  return !Object.keys(errors).length;
};

/* ============ FORM ============ */
function fieldNode(f) {
  const id = 'f-' + f.name, hid = id + '-help', val = values[f.name];
  const wrap = el('div', { class: 'field' });
  wrap.append(el('label', { class: 'lbl', for: id }, f.label, el('span', { class: 'req', 'aria-hidden': 'true' }, ' *')));
  const common = { id, name: f.name, 'aria-invalid': errors[f.name] ? 'true' : 'false' };
  if (f.help) common['aria-describedby'] = hid;
  let input;
  if (f.type === 'select') {
    input = el('select', common, el('option', { value: '' }, 'Select…'), ...f.options.map((x) => el('option', {}, x)));
    input.value = val;
  } else if (f.type === 'radio') {
    input = el('div', { class: 'radios', role: 'radiogroup', 'aria-label': f.label });
    f.options.forEach((x) => {
      const r = el('input', { type: 'radio', name: f.name, value: x });
      r.checked = val === x;
      r.onchange = () => { values[f.name] = x; delete errors[f.name]; renderForm(); };
      input.append(el('label', { class: val === x ? 'on' : '' }, r, x));
    });
  } else {
    input = el('input', { ...common, type: f.type === 'number' ? 'number' : 'text', ...(f.type === 'number' ? { min: f.min ?? '', max: f.max ?? '', step: f.step, inputmode: 'decimal' } : { list: 'countries', autocomplete: 'off' }) });
    input.value = val;
    if (f.type === 'country') wrap.append(el('datalist', { id: 'countries' }, ...COUNTRIES.map((c) => el('option', { value: c }))));
  }
  if (f.type !== 'radio') input.oninput = () => { values[f.name] = input.value; };
  wrap.append(input);
  if (f.help) wrap.append(el('p', { class: 'help', id: hid }, f.help));
  if (errors[f.name]) wrap.append(el('p', { class: 'err' }, errors[f.name]));
  return wrap;
}
function renderForm() {
  const s = SECTIONS[step], last = step === SECTIONS.length - 1;
  $('stepInfo').textContent = `All fields are required. Step ${step + 1} of ${SECTIONS.length}.`;
  $('sectionTitle').textContent = s.title;
  $('progress').replaceChildren(...SECTIONS.map((x, i) => el('li', { class: i < step ? 'done' : i === step ? 'now' : '', ...(i === step ? { 'aria-current': 'step' } : {}) }, `${i + 1}. ${x.title}`)));
  $('fields').replaceChildren(...s.fields.map(fieldNode));
  $('prevBtn').hidden = step === 0; $('nextBtn').hidden = last; $('submitBtn').hidden = !last;
}
$('prevBtn').onclick = () => { step--; renderForm(); };
$('nextBtn').onclick = () => { if (validateSection(SECTIONS[step])) step++; renderForm(); };
$('resetBtn').onclick = () => { resetValues(); $('apiError').hidden = true; renderForm(); };

/* ============ API ============ */
function buildPayload(v) {
  return {
    age: parseInt(v.age, 10), gender: v.gender, country: v.country.trim(), academic_level: v.academic_level,
    most_used_platform: v.most_used_platform, purpose_of_use: v.purpose_of_use,
    avg_daily_usage_hours: parseFloat(v.avg_daily_usage_hours), daily_unlocks: parseInt(v.daily_unlocks, 10),
    study_hours: parseFloat(v.study_hours), physical_activity_hours: parseFloat(v.physical_activity_hours),
    sleep_hours_per_night: parseFloat(v.sleep_hours_per_night), stress_level: v.stress_level
  };
}
async function predictScore(v) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  let res;
  try {
    res = await fetch(API_BASE_URL + '/predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildPayload(v)), signal: ctl.signal });
  } catch {
    throw new Error('Cannot reach the prediction server. Make sure the FastAPI backend is running at ' + API_BASE_URL + '.');
  } finally { clearTimeout(t); }
  if (!res.ok) {
    let d; try { d = (await res.json()).detail; } catch {}
    if (res.status === 422 && Array.isArray(d)) throw new Error('The server rejected some values: ' + d.map((e) => `${e.loc?.slice(-1)[0]} (${e.msg})`).join('; '));
    throw new Error(`The server could not process this request (status ${res.status}). Check the backend logs.`);
  }
  const score = (await res.json())?.predicted_mental_health_score;
  if (typeof score !== 'number' || Number.isNaN(score)) throw new Error('The server returned an unexpected response.');
  return score;
}
$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  for (let i = 0; i < SECTIONS.length; i++) if (!validateSection(SECTIONS[i])) { step = i; renderForm(); return; }
  const btn = $('submitBtn'), box = $('apiError');
  box.hidden = true; btn.disabled = true; btn.replaceChildren(el('span', { class: 'spin' }), 'Predicting…');
  try {
    const score = await predictScore(values);
    history.push({ id: history.length + 1, score, inputs: { ...values }, at: new Date() });
    location.hash = '#results';
  } catch (err) { box.textContent = err.message; box.hidden = false; }
  finally { btn.disabled = false; btn.textContent = 'Predict Score'; }
});

/* ============ RESULTS ============ */
function tips(v) {
  const t = [];
  if (Number(v.sleep_hours_per_night) < 7) t.push(['Protect your sleep', 'You reported under 7 hours a night. Many adults aim for 7–9 hours; a consistent bedtime can help.']);
  if (Number(v.physical_activity_hours) < 0.5) t.push(['Add some movement', 'A short daily walk is a gentle way to build activity into your routine.']);
  if (Number(v.avg_daily_usage_hours) >= 5) t.push(['Try screen-free breaks', 'Consider phone-free windows, such as during meals or before bed.']);
  t.push(['Talk to someone', 'If something feels heavy, a friend, family member or qualified professional can help.']);
  return t;
}
function renderResults() {
  const r = history[history.length - 1];
  $('scoreValue').textContent = r.score;
  $('scoreTime').textContent = r.at.toLocaleString();
  // Gauge only when the score scale has been verified and configured.
  $('gauge').replaceChildren();
  if (SCORE_MIN !== null && SCORE_MAX > SCORE_MIN) {
    const pct = Math.min(1, Math.max(0, (r.score - SCORE_MIN) / (SCORE_MAX - SCORE_MIN))) * 100;
    $('gauge').append(el('div', { class: 'meter', role: 'meter', 'aria-valuemin': SCORE_MIN, 'aria-valuemax': SCORE_MAX, 'aria-valuenow': r.score }, el('span', { style: `width:${pct}%` })));
  }
  $('answers').replaceChildren(...ALL.map((f) => el('div', {}, el('dt', {}, f.label), el('dd', {}, String(r.inputs[f.name])))));
  $('tips').replaceChildren(...tips(r.inputs).map(([h, p]) => el('div', { class: 'tip' }, el('strong', {}, h), el('p', { class: 'muted', style: 'margin:.2rem 0 0' }, p))));
}

/* ============ DASHBOARD (session only) ============ */
function renderDashboard() {
  const has = history.length > 0;
  $('dashEmpty').hidden = has; $('dashData').hidden = !has; $('viewLatest').hidden = !has;
  if (!has) return;
  const r = history[history.length - 1];
  $('dashScore').textContent = r.score; $('dashTime').textContent = r.at.toLocaleString();
  $('chart').replaceChildren(history.length > 1 ? chartSvg() : el('p', { class: 'muted' }, 'Take another assessment to see a trend.'));
}
function chartSvg() {
  const W = 600, H = 220, P = 36, S = history.map((h) => h.score);
  const lo = Math.min(...S), hi = Math.max(...S), span = hi - lo || 1;
  const x = (i) => P + (i * (W - 2 * P)) / (S.length - 1), y = (v) => H - P - ((v - lo) / span) * (H - 2 * P);
  const ns = 'http://www.w3.org/2000/svg', mk = (t, a) => { const n = document.createElementNS(ns, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Score trend chart', width: '100%' });
  svg.append(mk('polyline', { points: S.map((v, i) => `${x(i)},${y(v)}`).join(' '), fill: 'none', stroke: '#2a9d8f', 'stroke-width': 3 }));
  S.forEach((v, i) => {
    svg.append(mk('circle', { cx: x(i), cy: y(v), r: 5, fill: '#2a9d8f' }));
    const t = mk('text', { x: x(i), y: y(v) - 10, 'text-anchor': 'middle', 'font-size': 13, fill: '#475569' }); t.textContent = v; svg.append(t);
    const l = mk('text', { x: x(i), y: H - 10, 'text-anchor': 'middle', 'font-size': 12, fill: '#64748b' }); l.textContent = '#' + (i + 1); svg.append(l);
  });
  return svg;
}

route();