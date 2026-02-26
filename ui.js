// ============================================================
// THE TINDALE TRAP - UI CONTROLLER
// ============================================================

(() => {
'use strict';

let results = null;
let charts = {};

// ---- SCROLL SPY ----
const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.nav a');
function updateNav() {
  const scrollY = window.scrollY + 120;
  let currentId = '';
  sections.forEach(s => { if (s.offsetTop <= scrollY) currentId = s.id; });
  navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + currentId));
}
window.addEventListener('scroll', updateNav, { passive: true });

// ---- SLIDER DEFINITIONS ----
const structuralSliders = [
  { id: 'alpha', label: 'Financial Share (\u03b1)', min: 0.3, max: 0.95, step: 0.01, desc: 'Share of investment flowing to financial assets at low rates.' },
  { id: 'gamma', label: 'Real Capital Depreciation (\u03b3)', min: 0.005, max: 0.05, step: 0.005, desc: 'Annual depreciation of industrial/real capital stock.' },
  { id: 'delta', label: 'Substrate Degradation (\u03b4)', min: 0.005, max: 0.04, step: 0.005, desc: 'Natural annual degradation of institutional substrate.' },
  { id: 'epsilon', label: 'K_r \u2192 Substrate Sensitivity (\u03b5)', min: 0.1, max: 0.6, step: 0.05, desc: 'How much real capital decline damages the substrate.' },
  { id: 'eta', label: 'Rate \u2192 Financial Bias (\u03b7)', min: 0.02, max: 0.25, step: 0.01, desc: 'How much rate cuts shift investment toward financial assets.' },
];

const revisedSliders = [
  { id: 'rev_w_kr', label: 'Industrial Depth Weight (\u03bc)', min: 0, max: 1.0, step: 0.05, desc: 'Weight on K_r/K_f ratio in revised mandate.' },
  { id: 'rev_w_s', label: 'Substrate Health Weight (\u03bd)', min: 0, max: 1.0, step: 0.05, desc: 'Weight on substrate maintenance in revised mandate.' },
];

const shockSliders = [
  { id: 'shock_year', label: 'Shock Year', min: 3, max: 28, step: 1, desc: 'When the external shock arrives.' },
  { id: 'shock_mag', label: 'Shock Magnitude', min: 0.05, max: 0.40, step: 0.01, desc: 'Fraction of real capital destroyed by shock.' },
];

function buildSliders(defs, containerId) {
  const container = document.getElementById(containerId);
  for (const s of defs) {
    const val = TRAP.DEFAULTS[s.id];
    const d = document.createElement('div');
    d.className = 'sg';
    d.innerHTML = `
      <div class="sl">
        <span class="sn">${s.label}</span>
        <span class="sv" id="val-${s.id}">${typeof val === 'number' ? (Number.isInteger(s.step) ? val : val.toFixed(s.step < 0.01 ? 3 : 2)) : val}</span>
      </div>
      <div class="sm">${s.desc}</div>
      <input type="range" id="slider-${s.id}" min="${s.min}" max="${s.max}" step="${s.step}" value="${val}">
    `;
    container.appendChild(d);
    const sl = d.querySelector('input');
    const vl = d.querySelector('.sv');
    sl.addEventListener('input', () => {
      const v = parseFloat(sl.value);
      vl.textContent = Number.isInteger(s.step) ? v : v.toFixed(s.step < 0.01 ? 3 : 2);
      clearPresetHighlight();
    });
  }
}

buildSliders(structuralSliders, 'sliders-structural');
buildSliders(revisedSliders, 'sliders-revised');
buildSliders(shockSliders, 'sliders-shock');

// ---- PRESETS ----
const presetGrid = document.getElementById('preset-grid');
let currentPreset = 'baseline';
for (const [key, p] of Object.entries(TRAP.PRESETS)) {
  const el = document.createElement('div');
  el.className = 'preset-card' + (key === 'baseline' ? ' active' : '');
  el.dataset.preset = key;
  el.innerHTML = `<div class="preset-name">${p.label}</div><div class="preset-desc">${p.desc}</div>`;
  el.addEventListener('click', () => applyPreset(key));
  presetGrid.appendChild(el);
}

