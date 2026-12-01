import { api } from './api.js';
import { showToast, setLoading } from './utils.js';
import { initNavigation } from './navigation.js';

// === STATE ===
let allSamples = [];
let materials = [];
let groups = [];

// Счётчики для динамических таблиц
let sieveRowCounter = 0;
let mixRowCounter = 0;

// === INIT ===
document.addEventListener('DOMContentLoaded', async () => {
  console.log('🚀 Samples page loaded');

  initNavigation();
  setupFormListeners();
});

function setupFormListeners() {
  const form = document.getElementById('sampleForm');
  if (form) {
    form.addEventListener('submit', handleFormSubmit);
  }
}

// === LOADERS ===

async function loadMaterials() {
  const sel = document.getElementById('materialSelect');
  const filterSel = document.getElementById('filterMaterial');
  if (!sel && !filterSel) return;

  try {
    const data = await api.getMaterials();
    materials = Array.isArray(data) ? data : (data?.items || []);

    if (sel) {
      sel.innerHTML = '<option value="">-- Выберите материал --</option>';
      materials.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.name || 'Без названия';
        sel.appendChild(opt);
      });
    }

    if (filterSel) {
      filterSel.innerHTML = '<option value="">Все материалы</option>';
      materials.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.name || 'Без названия';
        filterSel.appendChild(opt);
      });
    }

    console.log(`✅ Loaded ${materials.length} materials`);
  } catch (err) {
    console.error('❌ Failed to load materials:', err);
    showToast('Не удалось загрузить материалы', true);
  }
}

async function loadGroups() {
  const sel = document.getElementById('groupSelect');
  const filterSel = document.getElementById('filterGroup');
  if (!sel && !filterSel) return;

  try {
    const res = await api.getGroups('limit=100&offset=0');
    groups = res.items || (Array.isArray(res) ? res : []);

    if (sel) {
      sel.innerHTML = '<option value="">-- Без группы --</option>';
      groups.forEach(g => {
        const opt = document.createElement('option');
        opt.value = g.id;
        opt.textContent = g.name;
        sel.appendChild(opt);
      });
    }

    if (filterSel) {
      filterSel.innerHTML = '<option value="">Все группы</option>';
      groups.forEach(g => {
        const opt = document.createElement('option');
        opt.value = g.id;
        opt.textContent = g.name;
        filterSel.appendChild(opt);
      });
    }

    console.log(`✅ Loaded ${groups.length} groups`);
  } catch (err) {
    console.error('❌ Failed to load groups', err);
  }
}

async function loadSamples(groupFilter = '', materialFilter = '') {
  const container = document.getElementById('samplesContainer');
  if (!container) return;

  container.innerHTML = '<div class="text-muted">Загрузка образцов...</div>';

  try {
    let samples = [];

    if (groupFilter) {
      samples = await api.getSamplesByGroup(groupFilter);
    } else {
      if (groups.length > 0) {
        for (const group of groups.slice(0, 10)) {
          const groupSamples = await api.getSamplesByGroup(group.id);
          samples = samples.concat(groupSamples || []);
        }
      }
    }

    if (materialFilter) {
      samples = samples.filter(s => s.material_id === materialFilter);
    }

    allSamples = samples;

    if (!samples || samples.length === 0) {
      container.innerHTML = '<div class="text-muted">Нет доступных образцов</div>';
      return;
    }

    renderSamples(samples);
    console.log(`✅ Rendered ${samples.length} samples`);
  } catch (err) {
    console.error('❌ Failed to load samples:', err);
    container.innerHTML = '<div class="text-danger">Ошибка загрузки образцов</div>';
    showToast('Не удалось загрузить образцы', true);
  }
}

// === RENDER ===

