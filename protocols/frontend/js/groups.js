// frontend/js/groups.js
import { api, downloadBlob } from './api.js';
import { formatDate, formatDateOnly, showToast, showConfirm } from './utils.js';

let materials = [];
let currentPage = 1;
const limit = 20;

// ✅ Устанавливаем ДО init, чтобы клик всегда работал
window.viewProtocol = async function(id) {
  try {
    const full = await api.getProtocolFull(id);
    renderProtocolModal(full);
    const modal = document.getElementById('viewModal');
    if (modal) modal.classList.add('active');
    const downloadBtn = document.getElementById('viewDownloadBtn');
    if (downloadBtn) downloadBtn.onclick = () => downloadPDF(id);
  } catch (e) {
    console.error('viewProtocol error:', e);
    showToast('Ошибка загрузки протокола: ' + (e.message || ''), true);
  }
};

window.closeViewModal = function() {
  const modal = document.getElementById('viewModal');
  if (modal) modal.classList.remove('active');
  ['viewNotes','viewInfo','viewResults','viewSieve','viewMix'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  });
};

window.downloadPDF = async function(id) {
  try {
    const blob = await api.downloadProtocolPDF(id);
    downloadBlob(blob, `protocol_${id}.pdf`);
    showToast('PDF скачан');
  } catch (e) {
    console.error('Download PDF error:', e);
    showToast('Ошибка скачивания PDF', true);
  }
};

