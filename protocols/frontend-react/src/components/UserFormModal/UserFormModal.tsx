import { FormEvent, useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { useToast } from '../Toast/ToastContext';
import { api } from '../../api/client';
import type { User } from '../../api/types';
import styles from './UserFormModal.module.css';

interface UserFormModalProps {
  isOpen: boolean;
  editing: User | null;
  onClose: () => void;
  onSaved: () => void;
}

const ROLES = [
  { value: 'admin', label: 'Администратор' },
  { value: 'engineer', label: 'Инженер' },
  { value: 'technician', label: 'Техник' },
  { value: 'client', label: 'Клиент' },
];

export default function UserFormModal({
  isOpen,
  editing,
  onClose,
  onSaved,
}: UserFormModalProps) {
  const toast = useToast();
  const isEdit = !!editing;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('technician');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editing) {
      setName(editing.name || '');
      setEmail(editing.email || '');
      setPassword('');
      setRole(editing.role || 'technician');
    } else {
      setName('');
      setEmail('');
      setPassword('');
      setRole('technician');
    }
    setErrors({});
  }, [isOpen, editing]);

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Укажите ФИО';
    if (!email.trim()) e.email = 'Укажите email';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'Некорректный email';
    if (!isEdit && !password) e.password = 'Укажите пароль';
    if (!isEdit && password.length < 6) e.password = 'Минимум 6 символов';
    if (!role) e.role = 'Выберите роль';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      if (isEdit && editing) {
        const payload: any = {
          name: name.trim(),
          email: email.trim(),
          role,
        };
        if (password.trim()) payload.password = password;
        await api.updateUser(editing.id, payload);
        toast.success('Пользователь обновлён');
      } else {
        await api.createUser({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
        });
        toast.success('Пользователь создан');
      }
      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Save user error:', err);
      toast.error('Ошибка сохранения: ' + (err.message || ''));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? '✏️ Редактирование пользователя' : '➕ Новый пользователь'}
      footer={
        <>
          <button type="button" className={styles.secondaryBtn} onClick={onClose} disabled={saving}>
            Отмена
          </button>
          <button
            type="submit"
            form="user-form"
            className={styles.primaryBtn}
            disabled={saving}
          >
            {saving ? 'Сохранение...' : '💾 Сохранить'}
          </button>
        </>
      }
    >
      <form id="user-form" onSubmit={handleSubmit}>
        <div className={styles.formRow2}>
          <div className={`${styles.formGroup} ${errors.name ? styles.hasError : ''}`}>
            <label>ФИО <span className={styles.required}>*</span></label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              autoFocus
            />
            {errors.name && <div className={styles.error}>{errors.name}</div>}
          </div>

          <div className={`${styles.formGroup} ${errors.email ? styles.hasError : ''}`}>
            <label>Email <span className={styles.required}>*</span></label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
            {errors.email && <div className={styles.error}>{errors.email}</div>}
          </div>

          <div className={`${styles.formGroup} ${errors.password ? styles.hasError : ''}`}>
            <label>
              Пароль {!isEdit && <span className={styles.required}>*</span>}
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={isEdit ? 'Оставьте пустым, чтобы не менять' : '••••••••'}
            />
            {errors.password && <div className={styles.error}>{errors.password}</div>}
            {isEdit && <div className={styles.hint}>Оставьте пустым, чтобы не менять</div>}
          </div>

          <div className={`${styles.formGroup} ${errors.role ? styles.hasError : ''}`}>
            <label>Роль <span className={styles.required}>*</span></label>
            <select value={role} onChange={e => setRole(e.target.value)}>
              {ROLES.map(r => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            {errors.role && <div className={styles.error}>{errors.role}</div>}
          </div>
        </div>
      </form>
    </Modal>
  );
}