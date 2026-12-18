import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { User, PaginatedMeta } from '../api/types';
import { useToast } from '../components/Toast/ToastContext';
import UserFormModal from '../components/UserFormModal/UserFormModal';
import ConfirmDialog from '../components/ConfirmDialog/ConfirmDialog';
import styles from './UsersPage.module.css';

const LIMIT = 20;

export default function UsersPage() {
  const toast = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [meta, setMeta] = useState<PaginatedMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const [formModal, setFormModal] = useState<{
    isOpen: boolean;
    editing: User | null;
  }>({ isOpen: false, editing: null });

  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);

  useEffect(() => {
    loadUsers();
  }, [page]);

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('limit', String(LIMIT));
      params.set('offset', String(page * LIMIT));
      const res = await api.getUsers(params.toString());
      setUsers(res.items ?? []);
      setMeta(res.meta ?? null);
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setFormModal({ isOpen: true, editing: null });
  }

  function openEdit(u: User) {
    setFormModal({ isOpen: true, editing: u });
  }

  function closeForm() {
    setFormModal({ isOpen: false, editing: null });
  }

  function afterSave() {
    loadUsers();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await api.deleteUser(deleteTarget.id);
      toast.success('Пользователь удалён');
      setDeleteTarget(null);
      loadUsers();
    } catch (e: any) {
      toast.error('Ошибка удаления: ' + (e.message || ''));
    }
  }

  function roleLabel(role?: string): string {
    switch (role) {
      case 'admin': return 'Администратор';
      case 'engineer': return 'Инженер';
      case 'technician': return 'Техник';
      case 'client': return 'Клиент';
      default: return role || '—';
    }
  }

  function roleClass(role?: string): string {
    switch (role) {
      case 'admin': return `${styles.badge} ${styles.badgeAdmin}`;
      case 'engineer': return `${styles.badge} ${styles.badgeEngineer}`;
      case 'technician': return `${styles.badge} ${styles.badgeTechnician}`;
      case 'client': return `${styles.badge} ${styles.badgeClient}`;
      default: return styles.badge;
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

  return (
    <>
      <header className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>👥 Пользователи</h2>
        <button className={styles.primaryBtn} onClick={openCreate}>
          + Новый пользователь
        </button>
      </header>

      <section className={styles.card}>
        {loading && <p className={styles.muted}>Загрузка...</p>}
        {error && <p className={styles.error}>{error}</p>}

        {!loading && !error && users.length === 0 && (
          <div className={styles.emptyState}>
            <h4>Нет пользователей</h4>
          </div>
        )}

        {!loading && !error && users.length > 0 && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>ФИО</th>
                  <th>Email</th>
                  <th>Роль</th>
                  <th>Создан</th>
                  <th style={{ width: 140 }}>Действия</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td><strong>{u.name || '—'}</strong></td>
                    <td>{u.email}</td>
                    <td><span className={roleClass(u.role)}>{roleLabel(u.role)}</span></td>
                    <td>{formatDate(u.created_at)}</td>
                    <td>
                      <div className={styles.actions}>
                        <button
                          className={styles.iconBtn}
                          title="Редактировать"
                          onClick={() => openEdit(u)}
                        >
                          ✏️
                        </button>
                        <button
                          className={styles.iconBtnDanger}
                          title="Удалить"
                          onClick={() => setDeleteTarget(u)}
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className={styles.pagination}>
          <button
            className={styles.secondaryBtn}
            disabled={!meta?.has_prev_page}
            onClick={() => setPage(p => Math.max(0, p - 1))}
          >
            ← Назад
          </button>
          <span className={styles.muted}>
            Страница {meta?.page ?? 1} из {meta?.total_pages ?? 1}
          </span>
          <button
            className={styles.secondaryBtn}
            disabled={!meta?.has_next_page}
            onClick={() => setPage(p => p + 1)}
          >
            Вперёд →
          </button>
        </div>
      </section>

      <UserFormModal
        isOpen={formModal.isOpen}
        editing={formModal.editing}
        onClose={closeForm}
        onSaved={afterSave}
      />

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Удалить пользователя?"
        message={`Пользователь «${deleteTarget?.name ?? deleteTarget?.email ?? ''}» будет удалён.`}
        confirmLabel="Удалить"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}