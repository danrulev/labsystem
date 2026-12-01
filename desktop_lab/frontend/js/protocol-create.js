// frontend/js/protocol-create.js
import { api } from './api.js';
import { showToast } from './utils.js';

// === STATE ===
let currentStep = 1;
const TOTAL_STEPS = 4;
let standards = [];
let methods = [];
let currentMethod = null;
let standardDimensions = [];
let sieveRowCounter = 0;
let mixRowCounter = 0;
let initialized = false;

// === INIT ===
// Не ждём DOMContentLoaded — модуль уже загружается после вставки шаблона в DOM.
// Но на всякий случай проверяем готовность.
function boot() {
  if (initialized) return;
  if (!document.getElementById('materialSelect')) {
    // Шаблон ещё не вставлен — ждём
    document.addEventListener('DOMContentLoaded', boot, { once: true });
    // или пробуем позже
    setTimeout(boot, 50);
    return;
  }
  initialized = true;
  init();
}

async function init() {
  setupTabs();
  setupStepButtons();
  setupCascadingSelects();
  setupValidationListeners();

  await Promise.all([loadMaterials(), loadGroups()]);

  addSieveRow();
  addMixRow();
  goToStep(1);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

// === TABS ===
function setupTabs() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const step = parseInt(tab.dataset.tab, 10);
      if (step > currentStep && !validateStep(currentStep)) {
        showToast('Заполните обязательные поля на текущем шаге', true);
        return;
      }
      goToStep(step);
    });
  });
}

function goToStep(step) {
  currentStep = Math.max(1, Math.min(TOTAL_STEPS, step));

  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', parseInt(t.dataset.tab, 10) === currentStep);
  });
  document.querySelectorAll('.tab-pane').forEach(p => {
    p.classList.toggle('active', parseInt(p.dataset.pane, 10) === currentStep);
  });

  const prevBtn = document.getElementById('prevStepBtn');
  const nextBtn = document.getElementById('nextStepBtn');
  const saveBtn = document.getElementById('saveBtn');

  if (prevBtn) prevBtn.disabled = currentStep === 1;
  if (nextBtn) nextBtn.style.display = currentStep === TOTAL_STEPS ? 'none' : '';
  if (saveBtn) saveBtn.style.display = currentStep === TOTAL_STEPS ? '' : 'none';

  if (currentStep === 4) {
    renderSummary();
    validateAll();
  }
  updateSaveBtn();
}

function setupStepButtons() {
  document.getElementById('prevStepBtn')?.addEventListener('click', () => goToStep(currentStep - 1));
  document.getElementById('nextStepBtn')?.addEventListener('click', () => {
    if (validateStep(currentStep)) goToStep(currentStep + 1);
    else showToast('Заполните обязательные поля', true);
  });
  document.getElementById('saveBtn')?.addEventListener('click', saveProtocol);
}

// === ВАЛИДАЦИЯ ===
function setupValidationListeners() {
  const ids = [
    'sampleNumber','samplePlace','labName','operator','materialSelect',
    'standardSelect','methodSelect','mixType','recipeNumber','objectName','standardCode'
  ];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => { clearError(el); updateSaveBtn(); });
      el.addEventListener('change', () => { clearError(el); updateSaveBtn(); });
    }
  });
  document.addEventListener('input', e => {
    if (e.target.matches('.dimension-field, .method-input, #manualValue')) updateSaveBtn();
  });
}

function setError(el, message) {
  const group = el.closest('.form-group');
  if (!group) return;
  group.classList.add('has-error');
  let err = group.querySelector('.form-error');
  if (!err) {
    err = document.createElement('div');
    err.className = 'form-error';
    group.appendChild(err);
  }
  err.textContent = message || 'Обязательное поле';
}

function clearError(el) {
  const group = el.closest('.form-group');
  if (group) group.classList.remove('has-error');
}

function validateStep(step) {
  let ok = true;
  const required = [];
  if (step === 1) required.push('sampleNumber','samplePlace','materialSelect');
  if (step === 3) required.push('standardSelect','methodSelect','labName','operator');

  required.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (!el.value || !String(el.value).trim()) {
      setError(el, 'Обязательное поле');
      ok = false;
    } else {
      clearError(el);
    }
  });

  if (step === 3) {
    if (currentMethod && currentMethod.formula_expr) {
      document.querySelectorAll('.method-input').forEach(inp => {
        if (!inp.value.trim()) {
          setError(inp, 'Заполните значение');
          ok = false;
        }
      });
    } else if (currentMethod) {
      const mv = document.getElementById('manualValue');
      if (mv && !mv.value.trim()) {
        setError(mv, 'Укажите результат');
        ok = false;
      }
    }
    document.querySelectorAll('.dimension-field').forEach(el => {
      if (!el.value.trim()) { setError(el, 'Обязательное поле'); ok = false; }
    });
  }
  return ok;
}

