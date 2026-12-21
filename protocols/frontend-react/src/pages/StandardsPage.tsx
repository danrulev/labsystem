import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Material, Standard } from '../api/types';
import { useToast } from '../components/Toast/ToastContext';
import StandardFormModal from '../components/StandardFormModal/StandardFormModal';
import StandardViewModal from '../components/StandardViewModal/StandardViewModal';
import ConfirmDialog from '../components/ConfirmDialog/ConfirmDialog';
import styles from './StandardsPage.module.css';

export default function StandardsPage() {
  const toast = useToast();

  const [materials, setMaterials] = useState<Material[]>([]);
  const [materialId, setMaterialId] = useState('');
  const [standards, setStandards] = useState<Standard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formModal, setFormModal] = useState<{
    isOpen: boolean;
    editingId: string | null;
    editing: Standard | null;
  }>({ isOpen: false, editingId: null, editing: null });

  const [viewTarget, setViewTarget] = useState<Standard | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Standard | null>(null);

  useEffect(() => {
    loadMaterials();
  }, []);

  useEffect(() => {
    if (materialId) loadStandards(materialId);
    else setStandards([]);
  }, [materialId]);

  async function loadMaterials() {
    try {
      const data = await api.getMaterials();
      setMaterials(Array.isArray(data) ? data : []);
      if (data.length > 0 && !materialId) {
        setMaterialId(data[0].id);
      }
    } catch (e: any) {
      console.error('loadMaterials error:', e);
    }
  }

  async function loadStandards(matId: string) {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getStandardsByMaterial(matId);
      setStandards(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setFormModal({ isOpen: true, editingId: null, editing: null });
  }

  function openEdit(s: Standard) {
    setFormModal({ isOpen: true, editingId: s.id, editing: s });
  }

  function closeForm() {
    setFormModal({ isOpen: false, editingId: null, editing: null });
  }

  function afterSave() {
    if (materialId) loadStandards(materialId);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await api.deleteStandard(deleteTarget.id);
      toast.success('Стандарт удалён');
      setDeleteTarget(null);
      if (materialId) loadStandards(materialId);
    } catch (e: any) {
      toast.error('Ошибка удаления: ' + (e.message || ''));
      setDeleteTarget(null);
    }
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>📋 Стандарты</h2>
        <button
          className={styles.primaryBtn}
          onClick={openCreate}
          disabled={!materialId}
        >
          + Новый стандарт
        </button>
      </header>

      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.formGroup}>
            <label>Материал</label>
            <select
              value={materialId}
              onChange={e => setMaterialId(e.target.value)}
            >
              <option value="">-- Выберите материал --</option>
              {materials.map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <section className={styles.card}>
        {loading && <p className={styles.muted}>Загрузка...</p>}
        {error && <p className={styles.error}>{error}</p>}

        {!loading && !error && !materialId && (
          <div className={styles.emptyState}>
            <h4>Выберите материал</h4>
            <p>Чтобы увидеть список стандартов</p>
          </div>
        )}

        {!loading && !error && materialId && standards.length === 0 && (
          <div className={styles.emptyState}>
            <h4>Нет стандартов</h4>
            <p>Создайте первый стандарт для этого материала</p>
          </div>
        )}

        {!loading && !error && standards.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Описание</th>
                  <th style={{ width: 180 }}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {standards.map(s => (
                  <tr key={s.id}>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.description || '—'}</td>
                    <td>
                      <div className={styles.actions}>
                        <button
                          className={styles.iconBtn}
                          title="Редактировать"
                          onClick={() => openEdit(s)}
                        >
                          ✏️
                        </button>
                        <button
                          className={styles.iconBtn}
                          title="Просмотр"
                          onClick={() => setViewTarget(s)}
                        >
                          👁️
                        </button>
                        <button
                          className={styles.iconBtnDanger}
                          title="Удалить"
                          onClick={() => setDeleteTarget(s)}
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
      </section>

      <StandardFormModal
        isOpen={formModal.isOpen}
        materialId={materialId}
        editingId={formModal.editingId}
        standard={formModal.editing}
        onClose={closeForm}
        onSaved={afterSave}
      />

      <StandardViewModal
        isOpen={!!viewTarget}
        standard={viewTarget}
        onClose={() => setViewTarget(null)}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Удалить стандарт?"
        message={`Стандарт «${deleteTarget?.name ?? ''}» будет удалён. Если на его методы ссылаются протоколы — удаление не пройдёт.`}
        confirmLabel="Удалить"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}