function applyPreset(key) {
  const p = { ...TRAP.DEFAULTS, ...TRAP.PRESETS[key] };
  currentPreset = key;
  document.querySelectorAll('.preset-card').forEach(c => c.classList.toggle('active', c.dataset.preset === key));
  const allSliders = [...structuralSliders, ...revisedSliders, ...shockSliders];
  for (const s of allSliders) {
    const sl = document.getElementById('slider-' + s.id);
    const vl = document.getElementById('val-' + s.id);
    if (sl && p[s.id] !== undefined) {
      sl.value = p[s.id];
      vl.textContent = Number.isInteger(s.step) ? p[s.id] : parseFloat(p[s.id]).toFixed(s.step < 0.01 ? 3 : 2);
    }
  }
  runSim();
}

function clearPresetHighlight() {
  document.querySelectorAll('.preset-card').forEach(c => c.classList.remove('active'));
  currentPreset = null;
}

// ---- GATHER PARAMS ----
function gatherParams() {
  const params = {};
  const allSliders = [...structuralSliders, ...revisedSliders, ...shockSliders];
  for (const s of allSliders) {
    const sl = document.getElementById('slider-' + s.id);
    if (sl) params[s.id] = parseFloat(sl.value);
  }
  params.shock_on = true;
  params.beta = 1 - params.alpha;
  return params;
}

// ---- RUN ----
document.getElementById('btn-run').addEventListener('click', runSim);
document.getElementById('btn-reroll').addEventListener('click', runSim);

function runSim() {
  const status = document.getElementById('sim-status');
  status.textContent = 'Running...';
  setTimeout(() => {
    const params = gatherParams();
    results = TRAP.simulate(params);
    results.holonic_current = TRAP.computeHolonic(results.current, params);
    results.holonic_revised = TRAP.computeHolonic(results.revised, params);
    results.shockSens = TRAP.shockSensitivity(params);
    updateAll();
    status.textContent = 'Complete.';
    setTimeout(() => { status.textContent = ''; }, 2000);
  }, 30);
}

// ---- UPDATE ----
function updateAll() {
  if (!results) return;
  const c = results.current;
  const r = results.revised;
  const Y = results.params.years;

  // Stats
  const cRatio = c.ratio[Y];
  const rRatio = r.ratio[Y];
  const cR = c.R[Y];
  const rR = r.R[Y];

  setEl('stat-ratio', cRatio.toFixed(3), cRatio < 0.4 ? 'danger' : cRatio < 0.6 ? 'warning' : 'gold');
  setEl('stat-ratio-rev', rRatio.toFixed(3), rRatio < 0.4 ? 'danger' : rRatio < 0.6 ? 'warning' : 'safe');
  setEl('stat-reserve', (rR - cR).toFixed(1) + ' pts', rR > cR ? 'safe' : 'danger');

  setEl('q-ratio', cRatio.toFixed(3), cRatio < 0.4 ? 'danger' : 'warning');
  setEl('q-reserve', cR.toFixed(1), cR < 60 ? 'danger' : cR < 80 ? 'warning' : 'safe');

  drawCharts();
  drawHolonic();
}

function setEl(id, text, cls) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className = 'stat-v ' + (cls || '');
}

// ---- CHARTS ----
const cDef = {
  responsive: true, maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { color: 'rgba(30,45,64,0.5)' }, ticks: { color: '#4d6070', font: { family: "'DM Sans'", size: 10 } } },
    y: { grid: { color: 'rgba(30,45,64,0.5)' }, ticks: { color: '#4d6070', font: { family: "'JetBrains Mono'", size: 10 } } }
  }
};

function makeChart(id, config) {
  if (charts[id]) charts[id].destroy();
  const ctx = document.getElementById(id);
  if (!ctx) return null;
  charts[id] = new Chart(ctx, config);
  return charts[id];
}