function renderSamples(samples) {
  const container = document.getElementById('samplesContainer');
  if (!container) return;

  let html = '';
  samples.forEach(sample => {
    const material = materials.find(m => m.id === sample.material_id);
    const group = groups.find(g => g.id === sample.group_id);

    html += `
      <div class="sample-card">
        <div class="sample-header">
          <div>
            <div class="sample-number">${escapeHtml(sample.sample_number)}</div>
            <div class="text-muted small">${material ? escapeHtml(material.name) : 'Неизвестный материал'}</div>
          </div>
          <div class="sample-actions">
            <button class="btn btn-sm btn-secondary" onclick="editSample('${sample.id}')">✏️</button>
            <button class="btn btn-sm btn-danger" onclick="deleteSample('${sample.id}')">🗑️</button>
          </div>
        </div>

        ${sample.photo_url ? `<img src="${escapeHtml(sample.photo_url)}" alt="Фото образца" class="sample-photo-preview mb-3">` : ''}

        <div class="sample-details-grid">
          ${sample.collection_place ? `
            <div class="detail-item">
              <div class="detail-label">Место отбора</div>
              <div class="detail-value">${escapeHtml(sample.collection_place)}</div>
            </div>
          ` : ''}

          ${sample.length_mm != null ? `
            <div class="detail-item">
              <div class="detail-label">Длина</div>
              <div class="detail-value">${sample.length_mm} мм</div>
            </div>
          ` : ''}

          ${sample.width_mm != null ? `
            <div class="detail-item">
              <div class="detail-label">Ширина</div>
              <div class="detail-value">${sample.width_mm} мм</div>
            </div>
          ` : ''}

          ${sample.height_mm != null ? `
            <div class="detail-item">
              <div class="detail-label">Высота</div>
              <div class="detail-value">${sample.height_mm} мм</div>
            </div>
          ` : ''}

          ${sample.weight_grams != null ? `
            <div class="detail-item">
              <div class="detail-label">Вес</div>
              <div class="detail-value">${sample.weight_grams} г</div>
            </div>
          ` : ''}

          ${sample.shape ? `
            <div class="detail-item">
              <div class="detail-label">Форма</div>
              <div class="detail-value">${translateShape(sample.shape)}</div>
            </div>
          ` : ''}

          ${sample.color ? `
            <div class="detail-item">
              <div class="detail-label">Цвет</div>
              <div class="detail-value">${escapeHtml(sample.color)}</div>
            </div>
          ` : ''}

          ${sample.batch_number ? `
            <div class="detail-item">
              <div class="detail-label">Партия</div>
              <div class="detail-value">${escapeHtml(sample.batch_number)}</div>
            </div>
          ` : ''}

          ${sample.manufacturer ? `
            <div class="detail-item">
              <div class="detail-label">Производитель</div>
              <div class="detail-value">${escapeHtml(sample.manufacturer)}</div>
            </div>
          ` : ''}

          ${sample.mix_type ? `
            <div class="detail-item">
              <div class="detail-label">Тип смеси</div>
              <div class="detail-value">${escapeHtml(sample.mix_type)}</div>
            </div>
          ` : ''}

          ${sample.recipe_number ? `
            <div class="detail-item">
              <div class="detail-label">Рецепт №</div>
              <div class="detail-value">${escapeHtml(sample.recipe_number)}</div>
            </div>
          ` : ''}

          ${sample.object_name ? `
            <div class="detail-item" style="grid-column: 1 / -1;">
              <div class="detail-label">Объект</div>
              <div class="detail-value">${escapeHtml(sample.object_name)}</div>
            </div>
          ` : ''}

          ${sample.standard_code ? `
            <div class="detail-item">
              <div class="detail-label">Стандарт</div>
              <div class="detail-value">${escapeHtml(sample.standard_code)}</div>
            </div>
          ` : ''}

          ${group ? `
            <div class="detail-item">
              <div class="detail-label">Группа</div>
              <div class="detail-value">${escapeHtml(group.name)}</div>
            </div>
          ` : ''}
        </div>

        ${sample.note ? `
          <div class="mt-3 p-2" style="background: var(--bg-secondary); border-radius: var(--radius-md);">
            <small class="text-muted">${escapeHtml(sample.note)}</small>
          </div>
        ` : ''}
      </div>
    `;
  });

  container.innerHTML = html;
}

