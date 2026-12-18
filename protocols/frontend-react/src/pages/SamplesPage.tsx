import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Material, Sample, PaginatedMeta, ExperimentGroup } from '../api/types';
import { useToast } from '../components/Toast/ToastContext';
import SampleFormModal from '../components/SampleFormModal/SampleFormModal';
import ConfirmDialog from '../components/ConfirmDialog/ConfirmDialog';
import SampleTestModal from '../components/SampleTestModal/SampleTestModal';
import SampleViewModal from '../components/SampleViewModal/SampleViewModal';
import styles from './SamplesPage.module.css';

const LIMIT = 20;

interface Filters {
  group_id: string;
  material_id: string;
}

const EMPTY_FILTERS: Filters = {
  group_id: '',
  material_id: '',
};

export default function SamplesPage() {
  const toast = useToast();

  const [samples, setSamples] = useState<Sample[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [groups, setGroups] = useState<ExperimentGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [testTarget, setTestTarget] = useState<Sample | null>(null);
  const [viewTarget, setViewTarget] = useState<Sample | null>(null);


  // Модалки
  const [formModal, setFormModal] = useState<{
    isOpen: boolean;
    editingId: string | null;
  }>({ isOpen: false, editingId: null });

  const [deleteTarget, setDeleteTarget] = useState<Sample | null>(null);

  useEffect(() => {
    loadMaterials();
    loadGroups();
  }, []);

  useEffect(() => {
    loadSamples();
  }, [page, filters]);

  async function loadMaterials() {
    try {
      const data = await api.getMaterials();
      setMaterials(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Failed to load materials', e);
    }
  }

  async function loadGroups() {
    try {
      const res = await api.getGroups('limit=200&offset=0');
      setGroups(res.items ?? []);
    } catch (e) {
      console.error('Failed to load groups', e);
    }
  }

  async function loadSamples() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(LIMIT));
      params.set('offset', String(page * LIMIT));

      if (filters.group_id) params.set('group_id', filters.group_id);
      if (filters.material_id) params.set('material_id', filters.material_id);

      const res = await api.getSamples(params.toString());
      setSamples(res.items ?? []);
      setMeta(res.meta ?? null);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  function updateFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(0);
  }

  function resetFilters() {
    setFilters(EMPTY_FILTERS);
    setPage(0);
  }

  function openCreate() {
    setFormModal({ isOpen: true, editingId: null });
  }

  function openEdit(s: Sample) {
    setFormModal({ isOpen: true, editingId: s.id });
  }

  function closeForm() {
    setFormModal({ isOpen: false, editingId: null });
  }

  function afterSave() {
    loadSamples();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await api.deleteSample(deleteTarget.id);
      toast.success('Образец удалён');
      setDeleteTarget(null);
      loadSamples();
    } catch (e: any) {
      toast.error('Ошибка удаления: ' + (e.message || 'неизвестно'));
    }
  }

  function getMaterialName(id: string): string {
    return materials.find(m => m.id === id)?.name ?? '—';
  }

  function getGroupName(id: string): string {
    return groups.find(g => g.id === id)?.name ?? '—';
  }

  function formatDate(iso?: string): string {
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
        <h2 className={styles.pageTitle}>🧫 Образцы</h2>
        <button className={styles.primaryBtn} onClick={openCreate}>
          + Новый образец
        </button>
      </header>

      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.formGroup}>
            <label>Группа</label>
            <select
              value={filters.group_id}
              onChange={e => updateFilter('group_id', e.target.value)}
            >
              <option value="">Все группы</option>
              {groups.map(g => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label>Материал</label>
            <select
              value={filters.material_id}
              onChange={e => updateFilter('material_id', e.target.value)}
            >
              <option value="">Все материалы</option>
              {materials.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
          <button className={styles.secondaryBtn} onClick={resetFilters}>
            🔄 Сбросить
          </button>
        </div>
      </div>

      {loading && <p className={styles.muted}>Загрузка...</p>}
      {error && <p className={styles.error}>{error}</p>}

      {!loading && !error && samples.length === 0 && (
        <div className={styles.emptyState}>
          <h4>Нет образцов</h4>
          <p>Создайте первый образец, чтобы начать работу</p>
        </div>
      )}

      {!loading && !error && samples.length > 0 && (
        <>
          <div className={styles.grid}>
            {samples.map(s => (
              <div key={s.id} className={styles.card}>
                <div className={styles.cardHeader}>
                  <div>
                    <h3 className={styles.cardTitle}>{s.sample_number}</h3>
                    <div className={styles.cardSubtitle}>
                      {getMaterialName(s.material_id)}
                    </div>
                  </div>
                  <div className={styles.actions}>
                    <button
                      className={styles.iconBtn}
                      title="Просмотр"
                      onClick={() => setViewTarget(s)}
                    >
                      👁️
                    </button>
                     <button
                      className={styles.iconBtn}
                      title="Назначить испытание"
                      onClick={() => setTestTarget(s)}
                    >
                      🧪
                    </button>
                    <button
                      className={styles.iconBtn}
                      title="Редактировать"
                      onClick={() => openEdit(s)}
                    >
                      ✏️
                    </button>
                    <button
                      className={styles.iconBtnDanger}
                      title="Удалить"
                      onClick={() => setDeleteTarget(s)}
                    >
                      🗑️
                    </button>
                  </div>
                </div>

                <div className={styles.cardRow}>
                  <span><span className={styles.label}>Место:</span> {s.collection_place || '—'}</span>
                  <span><span className={styles.label}>Дата:</span> {formatDate(s.collection_date)}</span>
                </div>

                <div className={styles.cardRow}>
                  <span><span className={styles.label}>Группа:</span> {getGroupName(s.group_id)}</span>
                </div>

                {s.mix_type && (
                  <div className={styles.cardRow}>
                    <span className={styles.badge}>{s.mix_type}</span>
                    {s.recipe_number && <span className={styles.badge}>Рецепт №{s.recipe_number}</span>}
                  </div>
                )}

                {s.note && (
                  <div className={styles.cardRow}>
                    <span className={styles.muted}>{s.note}</span>
                  </div>
                )}
              </div>
            ))}
          </div>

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
        </>
      )}

      {/* Модалка создания/редактирования */}
      <SampleFormModal
        isOpen={formModal.isOpen}
        editingId={formModal.editingId}
        materials={materials}
        groups={groups}
        onClose={closeForm}
        onSaved={afterSave}
      />

      {/* Подтверждение удаления */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Удалить образец?"
        message={`Образец «${deleteTarget?.sample_number ?? ''}» будет удалён. Это действие нельзя отменить.`}
        confirmLabel="Удалить"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

       {/* Модалка «Назначить испытание» */}
      <SampleTestModal
        isOpen={!!testTarget}
        sample={testTarget}
        materials={materials}
        onClose={() => setTestTarget(null)}
        onCreated={() => {
          // Протокол создан — можно обновить список или показать toast
          // toast.success уже показан внутри модалки
        }}
      />

      <SampleViewModal
        isOpen={!!viewTarget}
        sampleId={viewTarget?.id ?? null}
        materials={materials}
        groups={groups}
        onClose={() => setViewTarget(null)}
      />
    </>
  );
}