import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Protocol, PaginatedMeta, ExperimentGroup } from '../api/types';
import { useToast } from '../components/Toast/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog/ConfirmDialog';
import ProtocolViewModal from '../components/ProtocolViewModal/ProtocolViewModal';
import ProtocolEditModal from '../components/ProtocolEditModal/ProtocolEditModal';

import styles from './ProtocolsPage.module.css';

const LIMIT = 10;

interface Filters {
  status: string;
  protocol_id: string;
  lab_name: string;
  start_test_date: string;
  end_test_date: string;
}

const EMPTY_FILTERS: Filters = {
  status: '',
  protocol_id: '',
  lab_name: '',
  start_test_date: '',
  end_test_date: '',
};

export default function ProtocolsPage() {
  const toast = useToast();

  const [protocols, setProtocols] = useState<Protocol[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

  const [deleteTarget, setDeleteTarget] = useState<Protocol | null>(null);
  const [viewTarget, setViewTarget] = useState<Protocol | null>(null);
  const [editTarget, setEditTarget] = useState<Protocol | null>(null);
  const [groups, setGroups] = useState<ExperimentGroup[]>([]);

  useEffect(() => {
    loadProtocols();
  }, [page, filters]);

  async function loadProtocols() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(LIMIT));
      params.set('offset', String(page * LIMIT));

      if (filters.status) params.set('status', filters.status);
      if (filters.protocol_id) params.set('protocol_id', filters.protocol_id);
      if (filters.lab_name) params.set('lab_name', filters.lab_name);
      if (filters.start_test_date) params.set('start_test_date', filters.start_test_date);
      if (filters.end_test_date) params.set('end_test_date', filters.end_test_date);

      const res = await api.getProtocols(params.toString());
      setProtocols(res.items ?? []);
      setMeta(res.meta ?? null);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
  loadGroups();
}, []);

  async function loadGroups() {
  try {
    const res = await api.getGroups('limit=200&offset=0');
    setGroups(res.items ?? []);
  } catch (e) {
    console.error('Failed to load groups', e);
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

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await api.deleteProtocol(deleteTarget.id);
      toast.success('Протокол удалён');
      setDeleteTarget(null);
      loadProtocols();
    } catch (e: any) {
      toast.error('Ошибка удаления: ' + (e.message || ''));
    }
  }

  async function completeProtocol(p: Protocol) {
    if (!confirm(`Завершить протокол «${p.protocol_number}»?`)) return;
    try {
      await api.updateProtocolStatus(p.id, 'completed');
      toast.success('Протокол завершён');
      loadProtocols();
    } catch (e: any) {
      toast.error('Ошибка завершения: ' + (e.message || ''));
    }
  }

  async function downloadPDF(id: string) {
    try {
      const blob = await api.downloadProtocolPDF(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `protocol_${id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('PDF скачан');
    } catch (e: any) {
      toast.error('Ошибка PDF: ' + (e.message || ''));
    }
  }

  function statusLabel(s: string): string {
    switch (s) {
      case 'draft': return 'Черновик';
      case 'completed': return 'Завершён';
      case 'archived': return 'Архив';
      default: return s;
    }
  }

  function statusClass(s: string): string {
    if (s === 'draft') return `${styles.badge} ${styles.badgeWarning}`;
    if (s === 'completed') return `${styles.badge} ${styles.badgeSuccess}`;
    return `${styles.badge} ${styles.badgeInfo}`;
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
        <h2 className={styles.pageTitle}>📋 Протоколы</h2>
        <button
          className={styles.primaryBtn}
          onClick={() => window.location.href = '/protocol-create'}
        >
          + Новый протокол
        </button>
      </header>

      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.formGroup}>
            <label>Статус</label>
            <select
              value={filters.status}
              onChange={e => updateFilter('status', e.target.value)}
            >
              <option value="">Все</option>
              <option value="draft">Черновики</option>
              <option value="completed">Завершённые</option>
              <option value="archived">Архив</option>
            </select>
          </div>
          <div className={styles.formGroup}>
            <label>№ протокола</label>
            <input
              type="text"
              placeholder="Поиск..."
              value={filters.protocol_id}
              onChange={e => updateFilter('protocol_id', e.target.value)}
            />
          </div>
          <div className={styles.formGroup}>
            <label>Лаборатория</label>
            <input
              type="text"
              placeholder="Поиск..."
              value={filters.lab_name}
              onChange={e => updateFilter('lab_name', e.target.value)}
            />
          </div>
          <div className={styles.formGroup}>
            <label>Период с</label>
            <input
              type="date"
              value={filters.start_test_date}
              onChange={e => updateFilter('start_test_date', e.target.value)}
            />
          </div>
          <div className={styles.formGroup}>
            <label>по</label>
            <input
              type="date"
              value={filters.end_test_date}
              onChange={e => updateFilter('end_test_date', e.target.value)}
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

        {!loading && !error && protocols.length === 0 && (
          <div className={styles.emptyState}>
            <h4>Нет протоколов</h4>
            <p>Создайте первый протокол, чтобы начать работу</p>
          </div>
        )}

        {!loading && !error && protocols.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>№ Протокола</th>
                  <th>Дата</th>
                  <th>Лаборатория</th>
                  <th>Оператор</th>
                  <th>Статус</th>
                  <th style={{ width: 220 }}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {protocols.map(p => {
                  const isDraft = p.status === 'draft';
                  return (
                    <tr key={p.id}>
                      <td><strong>{p.protocol_number || p.id.substring(0, 8)}</strong></td>
                      <td>{formatDate(p.test_date || p.created_at)}</td>
                      <td>{p.lab_name || '—'}</td>
                      <td>{p.operator_name || '—'}</td>
                      <td><span className={statusClass(p.status)}>{statusLabel(p.status)}</span></td>
                      <td>
                        <div className={styles.actions}>
                          <button
                            className={styles.iconBtn}
                            title="Просмотр"
                            onClick={() => setViewTarget(p)}
                          >
                            👁️
                          </button>
                          <button
                            className={styles.iconBtn}
                            title="Скачать PDF"
                            onClick={() => downloadPDF(p.id)}
                          >
                            📥
                          </button>
                          {isDraft && (
                            <button
                              className={styles.iconBtn}
                              title="Редактировать"
                              onClick={() => setEditTarget(p)}
                            >
                              ✏️
                            </button>
                          )}
                          {isDraft && (
                            <button
                              className={styles.iconBtn}
                              title="Завершить"
                              onClick={() => completeProtocol(p)}
                            >
                              ✓
                            </button>
                          )}
                          <button
                            className={styles.iconBtnDanger}
                            title="Удалить"
                            onClick={() => setDeleteTarget(p)}
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Удалить протокол?"
        message={`Протокол «${deleteTarget?.protocol_number ?? ''}» будет удалён. Это действие нельзя отменить.`}
        confirmLabel="Удалить"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ProtocolViewModal
        isOpen={!!viewTarget}
        protocolId={viewTarget?.id ?? null}
        onClose={() => setViewTarget(null)}
        onDownloadPDF={downloadPDF}
      />

      <ProtocolEditModal
        isOpen={!!editTarget}
        protocolId={editTarget?.id ?? null}
        groups={groups}
        onClose={() => setEditTarget(null)}
        onSaved={() => {
          loadProtocols();
        }}
      />
    </>
  );
}