// === HELPERS ===

function translateShape(shape) {
  const shapes = {
    'cube': 'Куб',
    'cylinder': 'Цилиндр',
    'prism': 'Призма',
    'sphere': 'Сфера',
    'irregular': 'Неправильная'
  };
  return shapes[shape] || shape;
}

function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}

// === DYNAMIC TABLE: SIEVE ===

window.addSieveRow = function () {
  const tbody = document.getElementById('sieveTbody');
  if (!tbody) return;
  sieveRowCounter++;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="number" step="0.01" class="sieve-size" placeholder="22.4"></td>
    <td><input type="number" step="0.01" class="sieve-passing" placeholder="100"></td>
    <td><input type="number" step="0.01" class="sieve-retained" placeholder=""></td>
    <td><button type="button" class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">✕</button></td>
  `;
  tbody.appendChild(tr);
};

function collectSieveAnalyses() {
  const tbody = document.getElementById('sieveTbody');
  if (!tbody) return [];
  const rows = [];
  tbody.querySelectorAll('tr').forEach((tr, idx) => {
    const size = parseFloat(tr.querySelector('.sieve-size')?.value);
    const passing = parseFloat(tr.querySelector('.sieve-passing')?.value);
    const retainedRaw = tr.querySelector('.sieve-retained')?.value;
    if (isNaN(size) || isNaN(passing)) return;
    rows.push({
      sieve_size_mm: size,
      passing_pct: passing,
      retained_pct: retainedRaw !== '' ? parseFloat(retainedRaw) : null,
      sort_order: idx
    });
  });
  return rows;
}

function renderSieveRows(items) {
  const tbody = document.getElementById('sieveTbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  sieveRowCounter = 0;
  (items || []).forEach(item => {
    window.addSieveRow();
    const tr = tbody.lastElementChild;
    if (!tr) return;
    tr.querySelector('.sieve-size').value = item.sieve_size_mm ?? '';
    tr.querySelector('.sieve-passing').value = item.passing_pct ?? '';
    tr.querySelector('.sieve-retained').value = item.retained_pct ?? '';
  });
}

// === DYNAMIC TABLE: MIX ===

window.addMixRow = function () {
  const tbody = document.getElementById('mixTbody');
  if (!tbody) return;
  mixRowCounter++;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="text" class="mix-name" placeholder="Щебень фр. 8-16"></td>
    <td><input type="number" step="0.01" class="mix-content" placeholder="37.0"></td>
    <td><input type="number" step="0.01" class="mix-content100" placeholder="34.98"></td>
    <td><input type="number" step="0.01" class="mix-dosage" placeholder="350"></td>
    <td><input type="checkbox" class="mix-is-additive"></td>
    <td><input type="text" class="mix-additive-type" placeholder="ПАВ"></td>
    <td><input type="text" class="mix-additive-name" placeholder="ДАД-1С"></td>
    <td><input type="number" step="0.01" class="mix-additive-pct" placeholder="0.8"></td>
    <td><button type="button" class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">✕</button></td>
  `;
  tbody.appendChild(tr);
};

function collectMixComponents() {
  const tbody = document.getElementById('mixTbody');
  if (!tbody) return [];
  const rows = [];
  tbody.querySelectorAll('tr').forEach((tr, idx) => {
    const name = tr.querySelector('.mix-name')?.value.trim();
    if (!name) return;
    const num = sel => {
      const v = tr.querySelector(sel)?.value;
      return v !== '' && v != null ? parseFloat(v) : null;
    };
    const isAdditive = tr.querySelector('.mix-is-additive')?.checked || false;
    rows.push({
      material_id: null,
      material_name: name,
      content_pct: num('.mix-content'),
      content_pct_100: num('.mix-content100'),
      dosage_per_1000g: num('.mix-dosage'),
      is_additive: isAdditive,
      additive_type: tr.querySelector('.mix-additive-type')?.value.trim() || '',
      additive_name: tr.querySelector('.mix-additive-name')?.value.trim() || '',
      additive_pct_in_binder: num('.mix-additive-pct'),
      sort_order: idx
    });
  });
  return rows;
}

