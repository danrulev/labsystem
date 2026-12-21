import { FormEvent, useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { useToast } from '../Toast/ToastContext';
import { api } from '../../api/client';
import type { Material } from '../../api/types';
import styles from './MaterialFormModal.module.css';

interface MaterialFormModalProps {
  isOpen: boolean;
  editing: Material | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function MaterialFormModal({
  isOpen,
  editing,
  onClose,
  onSaved,
}: MaterialFormModalProps) {
  const toast = useToast();
  const isEdit = !!editing;

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editing) {
      setName(editing.name || '');
      setCode(editing.code || '');
      setDescription(editing.description || '');
      setIsActive(editing.is_active !== false);
    } else {
      setName('');
      setCode('');
      setDescription('');
      setIsActive(true);
    }
    setErrors({});
  }, [isOpen, editing]);

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Укажите название';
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
        code: code.trim(),
        description: description.trim(),
        is_active: isActive,
      };

      if (isEdit && editing) {
        await api.updateMaterial(editing.id, payload);
        toast.success('Материал обновлён');
      } else {
        await api.createMaterial(payload);
        toast.success('Материал создан');
      }
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Save material error:', err);
      toast.error('Ошибка сохранения: ' + (err.message || ''));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? '✏️ Редактирование материала' : '➕ Новый материал'}
      footer={
        <>
          <button type="button" className={styles.secondaryBtn} onClick={onClose} disabled={saving}>
            Отмена
          </button>
          <button
            type="submit"
            form="material-form"
            className={styles.primaryBtn}
            disabled={saving}
          >
            {saving ? 'Сохранение...' : '💾 Сохранить'}
          </button>
        </>
      }
    >
      <form id="material-form" onSubmit={handleSubmit}>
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

        <div className={styles.formGroup}>
          <label>Код</label>
          <input
            type="text"
            value={code}
            onChange={e => setCode(e.target.value)}
            placeholder="AB, PB..."
          />
        </div>

        <div className={styles.formGroup}>
          <label>Описание</label>
          <textarea
            rows={3}
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </div>

        <div className={styles.checkboxRow}>
          <input
            type="checkbox"
            id="is-active"
            checked={isActive}
            onChange={e => setIsActive(e.target.checked)}
          />
          <label htmlFor="is-active">Активен</label>
        </div>
      </form>
    </Modal>
  );
}