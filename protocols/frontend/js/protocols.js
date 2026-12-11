// frontend/js/protocols.js
import { api, downloadBlob } from './api.js';
import { formatDate, formatDateOnly, showToast, showConfirm, setLoading } from './utils.js';

let currentPage = 1;
const limit = 10;
let viewingProtocolId = null;
let editGroupsCache = [];

(async function init() {
  try {
    await loadEditGroups();
    await loadProtocols();
    setupFilters();
  } catch (e) {
    console.error('protocols.js init error:', e);
  }
})();

// === FILTERS & PAGINATION ===
function setupFilters() {
  const searchProtocolId = document.getElementById('searchProtocolId');
  const searchLab = document.getElementById('searchLab');
  const filterStatus = document.getElementById('filterStatus');
  const filterStartDate = document.getElementById('filterStartDate');
  const filterEndDate = document.getElementById('filterEndDate');
  const prevPage = document.getElementById('prevPage');
  const nextPage = document.getElementById('nextPage');

  if (searchProtocolId) searchProtocolId.addEventListener('input', debounce(() => { currentPage = 1; loadProtocols(); }, 300));
  if (filterStatus) filterStatus.addEventListener('change', () => { currentPage = 1; loadProtocols(); });
  if (searchLab) searchLab.addEventListener('input', debounce(() => { currentPage = 1; loadProtocols(); }, 300));
  if (filterStartDate) filterStartDate.addEventListener('change', () => { currentPage = 1; loadProtocols(); });
  if (filterEndDate) filterEndDate.addEventListener('change', () => { currentPage = 1; loadProtocols(); });

  if (prevPage) prevPage.addEventListener('click', () => {
    if (currentPage > 1) { currentPage--; loadProtocols(); }
  });
  if (nextPage) nextPage.addEventListener('click', () => {
    currentPage++;
    loadProtocols();
  });
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

async function loadProtocols() {
  const offset = (currentPage - 1) * limit;
  const table = document.getElementById('protocolsTable');
  if (!table) return;
  table.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Загрузка...</td></tr>';

  try {
    const params = new URLSearchParams();
    params.set('limit', limit);
    params.set('offset', offset);

    const statusFilter = document.getElementById('filterStatus')?.value || '';
    const protocolIdQuery = document.getElementById('searchProtocolId')?.value || '';
    const labNameQuery = document.getElementById('searchLab')?.value || '';
    const startDate = document.getElementById('filterStartDate')?.value || '';
    const endDate = document.getElementById('filterEndDate')?.value || '';

    if (statusFilter) params.set('status', statusFilter);
    if (protocolIdQuery) params.set('protocol_id', protocolIdQuery);
    if (labNameQuery) params.set('lab_name', labNameQuery);
    if (startDate) params.set('start_test_date', startDate);
    if (endDate) params.set('end_test_date', endDate);

    const res = await api.getProtocols(params.toString());
    const items = res?.items || (Array.isArray(res) ? res : []);
    const meta = res?.meta || null;

    renderProtocolsTable(items, meta);
  } catch (e) {
    console.error('Load protocols error:', e);
    table.innerHTML = `<tr><td colspan="6" class="text-center text-danger">Ошибка загрузки: ${escapeHtml(e.message || '')}</td></tr>`;
  }
}

function renderProtocolsTable(protocols, meta) {
  const table = document.getElementById('protocolsTable');
  if (!table) return;

  if (!protocols || !protocols.length) {
    table.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Нет протоколов</td></tr>';
    updatePagination(meta);
    return;
  }

  let html = '';
  protocols.forEach(p => {
    const isDraft = p.status === 'draft';
    const statusClass = isDraft ? 'badge-warning' : 'badge-success';
    const statusText = isDraft ? 'Черновик' : 'Завершён';
    const num = p.protocol_number || (p.id ? p.id.substring(0, 8) : '—');

    html += `
      <tr>
        <td><strong>${escapeHtml(num)}</strong></td>
        <td>${formatDateOnly(p.created_at || p.test_date)}</td>
        <td>${escapeHtml(p.lab_name || '—')}</td>
        <td>${escapeHtml(p.sample_number || '—')}</td>
        <td><span class="badge ${statusClass}">${statusText}</span></td>
        <td>
          <div class="actions">
            <button class="btn btn-small btn-secondary" onclick="viewProtocol('${p.id}')" title="Просмотр">👁️</button>
            <button class="btn btn-small btn-secondary" onclick="downloadPDF('${p.id}')" title="Скачать PDF">📥</button>
            ${isDraft ? `<button class="btn btn-small btn-warning" onclick="editProtocol('${p.id}')" title="Редактировать">✏️</button>` : ''}
            ${isDraft ? `<button class="btn btn-small btn-success" onclick="completeProtocol('${p.id}')" title="Завершить">✓</button>` : ''}
            <button class="btn btn-small btn-danger" onclick="deleteProtocol('${p.id}')" title="Удалить">🗑️</button>
          </div>
        </td>
      </tr>`;
  });

  table.innerHTML = html;
  updatePagination(meta);
}

function updatePagination(meta) {
  const pageInfo = document.getElementById('pageInfo');
  const prevPage = document.getElementById('prevPage');
  const nextPage = document.getElementById('nextPage');
  if (pageInfo) pageInfo.textContent = `Страница ${meta?.page || 1} из ${meta?.total_pages || 1}`;
  if (prevPage) prevPage.disabled = !meta?.has_prev_page;
  if (nextPage) nextPage.disabled = !meta?.has_next_page;
}

// === VIEW PROTOCOL ===
async function viewProtocol(id) {
  viewingProtocolId = id;
  try {
    const full = await api.getProtocolFull(id);

    // --- Заметки ---
    const notesContainer = document.getElementById('viewNotes');
    if (notesContainer) {
      const protocolNote = full.protocol?.note;
      const sampleNote = full.sample?.note;
      let notesHtml = '';
      if (protocolNote || sampleNote) {
        notesHtml = '<div class="notes-grid">';
        if (protocolNote) notesHtml += renderNoteBlock('Заметка к протоколу', protocolNote, 'note-protocol');
        if (sampleNote) notesHtml += renderNoteBlock('Заметка к пробе', sampleNote, 'note-sample');
        notesHtml += '</div>';
      }
      notesContainer.innerHTML = notesHtml;
    }

    // --- Основная информация ---
    const infoDiv = document.getElementById('viewInfo');
    if (infoDiv) {
      infoDiv.innerHTML = renderProtocolInfo(full);
    }

    // --- Результаты ---
    const resultsDiv = document.getElementById('viewResults');
    if (resultsDiv) {
      resultsDiv.innerHTML = renderResults(full.results || []);
    }

    // --- Зерновой состав ---
    const sieveContainer = document.getElementById('viewSieve');
    if (sieveContainer) {
      sieveContainer.innerHTML = renderSieve(full.sieve_analyses || []);
    }

    // --- Состав смеси ---
    const mixContainer = document.getElementById('viewMix');
    if (mixContainer) {
      mixContainer.innerHTML = renderMix(full.mix_components || []);
    }

    const modal = document.getElementById('viewModal');
    if (modal) {
      modal.classList.add('active');
      const downloadBtn = document.getElementById('viewDownloadBtn');
      if (downloadBtn) downloadBtn.onclick = () => downloadPDF(id);
    }
  } catch (e) {
    console.error('View protocol error:', e);
    showToast('Ошибка загрузки протокола: ' + (e.message || ''), true);
  }
}

// === РЕНДЕР: ОСНОВНАЯ ИНФОРМАЦИЯ ===
function renderProtocolInfo(full) {
  const protocol = full.protocol || {};
  const sample = full.sample || {};
  const material = full.material || {};

  // Базовая шапка (всегда)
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

  // --- Смесь и рецепт (если есть хоть одно) ---
  const mixFields = [
    ['Тип смеси', sample.mix_type],
    ['Рецепт №', sample.recipe_number],
    ['Объект', sample.object_name],
    ['Стандарт', sample.standard_code],
  ].filter(([, v]) => v);

  if (mixFields.length) {
    html += `<div class="info-group-title" style="grid-column:1/-1;">🏗️ Смесь и рецепт</div>`;
    for (const [label, value] of mixFields) {
      html += `<div class="info-item"><span class="info-label">${label}</span><span class="info-value">${escapeHtml(value)}</span></div>`;
    }
  }

  // --- Параметры образца (если есть хоть одно) ---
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
    html += `<div class="info-group-title" style="grid-column:1/-1;">📐 Параметры образца</div>`;
    for (const [label, value] of sampleFields) {
      html += `<div class="info-item"><span class="info-label">${label}</span><span class="info-value">${escapeHtml(value)}</span></div>`;
    }
  }

  // --- Фото (если есть) ---
  if (sample.photo_url) {
    html += `<div class="info-item" style="grid-column:1/-1;">
      <span class="info-label">Фото образца</span><br>
      <img src="${escapeHtml(sample.photo_url)}" alt="Фото" style="max-width:300px;max-height:300px;border-radius:var(--radius-md);object-fit:cover;">
    </div>`;
  }

  // --- Контекстные параметры (если есть) ---
  const ctx = sample.context_params || {};
  const ctxKeys = Object.keys(ctx).filter(k => ctx[k] !== '' && ctx[k] != null);
  if (ctxKeys.length) {
    html += `<div class="info-group-title" style="grid-column:1/-1;">🧭 Параметры контекста</div>`;
    for (const k of ctxKeys) {
      html += `<div class="info-item"><span class="info-label">${escapeHtml(k)}</span><span class="info-value">${escapeHtml(ctx[k])}</span></div>`;
    }
  }

  return html;
}

