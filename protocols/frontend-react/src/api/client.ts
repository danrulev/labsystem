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
    if (!window.location.pathname.includes('/login')) {
      window.location.href = '/login';
    }
    throw new ApiError('Сессия истекла', 401);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(err.error || err.message || `HTTP ${res.status}`, res.status);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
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
};

// Импорты типов
import type {
  Material,
  ExperimentGroup,
  GroupListResponse,
  CreateGroupDTO,
  UpdateGroupDTO,
} from './types';