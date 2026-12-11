// frontend/js/groups.js
import { api, downloadBlob } from './api.js';
import { formatDate, showToast, showConfirm } from './utils.js';

let materials = [];
let currentPage = 1;
const limit = 20;

// DOM и auth уже готовы (шаблон вставлен и auth.init() выполнен на странице)
(async function init() {
  await loadMaterials();
  await loadGroups();
  setupGroupFilters();
})();

async function loadMaterials() {
  try {
    const data = await api.getMaterials();
    // Поддерживаем все варианты ответа: [], {items:[]}, {materials:[]}, {data:[]}
    if (Array.isArray(data)) materials = data;
    else materials = data?.items || data?.materials || data?.data || [];

    console.log('materials loaded:', materials.length, materials);

    const sel = document.getElementById('newGroupMaterial');
    const filterSel = document.getElementById('filterMaterial');

    if (sel) {
      sel.innerHTML = '<option value="">-- Выберите материал --</option>';
      if (!materials.length) {
        sel.innerHTML += '<option value="" disabled>⚠️ Материалы не найдены</option>';
      } else {
        materials.forEach(m => {
          const opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = m.name;
          sel.appendChild(opt);
        });
      }
    }

    if (filterSel) {
      filterSel.innerHTML = '<option value="">Все материалы</option>';
      materials.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.name;
        filterSel.appendChild(opt);
      });
    }
  } catch (e) {
    console.error('Load materials error:', e);
    showToast('Не удалось загрузить материалы: ' + (e.message || ''), true);
    const sel = document.getElementById('newGroupMaterial');
    if (sel) sel.innerHTML = '<option value="">❌ Ошибка загрузки</option>';
  }
}

function setupGroupFilters() {
  const bindInput = (id, cb) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', debounce(() => { currentPage = 1; cb(); }, 300));
  };
  const bindChange = (id, cb) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => { currentPage = 1; cb(); });
  };

  ['groupSearchInput', 'filterProject', 'filterObjectType', 'filterCustomer', 'filterLocation', 'filterResponsible']
    .forEach(id => bindInput(id, loadGroups));

  ['filterMaterial', 'filterStatus'].forEach(id => bindChange(id, loadGroups));

  document.getElementById('prevPage')?.addEventListener('click', () => {
    if (currentPage > 1) { currentPage--; loadGroups(); }
  });
  document.getElementById('nextPage')?.addEventListener('click', () => {
    currentPage++;
    loadGroups();
  });
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

async function loadGroups() {
  const offset = (currentPage - 1) * limit;
  const table = document.getElementById('groupsTable');
  if (!table) return;
  table.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Загрузка...</td></tr>';

  try {
    const get = id => document.getElementById(id)?.value || '';
    const params = new URLSearchParams();
    params.set('limit', limit);
    params.set('offset', offset);

    if (get('groupSearchInput'))  params.set('name', get('groupSearchInput'));
    if (get('filterProject'))     params.set('project_name', get('filterProject'));
    if (get('filterObjectType'))  params.set('object_type', get('filterObjectType'));
    if (get('filterCustomer'))    params.set('customer', get('filterCustomer'));
    if (get('filterMaterial'))    params.set('material_id', get('filterMaterial'));
    if (get('filterStatus'))      params.set('status', get('filterStatus'));
    if (get('filterLocation'))    params.set('location', get('filterLocation'));
    if (get('filterResponsible')) params.set('responsible_person_name', get('filterResponsible'));

    console.log('GET /group?' + params.toString());
    const res = await api.getGroups(params.toString());
    console.log('groups response:', res);

    const items = res?.items || (Array.isArray(res) ? res : []);
    const meta = res?.meta || null;
    renderGroupsTable(items, meta);
  } catch (e) {
    console.error('Load groups error:', e);
    table.innerHTML = `<tr><td colspan="9" class="text-center text-danger">Ошибка загрузки: ${escapeHtml(e.message || '')}</td></tr>`;
  }
}

