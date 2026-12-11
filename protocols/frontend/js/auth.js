// frontend/js/auth.js
const AUTH_STORAGE_KEY = 'access_token';
const USER_INFO_KEY = 'user_info';

let isLoggingOut = false;

window.addEventListener('storage', (event) => {
  if (event.key === AUTH_STORAGE_KEY && !isLoggingOut) {
    if (!event.newValue) {
      console.log('Token removed by another tab');
    }
  }
});

export const auth = {
  isAuthenticated() {
    return !!localStorage.getItem(AUTH_STORAGE_KEY);
  },

  getToken() {
    return localStorage.getItem(AUTH_STORAGE_KEY);
  },

  setToken(token) {
    localStorage.setItem(AUTH_STORAGE_KEY, token);
  },

  getUserInfo() {
    const userInfo = localStorage.getItem(USER_INFO_KEY);
    return userInfo ? JSON.parse(userInfo) : null;
  },

  setUserInfo(user) {
    localStorage.setItem(USER_INFO_KEY, JSON.stringify(user));
  },

  async login(email, password) {
    try {
      const response = await fetch('/api/v1/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password })
      });
      
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'Ошибка входа');
      }
      
      const data = await response.json();
      this.setToken(data.access_token);
      await this.loadUserInfo();
      return { success: true };
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, error: error.message };
    }
  },

  async register(name, email, password) {
    try {
      const response = await fetch('/api/v1/auth/sign-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, email, password})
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

  async logout() {
    try {
      const token = this.getToken();
      if (token) {
        await fetch('/api/v1/auth/logout', {
          headers: { 'Authorization': `Bearer ${token}` },
          credentials: 'include'
        }).catch(() => {});
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      isLoggingOut = true;
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(USER_INFO_KEY);
      isLoggingOut = false;
      window.location.href = '/login.html';
    }
  },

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

  async validateSession() {
    if (!this.isAuthenticated()) {
      return false;
    }
    
    const user = await this.loadUserInfo();
    return !!user;
  },

  requireAuth() {
    if (!this.isAuthenticated()) {
      window.location.href = '/login.html';
      return false;
    }
    return true;
  },

  async init() {
    const isValid = await this.validateSession();
    
    if (!isValid && !window.location.pathname.includes('login.html') && !window.location.pathname.includes('register.html')) {
      console.log('Session invalid, will redirect to login');
      return false;
    }
    return true;
  }
};