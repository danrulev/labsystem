import { api } from './api.js';
import { showToast, setLoading } from './utils.js';
import { initNavigation } from './navigation.js';
import { auth } from './auth.js';

let allSamples = [];
let materials = [];
let groups = [];

document.addEventListener('DOMContentLoaded', async () => {
  if (!(await auth.init())) return;
  initNavigation();
  setupFormListeners();
  setupTabs();
  await Promise.all([loadMaterials(), loadGroups()]);
  await loadSamples();
});

function setupTabs() {
  document.querySelectorAll('#sampleTabs .tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const n = tab.dataset.tab;
      document.querySelectorAll('#sampleTabs .tab').forEach(t => t.classList.toggle('active', t === tab));
      document.querySelectorAll('#sampleModal .tab-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === n));
    });
  });
}

function setupFormListeners() {
  const form = document.getElementById('sampleForm');
  if (form) form.addEventListener('submit', handleFormSubmit);
}

// === ЗАГРУЗКА ===
async function loadMaterials() {
  const sel = document.getElementById('materialSelect');
  const filterSel = document.getElementById('filterMaterial');
  try {
    const data = await api.getMaterials();
    materials = Array.isArray(data) ? data : (data?.items || []);
    if (sel) {
      sel.innerHTML = '<option value="">-- Выберите материал --</option>';
      materials.forEach(m => sel.innerHTML += `<option value="${m.id}">${m.name || '—'}</option>`);
    }
    if (filterSel) {
      filterSel.innerHTML = '<option value="">Все материалы</option>';
      materials.forEach(m => filterSel.innerHTML += `<option value="${m.id}">${m.name || '—'}</option>`);
    }
  } catch (e) {
    console.error('Load materials error:', e);
  }
}

async function loadGroups() {
  const sel = document.getElementById('groupSelect');
  const filterSel = document.getElementById('filterGroup');
  try {
    const res = await api.getGroups('limit=200&offset=0');
    groups = res.items || [];
    if (sel) {
      sel.innerHTML = '<option value="">-- Без группы --</option>';
      groups.forEach(g => sel.innerHTML += `<option value="${g.id}">${g.name}</option>`);
    }
    if (filterSel) {
      filterSel.innerHTML = '<option value="">Все группы</option>';
      groups.forEach(g => filterSel.innerHTML += `<option value="${g.id}">${g.name}</option>`);
    }
  } catch (e) {
    console.error('Load groups error:', e);
  }
}

async function loadSamples() {
  const container = document.getElementById('samplesContainer');
  if (!container) return;
  container.innerHTML = '<div class="text-muted">Загрузка...</div>';
  try {
    const filterGroup = document.getElementById('filterGroup')?.value || '';
    const filterMaterial = document.getElementById('filterMaterial')?.value || '';

    const params = new URLSearchParams();
    params.set('limit', '200');
    params.set('offset', '0');
    if (filterGroup) params.set('group_id', filterGroup);
    if (filterMaterial) params.set('material_id', filterMaterial);

    const res = await api.request(`/sample?${params.toString()}`);
    allSamples = res.items || (Array.isArray(res) ? res : []);
    renderSamples(allSamples);
  } catch (e) {
    console.error('Load samples error:', e);
    container.innerHTML = '<div class="text-danger">Ошибка загрузки образцов</div>';
  }
}

function renderSamples(samples) {
  const container = document.getElementById('samplesContainer');
  if (!samples.length) {
    container.innerHTML = '<div class="text-muted">Нет образцов</div>';
    return;
  }
  container.innerHTML = samples.map(s => {
    const mat = materials.find(m => m.id === s.material_id);
    const grp = groups.find(g => g.id === s.group_id);
    return `
      <div class="card">
        <div class="flex justify-between items-center mb-2">
          <strong>${escapeHtml(s.sample_number || s.id.substring(0,8))}</strong>
          <span class="badge badge-info">${escapeHtml(mat?.name || '—')}</span>
        </div>
        <div class="text-muted small">${escapeHtml(s.collection_place || '—')}</div>
        <div class="text-muted small">Группа: ${escapeHtml(grp?.name || '—')}</div>
        <div class="flex gap-2 mt-3">
          <button class="btn btn-small btn-secondary" onclick="openEditModal('${s.id}')">✏️</button>
          <button class="btn btn-small btn-danger" onclick="deleteSample('${s.id}')">🗑️</button>
        </div>
      </div>`;
  }).join('');
}