function renderMixRows(items) {
  const tbody = document.getElementById('mixTbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  mixRowCounter = 0;
  (items || []).forEach(item => {
    window.addMixRow();
    const tr = tbody.lastElementChild;
    if (!tr) return;
    tr.querySelector('.mix-name').value = item.material_name || '';
    tr.querySelector('.mix-content').value = item.content_pct ?? '';
    tr.querySelector('.mix-content100').value = item.content_pct_100 ?? '';
    tr.querySelector('.mix-dosage').value = item.dosage_per_1000g ?? '';
    tr.querySelector('.mix-is-additive').checked = !!item.is_additive;
    tr.querySelector('.mix-additive-type').value = item.additive_type || '';
    tr.querySelector('.mix-additive-name').value = item.additive_name || '';
    tr.querySelector('.mix-additive-pct').value = item.additive_pct_in_binder ?? '';
  });
}

// === MODAL ===

window.openCreateModal = function () {
  document.getElementById('modalTitle').textContent = 'Новый образец';
  document.getElementById('sampleForm').reset();
  document.getElementById('sampleId').value = '';

  // Очистка коллекций
  const s = document.getElementById('sieveTbody'); if (s) s.innerHTML = '';
  const m = document.getElementById('mixTbody');   if (m) m.innerHTML = '';
  sieveRowCounter = 0;
  mixRowCounter = 0;

  // Сброс новых полей (на случай, если form.reset не всё подхватил)
  ['mixType', 'recipeNumber', 'objectName', 'standardCode'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  document.getElementById('sampleModal').classList.add('active');
};

window.closeModal = function () {
  document.getElementById('sampleModal').classList.remove('active');
};

window.editSample = async function (id) {
  try {
    const full = await api.getSampleFull(id);
    const sample = full.sample || {};
    if (!sample.id) {
      showToast('Образец не найден', true);
      return;
    }

    document.getElementById('modalTitle').textContent = 'Редактирование образца';
    document.getElementById('sampleId').value = sample.id;
    document.getElementById('sampleNumber').value = sample.sample_number || '';
    document.getElementById('materialSelect').value = sample.material_id || '';
    document.getElementById('groupSelect').value = sample.group_id || '';
    document.getElementById('collectionPlace').value = sample.collection_place || '';

    if (sample.collection_date) {
      const date = new Date(sample.collection_date);
      document.getElementById('collectionDate').value = date.toISOString().split('T')[0];
    } else {
      document.getElementById('collectionDate').value = '';
    }

    document.getElementById('lengthMM').value = sample.length_mm ?? '';
    document.getElementById('widthMM').value = sample.width_mm ?? '';
    document.getElementById('heightMM').value = sample.height_mm ?? '';
    document.getElementById('weightGrams').value = sample.weight_grams ?? '';
    document.getElementById('shape').value = sample.shape || '';
    document.getElementById('color').value = sample.color || '';
    document.getElementById('batchNumber').value = sample.batch_number || '';
    document.getElementById('manufacturer').value = sample.manufacturer || '';
    document.getElementById('photoURL').value = sample.photo_url || '';
    document.getElementById('note').value = sample.note || '';

    // 🔹 Новые поля: смесь / рецепт / объект / стандарт
    document.getElementById('mixType').value = sample.mix_type || '';
    document.getElementById('recipeNumber').value = sample.recipe_number || '';
    document.getElementById('objectName').value = sample.object_name || '';
    document.getElementById('standardCode').value = sample.standard_code || '';

    // 🔹 Коллекции
    renderSieveRows(full.sieve_analyses || []);
    renderMixRows(full.mix_components || []);

    document.getElementById('sampleModal').classList.add('active');
  } catch (err) {
    console.error('Failed to load sample:', err);
    showToast('Не удалось загрузить данные образца', true);
  }
};

// === FORM SUBMIT ===

async function handleFormSubmit(e) {
  e.preventDefault();

  const sampleId = document.getElementById('sampleId').value;
  const sampleNumber = document.getElementById('sampleNumber').value.trim();
  const materialId = document.getElementById('materialSelect').value;
  const groupId = document.getElementById('groupSelect').value;

  if (!sampleNumber || !materialId) {
    showToast('Заполните обязательные поля', true);
    return;
  }

  const collectionDateVal = document.getElementById('collectionDate').value;
  const collectionDate = collectionDateVal ? new Date(collectionDateVal + 'T00:00:00Z').toISOString() : null;

  const lengthMM = document.getElementById('lengthMM').value ? parseFloat(document.getElementById('lengthMM').value) : null;
  const widthMM = document.getElementById('widthMM').value ? parseFloat(document.getElementById('widthMM').value) : null;
  const heightMM = document.getElementById('heightMM').value ? parseFloat(document.getElementById('heightMM').value) : null;
  const weightGrams = document.getElementById('weightGrams').value ? parseFloat(document.getElementById('weightGrams').value) : null;

  const payload = {
    sample_number: sampleNumber,
    material_id: materialId,
    collection_place: document.getElementById('collectionPlace').value.trim(),
    collection_date: collectionDate,
    group_id: groupId || null,

    // 🔹 Новые поля
    mix_type: document.getElementById('mixType').value.trim(),
    recipe_number: document.getElementById('recipeNumber').value.trim(),
    object_name: document.getElementById('objectName').value.trim(),
    standard_code: document.getElementById('standardCode').value.trim(),

    // Расширенные поля
    length_mm: lengthMM,
    width_mm: widthMM,
    height_mm: heightMM,
    weight_grams: weightGrams,
    shape: document.getElementById('shape').value,
    color: document.getElementById('color').value.trim(),
    batch_number: document.getElementById('batchNumber').value.trim(),
    manufacturer: document.getElementById('manufacturer').value.trim(),
    photo_url: document.getElementById('photoURL').value.trim(),
    note: document.getElementById('note').value.trim(),

    // 🔹 Коллекции
    sieve_analyses: collectSieveAnalyses(),
    mix_components: collectMixComponents()
  };

  try {
    const btn = e.target.querySelector('button[type="submit"]');
    setLoading(btn, true);

    if (sampleId) {
      // Обновление
      await api.updateSample(sampleId, payload);
      showToast('Образец успешно обновлен');
    } else {
      // Создание: group_id обязателен на бэке для CreateSample
      if (!groupId) {
        showToast('Выберите группу для образца', true);
        setLoading(btn, false);
        return;
      }
      await api.createSample({ ...payload, group_id: groupId });
      showToast('Образец успешно создан');
    }

    closeModal();
    await loadSamples();
  } catch (err) {
    console.error('Save error:', err);
    showToast('Ошибка сохранения: ' + (err.message || 'Неизвестная ошибка'), true);
  } finally {
    const btn = e.target.querySelector('button[type="submit"]');
    setLoading(btn, false);
  }
}

// === DELETE ===

window.deleteSample = async function (id) {
  if (!confirm('Вы уверены, что хотите удалить этот образец?')) {
    return;
  }

  try {
    await api.deleteSample(id);
    showToast('Образец успешно удален');
    await loadSamples();
  } catch (err) {
    console.error('Delete error:', err);
    showToast('Ошибка удаления: ' + (err.message || 'Неизвестная ошибка'), true);
  }
};

// === FILTERS ===

window.applyFilters = function () {
  const groupFilter = document.getElementById('filterGroup').value;
  const materialFilter = document.getElementById('filterMaterial').value;
  loadSamples(groupFilter, materialFilter);
};

window.resetFilters = function () {
  document.getElementById('filterGroup').value = '';
  document.getElementById('filterMaterial').value = '';
  loadSamples();
};

// === GLOBAL EXPORTS ===

window.loadMaterials = loadMaterials;
window.loadGroups = loadGroups;
window.loadSamples = loadSamples;