function validateAll() {
  const container = document.getElementById('validationContainer');
  if (!container) return false;
  const issues = [];

  ['sampleNumber','samplePlace','materialSelect','standardSelect','methodSelect','labName','operator'].forEach(id => {
    const el = document.getElementById(id);
    if (!el || !String(el.value || '').trim()) {
      const label = el?.closest('.form-group')?.querySelector('label')?.textContent?.replace('*','').trim() || id;
      issues.push(`Не заполнено: ${label}`);
    }
  });

  document.querySelectorAll('.dimension-field').forEach(el => {
    if (!el.value.trim()) issues.push(`Не заполнен параметр контекста: ${el.dataset.dimKey}`);
  });

  if (!issues.length) {
    container.innerHTML = `<div class="badge badge-success" style="font-size:13px;padding:8px 14px;">✅ Все обязательные поля заполнены</div>`;
  } else {
    container.innerHTML = `<ul style="margin:0;padding-left:20px;color:var(--danger);">${issues.map(i => `<li>${i}</li>`).join('')}</ul>`;
  }
  updateSaveBtn();
  return issues.length === 0;
}

function updateSaveBtn() {
  const btn = document.getElementById('saveBtn');
  if (!btn) return;
  const ok = validateStepSilent();
  btn.disabled = !ok;
  const status = document.getElementById('saveStatus');
  if (status) {
    status.textContent = ok ? 'Готов к сохранению' : 'Есть незаполненные поля';
    status.className = 'save-status ' + (ok ? 'ok' : 'err');
  }
}

function validateStepSilent() {
  const req = ['sampleNumber','samplePlace','materialSelect','standardSelect','methodSelect','labName','operator'];
  for (const id of req) {
    const el = document.getElementById(id);
    if (!el || !String(el.value || '').trim()) return false;
  }
  for (const el of document.querySelectorAll('.dimension-field')) {
    if (!el.value.trim()) return false;
  }
  if (currentMethod) {
    if (currentMethod.formula_expr) {
      for (const inp of document.querySelectorAll('.method-input')) {
        if (!inp.value.trim()) return false;
      }
    } else {
      const mv = document.getElementById('manualValue');
      if (!mv || !mv.value.trim()) return false;
    }
  }
  return true;
}

// === СВОДКА (шаг 4) ===
function renderSummary() {
  const c = document.getElementById('summaryContainer');
  if (!c) return;
  const sample = {
    'Материал': document.querySelector('#materialSelect option:checked')?.textContent || '—',
    'Номер пробы': document.getElementById('sampleNumber')?.value || '—',
    'Место отбора': document.getElementById('samplePlace')?.value || '—',
    'Дата отбора': document.getElementById('collectionDate')?.value || '—',
    'Тип смеси': document.getElementById('mixType')?.value || '—',
    'Рецепт №': document.getElementById('recipeNumber')?.value || '—',
    'Объект': document.getElementById('objectName')?.value || '—',
    'Стандарт': document.querySelector('#standardSelect option:checked')?.textContent || '—',
    'Метод': document.querySelector('#methodSelect option:checked')?.textContent || '—',
    'Лаборатория': document.getElementById('labName')?.value || '—',
    'Оператор': document.getElementById('operator')?.value || '—',
    'Ответственный': document.getElementById('responsibleName')?.value || '—',
  };
  c.innerHTML = Object.entries(sample).map(([k, v]) => `
    <div class="info-item">
      <span class="info-label">${k}</span>
      <span class="info-value">${escapeHtml(String(v))}</span>
    </div>
  `).join('');
}