// === РЕНДЕР: РЕЗУЛЬТАТЫ ===
function renderResults(results) {
  if (!results.length) {
    return '<p class="text-muted">Нет данных</p>';
  }

  let html = `<div class="table-wrap"><table>
    <thead>
      <tr>
        <th>Метод</th>
        <th>Значение</th>
        <th>Норма</th>
        <th>Статус</th>
        <th>Отклонение</th>
        <th>Заметка</th>
        <th></th>
      </tr>
    </thead>
    <tbody>`;

  results.forEach((res, idx) => {
    const unit = res.method_unit || '';
    let normStr = '—';
    if (res.limit_type === 'min' && res.min_value != null) normStr = `≥ ${res.min_value} ${unit}`.trim();
    else if (res.limit_type === 'max' && res.max_value != null) normStr = `≤ ${res.max_value} ${unit}`.trim();
    else if (res.limit_type === 'range' && res.min_value != null && res.max_value != null) normStr = `${res.min_value} – ${res.max_value} ${unit}`.trim();

    const comp = res.is_compliant === false
      ? '<span class="badge badge-danger">✗</span>'
      : '<span class="badge badge-success">✓</span>';

    const deviation = res.deviation_msg
      ? `<span class="text-danger small">${escapeHtml(res.deviation_msg)}</span>`
      : '—';

    const noteIcon = res.note
      ? `<span class="note-inline" data-idx="${idx}" style="cursor:pointer;" title="Показать заметку">📝</span>`
      : '—';

    const hasInputs = res.input_data && Object.keys(res.input_data).length > 0;
    const expandBtn = hasInputs
      ? `<button class="btn btn-small btn-secondary" data-toggle-inputs="${idx}" title="Входные данные">🔍</button>`
      : '';

    html += `<tr>
      <td>${escapeHtml(res.method_name || (res.method_id || '').substring(0, 20))}</td>
      <td>${res.calculated_value != null ? res.calculated_value.toFixed(2) + (unit ? ' ' + escapeHtml(unit) : '') : '—'}</td>
      <td class="text-muted">${normStr}</td>
      <td>${comp}</td>
      <td>${deviation}</td>
      <td>${noteIcon}</td>
      <td>${expandBtn}</td>
    </tr>`;

    if (hasInputs) {
      html += `<tr data-inputs-row="${idx}" style="display:none;">
        <td colspan="7">
          <div class="text-muted small" style="margin-bottom:4px;">Входные данные:</div>
          <table class="table-compact" style="width:auto;">
            <tbody>
              ${Object.entries(res.input_data).map(([k, v]) =>
                `<tr><td><strong>${escapeHtml(k)}</strong></td><td>${escapeHtml(String(v))}</td></tr>`
              ).join('')}
            </tbody>
          </table>
        </td>
      </tr>`;
    }
  });

  html += '</tbody></table></div><div id="resultNotesDetail" class="mt-3"></div>';
  return html;
}

