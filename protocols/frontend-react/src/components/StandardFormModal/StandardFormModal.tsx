import { FormEvent, useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { useToast } from '../Toast/ToastContext';
import { api } from '../../api/client';
import type {
  ContextDimensionDTO,
  CreateMethodDTO,
  UpdateMethodDTO,
  Standard,
} from '../../api/types';
import MethodEditor from '../MethodEditor/MethodEditor';
import styles from './StandardFormModal.module.css';

interface StandardFormModalProps {
  isOpen: boolean;
  materialId: string;
  editingId?: string | null;
  standard?: Standard | null;
  onClose: () => void;
  onSaved: () => void;
}

const KEY_NAME_REGEX = /^[a-zA-Z0-9_-]+$/;

export default function StandardFormModal({
  isOpen,
  materialId,
  editingId,
  standard,
  onClose,
  onSaved,
}: StandardFormModalProps) {
  const toast = useToast();
  const isEdit = !!editingId;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dimensions, setDimensions] = useState<ContextDimensionDTO[]>([]);
  const [methods, setMethods] = useState<UpdateMethodDTO[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingId) {
      loadFull(editingId);
    } else {
      resetForm();
    }
  }, [isOpen, editingId, standard]);

  function resetForm() {
    setName('');
    setDescription('');
    setDimensions([]);
    setMethods([]);
    setErrors({});
  }

  async function loadFull(id: string) {
    setLoading(true);
    try {
      const full = await api.getStandardFull(id);

      setName(standard?.name || '');
      setDescription(standard?.description || '');

      const dims: ContextDimensionDTO[] = (full.dimensions || []).map(d => ({
        key_name: d.key_name,
        label: d.label,
        data_type: d.data_type,
        possible_values: d.possible_values || [],
      }));
      setDimensions(dims);

      const methodList: UpdateMethodDTO[] = Object.values(full.methods || {}).map(mf => ({
        id: mf.method.id,
        code: mf.method.code || '',
        name: mf.method.name,
        is_mandatory: mf.method.is_mandatory,
        formula_expr: mf.method.formula_expr || '',
        unit: mf.method.unit,
        inputs: (mf.inputs || []).map(i => ({
          param_key: i.param_key,
          label: i.label,
          unit: i.unit || '',
          input_type: i.input_type,
          is_required: i.is_required,
        })),
        limits: (mf.limits || []).map(l => ({
          limit_type: l.limit_type,
          min_value: l.min_value ?? null,
          max_value: l.max_value ?? null,
          discrete_values: l.discrete_values || [],
          conditions: (mf.limit_conditions?.[l.id] || []).map(c => ({
            dimension_key: c.dimension_key,
            operator: c.condition_operator,
            expected_value: c.expected_value,
          })),
        })),
      }));
      setMethods(methodList);
    } catch (e: any) {
      console.error('loadFull error:', e);
      toast.error('Ошибка загрузки стандарта: ' + (e.message || ''));
    } finally {
      setLoading(false);
    }
  }

  function addDimension() {
    setDimensions(prev => [
      ...prev,
      { key_name: '', label: '', data_type: 'enum', possible_values: [] },
    ]);
  }

  function updateDimension(idx: number, patch: Partial<ContextDimensionDTO>) {
    setDimensions(prev => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  }

  function removeDimension(idx: number) {
    setDimensions(prev => prev.filter((_, i) => i !== idx));
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Укажите название';

    dimensions.forEach((d, i) => {
      const key = d.key_name.trim();

      if (!key) {
        e[`dim_${i}_key`] = `Параметр #${i + 1}: укажите ключ`;
      } else if (!KEY_NAME_REGEX.test(key)) {
        e[`dim_${i}_key`] = `Параметр #${i + 1}: ключ — только латиница, цифры, _ и -`;
      } else if (key.length > 50) {
        e[`dim_${i}_key`] = `Параметр #${i + 1}: ключ — не более 50 символов`;
      }

      if (!d.label.trim()) {
        e[`dim_${i}_label`] = `Параметр #${i + 1}: укажите название`;
      }

      if (d.data_type === 'enum' && (!d.possible_values || d.possible_values.length === 0)) {
        e[`dim_${i}_values`] = `Параметр #${i + 1}: укажите возможные значения`;
      }
    });

    methods.forEach((m, i) => {
      if (!m.name.trim()) e[`method_${i}_name`] = `Метод #${i + 1}: укажите название`;
      if (!m.unit.trim()) e[`method_${i}_unit`] = `Метод #${i + 1}: укажите ед. изм.`;
    });

    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate()) {
      toast.error('Заполните обязательные поля');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        material_id: materialId,
        name: name.trim(),
        description: description.trim(),
        dimensions: dimensions.map(d => ({
          key_name: d.key_name.trim(),
          label: d.label.trim(),
          data_type: d.data_type,
          possible_values: d.possible_values || [],
        })),
        methods,
      };

      if (isEdit && editingId) {
        await api.updateStandard(editingId, payload);
        toast.success('Стандарт обновлён');
      } else {
        await api.createStandard(payload);
        toast.success('Стандарт создан');
      }
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Save standard error:', err);
      toast.error('Ошибка сохранения: ' + (err.message || ''));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? '✏️ Редактирование стандарта' : '➕ Новый стандарт'}
      size="lg"
      footer={
        <>
          <button type="button" className={styles.secondaryBtn} onClick={onClose} disabled={saving}>
            Отмена
          </button>
          <button
            type="submit"
            form="standard-form"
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
        <form id="standard-form" onSubmit={handleSubmit}>
          <div className={`${styles.formGroup} ${errors.name ? styles.hasError : ''}`}>
            <label>Название <span className={styles.required}>*</span></label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="ГОСТ 9128-2013"
              autoFocus
            />
            {errors.name && <div className={styles.error}>{errors.name}</div>}
          </div>

          <div className={styles.formGroup}>
            <label>Описание</label>
            <textarea
              rows={3}
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </div>

          <div className={styles.sectionHeader}>
            <h4 className={styles.sectionTitle}>🧭 Параметры контекста ({dimensions.length})</h4>
            <button type="button" className={styles.addBtn} onClick={addDimension}>
              + Параметр
            </button>
          </div>
          <p className={styles.hint}>
            Укажите параметры, которые будут использоваться для применения нормативов.
            <br />
            <strong>Ключ</strong> — технический идентификатор (латиница, цифры, <code>_</code>, <code>-</code>):
            например, <code>climate_zone</code>. Используется в условиях нормативов и параметрах пробы.
          </p>

          {dimensions.length > 0 && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Ключ</th>
                    <th>Название</th>
                    <th>Тип</th>
                    <th>Значения</th>
                    <th style={{ width: 40 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {dimensions.map((dim, idx) => (
                    <tr key={idx}>
                      <td>
                        <input
                          type="text"
                          value={dim.key_name}
                          onChange={e => updateDimension(idx, { key_name: e.target.value })}
                          placeholder="climate_zone"
                          title="Латиница, цифры, _ и -. Например: climate_zone"
                          className={errors[`dim_${idx}_key`] ? styles.inputError : ''}
                        />
                        {errors[`dim_${idx}_key`] && (
                          <div className={styles.error}>{errors[`dim_${idx}_key`]}</div>
                        )}
                      </td>
                      <td>
                        <input
                          type="text"
                          value={dim.label}
                          onChange={e => updateDimension(idx, { label: e.target.value })}
                          placeholder="Климатическая зона"
                          className={errors[`dim_${idx}_label`] ? styles.inputError : ''}
                        />
                        {errors[`dim_${idx}_label`] && (
                          <div className={styles.error}>{errors[`dim_${idx}_label`]}</div>
                        )}
                      </td>
                      <td>
                        <select
                          value={dim.data_type}
                          onChange={e => updateDimension(idx, { data_type: e.target.value })}
                        >
                          <option value="enum">Список</option>
                          <option value="string">Строка</option>
                          <option value="number">Число</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="text"
                          value={(dim.possible_values || []).join(', ')}
                          onChange={e => updateDimension(idx, {
                            possible_values: e.target.value
                              .split(',')
                              .map(s => s.trim())
                              .filter(s => s !== ''),
                          })}
                          placeholder={
                            dim.data_type === 'enum'
                              ? 'I, II, III'
                              : dim.data_type === 'number'
                              ? '10'
                              : 'Значение'
                          }
                          className={errors[`dim_${idx}_values`] ? styles.inputError : ''}
                        />
                        {errors[`dim_${idx}_values`] && (
                          <div className={styles.error}>{errors[`dim_${idx}_values`]}</div>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className={styles.removeBtn}
                          onClick={() => removeDimension(idx)}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <MethodEditor
            methods={methods as CreateMethodDTO[]}
            onChange={setMethods as any}
            dimensions={dimensions.map(d => ({
              key_name: d.key_name,
              label: d.label,
            }))}
          />
        </form>
      )}
    </Modal>
  );
}