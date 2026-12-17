import { FormEvent, useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { useToast } from '../Toast/ToastContext';
import { api } from '../../api/client';
import type { ExperimentGroup, Material } from '../../api/types';
import styles from './GroupFormModal.module.css';

interface GroupFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  materials: Material[];
  initialData?: ExperimentGroup | null;
}

const STATUSES = [
  { value: 'draft', label: 'Черновик' },
  { value: 'in_progress', label: 'В работе' },
  { value: 'completed', label: 'Завершено' },
  { value: 'archived', label: 'Архив' },
];

export default function GroupFormModal({
  isOpen,
  onClose,
  onSaved,
  materials,
  initialData,
}: GroupFormModalProps) {
  const toast = useToast();
  const isEdit = !!initialData;

  const [name, setName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [objectType, setObjectType] = useState('');
  const [customer, setCustomer] = useState('');
  const [contractNumber, setContractNumber] = useState('');
  const [status, setStatus] = useState('draft');
  const [responsible, setResponsible] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Заполняем форму при открытии / смене initialData
  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      setName(initialData.name || '');
      setProjectName(initialData.project_name || '');
      setMaterialId(initialData.material_id || '');
      setObjectType(initialData.object_type || '');
      setCustomer(initialData.customer || '');
      setContractNumber(initialData.contract_number || '');
      setStatus(initialData.status || 'draft');
      setResponsible(initialData.responsible_person_name || '');
      setLocation(initialData.location || '');
      setDescription(initialData.description || '');
    } else {
      setName('');
      setProjectName('');
      setMaterialId('');
      setObjectType('');
      setCustomer('');
      setContractNumber('');
      setStatus('draft');
      setResponsible('');
      setLocation('');
      setDescription('');
    }
    setErrors({});
  }, [isOpen, initialData]);

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Укажите название';
    if (!projectName.trim()) e.projectName = 'Укажите проект';
    if (!materialId) e.materialId = 'Выберите материал';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        project_name: projectName.trim(),
        material_id: materialId,
        object_type: objectType.trim(),
        customer: customer.trim(),
        contract_number: contractNumber.trim(),
        status,
        responsible_person_name: responsible.trim(),
        location: location.trim(),
        description: description.trim(),
      };

      if (isEdit && initialData) {
        await api.updateGroup(initialData.id, payload);
        toast.success('Группа обновлена');
      } else {
        await api.createGroup(payload);
        toast.success('Группа создана');
      }
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Save group error:', err);
      toast.error('Ошибка сохранения: ' + (err.message || 'неизвестно'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? '✏️ Редактирование группы' : '➕ Новая группа'}
      size="lg"
      footer={
        <>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onClose}
            disabled={saving}
          >
            Отмена
          </button>
          <button
            type="submit"
            form="group-form"
            className={styles.primaryBtn}
            disabled={saving}
          >
            {saving ? 'Сохранение...' : '💾 Сохранить'}
          </button>
        </>
      }
    >
      <form id="group-form" onSubmit={handleSubmit}>
        <div className={styles.formRow2}>
          <div className={`${styles.formGroup} ${errors.name ? styles.hasError : ''}`}>
            <label>Название <span className={styles.required}>*</span></label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              autoFocus
            />
            {errors.name && <div className={styles.error}>{errors.name}</div>}
          </div>

          <div className={`${styles.formGroup} ${errors.projectName ? styles.hasError : ''}`}>
            <label>Проект <span className={styles.required}>*</span></label>
            <input
              type="text"
              value={projectName}
              onChange={e => setProjectName(e.target.value)}
            />
            {errors.projectName && <div className={styles.error}>{errors.projectName}</div>}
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

          <div className={styles.formGroup}>
            <label>Тип объекта</label>
            <input
              type="text"
              value={objectType}
              onChange={e => setObjectType(e.target.value)}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Заказчик</label>
            <input
              type="text"
              value={customer}
              onChange={e => setCustomer(e.target.value)}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Номер контракта</label>
            <input
              type="text"
              value={contractNumber}
              onChange={e => setContractNumber(e.target.value)}
            />
          </div>

          <div className={styles.formGroup}>
            <label>Статус</label>
            <select value={status} onChange={e => setStatus(e.target.value)}>
              {STATUSES.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>

          <div className={styles.formGroup}>
            <label>Ответственный (ФИО)</label>
            <input
              type="text"
              value={responsible}
              onChange={e => setResponsible(e.target.value)}
              placeholder="Иванов И.И."
            />
          </div>

          <div className={styles.formGroup}>
            <label>Место</label>
            <input
              type="text"
              value={location}
              onChange={e => setLocation(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.formGroup}>
          <label>Описание</label>
          <textarea
            rows={2}
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}