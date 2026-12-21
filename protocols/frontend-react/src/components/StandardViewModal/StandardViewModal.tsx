import { useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { api } from '../../api/client';
import type { Standard, StandardFull, ContextDimension } from '../../api/types';
import styles from './StandardViewModal.module.css';

interface StandardViewModalProps {
  isOpen: boolean;
  standard: Standard | null;
  onClose: () => void;
}

export default function StandardViewModal({
  isOpen,
  standard,
  onClose,
}: StandardViewModalProps) {
  const [full, setFull] = useState<StandardFull | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !standard) return;
    loadFull(standard.id);
  }, [isOpen, standard]);

  async function loadFull(id: string) {
    setLoading(true);
    setError(null);
    setFull(null);
    try {
      const data = await api.getStandardFull(id);
      setFull(data);
    } catch (e: any) {
      console.error('StandardViewModal load error:', e);
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  if (!standard) return null;

  const methods = full?.methods ? Object.values(full.methods) : [];
  const dimensions = full?.dimensions || [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`📋 ${standard.name}`}
      size="xl"
    >
      {loading && <p className={styles.muted}>Загрузка...</p>}
      {error && <p className={styles.error}>{error}</p>}

      {!loading && !error && (
        <>
          {standard.description && (
            <div className={styles.section}>
              <div className={styles.infoGrid}>
                <div className={styles.infoItem} style={{ gridColumn: '1 / -1' }}>
                  <span className={styles.infoLabel}>Описание</span>
                  <span className={styles.infoValue}>{standard.description}</span>
                </div>
              </div>
            </div>
          )}

          {dimensions.length > 0 && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>🧭 Параметры контекста</h4>
              <div className={styles.dimensionsList}>
                {dimensions.map(d => (
                  <span key={d.id} className={styles.dimensionBadge}>
                    {d.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className={styles.section}>
            <h4 className={styles.sectionTitle}>⚗️ Методы испытаний ({methods.length})</h4>
            {methods.length === 0 ? (
              <p className={styles.muted}>Нет методов</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Код</th>
                      <th>Название</th>
                      <th>Ед. изм.</th>
                      <th>Формула</th>
                      <th>Обязательный</th>
                    </tr>
                  </thead>
                  <tbody>
                    {methods.map(m => (
                      <tr key={m.method.id}>
                        <td>{m.method.code || '—'}</td>
                        <td>{m.method.name}</td>
                        <td>{m.method.unit}</td>
                        <td>{m.method.formula_expr || '—'}</td>
                        <td>{m.method.is_mandatory ? '✅' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}