// === Рендер модалки протокола ===
function renderProtocolModal(full) {
  const protocol = full.protocol || {};
  const sample = full.sample || {};
  const material = full.material || {};

  // Заметки
  const notesContainer = document.getElementById('viewNotes');
  if (notesContainer) {
    const pn = protocol.note;
    const sn = sample.note;
    let h = '';
    if (pn || sn) {
      h = '<div class="notes-grid">';
      if (pn) h += `<div class="note-block note-protocol"><span class="note-label">📝 Заметка к протоколу</span><div class="note-content">${escapeHtml(pn).replace(/\n/g,'<br>')}</div></div>`;
      if (sn) h += `<div class="note-block note-sample"><span class="note-label">📝 Заметка к пробе</span><div class="note-content">${escapeHtml(sn).replace(/\n/g,'<br>')}</div></div>`;
      h += '</div>';
    }
    notesContainer.innerHTML = h;
  }

  // Инфо
  const infoDiv = document.getElementById('viewInfo');
  if (infoDiv) {
    let html = `
      <div class="info-item"><span class="info-label">№ Протокола</span><span class="info-value">${escapeHtml(protocol.protocol_number || '—')}</span></div>
      <div class="info-item"><span class="info-label">Дата испытания</span><span class="info-value">${formatDateOnly(protocol.test_date || protocol.created_at)}</span></div>
      <div class="info-item"><span class="info-label">Лаборатория</span><span class="info-value">${escapeHtml(protocol.lab_name || '—')}</span></div>
      <div class="info-item"><span class="info-label">Оператор</span><span class="info-value">${escapeHtml(protocol.operator_name || '—')}</span></div>
      <div class="info-item"><span class="info-label">Материал</span><span class="info-value">${escapeHtml(material.name || '—')}${material.code ? ` (${escapeHtml(material.code)})` : ''}</span></div>
      <div class="info-item"><span class="info-label">Номер пробы</span><span class="info-value">${escapeHtml(sample.sample_number || '—')}</span></div>
      <div class="info-item"><span class="info-label">Место отбора</span><span class="info-value">${escapeHtml(sample.collection_place || '—')}</span></div>
      <div class="info-item"><span class="info-label">Дата отбора</span><span class="info-value">${formatDateOnly(sample.collection_date)}</span></div>
    `;

    const mixFields = [
      ['Тип смеси', sample.mix_type],
      ['Рецепт №', sample.recipe_number],
      ['Объект', sample.object_name],
      ['Стандарт', sample.standard_code],
    ].filter(([, v]) => v);
    if (mixFields.length) {
      html += `<div class="info-group-title" style="grid-column:1/-1;font-weight:700;margin-top:8px;">🏗️ Смесь и рецепт</div>`;
      for (const [l, v] of mixFields) {
        html += `<div class="info-item"><span class="info-label">${l}</span><span class="info-value">${escapeHtml(v)}</span></div>`;
      }
    }

    const sampleFields = [
      ['Длина', sample.length_mm != null ? sample.length_mm + ' мм' : null],
      ['Ширина', sample.width_mm != null ? sample.width_mm + ' мм' : null],
      ['Высота', sample.height_mm != null ? sample.height_mm + ' мм' : null],
      ['Вес', sample.weight_grams != null ? sample.weight_grams + ' г' : null],
      ['Форма', sample.shape ? translateShape(sample.shape) : null],
      ['Цвет', sample.color],
      ['Партия', sample.batch_number],
      ['Производитель', sample.manufacturer],
    ].filter(([, v]) => v != null && v !== '');
    if (sampleFields.length) {
      html += `<div class="info-group-title" style="grid-column:1/-1;font-weight:700;margin-top:8px;">📐 Параметры образца</div>`;
      for (const [l, v] of sampleFields) {
        html += `<div class="info-item"><span class="info-label">${l}</span><span class="info-value">${escapeHtml(v)}</span></div>`;
      }
    }

    if (sample.photo_url) {
      html += `<div class="info-item" style="grid-column:1/-1;"><span class="info-label">Фото</span><br><img src="${escapeHtml(sample.photo_url)}" style="max-width:300px;border-radius:var(--radius-md);"></div>`;
    }

    const ctx = sample.context_params || {};
    const ctxKeys = Object.keys(ctx).filter(k => ctx[k] !== '' && ctx[k] != null);
    if (ctxKeys.length) {
      html += `<div class="info-group-title" style="grid-column:1/-1;font-weight:700;margin-top:8px;">🧭 Параметры контекста</div>`;
      for (const k of ctxKeys) {
        html += `<div class="info-item"><span class="info-label">${escapeHtml(k)}</span><span class="info-value">${escapeHtml(ctx[k])}</span></div>`;
      }
    }

    infoDiv.innerHTML = html;
  }

  // Результаты
  const resultsDiv = document.getElementById('viewResults');
  if (resultsDiv) {
    resultsDiv.innerHTML = renderResults(full.results || []);
  }

  // Ситовой
  const sieveContainer = document.getElementById('viewSieve');
  if (sieveContainer) sieveContainer.innerHTML = renderSieve(full.sieve_analyses || []);

  // Состав
  const mixContainer = document.getElementById('viewMix');
  if (mixContainer) mixContainer.innerHTML = renderMix(full.mix_components || []);
}

function renderResults(results) {
  if (!results.length) return '<p class="text-muted">Нет данных</p>';
  let html = '<div class="table-wrap"><table><thead><tr><th>Метод</th><th>Значение</th><th>Норма</th><th>Статус</th><th>Заметка</th></tr></thead><tbody>';
  results.forEach((res, idx) => {
    const unit = res.method_unit || '';
    let norm = '—';
    if (res.limit_type === 'min' && res.min_value != null) norm = `≥ ${res.min_value} ${unit}`.trim();
    else if (res.limit_type === 'max' && res.max_value != null) norm = `≤ ${res.max_value} ${unit}`.trim();
    else if (res.limit_type === 'range' && res.min_value != null && res.max_value != null) norm = `${res.min_value} – ${res.max_value} ${unit}`.trim();
    const comp = res.is_compliant === false ? '<span class="badge badge-danger">✗</span>' : '<span class="badge badge-success">✓</span>';
    const note = res.note
      ? `<span class="note-inline" data-note="${escapeHtml(res.note)}" data-method="${escapeHtml(res.method_name || res.method_id || '')}" style="cursor:pointer;">📝</span>`
      : '—';
    html += `<tr>
      <td>${escapeHtml(res.method_name || (res.method_id || '').substring(0,20))}</td>
      <td>${res.calculated_value != null ? res.calculated_value.toFixed(2) : '—'}</td>
      <td class="text-muted">${norm}</td>
      <td>${comp}</td>
      <td>${note}</td>
    </tr>`;
  });
  html += '</tbody></table></div><div id="resultNotesDetail" class="mt-3"></div>';
  return html;
}

