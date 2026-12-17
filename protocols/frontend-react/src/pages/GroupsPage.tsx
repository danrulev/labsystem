import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { ExperimentGroup, Material, PaginatedMeta } from '../api/types';
import { useToast } from '../components/Toast/ToastContext';
import GroupFormModal from '../components/GroupFormModal/GroupFormModal';
import ConfirmDialog from '../components/ConfirmDialog/ConfirmDialog';
import GroupViewModal from '../components/GroupViewModal/GroupViewModal';
import styles from './GroupsPage.module.css';

const LIMIT = 20;

interface Filters {
  name: string;
  project_name: string;
  object_type: string;
  customer: string;
  material_id: string;
  status: string;
  location: string;
  responsible_person_name: string;
}

const EMPTY_FILTERS: Filters = {
  name: '',
  project_name: '',
  object_type: '',
  customer: '',
  material_id: '',
  status: '',
  location: '',
  responsible_person_name: '',
};

export default function GroupsPage() {
  const toast = useToast();

  const [groups, setGroups] = useState<ExperimentGroup[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [viewTarget, setViewTarget] = useState<ExperimentGroup | null>(null);


  const [formModal, setFormModal] = useState<{
    isOpen: boolean;
    editing: ExperimentGroup | null;
  }>({ isOpen: false, editing: null });

  const [deleteTarget, setDeleteTarget] = useState<ExperimentGroup | null>(null);

  useEffect(() => {
    loadMaterials();
  }, []);

  useEffect(() => {
    loadGroups();
  }, [page, filters]);

  // Debounce для текстовых полей
  useEffect(() => {
    setPage(0);
  }, [filters]);

  async function loadMaterials() {
    try {
      const data = await api.getMaterials();
      setMaterials(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Failed to load materials', e);
    }
  }

  async function loadGroups() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(LIMIT));
      params.set('offset', String(page * LIMIT));

      Object.entries(filters).forEach(([key, value]) => {
        if (value.trim()) params.set(key, value.trim());
      });

      const res = await api.getGroups(params.toString());
      setGroups(res.items ?? []);
      setMeta(res.meta ?? null);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  function updateFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters(prev => ({ ...prev, [key]: value }));
  }

  function resetFilters() {
    setFilters(EMPTY_FILTERS);
    setPage(0);
  }

  async function downloadPDF(id: string) {
    try {
      const blob = await api.downloadGroupPDF(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `group_${id}_summary.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('PDF скачан');
    } catch (e: any) {
      console.error('Download group PDF error:', e);
      toast.error('Ошибка генерации PDF: ' + (e.message || ''));
    }
  }

  function openCreate() {
    setFormModal({ isOpen: true, editing: null });
  }

  function openEdit(g: ExperimentGroup) {
    setFormModal({ isOpen: true, editing: g });
  }

  function closeForm() {
    setFormModal({ isOpen: false, editing: null });
  }

  function afterSave() {
    loadGroups();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await api.deleteGroup(deleteTarget.id);
      toast.success('Группа удалена');
      setDeleteTarget(null);
      loadGroups();
    } catch (e: any) {
      toast.error('Ошибка удаления: ' + (e.message || 'неизвестно'));
    }
  }

  function getMaterialName(id: string): string {
    return materials.find(m => m.id === id)?.name ?? '—';
  }

  function statusLabel(s: string): string {
    switch (s) {
      case 'draft': return 'Черновик';
      case 'in_progress': return 'В работе';
      case 'completed': return 'Завершено';
      case 'archived': return 'Архив';
      default: return s;
    }
  }

  function statusClass(s: string): string {
    if (s === 'draft') return `${styles.badge} ${styles.badgeWarning}`;
    if (s === 'completed') return `${styles.badge} ${styles.badgeSuccess}`;
    return `${styles.badge} ${styles.badgeInfo}`;
  }

  function formatDate(iso: string): string {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('ru-RU', {
        year: 'numeric', month: 'short', day: 'numeric',
      });
    } catch {
      return iso;
    }
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>🗂️ Группы испытаний</h2>
        <button className={styles.primaryBtn} onClick={openCreate}>
          + Новая группа
        </button>
      </header>

      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.formGroup}>
            <label>Поиск</label>
            <input
              type="text"
              placeholder="Название..."
              value={filters.name}
              onChange={e => updateFilter('name', e.target.value)}
            />
          </div>
          <div className={styles.formGroup}>
            <label>Проект</label>
            <input
              type="text"
              value={filters.project_name}
              onChange={e => updateFilter('project_name', e.target.value)}
            />
          </div>
          <div className={styles.formGroup}>
            <label>Тип объекта</label>
            <input
              type="text"
              value={filters.object_type}
              onChange={e => updateFilter('object_type', e.target.value)}
            />
          </div>
          <div className={styles.formGroup}>
            <label>Заказчик</label>
            <input
              type="text"
              value={filters.customer}
              onChange={e => updateFilter('customer', e.target.value)}
            />
          </div>
        </div>

        <div className={styles.filterRow} style={{ marginTop: 16 }}>
          <div className={styles.formGroup}>
            <label>Материал</label>
            <select
              value={filters.material_id}
              onChange={e => updateFilter('material_id', e.target.value)}
            >
              <option value="">Все</option>
              {materials.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label>Статус</label>
            <select
              value={filters.status}
              onChange={e => updateFilter('status', e.target.value)}
            >
              <option value="">Все</option>
              <option value="draft">Черновик</option>
              <option value="in_progress">В работе</option>
              <option value="completed">Завершено</option>
              <option value="archived">Архив</option>
            </select>
          </div>
          <div className={styles.formGroup}>
            <label>Место</label>
            <input
              type="text"
              value={filters.location}
              onChange={e => updateFilter('location', e.target.value)}
            />
          </div>
          <div className={styles.formGroup}>
            <label>Ответственный</label>
            <input
              type="text"
              placeholder="ФИО..."
              value={filters.responsible_person_name}
              onChange={e => updateFilter('responsible_person_name', e.target.value)}
            />
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <button className={styles.secondaryBtn} onClick={resetFilters}>
            🔄 Сбросить фильтры
          </button>
        </div>
      </div>

      <section className={styles.card}>
        {loading && <p className={styles.muted}>Загрузка...</p>}
        {error && <p className={styles.error}>{error}</p>}
        {!loading && !error && groups.length === 0 && (
          <p className={styles.muted}>Нет групп</p>
        )}
        {!loading && !error && groups.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Проект</th>
                  <th>Тип объекта</th>
                  <th>Материал</th>
                  <th>Статус</th>
                  <th>Заказчик</th>
                  <th>Ответственный</th>
                  <th>Создана</th>
                  <th style={{ width: 200 }}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {groups.map(g => (
                  <tr key={g.id}>
                    <td><strong>{g.name}</strong></td>
                    <td>{g.project_name || '—'}</td>
                    <td>{g.object_type || '—'}</td>
                    <td>{getMaterialName(g.material_id)}</td>
                    <td><span className={statusClass(g.status)}>{statusLabel(g.status)}</span></td>
                    <td>{g.customer || '—'}</td>
                    <td>{g.responsible_person_name || '—'}</td>
                    <td>{formatDate(g.created_at)}</td>
                    <td>
                      <div className={styles.actions}>
                        <button
                          className={styles.iconBtn}
                          title="Просмотр"
                          onClick={() => setViewTarget(g)}
                        >
                          👁️
                        </button>
                        <button
                          className={styles.iconBtn}
                          title="Редактировать"
                          onClick={() => openEdit(g)}
                        >
                          ✏️
                        </button>
                        <button
                          className={styles.iconBtn}
                          title="Скачать PDF"
                          onClick={() => downloadPDF(g.id)}
                        >
                          📥
                        </button>
                        <button
                          className={styles.iconBtnDanger}
                          title="Удалить"
                          onClick={() => setDeleteTarget(g)}
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className={styles.pagination}>
          <button
            className={styles.secondaryBtn}
            disabled={!meta?.has_prev_page}
            onClick={() => setPage(p => Math.max(0, p - 1))}
          >
            ← Назад
          </button>
          <span className={styles.muted}>
            Страница {meta?.page ?? 1} из {meta?.total_pages ?? 1}
          </span>
          <button
            className={styles.secondaryBtn}
            disabled={!meta?.has_next_page}
            onClick={() => setPage(p => p + 1)}
          >
            Вперёд →
          </button>
        </div>
      </section>

      <GroupFormModal
        isOpen={formModal.isOpen}
        initialData={formModal.editing}
        materials={materials}
        onClose={closeForm}
        onSaved={afterSave}
      />

      <GroupViewModal
        isOpen={!!viewTarget}
        group={viewTarget}
        materials={materials}
        onClose={() => setViewTarget(null)}
        onDownloadPDF={downloadPDF}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Удалить группу?"
        message={`Группа «${deleteTarget?.name ?? ''}» будет удалена. Привязка протоколов сбросится.`}
        confirmLabel="Удалить"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}