function yearLabels() {
  const Y = results.params.years;
  return Array.from({length: Y+1}, (_, i) => i);
}

function drawCharts() {
  const labels = yearLabels();
  const c = results.current;
  const r = results.revised;
  const p = results.params;

  // Current capital
  const shockAnnotation = p.shock_on ? [{
    type: 'line', xMin: p.shock_year, xMax: p.shock_year,
    borderColor: 'rgba(196,64,64,0.4)', borderWidth: 1, borderDash: [4,4]
  }] : [];

  makeChart('chart-current-capital', {
    type: 'line', data: { labels, datasets: [
      { label: 'K_f', data: c.K_f, borderColor: '#d4a847', borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'K_r', data: c.K_r, borderColor: '#0d9da0', borderWidth: 2, pointRadius: 0, tension: 0.3 },
    ]}, options: { ...cDef, scales: { ...cDef.scales, x: { ...cDef.scales.x, title: { display: true, text: 'Year', color: '#4d6070' } } } }
  });

  makeChart('chart-revised-capital', {
    type: 'line', data: { labels, datasets: [
      { label: 'K_f', data: r.K_f, borderColor: '#d4a847', borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'K_r', data: r.K_r, borderColor: '#0d9da0', borderWidth: 2, pointRadius: 0, tension: 0.3 },
    ]}, options: { ...cDef, scales: { ...cDef.scales, x: { ...cDef.scales.x, title: { display: true, text: 'Year', color: '#4d6070' } } } }
  });

  // Ratio
  makeChart('chart-ratio', {
    type: 'line', data: { labels, datasets: [
      { label: 'Current', data: c.ratio, borderColor: '#c44040', borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'Revised', data: r.ratio, borderColor: '#3a9e6e', borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'Threshold', data: new Array(labels.length).fill(0.4), borderColor: 'rgba(196,64,64,0.3)', borderWidth: 1, borderDash: [6,4], pointRadius: 0 },
    ]}, options: { ...cDef, plugins: { ...cDef.plugins, legend: { display: true, labels: { color: '#7a8fa0', font: { family: "'DM Sans'", size: 10 }, filter: i => i.text !== 'Threshold' } } } }
  });

  // Reserve credibility
  makeChart('chart-reserve', {
    type: 'line', data: { labels, datasets: [
      { label: 'Current', data: c.R, borderColor: '#c44040', backgroundColor: 'rgba(196,64,64,0.08)', fill: true, borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'Revised', data: r.R, borderColor: '#3a9e6e', backgroundColor: 'rgba(58,158,110,0.08)', fill: true, borderWidth: 2, pointRadius: 0, tension: 0.3 },
    ]}, options: { ...cDef, scales: { ...cDef.scales, y: { ...cDef.scales.y, min: 0, max: 105 } },
      plugins: { ...cDef.plugins, legend: { display: true, labels: { color: '#7a8fa0', font: { family: "'DM Sans'", size: 10 } } } }
    }
  });

  // Shock sensitivity
  const sens = results.shockSens;
  makeChart('chart-shock', {
    type: 'bar', data: {
      labels: sens.map(s => 'Year ' + s.year),
      datasets: [
        { label: 'K_r Drop %', data: sens.map(s => s.krDrop), backgroundColor: '#d4a847aa', borderColor: '#d4a847', borderWidth: 1 },
        { label: 'Reserve Drop', data: sens.map(s => s.rDrop), backgroundColor: '#c44040aa', borderColor: '#c44040', borderWidth: 1 },
      ]
    }, options: { ...cDef, plugins: { ...cDef.plugins, legend: { display: true, labels: { color: '#7a8fa0', font: { family: "'DM Sans'", size: 10 } } } },
      scales: { ...cDef.scales, y: { ...cDef.scales.y, title: { display: true, text: 'Impact', color: '#4d6070' } } }
    }
  });

  // Substrate
  makeChart('chart-substrate', {
    type: 'line', data: { labels, datasets: [
      { label: 'Current', data: c.S, borderColor: '#c44040', borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'Revised', data: r.S, borderColor: '#3a9e6e', borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'Threshold', data: new Array(labels.length).fill(50), borderColor: 'rgba(196,64,64,0.3)', borderWidth: 1, borderDash: [6,4], pointRadius: 0 },
    ]}, options: { ...cDef, scales: { ...cDef.scales, y: { ...cDef.scales.y, min: 0, max: 110 } },
      plugins: { ...cDef.plugins, legend: { display: true, labels: { color: '#7a8fa0', font: { family: "'DM Sans'", size: 10 }, filter: i => i.text !== 'Threshold' } } }
    }
  });

  // Rates
  makeChart('chart-rates', {
    type: 'line', data: { labels, datasets: [
      { label: 'Current', data: c.rates, borderColor: '#c44040', borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'Revised', data: r.rates, borderColor: '#3a9e6e', borderWidth: 2, pointRadius: 0, tension: 0.3 },
    ]}, options: { ...cDef, scales: { ...cDef.scales, y: { ...cDef.scales.y, ticks: { ...cDef.scales.y.ticks, callback: v => v.toFixed(1) + '%' } } },
      plugins: { ...cDef.plugins, legend: { display: true, labels: { color: '#7a8fa0', font: { family: "'DM Sans'", size: 10 } } } }
    }
  });

  // GDP
  makeChart('chart-gdp', {
    type: 'line', data: { labels, datasets: [
      { label: 'Current', data: c.gdp, borderColor: '#c44040', borderWidth: 2, pointRadius: 0, tension: 0.3 },
      { label: 'Revised', data: r.gdp, borderColor: '#3a9e6e', borderWidth: 2, pointRadius: 0, tension: 0.3 },
    ]}, options: { ...cDef,
      plugins: { ...cDef.plugins, legend: { display: true, labels: { color: '#7a8fa0', font: { family: "'DM Sans'", size: 10 } } } }
    }
  });

  // Holonic over time
  const hColors = ['#c44040','#c49a40','#d4a847','#0d9da0','#3a9e6e','#4080c4','#7a8fa0'];
  const hData = results.holonic_current;
  makeChart('chart-holonic', {
    type: 'line', data: { labels, datasets: hData.levels.map((name, i) => ({
      label: name.replace('\n',' '), data: hData.health[i],
      borderColor: hColors[i], borderWidth: 1.5, pointRadius: 0, tension: 0.3,
    }))}, options: { ...cDef, scales: { ...cDef.scales, y: { ...cDef.scales.y, min: 0, max: 105 } },
      plugins: { ...cDef.plugins, legend: { display: true, position: 'right', labels: { color: '#7a8fa0', font: { family: "'DM Sans'", size: 9 }, boxWidth: 12 } } }
    }
  });
}

