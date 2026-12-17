import { useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { api } from '../../api/client';
import type { ExperimentGroup, Material, Protocol, Sample } from '../../api/types';
import { useToast } from '../Toast/ToastContext';
import styles from './GroupViewModal.module.css';

interface GroupViewModalProps {
  isOpen: boolean;
  group: ExperimentGroup | null;
  materials: Material[];
  onClose: () => void;
  onOpenProtocol?: (protocolId: string) => void;
  onDownloadPDF?: (groupId: string) => void;
}

export default function GroupViewModal({
  isOpen,
  group,
  materials,
  onClose,
  onOpenProtocol,
  onDownloadPDF,
}: GroupViewModalProps) {
  const toast = useToast();
  const [protocols, setProtocols] = useState<Protocol[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !group) return;
    loadData(group.id);
  }, [isOpen, group]);

  async function loadData(groupId: string) {
    setLoading(true);
    setError(null);
    setProtocols([]);
    setSamples([]);
    try {
      const [p, s] = await Promise.all([
        api.getProtocolsByGroup(groupId).catch(() => []),
        api.getSamplesByGroup(groupId).catch(() => []),
      ]);
      setProtocols(Array.isArray(p) ? p : []);
      setSamples(Array.isArray(s) ? s : []);
    } catch (e: any) {
      console.error('GroupViewModal load error:', e);
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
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

  if (!group) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={group.name}
      size="xl"
      footer={
        <>
          <button
            className={styles.iconBtn}
            style={{ padding: '10px 16px', fontWeight: 600 }}
            onClick={onClose}
          >
            Закрыть
          </button>
          {onDownloadPDF && (
            <button
              className={styles.iconBtn}
              style={{ padding: '10px 16px', fontWeight: 600, background: '#2563eb', color: '#fff', border: 'none' }}
              onClick={() => onDownloadPDF(group.id)}
            >
              📥 Скачать PDF
            </button>
          )}
        </>
      }
    >
      {/* Информация о группе */}
      <div className={styles.section}>
        <div className={styles.infoGrid}>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Проект</span>
            <span className={styles.infoValue}>{group.project_name || '—'}</span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Тип объекта</span>
            <span className={styles.infoValue}>{group.object_type || '—'}</span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Заказчик</span>
            <span className={styles.infoValue}>{group.customer || '—'}</span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Контракт</span>
            <span className={styles.infoValue}>{group.contract_number || '—'}</span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Статус</span>
            <span className={styles.infoValue}>
              <span className={statusClass(group.status)}>{statusLabel(group.status)}</span>
            </span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Ответственный</span>
            <span className={styles.infoValue}>{group.responsible_person_name || '—'}</span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Место</span>
            <span className={styles.infoValue}>{group.location || '—'}</span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Материал</span>
            <span className={styles.infoValue}>{getMaterialName(group.material_id)}</span>
          </div>
          <div className={styles.infoItem}>
            <span className={styles.infoLabel}>Создана</span>
            <span className={styles.infoValue}>{formatDate(group.created_at)}</span>
          </div>
          {group.description && (
            <div className={styles.infoItem} style={{ gridColumn: '1 / -1' }}>
              <span className={styles.infoLabel}>Описание</span>
              <span className={styles.infoValue}>{group.description}</span>
            </div>
          )}
        </div>
      </div>

      {loading && <p className={styles.muted}>Загрузка...</p>}
      {error && <p className={styles.error}>{error}</p>}

      {!loading && !error && (
        <>
          {/* Протоколы */}
          <div className={styles.section}>
            <h4 className={styles.sectionTitle}>📋 Протоколы</h4>
            {protocols.length === 0 ? (
              <p className={styles.muted}>Нет протоколов</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>№</th>
                      <th>Дата</th>
                      <th>Статус</th>
                      <th>Действия</th>
                    </tr>
                  </thead>
                  <tbody>
                    {protocols.slice(0, 10).map(p => (
                      <tr key={p.id}>
                        <td>{p.protocol_number || p.id.substring(0, 8)}</td>
                        <td>{formatDate(p.created_at)}</td>
                        <td>
                          <span className={p.status === 'draft' ? styles.badgeWarning : styles.badgeSuccess}>
                            {p.status === 'draft' ? 'Черновик' : 'Завершён'}
                          </span>
                        </td>
                        <td>
                          <button
                            className={styles.iconBtn}
                            title="Просмотр"
                            onClick={() => onOpenProtocol?.(p.id)}
                          >
                            👁️
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {protocols.length > 10 && (
              <p className={styles.muted} style={{ marginTop: 8 }}>
                + ещё {protocols.length - 10} протоколов
              </p>
            )}
          </div>

          {/* Пробы */}
          <div className={styles.section}>
            <h4 className={styles.sectionTitle}>🧫 Пробы</h4>
            {samples.length === 0 ? (
              <p className={styles.muted}>Нет проб</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>№</th>
                      <th>Место отбора</th>
                      <th>Дата</th>
                    </tr>
                  </thead>
                  <tbody>
                    {samples.slice(0, 10).map(s => (
                      <tr key={s.id}>
                        <td>{s.sample_number || s.id.substring(0, 8)}</td>
                        <td>{s.collection_place || '—'}</td>
                        <td>{formatDate(s.collection_date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {samples.length > 10 && (
              <p className={styles.muted} style={{ marginTop: 8 }}>
                + ещё {samples.length - 10} проб
              </p>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}