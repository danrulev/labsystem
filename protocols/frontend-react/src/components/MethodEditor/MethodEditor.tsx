import { useState } from 'react';
import type {
  CreateMethodDTO,
  MethodInputDTO,
  CreateLimitDTO,
  ConditionDTO,
} from '../../api/types';
import styles from './MethodEditor.module.css';

interface MethodEditorProps {
  methods: CreateMethodDTO[];
  onChange: (methods: CreateMethodDTO[]) => void;
  dimensions: Array<{ key_name: string; label: string }>;
}

export default function MethodEditor({ methods, onChange, dimensions }: MethodEditorProps) {
  function addMethod() {
    const newMethod: CreateMethodDTO = {
      code: '',
      name: '',
      is_mandatory: false,
      formula_expr: '',
      unit: '',
      inputs: [],
      limits: [],
    };
    onChange([...methods, newMethod]);
  }

  function updateMethod(idx: number, patch: Partial<CreateMethodDTO>) {
    onChange(methods.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  }

  function removeMethod(idx: number) {
    onChange(methods.filter((_, i) => i !== idx));
  }

  return (
    <div>
      <div className={styles.sectionHeader}>
        <h4 className={styles.sectionTitle}>⚗️ Методы испытаний ({methods.length})</h4>
        <button type="button" className={styles.addBtn} onClick={addMethod}>
          + Метод
        </button>
      </div>

      {methods.length === 0 ? (
        <div className={styles.emptyState}>
          Методы не добавлены. Нажмите «+ Метод», чтобы добавить.
        </div>
      ) : (
        <div className={styles.methodsList}>
          {methods.map((method, mIdx) => (
            <div key={mIdx} className={styles.methodCard}>
              <div className={styles.methodHeader}>
                <h5 className={styles.methodTitle}>
                  Метод #{mIdx + 1}{method.name ? `: ${method.name}` : ''}
                </h5>
                <button
                  type="button"
                  className={styles.removeMethodBtn}
                  onClick={() => removeMethod(mIdx)}
                >
                  ✕ Удалить
                </button>
              </div>

              {/* Основные поля метода */}
              <div className={styles.formRow3}>
                <div className={styles.formGroup}>
                  <label>Код</label>
                  <input
                    type="text"
                    value={method.code}
                    onChange={e => updateMethod(mIdx, { code: e.target.value })}
                    placeholder="COMP_50"
                  />
                </div>
                <div className={styles.formGroup}>
                  <label>Название <span className={styles.required}>*</span></label>
                  <input
                    type="text"
                    value={method.name}
                    onChange={e => updateMethod(mIdx, { name: e.target.value })}
                    placeholder="Предел прочности..."
                  />
                </div>
                <div className={styles.formGroup}>
                  <label>Ед. изм. <span className={styles.required}>*</span></label>
                  <input
                    type="text"
                    value={method.unit}
                    onChange={e => updateMethod(mIdx, { unit: e.target.value })}
                    placeholder="МПа"
                  />
                </div>
              </div>

              <div className={styles.formGroup}>
                <label>Формула</label>
                <input
                  type="text"
                  value={method.formula_expr || ''}
                  onChange={e => updateMethod(mIdx, { formula_expr: e.target.value })}
                  placeholder="(F / A)"
                />
                <div className={styles.hint}>
                  Если пусто — метод будет ручным (пользователь вводит значение).
                </div>
              </div>

              <div className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  id={`mandatory-${mIdx}`}
                  checked={method.is_mandatory}
                  onChange={e => updateMethod(mIdx, { is_mandatory: e.target.checked })}
                />
                <label htmlFor={`mandatory-${mIdx}`}>Обязательный метод</label>
              </div>

              {/* Inputs */}
              <MethodInputsEditor
                inputs={method.inputs || []}
                onChange={inputs => updateMethod(mIdx, { inputs })}
              />

              {/* Limits */}
              <MethodLimitsEditor
                limits={method.limits || []}
                onChange={limits => updateMethod(mIdx, { limits })}
                dimensions={dimensions}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// === Подкомпонент: Inputs ===
function MethodInputsEditor({
  inputs,
  onChange,
}: {
  inputs: MethodInputDTO[];
  onChange: (inputs: MethodInputDTO[]) => void;
}) {
  function add() {
    onChange([...inputs, { param_key: '', label: '', unit: '', input_type: 'number', is_required: true }]);
  }

  function update(idx: number, patch: Partial<MethodInputDTO>) {
    onChange(inputs.map((inp, i) => (i === idx ? { ...inp, ...patch } : inp)));
  }

  function remove(idx: number) {
    onChange(inputs.filter((_, i) => i !== idx));
  }

  return (
    <>
      <div className={styles.sectionHeader}>
        <h4 className={styles.sectionTitle}>📥 Входные параметры ({inputs.length})</h4>
        <button type="button" className={styles.addBtn} onClick={add}>
          + Параметр
        </button>
      </div>

      {inputs.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Ключ</th>
                <th>Название</th>
                <th>Ед. изм.</th>
                <th>Тип</th>
                <th>Обязательный</th>
                <th style={{ width: 40 }}></th>
              </tr>
            </thead>
            <tbody>
              {inputs.map((inp, idx) => (
                <tr key={idx}>
                  <td>
                    <input
                      type="text"
                      value={inp.param_key}
                      onChange={e => update(idx, { param_key: e.target.value })}
                      placeholder="F"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      value={inp.label}
                      onChange={e => update(idx, { label: e.target.value })}
                      placeholder="Сила"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      value={inp.unit || ''}
                      onChange={e => update(idx, { unit: e.target.value })}
                      placeholder="Н"
                    />
                  </td>
                  <td>
                    <select
                      value={inp.input_type}
                      onChange={e => update(idx, { input_type: e.target.value })}
                    >
                      <option value="number">Число</option>
                      <option value="select">Выбор</option>
                      <option value="text">Текст</option>
                    </select>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={inp.is_required}
                      onChange={e => update(idx, { is_required: e.target.checked })}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.removeRowBtn}
                      onClick={() => remove(idx)}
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
    </>
  );
}

// === Подкомпонент: Limits ===
function MethodLimitsEditor({
  limits,
  onChange,
  dimensions,
}: {
  limits: CreateLimitDTO[];
  onChange: (limits: CreateLimitDTO[]) => void;
  dimensions: Array<{ key_name: string; label: string }>;
}) {
  function add() {
    onChange([...limits, { limit_type: 'range', min_value: null, max_value: null, conditions: [] }]);
  }

  function update(idx: number, patch: Partial<CreateLimitDTO>) {
    onChange(limits.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function remove(idx: number) {
    onChange(limits.filter((_, i) => i !== idx));
  }

  return (
    <>
      <div className={styles.sectionHeader}>
        <h4 className={styles.sectionTitle}>📊 Нормативы ({limits.length})</h4>
        <button type="button" className={styles.addBtn} onClick={add}>
          + Норматив
        </button>
      </div>

      {limits.map((limit, lIdx) => (
        <div key={lIdx} className={styles.limitCard}>
          <div className={styles.limitHeader}>
            <h5 className={styles.limitTitle}>Норматив #{lIdx + 1}</h5>
            <button
              type="button"
              className={styles.removeRowBtn}
              onClick={() => remove(lIdx)}
            >
              ✕
            </button>
          </div>

          <div className={styles.formRow3}>
            <div className={styles.formGroup}>
              <label>Тип</label>
              <select
                value={limit.limit_type}
                onChange={e => update(lIdx, { limit_type: e.target.value })}
              >
                <option value="range">Диапазон</option>
                <option value="min">Минимум</option>
                <option value="max">Максимум</option>
              </select>
            </div>
            {limit.limit_type !== 'max' && (
              <div className={styles.formGroup}>
                <label>Минимум</label>
                <input
                  type="number"
                  step="any"
                  value={limit.min_value ?? ''}
                  onChange={e => update(lIdx, {
                    min_value: e.target.value === '' ? null : parseFloat(e.target.value),
                  })}
                />
              </div>
            )}
            {limit.limit_type !== 'min' && (
              <div className={styles.formGroup}>
                <label>Максимум</label>
                <input
                  type="number"
                  step="any"
                  value={limit.max_value ?? ''}
                  onChange={e => update(lIdx, {
                    max_value: e.target.value === '' ? null : parseFloat(e.target.value),
                  })}
                />
              </div>
            )}
          </div>

          {/* Conditions */}
          <ConditionsEditor
            conditions={limit.conditions || []}
            onChange={conditions => update(lIdx, { conditions })}
            dimensions={dimensions}
          />
        </div>
      ))}
    </>
  );
}

// === Подкомпонент: Conditions ===
function ConditionsEditor({
  conditions,
  onChange,
  dimensions,
}: {
  conditions: ConditionDTO[];
  onChange: (conditions: ConditionDTO[]) => void;
  dimensions: Array<{ key_name: string; label: string }>;
}) {
  function add() {
    onChange([...conditions, { dimension_key: '', operator: '=', expected_value: '' }]);
  }

  function update(idx: number, patch: Partial<ConditionDTO>) {
    onChange(conditions.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  }

  function remove(idx: number) {
    onChange(conditions.filter((_, i) => i !== idx));
  }

  return (
    <div className={styles.conditionsList}>
      <div className={styles.sectionHeader} style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
        <h5 className={styles.limitTitle}>Условия применения ({conditions.length})</h5>
        <button type="button" className={styles.addBtn} onClick={add}>
          + Условие
        </button>
      </div>

      {conditions.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Параметр</th>
                <th>Оператор</th>
                <th>Значение</th>
                <th style={{ width: 40 }}></th>
              </tr>
            </thead>
            <tbody>
              {conditions.map((cond, cIdx) => (
                <tr key={cIdx}>
                  <td>
                    <select
                      value={cond.dimension_key}
                      onChange={e => update(cIdx, { dimension_key: e.target.value })}
                    >
                      <option value="">-- Выберите --</option>
                      {dimensions.map(d => (
                        <option key={d.key_name} value={d.key_name}>{d.label}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      value={cond.operator}
                      onChange={e => update(cIdx, { operator: e.target.value })}
                    >
                      <option value="=">=</option>
                      <option value="!=">≠</option>
                      <option value="IN">IN</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      value={cond.expected_value}
                      onChange={e => update(cIdx, { expected_value: e.target.value })}
                      placeholder="I"
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.removeRowBtn}
                      onClick={() => remove(cIdx)}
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
    </div>
  );
}