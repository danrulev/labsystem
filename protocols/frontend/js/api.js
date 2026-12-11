// frontend/js/api.js
const API_BASE = '/api/v1';

let isRefreshing = false;
let refreshPromise = null;
let isRemovingToken = false;

function getAuthToken() {
  return localStorage.getItem('access_token');
}

async function refreshAccessToken() {
  if (isRefreshing) {
    return refreshPromise;
  }
  
  isRefreshing = true;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'GET',
        credentials: 'include'
      });
      
      if (!res.ok) {
        throw new Error('Failed to refresh token');
      }
      
      const data = await res.json();
      const newAccessToken = data.access_token;
      localStorage.setItem('access_token', newAccessToken);
      return newAccessToken;
    } catch (error) {
      console.error('Token refresh failed:', error);
      if (!isRemovingToken) {
        isRemovingToken = true;
        localStorage.removeItem('access_token');
        localStorage.removeItem('user_info');
        isRemovingToken = false;
      }
      if (!window.location.pathname.includes('login.html')) {
        window.location.href = '/login.html';
      }
      throw error;
    } finally {
      isRefreshing = false;
      refreshPromise = null;
    }
  })();
  
  return refreshPromise;
}

async function apiRequest(endpoint, options = {}) {
  try {
    let token = getAuthToken();
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    const res = await fetch(`${API_BASE}${endpoint}`, {
      headers,
      ...options
    });
    
    if (res.status === 401) {
      if (!isRefreshing && token) {
        try {
          const newToken = await refreshAccessToken();
          
          headers['Authorization'] = `Bearer ${newToken}`;
          const retryRes = await fetch(`${API_BASE}${endpoint}`, {
            headers,
            ...options
          });
          
          if (retryRes.ok) {
            const ct = retryRes.headers.get('Content-Type');
            if (ct?.includes('application/pdf')) return await retryRes.blob();
            return await retryRes.json();
          }
          
          if (retryRes.status === 401) {
            if (!isRemovingToken) {
              isRemovingToken = true;
              localStorage.removeItem('access_token');
              localStorage.removeItem('user_info');
              isRemovingToken = false;
            }
            if (!window.location.pathname.includes('login.html')) {
              window.location.href = '/login.html';
            }
            throw new Error('Сессия истекла. Пожалуйста, войдите снова.');
          }
          
          if (!retryRes.ok) {
            const err = await retryRes.json().catch(() => ({}));
            throw new Error(err.error || err.message || `HTTP ${retryRes.status}`);
          }
        } catch (refreshError) {
          throw refreshError;
        }
      } else {
        if (!isRemovingToken && token) {
          isRemovingToken = true;
          localStorage.removeItem('access_token');
          localStorage.removeItem('user_info');
          isRemovingToken = false;
        }
        
        if (!window.location.pathname.includes('login.html')) {
          window.location.href = '/login.html';
        }
        throw new Error('Сессия истекла. Пожалуйста, войдите снова.');
      }
    }
    
    if (res.status === 403) {
      throw new Error('Доступ запрещен. Недостаточно прав.');
    }
    
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || err.message || `HTTP ${res.status}`);
    }
    
    const ct = res.headers.get('Content-Type');
    if (ct?.includes('application/pdf')) return await res.blob();
    return await res.json();
  } catch (e) {
    console.error(`API ${endpoint}:`, e);
    throw e;
  }
}

export const api = {
  getMaterials: () => apiRequest('/materials'),
  
  getStandardsByMaterial: (id) => apiRequest(`/standard/material/${id}`),
  getMethodsByStandard: (id) => apiRequest(`/standard/${id}/methods`),
  getMethodDetails: (id) => apiRequest(`/standard/method/${id}/details`),
  getStandardDimensions: (id) => apiRequest(`/standard/${id}/dimensions`),
  getStandardFull: (id) => apiRequest(`/standard/${id}/full`), 
  
  getGroups: (queryParams = '') => {
    const url = queryParams ? `/group?${queryParams}` : '/group';
    return apiRequest(url);
  },
  createGroup: (data) => apiRequest('/group', { method: 'POST', body: JSON.stringify(data) }),
  getGroupById: (id) => apiRequest(`/group/${id}`),
  updateGroup: (id, data) => apiRequest(`/group/${id}`, { 
    method: 'PUT', 
    body: JSON.stringify(data) 
  }),
  deleteGroup: (id) => apiRequest(`/group/${id}`, { method: 'DELETE' }),
  
  getProtocols: (queryParams = '') => {
    const url = queryParams ? `/protocol?${queryParams}` : '/protocol';
    return apiRequest(url);
  },
  getProtocolFull: (id) => apiRequest(`/protocol/full/${id}`),
  createProtocol: (data) => apiRequest('/protocol', { method: 'POST', body: JSON.stringify(data) }),
  updateProtocolStatus: (id, status) => apiRequest(`/protocol/${id}/status`, { 
    method: 'PUT', body: JSON.stringify({ status }) 
  }),
  getProtocolsByGroup: (id) => apiRequest(`/protocol/groups/${id}`),
  deleteProtocol: (id) => apiRequest(`/protocol/${id}`, { method: 'DELETE' }),
  updateProtocol: (id, data) => apiRequest(`/protocol/${id}`, { 
      method: 'PUT', 
      body: JSON.stringify(data) 
  }),
  
  downloadProtocolPDF: (id) => apiRequest(`/report/protocol/${id}/pdf`),
  downloadGroupPDF: (id) => apiRequest(`/report/group/${id}/pdf`),
  
  request: apiRequest,
  
  createSample: (data) => apiRequest('/sample', { method: 'POST', body: JSON.stringify(data) }),
  getSampleById: (id) => apiRequest(`/sample/${id}`),
  getSampleFull: (id) => apiRequest(`/sample/${id}/full`),
  updateSample: (id, data) => apiRequest(`/sample/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSample: (id) => apiRequest(`/sample/${id}`, { method: 'DELETE' }),
  getSamplesByGroup: (groupID) => apiRequest(`/sample/group/${groupID}`),
};

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}