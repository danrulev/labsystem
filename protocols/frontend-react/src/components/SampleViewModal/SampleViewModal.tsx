import { useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { api } from '../../api/client';
import type { Sample, SampleFull, Material, ExperimentGroup } from '../../api/types';
import styles from './SampleViewModal.module.css';

interface SampleViewModalProps {
  isOpen: boolean;
  sampleId: string | null;
  materials: Material[];
  groups: ExperimentGroup[];
  onClose: () => void;
}

export default function SampleViewModal({
  isOpen,
  sampleId,
  materials,
  groups,
  onClose,
}: SampleViewModalProps) {
  const [full, setFull] = useState<SampleFull | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !sampleId) return;
    loadFull(sampleId);
  }, [isOpen, sampleId]);

  async function loadFull(id: string) {
    setLoading(true);
    setError(null);
    setFull(null);
    try {
      const data = await api.getSampleFull(id);
      setFull(data);
    } catch (e: any) {
      console.error('SampleViewModal load error:', e);
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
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

  function translateShape(shape?: string): string {
    const shapes: Record<string, string> = {
      cube: 'Куб', cylinder: 'Цилиндр', prism: 'Призма',
      sphere: 'Сфера', irregular: 'Неправильная',
    };
    return shape ? (shapes[shape] || shape) : '—';
  }

  if (!sampleId) return null;

  const s: Sample | null = full?.sample ?? null;
  const sieve = full?.sieve_analyses ?? [];
  const mix = full?.mix_components ?? [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={s ? `🧫 Образец ${s.sample_number}` : '🧫 Просмотр образца'}
      size="xl"
      footer={
        <button
          className={styles.muted}
          style={{
            padding: '10px 16px',
            fontWeight: 600,
            background: '#fff',
            border: '1px solid #cbd5e1',
            borderRadius: 10,
            cursor: 'pointer',
            color: '#0f172a',
          }}
          onClick={onClose}
        >
          Закрыть
        </button>
      }
    >
      {loading && <p className={styles.muted}>Загрузка...</p>}
      {error && <p className={styles.error}>{error}</p>}

      {!loading && !error && s && (
        <>
          {/* Основные данные */}
          <div className={styles.section}>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Номер образца</span>
                <span className={styles.infoValue}>{s.sample_number || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Материал</span>
                <span className={styles.infoValue}>{getMaterialName(s.material_id)}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Группа</span>
                <span className={styles.infoValue}>{getGroupName(s.group_id)}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Место отбора</span>
                <span className={styles.infoValue}>{s.collection_place || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Дата отбора</span>
                <span className={styles.infoValue}>{formatDate(s.collection_date)}</span>
              </div>
              {s.note && (
                <div className={styles.infoItem} style={{ gridColumn: '1 / -1' }}>
                  <span className={styles.infoLabel}>Заметка</span>
                  <span className={styles.infoValue}>{s.note}</span>
                </div>
              )}
            </div>
          </div>

          {/* Смесь и рецепт */}
          {(s.mix_type || s.recipe_number || s.object_name || s.standard_code) && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>🏗️ Смесь и рецепт</h4>
              <div className={styles.infoGrid}>
                {s.mix_type && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Тип смеси</span>
                    <span className={styles.infoValue}>{s.mix_type}</span>
                  </div>
                )}
                {s.recipe_number && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Рецепт №</span>
                    <span className={styles.infoValue}>{s.recipe_number}</span>
                  </div>
                )}
                {s.object_name && (
                  <div className={styles.infoItem} style={{ gridColumn: '1 / -1' }}>
                    <span className={styles.infoLabel}>Объект</span>
                    <span className={styles.infoValue}>{s.object_name}</span>
                  </div>
                )}
                {s.standard_code && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Стандарт</span>
                    <span className={styles.infoValue}>{s.standard_code}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Параметры образца */}
          {(s.length_mm != null || s.width_mm != null || s.height_mm != null ||
            s.weight_grams != null || s.shape || s.color || s.batch_number || s.manufacturer) && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>📐 Параметры образца</h4>
              <div className={styles.infoGrid}>
                {s.length_mm != null && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Длина</span>
                    <span className={styles.infoValue}>{s.length_mm} мм</span>
                  </div>
                )}
                {s.width_mm != null && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Ширина</span>
                    <span className={styles.infoValue}>{s.width_mm} мм</span>
                  </div>
                )}
                {s.height_mm != null && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Высота</span>
                    <span className={styles.infoValue}>{s.height_mm} мм</span>
                  </div>
                )}
                {s.weight_grams != null && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Вес</span>
                    <span className={styles.infoValue}>{s.weight_grams} г</span>
                  </div>
                )}
                {s.shape && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Форма</span>
                    <span className={styles.infoValue}>{translateShape(s.shape)}</span>
                  </div>
                )}
                {s.color && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Цвет</span>
                    <span className={styles.infoValue}>{s.color}</span>
                  </div>
                )}
                {s.batch_number && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Партия</span>
                    <span className={styles.infoValue}>{s.batch_number}</span>
                  </div>
                )}
                {s.manufacturer && (
                  <div className={styles.infoItem}>
                    <span className={styles.infoLabel}>Производитель</span>
                    <span className={styles.infoValue}>{s.manufacturer}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Фото */}
          {s.photo_url && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>🖼️ Фото</h4>
              <img src={s.photo_url} alt="Фото образца" className={styles.photo} />
            </div>
          )}

          {/* Ситовой анализ */}
          {sieve.length > 0 && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>📊 Зерновой состав</h4>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Сито, мм</th>
                      <th>Проход, %</th>
                      <th>Остаток, %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sieve.map((sa, idx) => (
                      <tr key={sa.id || idx}>
                        <td>{sa.sieve_size_mm}</td>
                        <td>{sa.passing_pct}</td>
                        <td>{sa.retained_pct != null ? sa.retained_pct : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Состав смеси */}
          {mix.length > 0 && (
            <div className={styles.section}>
              <h4 className={styles.sectionTitle}>🧱 Состав смеси</h4>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Наименование</th>
                      <th>%, сверх 100</th>
                      <th>%, в 100</th>
                      <th>Дозировка / 1000 кг</th>
                      <th>Аддитив</th>
                      <th>% в битуме</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mix.map((mc, idx) => (
                      <tr key={mc.id || idx}>
                        <td>{mc.material_name || '—'}</td>
                        <td>{mc.content_pct != null ? mc.content_pct : '—'}</td>
                        <td>{mc.content_pct_100 != null ? mc.content_pct_100 : '—'}</td>
                        <td>{mc.dosage_per_1000g != null ? mc.dosage_per_1000g : '—'}</td>
                        <td>
                          {mc.is_additive ? (
                            <span className={styles.badge}>
                              {mc.additive_type || ''} {mc.additive_name || ''}
                            </span>
                          ) : '—'}
                        </td>
                        <td>{mc.additive_pct_in_binder != null ? mc.additive_pct_in_binder + ' %' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}