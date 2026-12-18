import { FormEvent, useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { useToast } from '../Toast/ToastContext';
import { api } from '../../api/client';
import type { Sample, Material } from '../../api/types';
import styles from './SampleTestModal.module.css';

interface SampleTestModalProps {
  isOpen: boolean;
  sample: Sample | null;
  materials: Material[];
  onClose: () => void;
  onCreated: () => void;
}

interface Standard { id: string; name: string; }
interface Method { id: string; name: string; unit?: string; formula_expr?: string; }
interface MethodInput { param_key: string; label: string; unit?: string; is_required: boolean; }
interface Dimension {
  key_name: string;
  label: string;
  possible_values?: string[];
  description?: string;
}

export default function SampleTestModal({
  isOpen,
  sample,
  materials,
  onClose,
  onCreated,
}: SampleTestModalProps) {
  const toast = useToast();

  const [standards, setStandards] = useState<Standard[]>([]);
  const [methods, setMethods] = useState<Method[]>([]);
  const [standardId, setStandardId] = useState('');
  const [methodId, setMethodId] = useState('');

  const [methodInputs, setMethodInputs] = useState<MethodInput[]>([]);
  const [formula, setFormula] = useState<string>('');
  const [rawInputs, setRawInputs] = useState<Record<string, string>>({});
  const [manualValue, setManualValue] = useState('');
  const [resultNote, setResultNote] = useState('');
  const [responsibleName, setResponsibleName] = useState('');

  // Контекстные параметры
  const [dimensions, setDimensions] = useState<Dimension[]>([]);
  const [contextParams, setContextParams] = useState<Record<string, string>>({});
  const [dimsLoading, setDimsLoading] = useState(false);

  const [labName, setLabName] = useState('БГТУ им. В.Г. Шухова');
  const [operatorName, setOperatorName] = useState('');
  const [protocolNote, setProtocolNote] = useState('');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !sample) return;
    reset();
    loadStandards(sample.material_id);
  }, [isOpen, sample]);

  function reset() {
    setStandards([]);
    setMethods([]);
    setStandardId('');
    setMethodId('');
    setMethodInputs([]);
    setFormula('');
    setRawInputs({});
    setManualValue('');
    setResultNote('');
    setProtocolNote('');
    setDimensions([]);
    setContextParams({});
    setResponsibleName('');   
  }

  async function loadStandards(materialId: string) {
    setLoading(true);
    try {
      const data = await api.getStandardsByMaterial(materialId);
      setStandards(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.error('loadStandards error:', e);
      toast.error('Не удалось загрузить стандарты: ' + (e.message || ''));
    } finally {
      setLoading(false);
    }
  }

  async function onStandardChange(id: string) {
    setStandardId(id);
    setMethodId('');
    setMethods([]);
    setMethodInputs([]);
    setFormula('');
    setRawInputs({});
    setManualValue('');
    setDimensions([]);
    setContextParams({});

    if (!id) return;

    // Методы стандарта
    try {
      const data = await api.getMethodsByStandard(id);
      setMethods(Array.isArray(data) ? data : []);
    } catch (e: any) {
      toast.error('Не удалось загрузить методы: ' + (e.message || ''));
    }

    // Dimensions стандарта
    setDimsLoading(true);
    try {
      const dims = await api.getStandardDimensions(id);
      setDimensions(Array.isArray(dims) ? dims : []);
    } catch (e: any) {
      console.error('loadDimensions error:', e);
      setDimensions([]);
    } finally {
      setDimsLoading(false);
    }
  }

  async function onMethodChange(id: string) {
    setMethodId(id);
    setMethodInputs([]);
    setFormula('');
    setRawInputs({});
    setManualValue('');
    if (!id) return;
    try {
      const full = await api.getMethodDetails(id);
      setMethodInputs(full.inputs || []);
      setFormula(full.method?.formula_expr || '');
    } catch (e: any) {
      toast.error('Не удалось загрузить метод: ' + (e.message || ''));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!sample) return;
    if (!methodId) { toast.error('Выберите метод'); return; }
    if (!labName.trim() || !operatorName.trim()) {
      toast.error('Заполните лабораторию и оператора');
      return;
    }

    setSaving(true);
    try {
      const raw: Record<string, string> = {};
      if (formula && methodInputs.length > 0) {
        for (const inp of methodInputs) {
          raw[inp.param_key] = rawInputs[inp.param_key] || '';
        }
      } else {
        raw.value = manualValue;
      }

      const payload = {
        lab_name: labName.trim(),
        operator_name: operatorName.trim(),
        responsible_person_name: responsibleName.trim(),   // ← NEW
        note: protocolNote.trim(),
        context_params: contextParams,
        results: [{
          method_id: methodId,
          raw_inputs: raw,
          note: resultNote.trim(),
        }],
      };

      await api.createProtocolForSample(sample.id, payload);
      toast.success('Испытание назначено, протокол создан');
      onCreated();
      onClose();
    } catch (e: any) {
      console.error('createProtocolForSample error:', e);
      toast.error('Ошибка: ' + (e.message || ''));
    } finally {
      setSaving(false);
    }
  }

  if (!sample) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`🧪 Назначить испытание — ${sample.sample_number}`}
      size="lg"
      footer={
        <>
          <button type="button" className={styles.secondaryBtn} onClick={onClose} disabled={saving}>
            Отмена
          </button>
          <button type="submit" form="sample-test-form" className={styles.primaryBtn} disabled={saving}>
            {saving ? 'Сохранение...' : '💾 Создать протокол'}
          </button>
        </>
      }
    >
      <form id="sample-test-form" onSubmit={handleSubmit}>
        <div className={styles.formRow2}>
          <div className={styles.formGroup}>
            <label>Стандарт <span className={styles.required}>*</span></label>
            <select value={standardId} onChange={e => onStandardChange(e.target.value)}>
              <option value="">-- Выберите стандарт --</option>
              {standards.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className={styles.formGroup}>
            <label>Метод <span className={styles.required}>*</span></label>
            <select value={methodId} onChange={e => onMethodChange(e.target.value)} disabled={!standardId}>
              <option value="">-- Выберите метод --</option>
              {methods.map(m => (
                <option key={m.id} value={m.id}>{m.name}{m.unit ? ` (${m.unit})` : ''}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Параметры контекста — после выбора метода */}
        {methodId && dimensions.length > 0 && (
          <>
            <div className={styles.sectionTitle}>🧭 Параметры контекста</div>
            {dimsLoading ? (
              <p className={styles.hint}>Загрузка...</p>
            ) : (
              <div className={styles.formRow2}>
                {dimensions.map(dim => (
                  <div key={dim.key_name} className={styles.formGroup}>
                    <label>{dim.label}</label>
                    {dim.possible_values && dim.possible_values.length > 0 ? (
                      <select
                        value={contextParams[dim.key_name] || ''}
                        onChange={e => setContextParams(prev => ({
                          ...prev,
                          [dim.key_name]: e.target.value,
                        }))}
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
                        onChange={e => setContextParams(prev => ({
                          ...prev,
                          [dim.key_name]: e.target.value,
                        }))}
                      />
                    )}
                    {dim.description && <p className={styles.hint}>{dim.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {methodId && (
          <>
            {formula && methodInputs.length > 0 ? (
              <div className={styles.inputs}>
                {methodInputs.map(inp => (
                  <div key={inp.param_key} className={styles.formGroup}>
                    <label>
                      {inp.label} {inp.unit ? `(${inp.unit})` : ''} {inp.is_required ? <span className={styles.required}>*</span> : ''}
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={rawInputs[inp.param_key] || ''}
                      onChange={e => setRawInputs(prev => ({ ...prev, [inp.param_key]: e.target.value }))}
                    />
                  </div>
                ))}
                <p className={styles.hint}>Формула: <code>{formula}</code></p>
              </div>
            ) : (
              <div className={styles.formGroup}>
                <label>Результат <span className={styles.required}>*</span></label>
                <input
                  type="number"
                  step="any"
                  value={manualValue}
                  onChange={e => setManualValue(e.target.value)}
                />
              </div>
            )}

            <div className={styles.formGroup}>
              <label>Заметка к результату</label>
              <textarea rows={2} value={resultNote} onChange={e => setResultNote(e.target.value)} />
            </div>
          </>
        )}

        <div className={styles.sectionTitle}>Данные протокола</div>

        <div className={styles.formRow2}>
          <div className={styles.formGroup}>
            <label>Лаборатория <span className={styles.required}>*</span></label>
            <input type="text" value={labName} onChange={e => setLabName(e.target.value)} />
          </div>
          <div className={styles.formGroup}>
            <label>Оператор <span className={styles.required}>*</span></label>
            <input type="text" value={operatorName} onChange={e => setOperatorName(e.target.value)} />
          </div>
        </div>
        <div className={styles.formGroup}>
          <label>Ответственное лицо (ФИО)</label>
          <input
            type="text"
            value={responsibleName}
            onChange={e => setResponsibleName(e.target.value)}
            placeholder="Иванов И.И."
          />
        </div>
        <div className={styles.formGroup}>
          <label>Заметка к протоколу</label>
          <textarea rows={2} value={protocolNote} onChange={e => setProtocolNote(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}