function renderGroupsTable(groups, meta) {
  const table = document.getElementById('groupsTable');
  if (!table) return;
  updatePagination(meta);

  if (!groups || !groups.length) {
    table.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Нет групп</td></tr>';
    return;
  }

  let html = '';
  groups.forEach(g => {
    const mat = materials.find(m => m.id === g.material_id);
    const statusClass = g.status === 'draft' ? 'badge-warning'
      : (g.status === 'completed' ? 'badge-success' : 'badge-info');
    const statusLabel = g.status === 'draft' ? 'Черновик'
      : (g.status === 'completed' ? 'Завершено'
      : (g.status === 'in_progress' ? 'В работе'
      : (g.status === 'archived' ? 'Архив' : g.status)));

    html += `
      <tr>
        <td><strong>${escapeHtml(g.name)}</strong></td>
        <td>${escapeHtml(g.project_name || '—')}</td>
        <td>${escapeHtml(g.object_type || '—')}</td>
        <td>${escapeHtml(mat?.name || '—')}</td>
        <td><span class="badge ${statusClass}">${statusLabel}</span></td>
        <td>${escapeHtml(g.customer || '—')}</td>
        <td>${escapeHtml(g.responsible_person_name || '—')}</td>
        <td>${formatDate(g.created_at)}</td>
        <td>
          <div class="actions">
            <button class="btn btn-small btn-secondary" onclick="viewGroup('${g.id}')" title="Просмотр">👁️</button>
            <button class="btn btn-small btn-secondary" onclick="editGroup('${g.id}')" title="Редактировать">✏️</button>
            <button class="btn btn-small btn-secondary" onclick="downloadGroupPDF('${g.id}')" title="Скачать PDF">📥</button>
            <button class="btn btn-small btn-danger" onclick="deleteGroup('${g.id}')" title="Удалить">🗑️</button>
          </div>
        </td>
      </tr>`;
  });
  table.innerHTML = html;
}

function updatePagination(meta) {
  const pageInfo = document.getElementById('pageInfo');
  const prevPage = document.getElementById('prevPage');
  const nextPage = document.getElementById('nextPage');
  if (pageInfo) pageInfo.textContent = `Страница ${meta?.page || 1} из ${meta?.total_pages || 1}`;
  if (prevPage) prevPage.disabled = !meta?.has_prev_page;
  if (nextPage) nextPage.disabled = !meta?.has_next_page;
}

// === Модалки ===
export function openCreateGroupModal() {
  document.getElementById('createGroupModal').classList.add('active');
}

export function closeCreateGroupModal() {
  document.getElementById('createGroupModal').classList.remove('active');
  ['newGroupName','newGroupProject','newGroupObjectType','newGroupCustomer',
   'newGroupContractNumber','newGroupResponsiblePerson','newGroupLocation','newGroupDescription']
    .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const st = document.getElementById('newGroupStatus'); if (st) st.value = 'draft';
  const mat = document.getElementById('newGroupMaterial'); if (mat) mat.value = '';
}

async function createGroup() {
  const name = document.getElementById('newGroupName').value.trim();
  const projectName = document.getElementById('newGroupProject').value.trim();
  const materialId = document.getElementById('newGroupMaterial').value;

  if (!name || !projectName || !materialId) {
    showToast('Заполните название, проект и материал', true);
    return;
  }

  try {
    await api.createGroup({
      name,
      project_name: projectName,
      object_type: document.getElementById('newGroupObjectType').value.trim(),
      customer: document.getElementById('newGroupCustomer').value.trim(),
      contract_number: document.getElementById('newGroupContractNumber').value.trim(),
      status: document.getElementById('newGroupStatus').value,
      responsible_person_name: document.getElementById('newGroupResponsiblePerson').value.trim(),
      location: document.getElementById('newGroupLocation').value.trim(),
      material_id: materialId,
      description: document.getElementById('newGroupDescription').value.trim()
    });
    showToast('Группа создана');
    closeCreateGroupModal();
    loadGroups();
  } catch (e) {
    console.error('Create group error:', e);
    showToast('Ошибка создания группы: ' + (e.message || ''), true);
  }
}