function renderSieve(items) {
  if (!items.length) return '';
  let h = '<h4 class="mb-3">📊 Зерновой состав</h4><div class="table-wrap"><table><thead><tr><th>Сито, мм</th><th>Проход, %</th><th>Остаток, %</th></tr></thead><tbody>';
  items.forEach(sa => {
    h += `<tr><td>${sa.sieve_size_mm}</td><td>${sa.passing_pct}</td><td>${sa.retained_pct != null ? sa.retained_pct : '—'}</td></tr>`;
  });
  h += '</tbody></table></div>';
  return h;
}

function renderMix(items) {
  if (!items.length) return '';
  let h = '<h4 class="mb-3">🧱 Состав смеси</h4><div class="table-wrap"><table><thead><tr><th>Наименование</th><th>%, сверх 100</th><th>%, в 100</th><th>Дозировка / 1000 кг</th><th>Аддитив</th></tr></thead><tbody>';
  items.forEach(mc => {
    h += `<tr>
      <td>${escapeHtml(mc.material_name || '')}</td>
      <td>${mc.content_pct != null ? mc.content_pct : '—'}</td>
      <td>${mc.content_pct_100 != null ? mc.content_pct_100 : '—'}</td>
      <td>${mc.dosage_per_1000g != null ? mc.dosage_per_1000g : '—'}</td>
      <td>${mc.is_additive ? `✅ ${escapeHtml(mc.additive_type || '')} ${escapeHtml(mc.additive_name || '')}` : '—'}</td>
    </tr>`;
  });
  h += '</tbody></table></div>';
  return h;
}

// Делегирование клика по 📝
document.addEventListener('click', (e) => {
  const icon = e.target.closest('.note-inline');
  if (!icon) return;
  const note = icon.dataset.note || '';
  const method = icon.dataset.method || '';
  const detail = document.getElementById('resultNotesDetail');
  if (detail) {
    detail.innerHTML = `<div class="note-block note-result"><span class="note-label">📝 ${escapeHtml(method)}</span><div class="note-content">${escapeHtml(note).replace(/\n/g,'<br>')}</div></div>`;
  }
});

// === остальной код groups.js (init, loadMaterials, loadGroups, ...) ===
(async function init() {
  try {
    await loadMaterials();
    await loadGroups();
    setupGroupFilters();
  } catch (e) {
    console.error('groups.js init error:', e);
  }
})();

// ... loadMaterials, setupGroupFilters, loadGroups, renderGroupsTable, updatePagination,
// ... openCreateGroupModal, closeCreateGroupModal, createGroup,
// ... viewGroup, editGroup, closeEditGroupModal, saveGroupUpdate,
// ... closeViewGroupModal, downloadGroupPDF, deleteGroup, removeSampleFromGroup, escapeHtml
// ... (всё это оставить как есть)

function escapeHtml(text) {
  if (text == null) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}

function translateShape(shape) {
  const shapes = { cube: 'Куб', cylinder: 'Цилиндр', prism: 'Призма', sphere: 'Сфера', irregular: 'Неправильная' };
  return shapes[shape] || shape;
}

// Экспорты в window
window.openCreateGroupModal = openCreateGroupModal;
window.closeCreateGroupModal = closeCreateGroupModal;
window.createGroup = createGroup;
window.editGroup = editGroup;
window.closeEditGroupModal = closeEditGroupModal;
window.saveGroupUpdate = saveGroupUpdate;
window.closeViewGroupModal = closeViewGroupModal;
window.downloadGroupPDF = downloadGroupPDF;
window.deleteGroup = deleteGroup;
window.removeSampleFromGroup = removeSampleFromGroup;