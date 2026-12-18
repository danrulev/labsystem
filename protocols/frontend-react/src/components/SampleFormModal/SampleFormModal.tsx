import { FormEvent, useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { useToast } from '../Toast/ToastContext';
import { api } from '../../api/client';
import type {
  Material,
  ExperimentGroup,
  Sample,
  SampleFull,
  SieveAnalysis,
  MixComponent,
} from '../../api/types';
import styles from './SampleFormModal.module.css';

interface SampleFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  materials: Material[];
  groups: ExperimentGroup[];
  editingId?: string | null;
}

type TabKey = 'main' | 'mix' | 'dims';

export default function SampleFormModal({
  isOpen,
  onClose,
  onSaved,
  materials,
  groups,
  editingId,
}: SampleFormModalProps) {
  const toast = useToast();
  const isEdit = !!editingId;

  const [tab, setTab] = useState<TabKey>('main');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Поля формы
  const [sampleNumber, setSampleNumber] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [collectionPlace, setCollectionPlace] = useState('');
  const [collectionDate, setCollectionDate] = useState('');
  const [note, setNote] = useState('');

  const [mixType, setMixType] = useState('');
  const [recipeNumber, setRecipeNumber] = useState('');
  const [objectName, setObjectName] = useState('');
  const [standardCode, setStandardCode] = useState('');

  const [lengthMM, setLengthMM] = useState('');
  const [widthMM, setWidthMM] = useState('');
  const [heightMM, setHeightMM] = useState('');
  const [weightGrams, setWeightGrams] = useState('');
  const [shape, setShape] = useState('');
  const [color, setColor] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [photoURL, setPhotoURL] = useState('');

  // Коллекции
  const [sieve, setSieve] = useState<SieveAnalysis[]>([]);
  const [mix, setMix] = useState<MixComponent[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setTab('main');
    setErrors({});

    if (editingId) {
      loadFull(editingId);
    } else {
      resetForm();
    }
  }, [isOpen, editingId]);

  function resetForm() {
    setSampleNumber('');
    setMaterialId('');
    setGroupId('');
    setCollectionPlace('');
    setCollectionDate('');
    setNote('');
    setMixType('');
    setRecipeNumber('');
    setObjectName('');
    setStandardCode('');
    setLengthMM('');
    setWidthMM('');
    setHeightMM('');
    setWeightGrams('');
    setShape('');
    setColor('');
    setBatchNumber('');
    setManufacturer('');
    setPhotoURL('');
    setSieve([emptySieve()]);
    setMix([emptyMix()]);
  }

  async function loadFull(id: string) {
    setLoading(true);
    try {
      const full: SampleFull = await api.getSampleFull(id);
      const s = full.sample;
      setSampleNumber(s.sample_number || '');
      setMaterialId(s.material_id || '');
      setGroupId(s.group_id || '');
      setCollectionPlace(s.collection_place || '');
      setCollectionDate(s.collection_date ? s.collection_date.split('T')[0] : '');
      setNote(s.note || '');
      setMixType(s.mix_type || '');
      setRecipeNumber(s.recipe_number || '');
      setObjectName(s.object_name || '');
      setStandardCode(s.standard_code || '');
      setLengthMM(s.length_mm != null ? String(s.length_mm) : '');
      setWidthMM(s.width_mm != null ? String(s.width_mm) : '');
      setHeightMM(s.height_mm != null ? String(s.height_mm) : '');
      setWeightGrams(s.weight_grams != null ? String(s.weight_grams) : '');
      setShape(s.shape || '');
      setColor(s.color || '');
      setBatchNumber(s.batch_number || '');
      setManufacturer(s.manufacturer || '');
      setPhotoURL(s.photo_url || '');
      setSieve(full.sieve_analyses?.length ? full.sieve_analyses : [emptySieve()]);
      setMix(full.mix_components?.length ? full.mix_components : [emptyMix()]);
    } catch (e: any) {
      console.error('Load sample full error:', e);
      toast.error('Ошибка загрузки: ' + (e.message || ''));
    } finally {
      setLoading(false);
    }
  }

  function emptySieve(): SieveAnalysis {
    return { sieve_size_mm: 0, passing_pct: 0, retained_pct: null, sort_order: 0 };
  }

  function emptyMix(): MixComponent {
    return {
      material_name: '',
      content_pct: null,
      content_pct_100: null,
      dosage_per_1000g: null,
      is_additive: false,
      additive_type: '',
      additive_name: '',
      additive_pct_in_binder: null,
      sort_order: 0,
    };
  }

  function updateSieve(idx: number, patch: Partial<SieveAnalysis>) {
    setSieve(prev => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  }
  function addSieve() {
    setSieve(prev => [...prev, { ...emptySieve(), sort_order: prev.length }]);
  }
  function removeSieve(idx: number) {
    setSieve(prev => prev.filter((_, i) => i !== idx));
  }

  function updateMix(idx: number, patch: Partial<MixComponent>) {
    setMix(prev => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  }
  function addMix() {
    setMix(prev => [...prev, { ...emptyMix(), sort_order: prev.length }]);
  }
  function removeMix(idx: number) {
    setMix(prev => prev.filter((_, i) => i !== idx));
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!sampleNumber.trim()) e.sampleNumber = 'Укажите номер образца';
    if (!materialId) e.materialId = 'Выберите материал';
    if (!isEdit && !groupId) e.groupId = 'Выберите группу';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate()) {
      setTab('main');
      return;
    }

    setSaving(true);
    try {
      const sieveClean = sieve
        .filter(s => s.sieve_size_mm > 0 || s.passing_pct > 0)
        .map((s, i) => ({ ...s, sort_order: i }));
      const mixClean = mix
        .filter(m => m.material_name.trim() !== '')
        .map((m, i) => ({ ...m, sort_order: i }));

      const payload: any = {
        sample_number: sampleNumber.trim(),
        material_id: materialId,
        collection_place: collectionPlace.trim(),
        collection_date: collectionDate
          ? new Date(collectionDate + 'T00:00:00Z').toISOString()
          : null,
        note: note.trim(),
        mix_type: mixType.trim(),
        recipe_number: recipeNumber.trim(),
        object_name: objectName.trim(),
        standard_code: standardCode.trim(),
        length_mm: numOrNull(lengthMM),
        width_mm: numOrNull(widthMM),
        height_mm: numOrNull(heightMM),
        weight_grams: numOrNull(weightGrams),
        shape: shape.trim(),
        color: color.trim(),
        batch_number: batchNumber.trim(),
        manufacturer: manufacturer.trim(),
        photo_url: photoURL.trim(),
        sieve_analyses: sieveClean,
        mix_components: mixClean,
      };

      if (isEdit && editingId) {
        payload.group_id = groupId || null;
        await api.updateSample(editingId, payload);
        toast.success('Образец обновлён');
      } else {
        payload.group_id = groupId;
        await api.createSample(payload);
        toast.success('Образец создан');
      }
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Save sample error:', err);
      toast.error('Ошибка сохранения: ' + (err.message || ''));
    } finally {
      setSaving(false);
    }
  }

  function numOrNull(v: string): number | null {
    const t = v.trim();
    if (!t) return null;
    const n = parseFloat(t);
    return isNaN(n) ? null : n;
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? '✏️ Редактирование образца' : '➕ Новый образец'}
      size="lg"
      footer={
        <>
          <button type="button" className={styles.secondaryBtn} onClick={onClose} disabled={saving}>
            Отмена
          </button>
          <button
            type="submit"
            form="sample-form"
            className={styles.primaryBtn}
            disabled={saving || loading}
          >
            {saving ? 'Сохранение...' : '💾 Сохранить'}
          </button>
        </>
      }
    >
      {loading ? (
        <p className={styles.muted}>Загрузка...</p>
      ) : (
        <>
          <div className={styles.tabs}>
            <button
              type="button"
              className={`${styles.tab} ${tab === 'main' ? styles.tabActive : ''}`}
              onClick={() => setTab('main')}
            >
              Основное
            </button>
            <button
              type="button"
              className={`${styles.tab} ${tab === 'mix' ? styles.tabActive : ''}`}
              onClick={() => setTab('mix')}
            >
              Смесь и состав
            </button>
            <button
              type="button"
              className={`${styles.tab} ${tab === 'dims' ? styles.tabActive : ''}`}
              onClick={() => setTab('dims')}
            >
              Размеры и фото
            </button>
          </div>

          <form id="sample-form" onSubmit={handleSubmit}>
            {tab === 'main' && (
              <>
                <div className={styles.formRow2}>
                  <div className={`${styles.formGroup} ${errors.sampleNumber ? styles.hasError : ''}`}>
                    <label>Номер образца <span className={styles.required}>*</span></label>
                    <input
                      type="text"
                      value={sampleNumber}
                      onChange={e => setSampleNumber(e.target.value)}
                      autoFocus
                    />
                    {errors.sampleNumber && <div className={styles.error}>{errors.sampleNumber}</div>}
                  </div>

                  <div className={`${styles.formGroup} ${errors.materialId ? styles.hasError : ''}`}>
                    <label>Материал <span className={styles.required}>*</span></label>
                    <select value={materialId} onChange={e => setMaterialId(e.target.value)}>
                      <option value="">-- Выберите материал --</option>
                      {materials.map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                    {errors.materialId && <div className={styles.error}>{errors.materialId}</div>}
                  </div>

                  <div className={`${styles.formGroup} ${errors.groupId ? styles.hasError : ''}`}>
                    <label>
                      Группа {!isEdit && <span className={styles.required}>*</span>}
                    </label>
                    <select value={groupId} onChange={e => setGroupId(e.target.value)}>
                      <option value="">-- Без группы --</option>
                      {groups.map(g => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                    </select>
                    {errors.groupId && <div className={styles.error}>{errors.groupId}</div>}
                  </div>

                  <div className={styles.formGroup}>
                    <label>Место отбора</label>
                    <input
                      type="text"
                      value={collectionPlace}
                      onChange={e => setCollectionPlace(e.target.value)}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label>Дата отбора</label>
                    <input
                      type="date"
                      value={collectionDate}
                      onChange={e => setCollectionDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label>Заметка</label>
                  <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} />
                </div>
              </>
            )}

            {tab === 'mix' && (
              <>
                <div className={styles.formRow2}>
                  <div className={styles.formGroup}>
                    <label>Тип смеси</label>
                    <input
                      type="text"
                      value={mixType}
                      onChange={e => setMixType(e.target.value)}
                      placeholder="А16 Вл"
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Номер рецепта</label>
                    <input
                      type="text"
                      value={recipeNumber}
                      onChange={e => setRecipeNumber(e.target.value)}
                      placeholder="27"
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Объект / участок</label>
                    <input
                      type="text"
                      value={objectName}
                      onChange={e => setObjectName(e.target.value)}
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Стандарт (код)</label>
                    <input
                      type="text"
                      value={standardCode}
                      onChange={e => setStandardCode(e.target.value)}
                      placeholder="ГОСТ Р 58406.2-2020"
                    />
                  </div>
                </div>

                <div className={styles.sectionHeader}>
                  <h4 className={styles.sectionTitle}>📊 Зерновой состав</h4>
                  <button type="button" className={styles.addBtn} onClick={addSieve}>
                    + Сито
                  </button>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Сито, мм</th>
                        <th>Проход, %</th>
                        <th>Остаток, %</th>
                        <th style={{ width: 40 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {sieve.map((s, idx) => (
                        <tr key={idx}>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={s.sieve_size_mm || ''}
                              onChange={e => updateSieve(idx, { sieve_size_mm: parseFloat(e.target.value) || 0 })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={s.passing_pct || ''}
                              onChange={e => updateSieve(idx, { passing_pct: parseFloat(e.target.value) || 0 })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={s.retained_pct ?? ''}
                              onChange={e => updateSieve(idx, {
                                retained_pct: e.target.value === '' ? null : parseFloat(e.target.value),
                              })}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className={styles.removeBtn}
                              onClick={() => removeSieve(idx)}
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className={styles.sectionHeader}>
                  <h4 className={styles.sectionTitle}>🧱 Состав смеси</h4>
                  <button type="button" className={styles.addBtn} onClick={addMix}>
                    + Компонент
                  </button>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Наименование</th>
                        <th>%, сверх 100</th>
                        <th>%, в 100</th>
                        <th>Дозировка</th>
                        <th>Аддитив</th>
                        <th>Тип</th>
                        <th>Название</th>
                        <th>% в битуме</th>
                        <th style={{ width: 40 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {mix.map((m, idx) => (
                        <tr key={idx}>
                          <td>
                            <input
                              type="text"
                              value={m.material_name}
                              onChange={e => updateMix(idx, { material_name: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={m.content_pct ?? ''}
                              onChange={e => updateMix(idx, {
                                content_pct: e.target.value === '' ? null : parseFloat(e.target.value),
                              })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={m.content_pct_100 ?? ''}
                              onChange={e => updateMix(idx, {
                                content_pct_100: e.target.value === '' ? null : parseFloat(e.target.value),
                              })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={m.dosage_per_1000g ?? ''}
                              onChange={e => updateMix(idx, {
                                dosage_per_1000g: e.target.value === '' ? null : parseFloat(e.target.value),
                              })}
                            />
                          </td>
                          <td>
                            <input
                              type="checkbox"
                              checked={m.is_additive}
                              onChange={e => updateMix(idx, { is_additive: e.target.checked })}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={m.additive_type || ''}
                              onChange={e => updateMix(idx, { additive_type: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={m.additive_name || ''}
                              onChange={e => updateMix(idx, { additive_name: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              step="0.01"
                              value={m.additive_pct_in_binder ?? ''}
                              onChange={e => updateMix(idx, {
                                additive_pct_in_binder: e.target.value === '' ? null : parseFloat(e.target.value),
                              })}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className={styles.removeBtn}
                              onClick={() => removeMix(idx)}
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {tab === 'dims' && (
              <>
                <div className={styles.formRow4}>
                  <div className={styles.formGroup}>
                    <label>Длина, мм</label>
                    <input type="number" step="0.01" value={lengthMM} onChange={e => setLengthMM(e.target.value)} />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Ширина, мм</label>
                    <input type="number" step="0.01" value={widthMM} onChange={e => setWidthMM(e.target.value)} />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Высота, мм</label>
                    <input type="number" step="0.01" value={heightMM} onChange={e => setHeightMM(e.target.value)} />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Вес, г</label>
                    <input type="number" step="0.01" value={weightGrams} onChange={e => setWeightGrams(e.target.value)} />
                  </div>
                </div>

                <div className={styles.formRow2}>
                  <div className={styles.formGroup}>
                    <label>Форма</label>
                    <select value={shape} onChange={e => setShape(e.target.value)}>
                      <option value="">—</option>
                      <option value="cube">Куб</option>
                      <option value="cylinder">Цилиндр</option>
                      <option value="prism">Призма</option>
                      <option value="sphere">Сфера</option>
                      <option value="irregular">Неправильная</option>
                    </select>
                  </div>
                  <div className={styles.formGroup}>
                    <label>Цвет</label>
                    <input type="text" value={color} onChange={e => setColor(e.target.value)} />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Партия</label>
                    <input type="text" value={batchNumber} onChange={e => setBatchNumber(e.target.value)} />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Производитель</label>
                    <input type="text" value={manufacturer} onChange={e => setManufacturer(e.target.value)} />
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label>URL фото</label>
                  <input type="url" value={photoURL} onChange={e => setPhotoURL(e.target.value)} />
                </div>
              </>
            )}
          </form>
        </>
      )}
    </Modal>
  );
}