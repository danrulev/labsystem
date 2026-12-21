import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../Toast/ToastContext';
import styles from './Layout.module.css';

const NAV = [
  { to: '/protocols', icon: '📋', label: 'Протоколы' },
  { to: '/groups', icon: '🗂️', label: 'Группы' },
  { to: '/samples', icon: '🧫', label: 'Образцы' },
  { to: '/settings', icon: '⚙️', label: 'Настройки' },
];

const ADMIN_NAV = [
  { to: '/materials', icon: '🧪', label: 'Материалы' },
  { to: '/standards', icon: '📋', label: 'Стандарты' },
  { to: '/users', icon: '👥', label: 'Пользователи' },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const toast = useToast();

  const isAdmin = user?.role === 'admin';

  async function handleLogout() {
    await logout();
    toast.success('Выход выполнен');
    navigate('/login', { replace: true });
  }

  return (
    <aside className={styles.sidebar}>
      <div className={styles.sidebarHeader}>
        <h1>🧪 ЛабСистема</h1>
        <p>Лабораторная система</p>
      </div>
      <nav style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <ul className={styles.nav}>
          {NAV.map(item => (
            <li key={item.to} className={styles.navItem}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                }
              >
                {item.icon} {item.label}
              </NavLink>
            </li>
          ))}
          {isAdmin && ADMIN_NAV.map(item => (
            <li key={item.to} className={styles.navItem}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                }
              >
                {item.icon} {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className={styles.userInfo}>
          <div className={styles.userAvatar}>
            {(user?.name || user?.email || '?')[0].toUpperCase()}
          </div>
          <div className={styles.userDetails}>
            <div className={styles.userName}>
              {user?.name || user?.email || 'Пользователь'}
            </div>
            <div className={styles.userRole}>{user?.role || 'Сотрудник'}</div>
          </div>
          <button
            className={styles.logoutBtn}
            onClick={handleLogout}
            title="Выйти"
          >
            🚪
          </button>
        </div>
      </nav>
    </aside>
  );
}