import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import type {
  Material,
  ExperimentGroup,
  SieveAnalysis,
  MixComponent,
} from '../api/types';
import { useToast } from '../components/Toast/ToastContext';
import styles from './ProtocolCreatePage.module.css';

const TOTAL_STEPS = 4;

interface MethodInfo {
  id: string;
  name: string;
  unit?: string;
  formula_expr?: string;
}

interface MethodInput {
  param_key: string;
  label: string;
  unit?: string;
  is_required: boolean;
}

interface Dimension {
  key_name: string;
  label: string;
  possible_values?: string[];
  description?: string;
}

interface Standard {
  id: string;
  name: string;
}

export default function ProtocolCreatePage() {
  const navigate = useNavigate();
  const toast = useToast();

  // Данные для селектов
  const [materials, setMaterials] = useState<Material[]>([]);
  const [groups, setGroups] = useState<ExperimentGroup[]>([]);

  // Шаг 1 — Проба
  const [materialId, setMaterialId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [sampleNumber, setSampleNumber] = useState('');
  const [samplePlace, setSamplePlace] = useState('');
  const [collectionDate, setCollectionDate] = useState('');
  const [sampleNote, setSampleNote] = useState('');
  const [lengthMM, setLengthMM] = useState('');
  const [widthMM, setWidthMM] = useState('');
  const [heightMM, setHeightMM] = useState('');
  const [weightGrams, setWeightGrams] = useState('');
  const [shape, setShape] = useState('');
  const [color, setColor] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [photoURL, setPhotoURL] = useState('');

  // Шаг 2 — Смесь и рецепт
  const [mixType, setMixType] = useState('');
  const [recipeNumber, setRecipeNumber] = useState('');
  const [objectName, setObjectName] = useState('');
  const [standardCode, setStandardCode] = useState('');
  const [sieve, setSieve] = useState<SieveAnalysis[]>([emptySieve()]);
  const [mix, setMix] = useState<MixComponent[]>([emptyMix()]);

  // Шаг 3 — Метод
  const [standards, setStandards] = useState<Standard[]>([]);
  const [methods, setMethods] = useState<MethodInfo[]>([]);
  const [standardId, setStandardId] = useState('');
  const [methodId, setMethodId] = useState('');
  const [methodInputs, setMethodInputs] = useState<MethodInput[]>([]);
  const [formula, setFormula] = useState('');
  const [rawInputs, setRawInputs] = useState<Record<string, string>>({});
  const [manualValue, setManualValue] = useState('');
  const [resultNote, setResultNote] = useState('');
  const [dimensions, setDimensions] = useState<Dimension[]>([]);
  const [contextParams, setContextParams] = useState<Record<string, string>>({});
  const [labName, setLabName] = useState('БГТУ им. В.Г. Шухова');
  const [operatorName, setOperatorName] = useState('');
  const [responsibleName, setResponsibleName] = useState('');
  const [protocolNote, setProtocolNote] = useState('');

  // Шаг 4 — Проверка
  const [validationIssues, setValidationIssues] = useState<string[]>([]);

  // Общее
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [standardsLoading, setStandardsLoading] = useState(false);
  const [methodsLoading, setMethodsLoading] = useState(false);
  const [methodDetailsLoading, setMethodDetailsLoading] = useState(false);
  const [dimsLoading, setDimsLoading] = useState(false);

  // Загрузка материалов и групп
  useEffect(() => {
    loadMaterials();
    loadGroups();
  }, []);

  async function loadMaterials() {
    try {
      const data = await api.getMaterials();
      setMaterials(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('loadMaterials error:', e);
    }
  }

  async function loadGroups() {
    try {
      const res = await api.getGroups('limit=200&offset=0');
      setGroups(res.items ?? []);
    } catch (e) {
      console.error('loadGroups error:', e);
    }
  }

  // При смене материала — загружаем стандарты
  useEffect(() => {
    if (!materialId) {
      setStandards([]);
      setStandardId('');
      setMethods([]);
      setMethodId('');
      return;
    }
    loadStandards(materialId);
  }, [materialId]);

  async function loadStandards(matId: string) {
    setStandardsLoading(true);
    try {
      const data = await api.getStandardsByMaterial(matId);
      setStandards(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.error('loadStandards error:', e);
      toast.error('Не удалось загрузить стандарты: ' + (e.message || ''));
    } finally {
      setStandardsLoading(false);
    }
  }

  // При смене стандарта — загружаем методы и dimensions
  useEffect(() => {
    if (!standardId) {
      setMethods([]);
      setMethodId('');
      setDimensions([]);
      setContextParams({});
      return;
    }
    loadMethods(standardId);
    loadDimensions(standardId);
  }, [standardId]);

  async function loadMethods(stdId: string) {
    setMethodsLoading(true);
    try {
      const data = await api.getMethodsByStandard(stdId);
      setMethods(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.error('loadMethods error:', e);
      toast.error('Не удалось загрузить методы: ' + (e.message || ''));
    } finally {
      setMethodsLoading(false);
    }
  }

  async function loadDimensions(stdId: string) {
    setDimsLoading(true);
    try {
      const dims = await api.getStandardDimensions(stdId);
      setDimensions(Array.isArray(dims) ? dims : []);
    } catch (e: any) {
      console.error('loadDimensions error:', e);
      setDimensions([]);
    } finally {
      setDimsLoading(false);
    }
  }

  // При смене метода — загружаем inputs и formula
  useEffect(() => {
    if (!methodId) {
      setMethodInputs([]);
      setFormula('');
      setRawInputs({});
      setManualValue('');
      return;
    }
    loadMethodDetails(methodId);
  }, [methodId]);

  async function loadMethodDetails(mId: string) {
    setMethodDetailsLoading(true);
    try {
      const full = await api.getMethodDetails(mId);
      setMethodInputs(full.inputs || []);
      setFormula(full.method?.formula_expr || '');
    } catch (e: any) {
      console.error('loadMethodDetails error:', e);
      toast.error('Не удалось загрузить метод: ' + (e.message || ''));
    } finally {
      setMethodDetailsLoading(false);
    }
  }

  // === Динамические таблицы ===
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

  // === Предпросмотр формулы ===
  const calculatedPreview = useMemo(() => {
    if (!formula || methodInputs.length === 0) return null;
    const params: Record<string, number> = {};
    let allFilled = true;
    for (const inp of methodInputs) {
      const v = rawInputs[inp.param_key];
      if (v && v.trim() !== '') {
        const n = parseFloat(v);
        if (!isNaN(n)) params[inp.param_key] = n;
      } else if (inp.is_required) {
        allFilled = false;
      }
    }
    if (!allFilled) return null;
    try {
      let expr = formula;
      for (const [k, v] of Object.entries(params)) {
        expr = expr.replace(new RegExp(`\\b${k}\\b`, 'g'), String(v));
      }
      if (!/^[\d\s+\-*/.()]+$/.test(expr)) return null;
      // eslint-disable-next-line no-new-func
      const result = Function('"use strict"; return (' + expr + ')')();
      if (typeof result !== 'number' || isNaN(result)) return null;
      return Math.round(result * 100) / 100;
    } catch {
      return null;
    }
  }, [formula, methodInputs, rawInputs]);

  // === Валидация ===
  function validateStep(s: number): boolean {
    const e: Record<string, string> = {};
    if (s === 1) {
      if (!materialId) e.materialId = 'Выберите материал';
      if (!sampleNumber.trim()) e.sampleNumber = 'Укажите номер пробы';
      if (!samplePlace.trim()) e.samplePlace = 'Укажите место отбора';
    }
    if (s === 3) {
      if (!standardId) e.standardId = 'Выберите стандарт';
      if (!methodId) e.methodId = 'Выберите метод';
      if (!labName.trim()) e.labName = 'Укажите лабораторию';
      if (!operatorName.trim()) e.operatorName = 'Укажите оператора';
      if (methodId) {
        if (formula && methodInputs.length > 0) {
          for (const inp of methodInputs) {
            if (inp.is_required && !(rawInputs[inp.param_key] || '').trim()) {
              e[`input_${inp.param_key}`] = `Заполните «${inp.label}»`;
            }
          }
        } else {
          if (!manualValue.trim()) e.manualValue = 'Укажите результат';
        }
      }
      if (dimensions.length > 0) {
        for (const dim of dimensions) {
          if (!(contextParams[dim.key_name] || '').trim()) {
            e[`dim_${dim.key_name}`] = `Заполните «${dim.label}»`;
          }
        }
      }
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function collectValidationIssues(): string[] {
    const issues: string[] = [];
    if (!materialId) issues.push('Не выбран материал');
    if (!sampleNumber.trim()) issues.push('Не указан номер пробы');
    if (!samplePlace.trim()) issues.push('Не указано место отбора');
    if (!standardId) issues.push('Не выбран стандарт');
    if (!methodId) issues.push('Не выбран метод');
    if (!labName.trim()) issues.push('Не указана лаборатория');
    if (!operatorName.trim()) issues.push('Не указан оператор');
    if (methodId) {
      if (formula && methodInputs.length > 0) {
        for (const inp of methodInputs) {
          if (inp.is_required && !(rawInputs[inp.param_key] || '').trim()) {
            issues.push(`Не заполнен параметр «${inp.label}»`);
          }
        }
      } else if (!manualValue.trim()) {
        issues.push('Не указан результат испытания');
      }
    }
    for (const dim of dimensions) {
      if (!(contextParams[dim.key_name] || '').trim()) {
        issues.push(`Не заполнен параметр контекста «${dim.label}»`);
      }
    }
    return issues;
  }

  function goToStep(s: number) {
    if (s > step && !validateStep(step)) {
      toast.error('Заполните обязательные поля на текущем шаге');
      return;
    }
    setStep(Math.max(1, Math.min(TOTAL_STEPS, s)));
    if (s === TOTAL_STEPS) {
      setValidationIssues(collectValidationIssues());
    }
  }

  // === Сбор payload и отправка ===
  async function handleSave() {
    const issues = collectValidationIssues();
    setValidationIssues(issues);
    if (issues.length > 0) {
      toast.error('Есть незаполненные поля');
      return;
    }

    setSaving(true);
    try {
      // Собираем коллекции, фильтруя пустые
      const sieveClean = sieve
        .filter(s => s.sieve_size_mm > 0 || s.passing_pct > 0)
        .map((s, i) => ({ ...s, sort_order: i }));
      const mixClean = mix
        .filter(m => m.material_name.trim() !== '')
        .map((m, i) => ({ ...m, sort_order: i }));

      // Собираем raw_inputs
      const raw: Record<string, string> = {};
      if (formula && methodInputs.length > 0) {
        for (const inp of methodInputs) {
          raw[inp.param_key] = rawInputs[inp.param_key] || '';
        }
      } else {
        raw.value = manualValue;
      }

      const payload = {
        group_id: groupId || '',
        sample: {
          group_id: groupId || '',
          sample_number: sampleNumber.trim(),
          material_id: materialId,
          collection_place: samplePlace.trim(),
          collection_date: collectionDate
            ? new Date(collectionDate + 'T00:00:00Z').toISOString()
            : null,
          context_params: contextParams,
          note: sampleNote.trim(),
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
        },
        lab_name: labName.trim(),
        operator_name: operatorName.trim(),
        responsible_person_name: responsibleName.trim() || undefined,
        note: protocolNote.trim(),
        results: [{
          method_id: methodId,
          raw_inputs: raw,
          note: resultNote.trim(),
        }],
      };

      await api.createProtocol(payload);
      toast.success('Протокол создан');
      navigate('/protocols');
    } catch (e: any) {
      console.error('createProtocol error:', e);
      toast.error('Ошибка сохранения: ' + (e.message || ''));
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

  // === Рендер ===
  return (
    <>
      <header className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>📝 Новый протокол</h2>
      </header>

      <div className={styles.tabs}>
        {[
          { n: 1, label: '1. Проба' },
          { n: 2, label: '2. Смесь и рецепт' },
          { n: 3, label: '3. Метод испытания' },
          { n: 4, label: '4. Проверка' },
        ].map(t => (
          <button
            key={t.n}
            type="button"
            className={`${styles.tab} ${step === t.n ? styles.tabActive : ''}`}
            onClick={() => goToStep(t.n)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* === ШАГ 1 === */}
      {step === 1 && (
        <>
          <section className={styles.card}>
            <h3 className={styles.cardTitle}>📋 Основные данные пробы</h3>
            <div className={styles.formRow2}>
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

              <div className={styles.formGroup}>
                <label>Группа испытаний</label>
                <select value={groupId} onChange={e => setGroupId(e.target.value)}>
                  <option value="">-- Без группы --</option>
                  {groups.map(g => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </div>

              <div className={`${styles.formGroup} ${errors.sampleNumber ? styles.hasError : ''}`}>
                <label>Номер пробы <span className={styles.required}>*</span></label>
                <input type="text" value={sampleNumber} onChange={e => setSampleNumber(e.target.value)} placeholder="П-001" />
                {errors.sampleNumber && <div className={styles.error}>{errors.sampleNumber}</div>}
              </div>

              <div className={`${styles.formGroup} ${errors.samplePlace ? styles.hasError : ''}`}>
                <label>Место отбора <span className={styles.required}>*</span></label>
                <input type="text" value={samplePlace} onChange={e => setSamplePlace(e.target.value)} placeholder="Объект №5" />
                {errors.samplePlace && <div className={styles.error}>{errors.samplePlace}</div>}
              </div>

              <div className={styles.formGroup}>
                <label>Дата отбора</label>
                <input type="date" value={collectionDate} onChange={e => setCollectionDate(e.target.value)} />
              </div>

              <div className={styles.formGroup}>
                <label>Заметка к пробе</label>
                <textarea rows={2} value={sampleNote} onChange={e => setSampleNote(e.target.value)} />
              </div>
            </div>
          </section>

          <section className={styles.card}>
            <h3 className={styles.cardTitle}>📐 Размеры образца <span className={styles.muted} style={{ fontWeight: 400, fontSize: 12 }}>(необязательно)</span></h3>
            <div className={styles.formRow4}>
              <div className={styles.formGroup}><label>Длина, мм</label><input type="number" step="0.01" value={lengthMM} onChange={e => setLengthMM(e.target.value)} /></div>
              <div className={styles.formGroup}><label>Ширина, мм</label><input type="number" step="0.01" value={widthMM} onChange={e => setWidthMM(e.target.value)} /></div>
              <div className={styles.formGroup}><label>Высота, мм</label><input type="number" step="0.01" value={heightMM} onChange={e => setHeightMM(e.target.value)} /></div>
              <div className={styles.formGroup}><label>Вес, г</label><input type="number" step="0.01" value={weightGrams} onChange={e => setWeightGrams(e.target.value)} /></div>
            </div>
            <div className={styles.formRow4} style={{ marginTop: 16 }}>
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
              <div className={styles.formGroup}><label>Цвет</label><input type="text" value={color} onChange={e => setColor(e.target.value)} /></div>
              <div className={styles.formGroup}><label>Партия</label><input type="text" value={batchNumber} onChange={e => setBatchNumber(e.target.value)} /></div>
              <div className={styles.formGroup}><label>Производитель</label><input type="text" value={manufacturer} onChange={e => setManufacturer(e.target.value)} /></div>
            </div>
            <div className={styles.formGroup} style={{ marginTop: 16 }}>
              <label>URL фотографии</label>
              <input type="url" value={photoURL} onChange={e => setPhotoURL(e.target.value)} />
            </div>
          </section>
        </>
      )}

      {/* === ШАГ 2 === */}
      {step === 2 && (
        <>
          <section className={styles.card}>
            <h3 className={styles.cardTitle}>🏗️ Смесь и рецепт</h3>
            <div className={styles.formRow2}>
              <div className={styles.formGroup}><label>Тип смеси</label><input type="text" value={mixType} onChange={e => setMixType(e.target.value)} placeholder="А16 Вл" /></div>
              <div className={styles.formGroup}><label>Номер рецепта</label><input type="text" value={recipeNumber} onChange={e => setRecipeNumber(e.target.value)} placeholder="27" /></div>
              <div className={styles.formGroup}><label>Объект / участок</label><input type="text" value={objectName} onChange={e => setObjectName(e.target.value)} /></div>
              <div className={styles.formGroup}><label>Стандарт (код)</label><input type="text" value={standardCode} onChange={e => setStandardCode(e.target.value)} placeholder="ГОСТ Р 58406.2-2020" /></div>
            </div>
          </section>

          <section className={styles.card}>
            <div className={styles.sectionHeader}>
              <h4 className={styles.sectionTitle}>📊 Зерновой состав</h4>
              <button type="button" className={styles.addBtn} onClick={addSieve}>+ Сито</button>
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
                      <td><input type="number" step="0.01" value={s.sieve_size_mm || ''} onChange={e => updateSieve(idx, { sieve_size_mm: parseFloat(e.target.value) || 0 })} /></td>
                      <td><input type="number" step="0.01" value={s.passing_pct || ''} onChange={e => updateSieve(idx, { passing_pct: parseFloat(e.target.value) || 0 })} /></td>
                      <td><input type="number" step="0.01" value={s.retained_pct ?? ''} onChange={e => updateSieve(idx, { retained_pct: e.target.value === '' ? null : parseFloat(e.target.value) })} /></td>
                      <td><button type="button" className={styles.removeBtn} onClick={() => removeSieve(idx)}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={styles.card}>
            <div className={styles.sectionHeader}>
              <h4 className={styles.sectionTitle}>🧱 Состав смеси</h4>
              <button type="button" className={styles.addBtn} onClick={addMix}>+ Компонент</button>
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
                      <td><input type="text" value={m.material_name} onChange={e => updateMix(idx, { material_name: e.target.value })} /></td>
                      <td><input type="number" step="0.01" value={m.content_pct ?? ''} onChange={e => updateMix(idx, { content_pct: e.target.value === '' ? null : parseFloat(e.target.value) })} /></td>
                      <td><input type="number" step="0.01" value={m.content_pct_100 ?? ''} onChange={e => updateMix(idx, { content_pct_100: e.target.value === '' ? null : parseFloat(e.target.value) })} /></td>
                      <td><input type="number" step="0.01" value={m.dosage_per_1000g ?? ''} onChange={e => updateMix(idx, { dosage_per_1000g: e.target.value === '' ? null : parseFloat(e.target.value) })} /></td>
                      <td><input type="checkbox" checked={m.is_additive} onChange={e => updateMix(idx, { is_additive: e.target.checked })} /></td>
                      <td><input type="text" value={m.additive_type || ''} onChange={e => updateMix(idx, { additive_type: e.target.value })} /></td>
                      <td><input type="text" value={m.additive_name || ''} onChange={e => updateMix(idx, { additive_name: e.target.value })} /></td>
                      <td><input type="number" step="0.01" value={m.additive_pct_in_binder ?? ''} onChange={e => updateMix(idx, { additive_pct_in_binder: e.target.value === '' ? null : parseFloat(e.target.value) })} /></td>
                      <td><button type="button" className={styles.removeBtn} onClick={() => removeMix(idx)}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* === ШАГ 3 === */}
      {step === 3 && (
        <>
          <section className={styles.card}>
            <h3 className={styles.cardTitle}>⚗️ Метод испытания</h3>
            <div className={styles.formRow2}>
              <div className={`${styles.formGroup} ${errors.standardId ? styles.hasError : ''}`}>
                <label>Стандарт <span className={styles.required}>*</span></label>
                <select
                  value={standardId}
                  onChange={e => setStandardId(e.target.value)}
                  disabled={!materialId || standardsLoading}
                >
                  <option value="">{standardsLoading ? '-- Загрузка... --' : '-- Выберите стандарт --'}</option>
                  {standards.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                {errors.standardId && <div className={styles.error}>{errors.standardId}</div>}
              </div>

              <div className={`${styles.formGroup} ${errors.methodId ? styles.hasError : ''}`}>
                <label>Метод <span className={styles.required}>*</span></label>
                <select
                  value={methodId}
                  onChange={e => setMethodId(e.target.value)}
                  disabled={!standardId || methodsLoading}
                >
                  <option value="">{methodsLoading ? '-- Загрузка... --' : '-- Выберите метод --'}</option>
                  {methods.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name}{m.unit ? ` (${m.unit})` : ''}
                    </option>
                  ))}
                </select>
                {errors.methodId && <div className={styles.error}>{errors.methodId}</div>}
              </div>
            </div>

            {methodId && (
              <div className={styles.methodBox}>
                {methodDetailsLoading ? (
                  <p className={styles.muted}>Загрузка метода...</p>
                ) : (
                  <>
                    <h4 className={styles.methodBoxTitle}>
                      {methods.find(m => m.id === methodId)?.name}
                      {methods.find(m => m.id === methodId)?.unit ? ` (${methods.find(m => m.id === methodId)?.unit})` : ''}
                    </h4>

                    {formula && methodInputs.length > 0 ? (
                      <>
                        <div className={styles.formRow2}>
                          {methodInputs.map(inp => (
                            <div key={inp.param_key} className={`${styles.formGroup} ${errors[`input_${inp.param_key}`] ? styles.hasError : ''}`}>
                              <label>
                                {inp.label} {inp.unit ? `(${inp.unit})` : ''} {inp.is_required ? <span className={styles.required}>*</span> : ''}
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={rawInputs[inp.param_key] || ''}
                                onChange={e => setRawInputs(prev => ({ ...prev, [inp.param_key]: e.target.value }))}
                              />
                              {errors[`input_${inp.param_key}`] && <div className={styles.error}>{errors[`input_${inp.param_key}`]}</div>}
                            </div>
                          ))}
                        </div>
                        <p className={styles.hint}>Формула: <code>{formula}</code></p>
                        {calculatedPreview !== null && (
                          <div className={styles.calcResult}>Расчёт: {calculatedPreview}</div>
                        )}
                      </>
                    ) : (
                      <div className={`${styles.formGroup} ${errors.manualValue ? styles.hasError : ''}`}>
                        <label>Результат <span className={styles.required}>*</span></label>
                        <input type="number" step="any" value={manualValue} onChange={e => setManualValue(e.target.value)} />
                        {errors.manualValue && <div className={styles.error}>{errors.manualValue}</div>}
                      </div>
                    )}

                    <div className={styles.formGroup}>
                      <label>Заметка к результату</label>
                      <textarea rows={2} value={resultNote} onChange={e => setResultNote(e.target.value)} />
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {dimensions.length > 0 && (
            <section className={styles.card}>
              <h3 className={styles.cardTitle}>🧭 Параметры контекста</h3>
              <p className={styles.hint}>Используются для применения нормативов из стандарта.</p>
              {dimsLoading ? (
                <p className={styles.muted}>Загрузка...</p>
              ) : (
                <div className={styles.formRow2}>
                  {dimensions.map(dim => (
                    <div key={dim.key_name} className={`${styles.formGroup} ${errors[`dim_${dim.key_name}`] ? styles.hasError : ''}`}>
                      <label>{dim.label} <span className={styles.required}>*</span></label>
                      {dim.possible_values && dim.possible_values.length > 0 ? (
                        <select
                          value={contextParams[dim.key_name] || ''}
                          onChange={e => setContextParams(prev => ({ ...prev, [dim.key_name]: e.target.value }))}
                        >
                          <option value="">-- Выберите --</option>
                          {dim.possible_values.map(v => (
                            <option key={v} value={v}>{v}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={contextParams[dim.key_name] || ''}
                          onChange={e => setContextParams(prev => ({ ...prev, [dim.key_name]: e.target.value }))}
                        />
                      )}
                      {errors[`dim_${dim.key_name}`] && <div className={styles.error}>{errors[`dim_${dim.key_name}`]}</div>}
                      {dim.description && <p className={styles.hint}>{dim.description}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className={styles.card}>
            <h3 className={styles.cardTitle}>🧪 Лаборатория и оператор</h3>
            <div className={styles.formRow2}>
              <div className={`${styles.formGroup} ${errors.labName ? styles.hasError : ''}`}>
                <label>Лаборатория <span className={styles.required}>*</span></label>
                <input type="text" value={labName} onChange={e => setLabName(e.target.value)} />
                {errors.labName && <div className={styles.error}>{errors.labName}</div>}
              </div>
              <div className={`${styles.formGroup} ${errors.operatorName ? styles.hasError : ''}`}>
                <label>Оператор <span className={styles.required}>*</span></label>
                <input type="text" value={operatorName} onChange={e => setOperatorName(e.target.value)} placeholder="ФИО" />
                {errors.operatorName && <div className={styles.error}>{errors.operatorName}</div>}
              </div>
              <div className={styles.formGroup}>
                <label>Ответственный (ФИО)</label>
                <input type="text" value={responsibleName} onChange={e => setResponsibleName(e.target.value)} placeholder="Иванов И.И." />
              </div>
            </div>
            <div className={styles.formGroup} style={{ marginTop: 16 }}>
              <label>Заметка к протоколу</label>
              <textarea rows={2} value={protocolNote} onChange={e => setProtocolNote(e.target.value)} />
            </div>
          </section>
        </>
      )}

      {/* === ШАГ 4 === */}
      {step === 4 && (
        <>
          <section className={styles.card}>
            <h3 className={styles.cardTitle}>✅ Сводка перед сохранением</h3>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Материал</span>
                <span className={styles.infoValue}>
                  {materials.find(m => m.id === materialId)?.name || '—'}
                </span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Номер пробы</span>
                <span className={styles.infoValue}>{sampleNumber || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Место отбора</span>
                <span className={styles.infoValue}>{samplePlace || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Дата отбора</span>
                <span className={styles.infoValue}>{collectionDate || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Тип смеси</span>
                <span className={styles.infoValue}>{mixType || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Рецепт №</span>
                <span className={styles.infoValue}>{recipeNumber || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Объект</span>
                <span className={styles.infoValue}>{objectName || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Стандарт</span>
                <span className={styles.infoValue}>
                  {standards.find(s => s.id === standardId)?.name || '—'}
                </span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Метод</span>
                <span className={styles.infoValue}>
                  {methods.find(m => m.id === methodId)?.name || '—'}
                </span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Лаборатория</span>
                <span className={styles.infoValue}>{labName || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Оператор</span>
                <span className={styles.infoValue}>{operatorName || '—'}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>Ответственный</span>
                <span className={styles.infoValue}>{responsibleName || '—'}</span>
              </div>
            </div>
          </section>

          <section className={styles.card}>
            <h3 className={styles.cardTitle}>⚠️ Проверки</h3>
            {validationIssues.length === 0 ? (
              <div className={styles.validationOk}>✅ Все обязательные поля заполнены</div>
            ) : (
              <div className={styles.validationBox}>
                <ul>
                  {validationIssues.map((issue, i) => (
                    <li key={i}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </>
      )}

      {/* Sticky actions */}
      <div className={styles.stickyActions}>
        <div>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={() => navigate('/protocols')}
          >
            ← Отмена
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className={`${styles.saveStatus} ${validationIssues.length === 0 && step === 4 ? styles.saveStatusOk : ''}`}>
            {step === 4
              ? (validationIssues.length === 0 ? 'Готов к сохранению' : 'Есть незаполненные поля')
              : ''}
          </span>
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={step === 1}
            onClick={() => goToStep(step - 1)}
          >
            ← Назад
          </button>
          {step < TOTAL_STEPS && (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => goToStep(step + 1)}
            >
              Далее →
            </button>
          )}
          {step === TOTAL_STEPS && (
            <button
              type="button"
              className={styles.successBtn}
              disabled={saving || validationIssues.length > 0}
              onClick={handleSave}
            >
              {saving ? 'Сохранение...' : '💾 Сохранить протокол'}
            </button>
          )}
        </div>
      </div>
    </>
  );
}