// === РЕНДЕР: СИТОВОЙ АНАЛИЗ ===
function renderSieve(items) {
  if (!items.length) return '';
  let html = '<h4 class="mb-3">📊 Зерновой состав</h4><div class="table-wrap"><table><thead><tr><th>Сито, мм</th><th>Проход, %</th><th>Остаток, %</th></tr></thead><tbody>';
  items.forEach(sa => {
    html += `<tr>
      <td>${sa.sieve_size_mm}</td>
      <td>${sa.passing_pct}</td>
      <td>${sa.retained_pct != null ? sa.retained_pct : '—'}</td>
    </tr>`;
  });
  html += '</tbody></table></div>';
  return html;
}

// === РЕНДЕР: СОСТАВ СМЕСИ ===
function renderMix(items) {
  if (!items.length) return '';
  let html = '<h4 class="mb-3">🧱 Состав смеси</h4><div class="table-wrap"><table><thead><tr><th>Наименование</th><th>%, сверх 100</th><th>%, в 100</th><th>Дозировка / 1000 кг</th><th>Аддитив</th><th>% в битуме</th></tr></thead><tbody>';
  items.forEach(mc => {
    html += `<tr>
      <td>${escapeHtml(mc.material_name || '')}</td>
      <td>${mc.content_pct != null ? mc.content_pct : '—'}</td>
      <td>${mc.content_pct_100 != null ? mc.content_pct_100 : '—'}</td>
      <td>${mc.dosage_per_1000g != null ? mc.dosage_per_1000g : '—'}</td>
      <td>${mc.is_additive ? `✅ ${escapeHtml(mc.additive_type || '')} ${escapeHtml(mc.additive_name || '')}` : '—'}</td>
      <td>${mc.additive_pct_in_binder != null ? mc.additive_pct_in_binder + ' %' : '—'}</td>
    </tr>`;
  });
  html += '</tbody></table></div>';
  return html;
}