// === МОДАЛКА ===
window.openCreateModal = function() {
  document.getElementById('modalTitle').textContent = 'Новый образец';
  document.getElementById('sampleForm').reset();
  document.getElementById('sampleId').value = '';
  document.getElementById('sieveTbody').innerHTML = '';
  document.getElementById('mixTbody').innerHTML = '';
  addSieveRow();
  addMixRow();
  document.querySelectorAll('#sampleTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === '1'));
  document.querySelectorAll('#sampleModal .tab-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === '1'));
  document.getElementById('sampleModal').classList.add('active');
};

window.openEditModal = async function(id) {
  try {
    const full = await api.getSampleFull(id);
    const s = full.sample || full;
    document.getElementById('modalTitle').textContent = 'Редактирование образца';
    document.getElementById('sampleId').value = id;
    document.getElementById('sampleNumber').value = s.sample_number || '';
    document.getElementById('materialSelect').value = s.material_id || '';
    document.getElementById('groupSelect').value = s.group_id || '';
    document.getElementById('collectionPlace').value = s.collection_place || '';
    document.getElementById('collectionDate').value = s.collection_date ? new Date(s.collection_date).toISOString().split('T')[0] : '';
    document.getElementById('note').value = s.note || '';
    document.getElementById('mixType').value = s.mix_type || '';
    document.getElementById('recipeNumber').value = s.recipe_number || '';
    document.getElementById('objectName').value = s.object_name || '';
    document.getElementById('standardCode').value = s.standard_code || '';
    document.getElementById('lengthMM').value = s.length_mm ?? '';
    document.getElementById('widthMM').value = s.width_mm ?? '';
    document.getElementById('heightMM').value = s.height_mm ?? '';
    document.getElementById('weightGrams').value = s.weight_grams ?? '';
    document.getElementById('shape').value = s.shape || '';
    document.getElementById('color').value = s.color || '';
    document.getElementById('batchNumber').value = s.batch_number || '';
    document.getElementById('manufacturer').value = s.manufacturer || '';
    document.getElementById('photoURL').value = s.photo_url || '';

    // Сита
    const sieveTbody = document.getElementById('sieveTbody');
    sieveTbody.innerHTML = '';
    (full.sieve_analyses || []).forEach(sa => {
      addSieveRow(sa);
    });
    if (!sieveTbody.children.length) addSieveRow();

    // Смеси
    const mixTbody = document.getElementById('mixTbody');
    mixTbody.innerHTML = '';
    (full.mix_components || []).forEach(mc => addMixRow(mc));
    if (!mixTbody.children.length) addMixRow();

    document.getElementById('sampleModal').classList.add('active');
  } catch (e) {
    console.error('openEditModal error:', e);
    showToast('Ошибка загрузки образца', true);
  }
};

window.closeModal = function() {
  document.getElementById('sampleModal').classList.remove('active');
};

// === СОХРАНЕНИЕ ===
async function handleFormSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('sampleId').value;
  const payload = {
    sample_number: document.getElementById('sampleNumber').value.trim(),
    material_id: document.getElementById('materialSelect').value,
    group_id: document.getElementById('groupSelect').value || null,
    collection_place: document.getElementById('collectionPlace').value.trim(),
    collection_date: document.getElementById('collectionDate').value
      ? new Date(document.getElementById('collectionDate').value + 'T00:00:00Z').toISOString()
      : null,
    note: document.getElementById('note').value.trim(),
    mix_type: document.getElementById('mixType').value.trim(),
    recipe_number: document.getElementById('recipeNumber').value.trim(),
    object_name: document.getElementById('objectName').value.trim(),
    standard_code: document.getElementById('standardCode').value.trim(),
    length_mm: numOrNull('lengthMM'),
    width_mm: numOrNull('widthMM'),
    height_mm: numOrNull('heightMM'),
    weight_grams: numOrNull('weightGrams'),
    shape: document.getElementById('shape').value,
    color: document.getElementById('color').value.trim(),
    batch_number: document.getElementById('batchNumber').value.trim(),
    manufacturer: document.getElementById('manufacturer').value.trim(),
    photo_url: document.getElementById('photoURL').value.trim(),
    sieve_analyses: collectSieveAnalyses(),
    mix_components: collectMixComponents()
  };

  if (!payload.sample_number || !payload.material_id) {
    showToast('Заполните номер и материал', true);
    return;
  }

  try {
    if (id) await api.updateSample(id, payload);
    else await api.createSample(payload);
    showToast(id ? 'Образец обновлён' : 'Образец создан');
    closeModal();
    loadSamples();
  } catch (e) {
    console.error('Save sample error:', e);
    showToast('Ошибка сохранения: ' + e.message, true);
  }
}

// === ДИНАМИЧЕСКИЕ СТРОКИ ===
window.addSieveRow = function(data = {}) {
  const tbody = document.getElementById('sieveTbody');
  if (!tbody) return;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="number" step="0.01" class="sieve-size" value="${data.sieve_size_mm ?? ''}"></td>
    <td><input type="number" step="0.01" class="sieve-passing" value="${data.passing_pct ?? ''}"></td>
    <td><input type="number" step="0.01" class="sieve-retained" value="${data.retained_pct ?? ''}"></td>
    <td><button type="button" class="btn btn-small btn-danger" onclick="this.closest('tr').remove()">✕</button></td>
  `;
  tbody.appendChild(tr);
};

window.addMixRow = function(data = {}) {
  const tbody = document.getElementById('mixTbody');
  if (!tbody) return;
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="text" class="mix-name" value="${escapeAttr(data.material_name || '')}"></td>
    <td><input type="number" step="0.01" class="mix-content" value="${data.content_pct ?? ''}"></td>
    <td><input type="number" step="0.01" class="mix-content100" value="${data.content_pct_100 ?? ''}"></td>
    <td><input type="number" step="0.01" class="mix-dosage" value="${data.dosage_per_1000g ?? ''}"></td>
    <td><input type="checkbox" class="mix-is-additive" ${data.is_additive ? 'checked' : ''}></td>
    <td><input type="text" class="mix-additive-type" value="${escapeAttr(data.additive_type || '')}"></td>
    <td><input type="text" class="mix-additive-name" value="${escapeAttr(data.additive_name || '')}"></td>
    <td><input type="number" step="0.01" class="mix-additive-pct" value="${data.additive_pct_in_binder ?? ''}"></td>
    <td><button type="button" class="btn btn-small btn-danger" onclick="this.closest('tr').remove()">✕</button></td>
  `;
  tbody.appendChild(tr);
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

// === ФИЛЬТРЫ ===
window.applyFilters = function() { loadSamples(); };
window.resetFilters = function() {
  document.getElementById('filterGroup').value = '';
  document.getElementById('filterMaterial').value = '';
  loadSamples();
};

// === УДАЛЕНИЕ ===
window.deleteSample = async function(id) {
  if (!confirm('Удалить образец?')) return;
  try {
    await api.deleteSample(id);
    showToast('Образец удалён');
    loadSamples();
  } catch (e) {
    console.error('deleteSample error:', e);
    showToast('Ошибка удаления', true);
  }
};

// === УТИЛИТЫ ===
function numOrNull(id) {
  const v = document.getElementById(id)?.value;
  return v ? parseFloat(v) : null;
}

function escapeHtml(text) {
  if (!text) return '';
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

function escapeAttr(text) {
  return String(text).replace(/"/g, '&quot;').replace(/</g, '&lt;');
}