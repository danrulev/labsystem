const API_BASE = '/api/v1';

function getToken(): string | null {
  return localStorage.getItem('access_token');
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${endpoint}`, { headers, ...options });

  if (res.status === 401) {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_info');
    throw new ApiError('Сессия истекла', 401);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(err.error || err.message || `HTTP ${res.status}`, res.status);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// Импорты типов
import type {
  Material,
  ExperimentGroup,
  GroupListResponse,
  CreateGroupDTO,
  UpdateGroupDTO,
  Protocol,
  Sample,
  User,
} from './types';


export const api = {
  register: (name: string, email: string, password: string) =>
  request<{ status: string }>('/auth/sign-up', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  }),
  
  login: (email: string, password: string) =>
    request<{ access_token: string }>('/auth/sign-in', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

    logout: () =>
    request<{ status: string }>('/auth/logout', { method: 'POST' }),
  getMe: () => request<User>('/auth/me'),

  // Материалы
  getMaterials: () => request<Material[]>('/materials'),

  // Группы
  getGroups: (params: string = '') => {
    const url = params ? `/group?${params}` : '/group';
    return request<GroupListResponse>(url);
  },
  getGroupById: (id: string) => request<ExperimentGroup>(`/group/${id}`),
  createGroup: (data: CreateGroupDTO) =>
    request<{ id: string }>('/group', { method: 'POST', body: JSON.stringify(data) }),
  updateGroup: (id: string, data: UpdateGroupDTO) =>
    request<{ status: string }>(`/group/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteGroup: (id: string) =>
    request<{ status: string }>(`/group/${id}`, { method: 'DELETE' }),

  // Протоколы
  getProtocolsByGroup: (groupId: string) =>
    request<Protocol[]>(`/protocol/groups/${groupId}`),
  getProtocolFull: (id: string) =>
    request<any>(`/protocol/full/${id}`),
  downloadProtocolPDF: (id: string) =>
    requestBlob(`/report/protocol/${id}/pdf`),

  // Пробы
  getSamplesByGroup: (groupId: string) =>
    request<Sample[]>(`/sample/group/${groupId}`),

  // PDF группы
  downloadGroupPDF: (id: string) =>
    requestBlob(`/report/group/${id}/pdf`),
};

async function requestBlob(endpoint: string): Promise<Blob> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${endpoint}`, { headers });

  if (res.status === 401) {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_info');
    throw new ApiError('Сессия истекла', 401);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(err.error || err.message || `HTTP ${res.status}`, res.status);
  }
  return res.blob();
}