// === EDIT ===
async function loadEditGroups() {
  try {
    const params = new URLSearchParams();
    params.set('limit', '100');
    params.set('offset', '0');
    const res = await api.getGroups(params.toString());
    editGroupsCache = res.items || (Array.isArray(res) ? res : []);
  } catch (e) {
    console.error('Failed to load groups for edit modal', e);
    editGroupsCache = [];
  }
}

async function editProtocol(id) {
  try {
    const full = await api.getProtocolFull(id);
    const protocol = full.protocol || {};
    const sample = full.sample || {};

    document.getElementById('editProtocolId').value = id;
    document.getElementById('editLabName').value = protocol.lab_name || '';
    document.getElementById('editOperatorName').value = protocol.operator_name || '';
    document.getElementById('editSampleNumber').value = sample.sample_number || '';
    document.getElementById('editCollectionPlace').value = sample.collection_place || '';
    document.getElementById('editNote').value = protocol.note || '';

    document.getElementById('editTestDate').value = protocol.test_date
      ? new Date(protocol.test_date).toISOString().split('T')[0]
      : '';
    document.getElementById('editCollectionDate').value = sample.collection_date
      ? new Date(sample.collection_date).toISOString().split('T')[0]
      : '';

    const groupSelect = document.getElementById('editGroupSelect');
    groupSelect.innerHTML = '<option value="">-- Без группы --</option>';
    editGroupsCache.forEach(g => {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = g.name;
      if (g.id === protocol.group_id || g.id === sample.group_id) opt.selected = true;
      groupSelect.appendChild(opt);
    });

    document.getElementById('editModal').classList.add('active');
  } catch (e) {
    console.error('Edit protocol error:', e);
    showToast('Ошибка загрузки для редактирования', true);
  }
}

function closeEditModal() {
  const modal = document.getElementById('editModal');
  if (modal) modal.classList.remove('active');
  const form = document.getElementById('editForm');
  if (form) form.reset();
  document.getElementById('editProtocolId').value = '';
}