window.viewGroup = async function(id) {
  try {
    const group = await api.getGroupById(id);
    const mat = materials.find(m => m.id === group.material_id);

    document.getElementById('viewGroupName').textContent = group.name;

    const statusLabel = group.status === 'draft' ? 'Черновик'
      : (group.status === 'completed' ? 'Завершено'
      : (group.status === 'in_progress' ? 'В работе'
      : (group.status === 'archived' ? 'Архив' : group.status)));

    document.getElementById('viewGroupInfo').innerHTML = `
      <div class="info-item"><span class="info-label">Проект</span><span class="info-value">${escapeHtml(group.project_name || '—')}</span></div>
      <div class="info-item"><span class="info-label">Тип объекта</span><span class="info-value">${escapeHtml(group.object_type || '—')}</span></div>
      <div class="info-item"><span class="info-label">Заказчик</span><span class="info-value">${escapeHtml(group.customer || '—')}</span></div>
      <div class="info-item"><span class="info-label">Контракт</span><span class="info-value">${escapeHtml(group.contract_number || '—')}</span></div>
      <div class="info-item"><span class="info-label">Статус</span><span class="info-value"><span class="badge ${group.status === 'draft' ? 'badge-warning' : 'badge-success'}">${statusLabel}</span></span></div>
      <div class="info-item"><span class="info-label">Ответственный</span><span class="info-value">${escapeHtml(group.responsible_person_name || '—')}</span></div>
      <div class="info-item"><span class="info-label">Место</span><span class="info-value">${escapeHtml(group.location || '—')}</span></div>
      <div class="info-item"><span class="info-label">Материал</span><span class="info-value">${escapeHtml(mat?.name || '—')}</span></div>
      <div class="info-item"><span class="info-label">Описание</span><span class="info-value">${escapeHtml(group.description || '—')}</span></div>
      <div class="info-item"><span class="info-label">Создана</span><span class="info-value">${formatDate(group.created_at)}</span></div>
    `;

    const protocols = await api.getProtocolsByGroup(id);
    const protDiv = document.getElementById('viewGroupProtocols');
    if (!protocols || !protocols.length) {
      protDiv.innerHTML = '<p class="text-muted">Нет протоколов</p>';
    } else {
      let html = `<table><thead><tr><th>№</th><th>Дата</th><th>Статус</th><th>Действия</th></tr></thead><tbody>`;
      protocols.slice(0, 10).forEach(p => {
        html += `<tr>
          <td>${escapeHtml(p.protocol_number || p.id.substring(0,8))}</td>
          <td>${formatDate(p.created_at)}</td>
          <td><span class="badge ${p.status==='draft'?'badge-warning':'badge-success'}">${p.status==='draft'?'Черновик':'Завершён'}</span></td>
          <td><button class="btn btn-small btn-secondary" onclick="viewProtocol('${p.id}')" title="Просмотр">👁️</button></td>
        </tr>`;
      });
      html += '</tbody></table>';
      if (protocols.length > 10) html += `<p class="text-muted mt-2">+ ещё ${protocols.length - 10} протоколов</p>`;
      protDiv.innerHTML = html;
    }

    try {
      const samples = await api.getSamplesByGroup(id);
      const sampDiv = document.getElementById('viewGroupSamples');
      if (!samples || !samples.length) {
        sampDiv.innerHTML = '<p class="text-muted">Нет проб</p>';
      } else {
        let html = `<table><thead><tr><th>№</th><th>Место отбора</th><th>Дата</th><th>Действия</th></tr></thead><tbody>`;
        samples.slice(0, 10).forEach(s => {
          html += `<tr>
            <td>${escapeHtml(s.sample_number || s.id.substring(0,8))}</td>
            <td>${escapeHtml(s.collection_place || '—')}</td>
            <td>${formatDate(s.collection_date)}</td>
            <td><button class="btn btn-small btn-danger" onclick="removeSampleFromGroup('${id}', '${s.id}')" title="Удалить из группы">🗑️</button></td>
          </tr>`;
        });
        html += '</tbody></table>';
        if (samples.length > 10) html += `<p class="text-muted mt-2">+ ещё ${samples.length - 10} проб</p>`;
        sampDiv.innerHTML = html;
      }
    } catch (e) {
      console.error('Error loading samples:', e);
      document.getElementById('viewGroupSamples').innerHTML = '<p class="text-muted">Ошибка загрузки проб</p>';
    }

    document.getElementById('viewGroupModal').classList.add('active');
    document.getElementById('groupDownloadBtn').onclick = () => downloadGroupPDF(id);
  } catch (e) {
    console.error('viewGroup error:', e);
    showToast('Ошибка загрузки группы: ' + (e.message || ''), true);
  }
};