// === CASCADING SELECTS ===
function setupCascadingSelects() {
  const matSel = document.getElementById('materialSelect');
  const stdSel = document.getElementById('standardSelect');
  const mthSel = document.getElementById('methodSelect');
  if (!matSel || !stdSel || !mthSel) return;

  matSel.addEventListener('change', async (e) => {
    const matId = e.target.value;
    stdSel.value = ''; mthSel.value = '';
    mthSel.innerHTML = '<option value="">-- Выберите стандарт --</option>';
    mthSel.disabled = true;
    stdSel.disabled = true;
    document.getElementById('methodDetails').innerHTML = '';
    currentMethod = null;
    standardDimensions = [];
    document.getElementById('dimensionsContainer').innerHTML = '';
    document.getElementById('dimensionsCard').style.display = 'none';
    updateSaveBtn();

    if (!matId) { stdSel.innerHTML = '<option value="">-- Выберите материал --</option>'; return; }

    stdSel.innerHTML = '<option value="">⏳ Загрузка...</option>';
    try {
      standards = await api.getStandardsByMaterial(matId);
      stdSel.innerHTML = '<option value="">-- Выберите стандарт --</option>';
      if (!standards?.length) {
        stdSel.innerHTML += '<option disabled>⚠️ Нет стандартов</option>';
        return;
      }
      standards.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.id; opt.textContent = s.name;
        stdSel.appendChild(opt);
      });
      stdSel.disabled = false;
    } catch (err) {
      stdSel.innerHTML = '<option value="">❌ Ошибка</option>';
      showToast('Не удалось загрузить стандарты', true);
    }
  });

  stdSel.addEventListener('change', async (e) => {
    const stdId = e.target.value;
    mthSel.value = '';
    document.getElementById('methodDetails').innerHTML = '';
    currentMethod = null;
    updateSaveBtn();

    if (!stdId) {
      mthSel.disabled = true;
      mthSel.innerHTML = '<option value="">-- Выберите стандарт --</option>';
      standardDimensions = [];
      document.getElementById('dimensionsCard').style.display = 'none';
      return;
    }

    mthSel.disabled = false;
    mthSel.innerHTML = '<option value="">-- Загрузка... --</option>';
    try {
      const [m, d] = await Promise.all([
        api.getMethodsByStandard(stdId),
        api.getStandardDimensions(stdId)
      ]);
      methods = m || [];
      mthSel.innerHTML = '<option value="">-- Выберите метод --</option>';
      methods.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.name}${m.unit ? ` (${m.unit})` : ''}`;
        mthSel.appendChild(opt);
      });
      standardDimensions = d || [];
      renderDimensions(standardDimensions);
    } catch (err) {
      mthSel.innerHTML = '<option value="">❌ Ошибка</option>';
      showToast('Не удалось загрузить методы/измерения', true);
    }
  });

  mthSel.addEventListener('change', async (e) => {
    const methodId = e.target.value;
    document.getElementById('methodDetails').innerHTML = '';
    currentMethod = null;
    updateSaveBtn();
    if (!methodId) return;

    try {
      const full = await api.getMethodDetails(methodId);
      currentMethod = { ...full.method, inputs: full.inputs, limits: full.limits };
      renderMethodDetails(full);
    } catch (err) {
      showToast('Ошибка загрузки метода', true);
    }
  });
}

function renderDimensions(dims) {
  const card = document.getElementById('dimensionsCard');
  const container = document.getElementById('dimensionsContainer');
  if (!dims?.length) { card.style.display = 'none'; container.innerHTML = ''; return; }
  card.style.display = 'block';

  container.innerHTML = `<div class="form-row-2">${dims.map(dim => `
    <div class="form-group">
      <label>${dim.label} <span class="required">*</span></label>
      ${dim.possible_values?.length
        ? `<select class="dimension-field" data-dim-key="${dim.key_name}">
             <option value="">-- Выберите --</option>
             ${dim.possible_values.map(v => `<option value="${v}">${v}</option>`).join('')}
           </select>`
        : `<input type="text" class="dimension-field" data-dim-key="${dim.key_name}" placeholder="Введите ${dim.label.toLowerCase()}">`}
      ${dim.description ? `<div class="hint">${dim.description}</div>` : ''}
    </div>
  `).join('')}</div>`;
}

function renderMethodDetails(full) {
  const method = full.method;
  const container = document.getElementById('methodDetails');
  const isCalc = method.formula_expr && full.inputs?.length;

  let html = `<div class="card" style="margin-top:16px; background:var(--bg);">
    <h4 class="card-title">${method.name} ${method.unit ? `(${method.unit})` : ''}</h4>`;

  if (isCalc) {
    html += `<div class="form-row-2">`;
    full.inputs.forEach(inp => {
      html += `<div class="form-group">
        <label>${inp.label} ${inp.unit ? `(${inp.unit})` : ''} ${inp.is_required ? '<span class="required">*</span>' : ''}</label>
        <input type="number" step="any" data-param="${inp.param_key}" class="method-input" placeholder="0.00">
      </div>`;
    });
    html += `</div>`;
    html += `<div class="hint text-muted small">Формула: <code>${escapeHtml(method.formula_expr)}</code></div>`;
    html += `<div id="calcResult" class="mt-2" style="font-weight:700;color:var(--primary);"></div>`;
  } else {
    html += `<div class="form-group">
      <label>Результат ${method.unit ? `(${method.unit})` : ''} <span class="required">*</span></label>
      <input type="number" step="any" id="manualValue" class="method-input">
    </div>`;
  }

  html += `<div class="form-group" style="margin-top:16px;">
    <label>Заметка к результату</label>
    <textarea id="resultNote" rows="2" placeholder="Необязательно"></textarea>
  </div></div>`;

  container.innerHTML = html;

  if (isCalc) {
    document.querySelectorAll('.method-input').forEach(inp => {
      inp.addEventListener('input', calculatePreview);
    });
  }
}

function calculatePreview() {
  if (!currentMethod?.formula_expr) return;
  const params = {};
  let allFilled = true;
  currentMethod.inputs.forEach(inp => {
    const el = document.querySelector(`[data-param="${inp.param_key}"]`);
    const val = el?.value;
    if (val) params[inp.param_key] = parseFloat(val);
    else if (inp.is_required) allFilled = false;
  });
  const resEl = document.getElementById('calcResult');
  if (!allFilled) { if (resEl) resEl.textContent = ''; return; }
  try {
    let expr = currentMethod.formula_expr;
    for (const [k, v] of Object.entries(params)) {
      expr = expr.replace(new RegExp(`\\b${k}\\b`, 'g'), v);
    }
    if (/^[\d\s+\-*/.()]+$/.test(expr)) {
      const result = Function('"use strict"; return (' + expr + ')')();
      const rounded = Math.round(result * 100) / 100;
      if (resEl) resEl.textContent = `Расчёт: ${rounded} ${currentMethod.unit || ''}`;
    }
  } catch (e) { /* silent */ }
}

// === SIEVE / MIX ROWS ===
window.addSieveRow = function () {
  const tbody = document.getElementById('sieveTbody');
  if (!tbody) return;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="number" step="0.01" class="sieve-size" placeholder="22.4"></td>
    <td><input type="number" step="0.01" class="sieve-passing" placeholder="100"></td>
    <td><input type="number" step="0.01" class="sieve-retained" placeholder=""></td>
    <td><button type="button" class="btn btn-small btn-danger" onclick="this.closest('tr').remove()">✕</button></td>
  `;
  tbody.appendChild(tr);
  sieveRowCounter++;
};

window.addMixRow = function () {
  const tbody = document.getElementById('mixTbody');
  if (!tbody) return;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="text" class="mix-name" placeholder="Щебень 8-16"></td>
    <td><input type="number" step="0.01" class="mix-content" placeholder="37.0"></td>
    <td><input type="number" step="0.01" class="mix-content100" placeholder="34.98"></td>
    <td><input type="number" step="0.01" class="mix-dosage" placeholder="350"></td>
    <td><input type="checkbox" class="mix-is-additive"></td>
    <td><input type="text" class="mix-additive-type" placeholder="ПАВ"></td>
    <td><input type="text" class="mix-additive-name" placeholder="ДАД-1С"></td>
    <td><input type="number" step="0.01" class="mix-additive-pct" placeholder="0.8"></td>
    <td><button type="button" class="btn btn-small btn-danger" onclick="this.closest('tr').remove()">✕</button></td>
  `;
  tbody.appendChild(tr);
  mixRowCounter++;
};

function collectSieveAnalyses() {
  const rows = [];
  document.querySelectorAll('#sieveTbody tr').forEach((tr, idx) => {
    const size = parseFloat(tr.querySelector('.sieve-size')?.value);
    const passing = parseFloat(tr.querySelector('.sieve-passing')?.value);
    if (isNaN(size) || isNaN(passing)) return;
    const retained = tr.querySelector('.sieve-retained')?.value;
    rows.push({
      sieve_size_mm: size,
      passing_pct: passing,
      retained_pct: retained !== '' ? parseFloat(retained) : null,
      sort_order: idx
    });
  });
  return rows;
}

function collectMixComponents() {
  const rows = [];
  document.querySelectorAll('#mixTbody tr').forEach((tr, idx) => {
    const name = tr.querySelector('.mix-name')?.value.trim();
    if (!name) return;
    const num = s => { const v = tr.querySelector(s)?.value; return v !== '' ? parseFloat(v) : null; };
    rows.push({
      material_id: null,
      material_name: name,
      content_pct: num('.mix-content'),
      content_pct_100: num('.mix-content100'),
      dosage_per_1000g: num('.mix-dosage'),
      is_additive: !!tr.querySelector('.mix-is-additive')?.checked,
      additive_type: tr.querySelector('.mix-additive-type')?.value.trim() || '',
      additive_name: tr.querySelector('.mix-additive-name')?.value.trim() || '',
      additive_pct_in_binder: num('.mix-additive-pct'),
      sort_order: idx
    });
  });
  return rows;
}

// === LOADERS ===
async function loadMaterials() {
  const sel = document.getElementById('materialSelect');
  if (!sel) {
    console.warn('materialSelect не найден');
    return;
  }
  try {
    const data = await api.getMaterials();
    const list = Array.isArray(data) ? data : (data?.items || []);
    sel.innerHTML = '<option value="">-- Выберите материал --</option>';
    list.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id; opt.textContent = m.name;
      sel.appendChild(opt);
    });
    if (!list.length) {
      sel.innerHTML = '<option value="">-- Нет материалов --</option>';
    }
  } catch (e) {
    console.error('loadMaterials error:', e);
    sel.innerHTML = '<option value="">❌ Ошибка загрузки</option>';
  }
}

async function loadGroups() {
  const sel = document.getElementById('groupSelect');
  if (!sel) return;
  try {
    const res = await api.getGroups('limit=100&offset=0');
    const list = res.items || [];
    sel.innerHTML = '<option value="">-- Без группы --</option>';
    list.forEach(g => {
      const opt = document.createElement('option');
      opt.value = g.id; opt.textContent = g.name;
      sel.appendChild(opt);
    });
  } catch (e) { /* silent */ }
}

// === SAVE ===
async function saveProtocol() {
  if (!validateAll()) { showToast('Исправьте ошибки перед сохранением', true); return; }

  const contextParams = {};
  document.querySelectorAll('.dimension-field').forEach(el => {
    if (el.value.trim()) contextParams[el.dataset.dimKey] = el.value.trim();
  });

  const sample = {
    sample_number: document.getElementById('sampleNumber').value.trim(),
    material_id: document.getElementById('materialSelect').value,
    collection_place: document.getElementById('samplePlace').value.trim(),
    collection_date: document.getElementById('collectionDate').value
      ? new Date(document.getElementById('collectionDate').value + 'T00:00:00Z').toISOString()
      : null,
    context_params: contextParams,
    note: document.getElementById('sampleNote').value.trim(),

    mix_type: document.getElementById('mixType').value.trim(),
    recipe_number: document.getElementById('recipeNumber').value.trim(),
    object_name: document.getElementById('objectName').value.trim(),
    standard_code: document.getElementById('standardCode').value.trim(),

    length_mm: numOrNull('lengthMM'),
    width_mm: numOrNull('widthMM'),
    height_mm: numOrNull('heightMM'),
    weight_grams: numOrNull('weightGrams'),
    shape: document.getElementById('shape').value || '',
    color: document.getElementById('color').value.trim(),
    batch_number: document.getElementById('batchNumber').value.trim(),
    manufacturer: document.getElementById('manufacturer').value.trim(),
    photo_url: document.getElementById('photoURL').value.trim(),

    sieve_analyses: collectSieveAnalyses(),
    mix_components: collectMixComponents()
  };

  const rawInputs = {};
  if (currentMethod?.formula_expr) {
    currentMethod.inputs.forEach(inp => {
      const el = document.querySelector(`[data-param="${inp.param_key}"]`);
      if (el) rawInputs[inp.param_key] = el.value;
    });
  } else {
    rawInputs.value = document.getElementById('manualValue')?.value || '';
  }

  const payload = {
    group_id: document.getElementById('groupSelect').value || null,
    sample,
    lab_name: document.getElementById('labName').value.trim(),
    operator_name: document.getElementById('operator').value.trim(),
    responsible_person_name: document.getElementById('responsibleName').value.trim() || null,
    note: document.getElementById('protocolNote').value.trim(),
    results: [{
      method_id: currentMethod.id,
      raw_inputs: rawInputs,
      note: document.getElementById('resultNote')?.value?.trim() || ''
    }]
  };

  const btn = document.getElementById('saveBtn');
  btn.disabled = true;
  btn.textContent = 'Сохранение...';
  try {
    await api.createProtocol(payload);
    showToast('Протокол сохранён', false);
    setTimeout(() => window.location.href = '/protocols.html', 600);
  } catch (e) {
    showToast(e.message || 'Ошибка сохранения', true);
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 Сохранить протокол';
  }
}

function numOrNull(id) {
  const v = document.getElementById(id)?.value;
  return v ? parseFloat(v) : null;
}

function escapeHtml(t) {
  const d = document.createElement('div');
  d.textContent = t == null ? '' : String(t);
  return d.innerHTML;
}