async function saveProtocolEdit() {
  const id = document.getElementById('editProtocolId').value;
  if (!id) { showToast('Нет ID протокола', true); return; }

  const payload = {
    group_id: document.getElementById('editGroupSelect').value || null,
    lab_name: document.getElementById('editLabName').value.trim(),
    operator_name: document.getElementById('editOperatorName').value.trim(),
    sample_number: document.getElementById('editSampleNumber').value.trim(),
    collection_place: document.getElementById('editCollectionPlace').value.trim(),
    note: document.getElementById('editNote').value.trim() || null
  };

  const td = document.getElementById('editTestDate').value;
  if (td) payload.test_date = new Date(td).toISOString();

  const cd = document.getElementById('editCollectionDate').value;
  if (cd) payload.collection_date = new Date(cd).toISOString();

  if (!payload.lab_name || !payload.operator_name || !payload.sample_number || !payload.collection_place) {
    showToast('Заполните обязательные поля', true);
    return;
  }

  try {
    const btn = document.getElementById('editSaveBtn');
    setLoading(btn, true);
    btn.textContent = 'Сохранение...';
    await api.updateProtocol(id, payload);
    showToast('Протокол обновлён');
    closeEditModal();
    loadProtocols();
  } catch (e) {
    console.error('Save edit error:', e);
    showToast('Ошибка сохранения: ' + (e.message || ''), true);
  } finally {
    const btn = document.getElementById('editSaveBtn');
    setLoading(btn, false);
    btn.textContent = '💾 Сохранить изменения';
  }
}

// === HELPERS ===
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

function renderNoteBlock(label, note, className = '') {
  if (!note || typeof note !== 'string' || !note.trim()) return '';
  const escaped = escapeHtml(note).replace(/\n/g, '<br>');
  return `<div class="note-block ${className}"><span class="note-label">📝 ${escapeHtml(label)}</span><div class="note-content">${escaped}</div></div>`;
}

async function downloadPDF(id) {
  try {
    const blob = await api.downloadProtocolPDF(id);
    downloadBlob(blob, `protocol_${id}.pdf`);
    showToast('PDF скачан');
  } catch (e) {
    console.error('Download PDF error:', e);
    showToast('Ошибка скачивания PDF', true);
  }
}

async function completeProtocol(id) {
  if (!await showConfirm('Завершить протокол?')) return;
  try {
    await api.updateProtocolStatus(id, 'completed');
    showToast('Протокол завершён');
    loadProtocols();
  } catch (e) {
    console.error('Complete error:', e);
    showToast('Ошибка завершения', true);
  }
}

async function deleteProtocol(id) {
  if (!await showConfirm('Удалить протокол?')) return;
  try {
    await api.deleteProtocol(id);
    showToast('Протокол удалён');
    loadProtocols();
  } catch (e) {
    console.error('Delete error:', e);
    showToast('Ошибка удаления', true);
  }
}

function closeViewModal() {
  const modal = document.getElementById('viewModal');
  if (modal) modal.classList.remove('active');
  viewingProtocolId = null;
  ['viewNotes','viewInfo','viewResults','viewSieve','viewMix'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  });
}

// Делегирование клика по иконке заметки и по кнопке раскрытия input_data
document.addEventListener('click', (e) => {
  // Заметка результата
  const noteIcon = e.target.closest('.note-inline');
  if (noteIcon) {
    const idx = noteIcon.dataset.idx;
    // Ищем данные в последнем загруженном протоколе
    // Проще: храним в data-атрибуте целиком
    const noteText = noteIcon.dataset.note || '';
    const methodName = noteIcon.dataset.method || '';
    const detail = document.getElementById('resultNotesDetail');
    if (detail) {
      detail.innerHTML = `<div class="note-block note-result">
        <span class="note-label">📝 ${escapeHtml(methodName)}</span>
        <div class="note-content">${escapeHtml(noteText).replace(/\n/g, '<br>')}</div>
      </div>`;
    }
  }

  // Раскрытие input_data
  const toggleBtn = e.target.closest('[data-toggle-inputs]');
  if (toggleBtn) {
    const idx = toggleBtn.dataset.toggleInputs;
    const row = document.querySelector(`[data-inputs-row="${idx}"]`);
    if (row) {
      row.style.display = row.style.display === 'none' ? '' : 'none';
    }
  }
});

// Экспорт в window
window.viewProtocol = viewProtocol;
window.downloadPDF = downloadPDF;
window.completeProtocol = completeProtocol;
window.deleteProtocol = deleteProtocol;
window.closeViewModal = closeViewModal;
window.editProtocol = editProtocol;
window.closeEditModal = closeEditModal;
window.saveProtocolEdit = saveProtocolEdit;

export { viewProtocol, downloadPDF, completeProtocol, deleteProtocol, closeViewModal, editProtocol, closeEditModal, saveProtocolEdit };