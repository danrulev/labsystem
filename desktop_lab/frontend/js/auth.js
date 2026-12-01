// frontend/js/auth.js - Модуль аутентификации и управления сессией

const AUTH_STORAGE_KEY = 'access_token';
const USER_INFO_KEY = 'user_info';

// Защита токена от удаления другими вкладками
let isLoggingOut = false;

// Слушаем изменения в localStorage для синхронизации между вкладками
window.addEventListener('storage', (event) => {
  if (event.key === AUTH_STORAGE_KEY && !isLoggingOut) {
    // Токен был изменён другой вкладкой
    if (!event.newValue) {
      // Токен удалён - возможно пользователь вышел в другой вкладке
      console.log('Token removed by another tab');
    }
  }
});

export const auth = {
  /**
   * Проверяет, авторизован ли пользователь
   */
  isAuthenticated() {
    return !!localStorage.getItem(AUTH_STORAGE_KEY);
  },

  /**
   * Получает access токен
   */
  getToken() {
    return localStorage.getItem(AUTH_STORAGE_KEY);
  },

  /**
   * Сохраняет access токен
   */
  setToken(token) {
    localStorage.setItem(AUTH_STORAGE_KEY, token);
  },

  /**
   * Удаляет токен (выход)
   */
  logout() {
    isLoggingOut = true;
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(USER_INFO_KEY);
    isLoggingOut = false;
  },

  /**
   * Получает информацию о пользователе
   */
  getUserInfo() {
    const userInfo = localStorage.getItem(USER_INFO_KEY);
    return userInfo ? JSON.parse(userInfo) : null;
  },

  /**
   * Сохраняет информацию о пользователе
   */
  setUserInfo(user) {
    localStorage.setItem(USER_INFO_KEY, JSON.stringify(user));
  },

  /**
   * Выполняет вход
   */
  async login(email, password) {
    try {
      const response = await fetch('/api/v1/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // Получаем refresh токен в cookie
        body: JSON.stringify({ email, password })
      });
      
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'Ошибка входа');
      }
      
      const data = await response.json();
      this.setToken(data.access_token);
      
      // Загружаем информацию о пользователе
      await this.loadUserInfo();
      
      return { success: true };
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Выполняет регистрацию
   */
  async register(name, email, password, role) {
    try {
      const response = await fetch('/api/v1/auth/sign-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, email, password, role })
      });
      
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'Ошибка регистрации');
      }
      
      return { success: true };
    } catch (error) {
      console.error('Registration error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Выполняет выход
   */
  async logout() {
    try {
      const token = this.getToken();
      if (token) {
        await fetch('/api/v1/auth/logout', {
          headers: { 'Authorization': `Bearer ${token}` },
          credentials: 'include'
        }).catch(() => {}); // Игнорируем ошибки сети при выходе
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      // Очищаем локальное хранилище
      isLoggingOut = true;
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(USER_INFO_KEY);
      isLoggingOut = false;
      window.location.href = '/login.html';
    }
  },

  /**
   * Загружает информацию о пользователе
   */
  async loadUserInfo() {
    try {
      const token = this.getToken();
      if (!token) return null;
      
      const response = await fetch('/api/v1/auth/me', {
        headers: { 'Authorization': `Bearer ${token}` },
        credentials: 'include'
      });
      
      if (response.ok) {
        const user = await response.json();
        this.setUserInfo(user);
        return user;
      }
      
      return null;
    } catch (error) {
      console.error('Failed to load user info:', error);
      return null;
    }
  },

  /**
   * Проверяет валидность токена и загружает данные пользователя
   */
  async validateSession() {
    if (!this.isAuthenticated()) {
      return false;
    }
    
    const user = await this.loadUserInfo();
    return !!user;
  },

  /**
   * Требует аутентификацию - редиректит на login если не авторизован
   */
  requireAuth() {
    if (!this.isAuthenticated()) {
      window.location.href = '/login.html';
      return false;
    }
    return true;
  },

  /**
   * Инициализирует аутентификацию при загрузке страницы
   */
  async init() {
    // Сначала проверяем сессию и загружаем данные пользователя
    const isValid = await this.validateSession();
    
    if (!isValid && !window.location.pathname.includes('login.html') && !window.location.pathname.includes('register.html')) {
      console.log('Session invalid, will redirect to login');
      return false;
    }
    
    // Обновляем UI по ролям только после загрузки данных пользователя
    this.updateUIByRole();
    return true;
  }
};
