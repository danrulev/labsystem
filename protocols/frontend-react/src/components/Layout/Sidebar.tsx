import { NavLink } from 'react-router-dom';
import styles from './Layout.module.css';

const NAV = [
  { to: '/protocol-create', icon: '📝', label: 'Новый протокол' },
  { to: '/protocols', icon: '📋', label: 'Протоколы' },
  { to: '/groups', icon: '🗂️', label: 'Группы' },
  { to: '/samples', icon: '🧫', label: 'Образцы' },
  { to: '/settings', icon: '⚙️', label: 'Настройки' },
];

export default function Sidebar() {
  return (
    <aside className={styles.sidebar}>
      <div className={styles.sidebarHeader}>
        <h1>🧪 ЛабСистема</h1>
        <p>Лабораторная система</p>
      </div>
      <nav>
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
        </ul>
      </nav>
    </aside>
  );
}