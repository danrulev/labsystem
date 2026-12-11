// frontend/js/layout.js
import { auth } from './auth.js';

const NAV = [
  { href: '/protocol-create.html', icon: '📝', label: 'Новый протокол' },
  { href: '/protocols.html',       icon: '📋', label: 'Протоколы' },
  { href: '/groups.html',          icon: '🗂️', label: 'Группы' },
  { href: '/samples.html',         icon: '🧫', label: 'Образцы' },
  { href: '/settings.html',        icon: '⚙️', label: 'Настройки', sep: true },
];

export function mountLayout({ activePath, pageTitle, pageActions = '' }) {
  const app = document.getElementById('app-layout');
  if (!app) return;

  const current = activePath || window.location.pathname;
  const navHtml = NAV.map(item => {
    const active = current.endsWith(item.href) ? ' active' : '';
    const sep = item.sep ? ' nav-sep' : '';
    return `<li class="nav-item${sep}"><a href="${item.href}" class="nav-link${active}">${item.icon} ${item.label}</a></li>`;
  }).join('');

  app.innerHTML = `
    <div class="app">
      <aside class="sidebar">
        <div class="sidebar-header">
          <h1>🧪 ЛабСистема</h1>
          <p>Лабораторная система</p>
        </div>
        <nav>
          <ul class="nav">${navHtml}</ul>
          <div class="user-info">
            <div class="user-avatar" id="userAvatar">?</div>
            <div class="user-details">
              <div class="user-name" id="userName">Гость</div>
              <div class="user-role" id="userRole">—</div>
            </div>
            <button class="logout-btn" onclick="window.__logout()" title="Выйти">🚪</button>
          </div>
        </nav>
      </aside>
      <main class="main">
        <header class="page-header">
          <div>
            <h2 class="page-title">${pageTitle}</h2>
          </div>
          <div class="page-actions">${pageActions}</div>
        </header>
        <div id="page-content"></div>
      </main>
    </div>
  `;

  fillUserInfo();
  window.__logout = async () => {
    await auth.logout();
    window.location.href = '/login.html';
  };
}

async function fillUserInfo() {
  const user = await auth.loadUserInfo().catch(() => null);
  if (!user) return;
  const nameEl = document.getElementById('userName');
  const roleEl = document.getElementById('userRole');
  const avatarEl = document.getElementById('userAvatar');
  if (nameEl) nameEl.textContent = user.name || user.email || 'Пользователь';
  if (roleEl) roleEl.textContent = user.role || 'Сотрудник';
  if (avatarEl) avatarEl.textContent = (user.name || user.email || '?')[0].toUpperCase();
}

export function toast(message, type = 'success') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 200); }, 3000);
}