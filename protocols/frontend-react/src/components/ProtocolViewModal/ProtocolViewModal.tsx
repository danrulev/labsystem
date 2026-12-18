import { Fragment, useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { api } from '../../api/client';
import type { ProtocolFull } from '../../api/types';
import { useToast } from '../Toast/ToastContext';
import styles from './ProtocolViewModal.module.css';

interface ProtocolViewModalProps {
  isOpen: boolean;
  protocolId: string | null;
  onClose: () => void;
  onDownloadPDF?: (id: string) => void;
}

export default function ProtocolViewModal({
  isOpen,
  protocolId,
  onClose,
  onDownloadPDF,
}: ProtocolViewModalProps) {
  const toast = useToast();
  const [full, setFull] = useState<ProtocolFull | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedInputs, setExpandedInputs] = useState<Record<number, boolean>>({});
  const [noteDetail, setNoteDetail] = useState<{ idx: number; text: string; method: string } | null>(null);

  useEffect(() => {
    if (!isOpen || !protocolId) return;
    loadFull(protocolId);
  }, [isOpen, protocolId]);

  async function loadFull(id: string) {
    setLoading(true);
    setError(null);
    setFull(null);
    setExpandedInputs({});
    setNoteDetail(null);
    try {
      const data = await api.getProtocolFull(id);
      setFull(data);
    } catch (e: any) {
      console.error('ProtocolViewModal load error:', e);
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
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

  function normString(res: ProtocolFull['results'][number]): string {
    const unit = res.method_unit || '';
    if (res.limit_type === 'min' && res.min_value != null) return `≥ ${res.min_value} ${unit}`.trim();
    if (res.limit_type === 'max' && res.max_value != null) return `≤ ${res.max_value} ${unit}`.trim();
    if (res.limit_type === 'range' && res.min_value != null && res.max_value != null) {
      return `${res.min_value} – ${res.max_value} ${unit}`.trim();
    }
    return '—';
  }

  function toggleInputs(idx: number) {
    setExpandedInputs(prev => ({ ...prev, [idx]: !prev[idx] }));
  }

  function showNote(idx: number, text: string, method: string) {
    setNoteDetail({ idx, text, method });
  }

  if (!protocolId) return null;

  const p = full?.protocol;
  const s = full?.sample;
  const m = full?.material;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={p?.protocol_number ? `📋 Протокол ${p.protocol_number}` : '📋 Просмотр протокола'}
      size="xl"
      footer={
        <>
          <button className={styles.footerBtn} onClick={onClose}>Закрыть</button>
          {onDownloadPDF && (
            <button
              className={styles.footerBtnPrimary}
              onClick={() => onDownloadPDF(protocolId)}
            >
              📥 Скачать PDF
            </button>
          )}
        </>
      }
    >
      {loading && <p className={styles.muted}>Загрузка...</p>}
      {error && <p className={styles.error}>{error}</p>}

      {!loading && !error && full && p && s && (
        <>
          {/* Заметки */}
          {(p.note || s.note) && (
            <div className={styles.notesGrid}>
              {p.note && (
                <div className={styles.noteBlock}>
                  <span className={styles.noteLabel}>📝 Заметка к протоколу</span>
                  <div className={styles.noteContent}>{p.note}</div>
                </div>
              )}
              {s.note && (
                <div className={styles.noteBlock}>
                  <span className={styles.noteLabel}>📝 Заметка к пробе</span>
                  <div className={styles.noteContent}>{s.note}</div>
                </div>
              )}
            </div>
          )}

          {/* Основная информация */}
          <div className={styles.section}>
            <h4 className={styles.sectionTitle}>Основная информация</h4>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>№ Протокола</span>
                <span className={styles.infoValue}>{p.protocol_number || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Дата испытания</span>
                <span className={styles.infoValue}>{formatDate(p.test_date || p.created_at)}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Лаборатория</span>
                <span className={styles.infoValue}>{p.lab_name || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Оператор</span>
                <span className={styles.infoValue}>{p.operator_name || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Материал</span>
                <span className={styles.infoValue}>
                  {m?.name || '—'}{m?.code ? ` (${m.code})` : ''}
                </span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Номер пробы</span>
                <span className={styles.infoValue}>{s.sample_number || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Место отбора</span>
                <span className={styles.infoValue}>{s.collection_place || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Дата отбора</span>
                <span className={styles.infoValue}>{formatDate(s.collection_date)}</span>
              </div>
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

          {/* Результаты испытаний */}
          <div className={styles.section}>
            <h4 className={styles.sectionTitle}>📊 Результаты испытаний</h4>
            {full.results.length === 0 ? (
              <p className={styles.muted}>Нет данных</p>
            ) : (
              <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Метод</th>
                        <th>Значение</th>
                        <th>Норма</th>
                        <th>Статус</th>
                        <th>Отклонение</th>
                        <th>Заметка</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {full.results.map((res, idx) => {
                        const hasInputs = res.input_data && Object.keys(res.input_data).length > 0;
                        const expanded = !!expandedInputs[idx];
                        return (
                          <Fragment key={res.id || idx}>
                            <tr>
                              <td>{res.method_name || res.method_id}</td>
                              <td>
                                {res.calculated_value != null
                                  ? `${res.calculated_value.toFixed(2)}${res.method_unit ? ' ' + res.method_unit : ''}`
                                  : '—'}
                              </td>
                              <td className={styles.muted}>{normString(res)}</td>
                              <td>
                                {res.is_compliant === false ? (
                                  <span className={`${styles.badge} ${styles.badgeDanger}`}>✗</span>
                                ) : (
                                  <span className={`${styles.badge} ${styles.badgeSuccess}`}>✓</span>
                                )}
                              </td>
                              <td>
                                {res.deviation_msg ? (
                                  <span style={{ color: '#dc2626' }}>{res.deviation_msg}</span>
                                ) : '—'}
                              </td>
                              <td>
                                {res.note ? (
                                  <span
                                    className={styles.noteIcon}
                                    title="Показать заметку"
                                    onClick={() => showNote(idx, res.note!, res.method_name || res.method_id)}
                                  >
                                    📝
                                  </span>
                                ) : '—'}
                              </td>
                              <td>
                                {hasInputs && (
                                  <button
                                    className={styles.expandBtn}
                                    onClick={() => toggleInputs(idx)}
                                  >
                                    {expanded ? '▾' : '▸'} данные
                                  </button>
                                )}
                              </td>
                            </tr>
                            {hasInputs && expanded && (
                              <tr className={styles.inputsRow}>
                                <td colSpan={7}>
                                  <div className={styles.inputsLabel}>Входные данные</div>
                                  <table className={styles.compactTable}>
                                    <tbody>
                                      {Object.entries(res.input_data!).map(([k, v]) => (
                                        <tr key={k}>
                                          <td><strong>{k}</strong></td>
                                          <td>{String(v)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {noteDetail && (
                  <div className={styles.noteDetail}>
                    <div className={styles.noteBlock}>
                      <span className={styles.noteLabel}>📝 Заметка: {noteDetail.method}</span>
                      <div className={styles.noteContent}>{noteDetail.text}</div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Ситовой анализ */}
          {full.sieve_analyses.length > 0 && (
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
                    {full.sieve_analyses.map((sa, idx) => (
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
          {full.mix_components.length > 0 && (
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
                    {full.mix_components.map((mc, idx) => (
                      <tr key={mc.id || idx}>
                        <td>{mc.material_name || '—'}</td>
                        <td>{mc.content_pct != null ? mc.content_pct : '—'}</td>
                        <td>{mc.content_pct_100 != null ? mc.content_pct_100 : '—'}</td>
                        <td>{mc.dosage_per_1000g != null ? mc.dosage_per_1000g : '—'}</td>
                        <td>
                          {mc.is_additive ? (
                            <span className={`${styles.badge} ${styles.badgeInfo}`}>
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