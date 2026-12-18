import { FormEvent, useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { useToast } from '../Toast/ToastContext';
import { api } from '../../api/client';
import type { ExperimentGroup, Protocol } from '../../api/types';
import styles from './ProtocolEditModal.module.css';

interface ProtocolEditModalProps {
  isOpen: boolean;
  protocolId: string | null;
  groups: ExperimentGroup[];
  onClose: () => void;
  onSaved: () => void;
}

export default function ProtocolEditModal({
  isOpen,
  protocolId,
  groups,
  onClose,
  onSaved,
}: ProtocolEditModalProps) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [responsibleName, setResponsibleName] = useState('');

  const [groupId, setGroupId] = useState('');
  const [labName, setLabName] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [testDate, setTestDate] = useState('');
  const [sampleNumber, setSampleNumber] = useState('');
  const [collectionPlace, setCollectionPlace] = useState('');
  const [collectionDate, setCollectionDate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!isOpen || !protocolId) return;
    loadFull(protocolId);
  }, [isOpen, protocolId]);

  async function loadFull(id: string) {
    setLoading(true);
    setErrors({});
    try {
      const full = await api.getProtocolFull(id);
      const p = full.protocol;
      const s = full.sample;
      setGroupId(s?.group_id || '');
      setLabName(p?.lab_name || '');
      setResponsibleName(p?.responsible_person_name || '');
      setOperatorName(p?.operator_name || '');
      setTestDate(p?.test_date ? p.test_date.split('T')[0] : '');
      setSampleNumber(s?.sample_number || '');
      setCollectionPlace(s?.collection_place || '');
      setCollectionDate(s?.collection_date ? s.collection_date.split('T')[0] : '');
      setNote(p?.note || '');
    } catch (e: any) {
      console.error('ProtocolEditModal load error:', e);
      toast.error('Ошибка загрузки: ' + (e.message || ''));
    } finally {
      setLoading(false);
    }
  }

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!labName.trim()) e.labName = 'Укажите лабораторию';
    if (!operatorName.trim()) e.operatorName = 'Укажите оператора';
    if (!sampleNumber.trim()) e.sampleNumber = 'Укажите номер пробы';
    if (!collectionPlace.trim()) e.collectionPlace = 'Укажите место отбора';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!protocolId || !validate()) return;

    setSaving(true);
    try {
      const payload: any = {
        group_id: groupId || null,
        lab_name: labName.trim(),
        responsible_person_name: responsibleName.trim() || null,
        operator_name: operatorName.trim(),
        sample_number: sampleNumber.trim(),
        collection_place: collectionPlace.trim(),
        note: note.trim() || null,
      };

      if (testDate) payload.test_date = new Date(testDate).toISOString();
      if (collectionDate) payload.collection_date = new Date(collectionDate).toISOString();

      await api.updateProtocol(protocolId, payload);
      toast.success('Протокол обновлён');
      onSaved();
      onClose();
    } catch (e: any) {
      console.error('Save protocol edit error:', e);
      toast.error('Ошибка сохранения: ' + (e.message || ''));
    } finally {
      setSaving(false);
    }
  }

  if (!protocolId) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="✏️ Редактирование протокола"
      size="lg"
      footer={
        <>
          <button type="button" className={styles.secondaryBtn} onClick={onClose} disabled={saving}>
            Отмена
          </button>
          <button
            type="submit"
            form="protocol-edit-form"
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
        <form id="protocol-edit-form" onSubmit={handleSubmit}>
          <div className={styles.formRow3}>
            <div className={styles.formGroup}>
              <label>Группа</label>
              <select value={groupId} onChange={e => setGroupId(e.target.value)}>
                <option value="">-- Без группы --</option>
                {groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
            <div className={`${styles.formGroup} ${errors.labName ? styles.hasError : ''}`}>
              <label>Лаборатория <span className={styles.required}>*</span></label>
              <input type="text" value={labName} onChange={e => setLabName(e.target.value)} />
              {errors.labName && <div className={styles.error}>{errors.labName}</div>}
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
            <div className={`${styles.formGroup} ${errors.operatorName ? styles.hasError : ''}`}>
              <label>Оператор <span className={styles.required}>*</span></label>
              <input type="text" value={operatorName} onChange={e => setOperatorName(e.target.value)} />
              {errors.operatorName && <div className={styles.error}>{errors.operatorName}</div>}
            </div>
          </div>

          <div className={styles.formRow3} style={{ marginTop: 16 }}>
            <div className={styles.formGroup}>
              <label>Дата испытания</label>
              <input type="date" value={testDate} onChange={e => setTestDate(e.target.value)} />
            </div>
            <div className={`${styles.formGroup} ${errors.sampleNumber ? styles.hasError : ''}`}>
              <label>Номер пробы <span className={styles.required}>*</span></label>
              <input type="text" value={sampleNumber} onChange={e => setSampleNumber(e.target.value)} />
              {errors.sampleNumber && <div className={styles.error}>{errors.sampleNumber}</div>}
            </div>
            <div className={`${styles.formGroup} ${errors.collectionPlace ? styles.hasError : ''}`}>
              <label>Место отбора <span className={styles.required}>*</span></label>
              <input type="text" value={collectionPlace} onChange={e => setCollectionPlace(e.target.value)} />
              {errors.collectionPlace && <div className={styles.error}>{errors.collectionPlace}</div>}
            </div>
          </div>

          <div className={styles.formRow2} style={{ marginTop: 16 }}>
            <div className={styles.formGroup}>
              <label>Дата отбора</label>
              <input type="date" value={collectionDate} onChange={e => setCollectionDate(e.target.value)} />
            </div>
            <div className={styles.formGroup}>
              <label>Заметка</label>
              <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} />
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}