// ---- HOLONIC BARS ----
function drawHolonic() {
  const Y = results.params.years;
  const hColors = ['#c44040','#c49a40','#d4a847','#0d9da0','#3a9e6e','#4080c4','#7a8fa0'];
  const levelNames = ['Global Reserve', 'Bloc Trade', 'National Industry', 'State/Regional', 'Community', 'Family', 'Individual'];

  for (const [suffix, holonic] of [['current', results.holonic_current], ['revised', results.holonic_revised]]) {
    const container = document.getElementById('holon-' + suffix);
    container.innerHTML = '';
    for (let i = 0; i < 7; i++) {
      const val = holonic.health[i][Y];
      const color = val > 70 ? '#3a9e6e' : val > 45 ? '#c49a40' : '#c44040';
      const row = document.createElement('div');
      row.className = 'holon-row';
      row.style.borderLeftColor = hColors[i];
      row.innerHTML = `
        <div class="holon-label">${levelNames[i]}</div>
        <div class="holon-bar-bg"><div class="holon-bar" style="width:${Math.max(3,val)}%;background:${color}"></div></div>
        <div class="holon-val" style="color:${color}">${val.toFixed(0)}</div>
      `;
      container.appendChild(row);
    }
  }
}

// ---- INIT ----
applyPreset('baseline');

})();
