import { useEffect, useState } from 'react';
import { useToast } from '../components/Toast/ToastContext';
import styles from './SettingsPage.module.css';

export default function SettingsPage() {
  const toast = useToast();
  const [dbPath, setDbPath] = useState('Загрузка...');
  const [status, setStatus] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadDBInfo();
  }, []);

  async function loadDBInfo() {
    try {
      const res = await fetch('/api/v1/db/info');
      if (!res.ok) throw new Error('Server error');
      const data = await res.json();
      setDbPath(data.current_path || 'База данных не выбрана');
    } catch (e) {
      console.error('DB info load failed', e);
      setDbPath('Ошибка загрузки');
    }
  }

  async function selectDB() {
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch('/api/v1/db/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allow_create: true }),
      });
      const result = await res.json();

      switch (result.status) {
        case 'success':
          setStatus({ type: 'success', text: '✅ ' + (result.message || 'База выбрана') });
          setDbPath(result.path);
          toast.success('База данных выбрана');
          setTimeout(() => window.location.reload(), 1500);
          break;
        case 'cancelled':
          setStatus({ type: 'info', text: 'ℹ️ Выбор отменён' });
          break;
        default:
          throw new Error(result.message || result.error || 'Неизвестная ошибка');
      }
    } catch (e: any) {
      console.error('DB selection failed:', e);
      setStatus({ type: 'error', text: '❌ ' + (e.message || 'Ошибка') });
      toast.error(e.message || 'Ошибка выбора БД');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>⚙️ Настройки</h2>
      </header>

      <div className={styles.card}>
        <h3 className={styles.cardTitle}>🗄️ База данных</h3>
        <p className={styles.hint}>
          Выберите файл SQLite (.db или .sqlite) для хранения данных лаборатории.
        </p>

        <div className={styles.pathBox}>{dbPath}</div>

        <button className={styles.primaryBtn} onClick={selectDB} disabled={loading}>
          {loading ? '⏳ Ожидание выбора...' : '📁 Выбрать файл базы данных'}
        </button>

        {status && (
          <div className={`${styles.status} ${styles['status' + status.type.charAt(0).toUpperCase() + status.type.slice(1)]}`}>
            {status.text}
          </div>
        )}
      </div>
    </>
  );
}