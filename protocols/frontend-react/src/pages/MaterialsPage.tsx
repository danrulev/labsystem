import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Material, PaginatedMeta } from '../api/types';
import { useToast } from '../components/Toast/ToastContext';
import MaterialFormModal from '../components/MaterialFormModal/MaterialFormModal';
import ConfirmDialog from '../components/ConfirmDialog/ConfirmDialog';
import styles from './MaterialsPage.module.css';

const LIMIT = 50;

export default function MaterialsPage() {
  const toast = useToast();

  const [materials, setMaterials] = useState<Material[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [searchName, setSearchName] = useState('');

  const [formModal, setFormModal] = useState<{
    isOpen: boolean;
    editing: Material | null;
  }>({ isOpen: false, editing: null });

  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);

  useEffect(() => {
    loadMaterials();
  }, [page, searchName]);

  async function loadMaterials() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(LIMIT));
      params.set('offset', String(page * LIMIT));
      if (searchName.trim()) params.set('name', searchName.trim());

      const res = await api.getMaterialsList(params.toString());
      setMaterials(res.items ?? []);
      setMeta(res.meta ?? null);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setFormModal({ isOpen: true, editing: null });
  }

  function openEdit(m: Material) {
    setFormModal({ isOpen: true, editing: m });
  }

  function closeForm() {
    setFormModal({ isOpen: false, editing: null });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await api.deleteMaterial(deleteTarget.id);
      toast.success('Материал удалён');
      setDeleteTarget(null);
      loadMaterials();
    } catch (e: any) {
      toast.error('Ошибка удаления: ' + (e.message || ''));
      setDeleteTarget(null);
    }
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>🧪 Материалы</h2>
        <button className={styles.primaryBtn} onClick={openCreate}>
          + Новый материал
        </button>
      </header>

      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.formGroup}>
            <label>Поиск по названию</label>
            <input
              type="text"
              placeholder="Название..."
              value={searchName}
              onChange={e => { setSearchName(e.target.value); setPage(0); }}
            />
          </div>
        </div>
      </div>

      <section className={styles.card}>
        {loading && <p className={styles.muted}>Загрузка...</p>}
        {error && <p className={styles.error}>{error}</p>}

        {!loading && !error && materials.length === 0 && (
          <p className={styles.muted}>Нет материалов</p>
        )}

        {!loading && !error && materials.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Код</th>
                  <th>Описание</th>
                  <th>Активен</th>
                  <th style={{ width: 140 }}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {materials.map(m => (
                  <tr key={m.id}>
                    <td><strong>{m.name}</strong></td>
                    <td>{m.code || '—'}</td>
                    <td>{m.description || '—'}</td>
                    <td>
                      {m.is_active !== false ? (
                        <span className={styles.badgeActive}>Активен</span>
                      ) : (
                        <span className={styles.badgeInactive}>Неактивен</span>
                      )}
                    </td>
                    <td>
                      <div className={styles.actions}>
                        <button
                          className={styles.iconBtn}
                          title="Редактировать"
                          onClick={() => openEdit(m)}
                        >
                          ✏️
                        </button>
                        <button
                          className={styles.iconBtnDanger}
                          title="Удалить"
                          onClick={() => setDeleteTarget(m)}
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

      <MaterialFormModal
        isOpen={formModal.isOpen}
        editing={formModal.editing}
        onClose={closeForm}
        onSaved={loadMaterials}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Удалить материал?"
        message={`Материал «${deleteTarget?.name ?? ''}» будет удалён. Если он используется в стандартах/группах/образцах — удаление не пройдёт.`}
        confirmLabel="Удалить"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}