export async function editGroup(id) {
  try {
    const group = await api.getGroupById(id);
    document.getElementById('editGroupId').value = id;
    document.getElementById('editGroupName').value = group.name || '';
    document.getElementById('editGroupProject').value = group.project_name || '';
    document.getElementById('editGroupObjectType').value = group.object_type || '';
    document.getElementById('editGroupCustomer').value = group.customer || '';
    document.getElementById('editGroupContractNumber').value = group.contract_number || '';
    document.getElementById('editGroupStatus').value = group.status || 'draft';
    document.getElementById('editGroupResponsiblePerson').value = group.responsible_person_name || '';
    document.getElementById('editGroupLocation').value = group.location || '';
    document.getElementById('editGroupDescription').value = group.description || '';
    document.getElementById('editGroupModal').classList.add('active');
  } catch (e) {
    console.error('editGroup error:', e);
    showToast('Ошибка загрузки данных группы', true);
  }
}

export function closeEditGroupModal() {
  document.getElementById('editGroupModal').classList.remove('active');
  ['editGroupId','editGroupName','editGroupProject','editGroupObjectType','editGroupCustomer',
   'editGroupContractNumber','editGroupResponsiblePerson','editGroupLocation','editGroupDescription']
    .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const st = document.getElementById('editGroupStatus'); if (st) st.value = 'draft';
}

async function saveGroupUpdate() {
  const id = document.getElementById('editGroupId').value;
  const name = document.getElementById('editGroupName').value.trim();
  const projectName = document.getElementById('editGroupProject').value.trim();

  if (!id || !name || !projectName) {
    showToast('Заполните название группы и проект', true);
    return;
  }

  const payload = {
    name,
    project_name: projectName,
    object_type: document.getElementById('editGroupObjectType').value.trim(),
    customer: document.getElementById('editGroupCustomer').value.trim(),
    contract_number: document.getElementById('editGroupContractNumber').value.trim(),
    status: document.getElementById('editGroupStatus').value,
    responsible_person_name: document.getElementById('editGroupResponsiblePerson').value.trim(),
    location: document.getElementById('editGroupLocation').value.trim(),
    description: document.getElementById('editGroupDescription').value.trim()
  };

  try {
    await api.updateGroup(id, payload);
    showToast('Группа обновлена');
    closeEditGroupModal();
    loadGroups();
  } catch (e) {
    console.error('saveGroupUpdate error:', e);
    showToast('Ошибка сохранения: ' + (e.message || ''), true);
  }
}

export function closeViewGroupModal() {
  document.getElementById('viewGroupModal').classList.remove('active');
}

export async function downloadGroupPDF(id) {
  try {
    const blob = await api.downloadGroupPDF(id);
    downloadBlob(blob, `group_${id}_summary.pdf`);
    showToast('PDF отчёт скачан');
  } catch (e) {
    console.error('downloadGroupPDF error:', e);
    showToast('Ошибка генерации PDF: ' + (e.message || ''), true);
  }
}

export async function deleteGroup(id) {
  if (!await showConfirm('Удалить группу? Привязка протоколов сбросится.')) return;
  try {
    await api.request(`/group/${id}`, { method: 'DELETE' });
    showToast('Группа удалена');
    loadGroups();
  } catch (e) {
    console.error('deleteGroup error:', e);
    showToast('Ошибка удаления', true);
  }
}

export async function removeSampleFromGroup(groupId, sampleId) {
  if (!await showConfirm('Удалить пробу из группы?')) return;
  try {
    await api.request(`/group/${groupId}/samples/${sampleId}`, { method: 'DELETE' });
    showToast('Проба удалена из группы');
    viewGroup(groupId);
  } catch (e) {
    console.error('removeSampleFromGroup error:', e);
    showToast('Ошибка удаления пробы', true);
  }
}

function escapeHtml(text) {
  if (text == null) return '';
  const div = document.createElement('div');
  div.textContent = String(text);
  return div.innerHTML;
}

// Экспорт в window для onclick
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