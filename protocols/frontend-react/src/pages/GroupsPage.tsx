import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { ExperimentGroup, Material, PaginatedMeta } from '../api/types';
import styles from './GroupsPage.module.css';

export default function GroupsPage() {
  const [groups, setGroups] = useState<ExperimentGroup[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState('');

  const LIMIT = 20;

  useEffect(() => {
    loadMaterials();
  }, []);

  useEffect(() => {
    loadGroups();
  }, [page, status]);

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
      if (status) params.set('status', status);
      const res = await api.getGroups(params.toString());
      setGroups(res.items ?? []);
      setMeta(res.meta ?? null);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  function getMaterialName(id: string): string {
    return materials.find(m => m.id === id)?.name ?? '—';
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>🗂️ Группы испытаний</h2>
        <button className={styles.primaryBtn}>+ Новая группа</button>
      </header>

      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.formGroup}>
            <label>Статус</label>
            <select value={status} onChange={e => { setStatus(e.target.value); setPage(0); }}>
              <option value="">Все</option>
              <option value="draft">Черновик</option>
              <option value="in_progress">В работе</option>
              <option value="completed">Завершено</option>
              <option value="archived">Архив</option>
            </select>
          </div>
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
            Страница {(meta?.page ?? 1)} из {(meta?.total_pages ?? 1)}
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
    </>
  );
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
  const base = styles.badge;
  if (s === 'draft') return `${base} ${styles.badgeWarning}`;
  if (s === 'completed') return `${base} ${styles.badgeSuccess}`;
  return `${base} ${styles.badgeInfo}`;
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