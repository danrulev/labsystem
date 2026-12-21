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

import type {
  Material,
  CreateMaterialDTO,
  UpdateMaterialDTO,
  ExperimentGroup,
  GroupListResponse,
  CreateGroupDTO,
  UpdateGroupDTO,
  CreateProtocolRequest,
  Protocol,
  ProtocolFull,
  ProtocolListResponse,
  Sample,
  SampleFull,
  SampleListResponse,
  CreateSampleDTO,
  UpdateSampleDTO,
  CreateProtocolForSampleDTO,
  User,
  CreateUserDTO,
  UpdateUserDTO,
  PaginatedMeta,
  Standard,
  UpdateStandardDTO,
  CreateStandardDTO,
  Method,
  MethodFull,
  ContextDimension,
  StandardFull,
} from './types';

export const api = {
  // Аутентификация
  login: (email: string, password: string) =>
    request<{ access_token: string }>('/auth/sign-in', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (name: string, email: string, password: string) =>
    request<{ status: string }>('/auth/sign-up', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  logout: () => request<{ status: string }>('/auth/logout', { method: 'POST' }),
  getMe: () => request<User>('/auth/me'),

  // Материалы
  getMaterials: () =>
    request<{ items: Material[]; meta: PaginatedMeta }>('/materials?limit=1000&offset=0')
      .then(res => res.items || []),

  getMaterialsList: (params: string = '') => {
    const url = params ? `/materials?${params}` : '/materials';
    return request<{ items: Material[]; meta: PaginatedMeta }>(url);
  },
  getMaterialById: (id: string) => request<Material>(`/materials/${id}`),
  createMaterial: (data: CreateMaterialDTO) =>
    request<Material>('/materials', { method: 'POST', body: JSON.stringify(data) }),
  updateMaterial: (id: string, data: UpdateMaterialDTO) =>
    request<Material>(`/materials/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteMaterial: (id: string) =>
    request<{ status: string }>(`/materials/${id}`, { method: 'DELETE' }),

  // Стандарты и методы
  getStandardsByMaterial: (materialId: string) =>
    request<Standard[]>(`/standard/material/${materialId}`),

  createStandard: (data: CreateStandardDTO) =>
    request<{ id: string }>('/standard', { method: 'POST', body: JSON.stringify(data) }),

  getMethodsByStandard: (standardId: string) =>
    request<Method[]>(`/standard/${standardId}/methods`),

  getMethodsFullByStandard: (standardId: string) =>
    request<Record<string, MethodFull>>(`/standard/${standardId}/methods/full`),

  getMethodDetails: (methodId: string) =>
    request<MethodFull>(`/standard/method/${methodId}/details`),

  getStandardDimensions: (standardId: string) =>
    request<ContextDimension[]>(`/standard/${standardId}/dimensions`),

  getStandardFull: (standardId: string) =>
    request<StandardFull>(`/standard/${standardId}/full`),

  linkDimensionToStandard: (standardId: string, dimensionId: string) =>
    request<{ status: string }>(`/standard/${standardId}/dimensions/${dimensionId}`, { method: 'POST' }),

  invalidateStandardCache: (standardId: string) =>
    request<{ status: string }>(`/standard/cache/${standardId}`, { method: 'DELETE' }),

  updateStandard: (id: string, data: UpdateStandardDTO) =>
    request<{ status: string }>(`/standard/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteStandard: (id: string) =>
    request<{ status: string }>(`/standard/${id}`, { method: 'DELETE' }),

  // Dimensions
  getAvailableDimensions: () =>
    request<ContextDimension[]>('/dimension'),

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
  getProtocols: (params: string = '') => {
    const url = params ? `/protocol?${params}` : '/protocol';
    return request<ProtocolListResponse>(url);
  },
  getProtocolFull: (id: string) => request<ProtocolFull>(`/protocol/full/${id}`),
  getProtocolsByGroup: (groupId: string) =>
    request<Protocol[]>(`/protocol/groups/${groupId}`),
  createProtocol: (data: CreateProtocolRequest) =>
    request<{ id: string }>('/protocol', { method: 'POST', body: JSON.stringify(data) }),
  createProtocolForSample: (sampleId: string, data: CreateProtocolForSampleDTO) =>
    request<{ id: string; protocol_number: string }>(`/protocol/sample/${sampleId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateProtocolStatus: (id: string, status: string) =>
    request<{ status: string }>(`/protocol/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  updateProtocol: (id: string, data: any) =>
    request<{ status: string }>(`/protocol/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProtocol: (id: string) =>
    request<any>(`/protocol/${id}`, { method: 'DELETE' }),
  downloadProtocolPDF: (id: string) => requestBlob(`/report/protocol/${id}/pdf`),

  // Пользователи
  getUsers: (params: string = '') => {
    const url = params ? `/users?${params}` : '/users';
    return request<{ items: User[]; meta: PaginatedMeta }>(url);
  },
  getUserById: (id: string) => request<User>(`/users/${id}`),
  createUser: (data: CreateUserDTO) =>
    request<User>('/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (id: string, data: UpdateUserDTO) =>
    request<User>(`/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateUserRole: (id: string, role: string) =>
    request<{ status: string }>(`/users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role }) }),
  deleteUser: (id: string) =>
    request<{ status: string }>(`/users/${id}`, { method: 'DELETE' }),

  // Образцы
  getSamples: (params: string = '') => {
    const url = params ? `/sample?${params}` : '/sample';
    return request<SampleListResponse>(url);
  },
  getSampleById: (id: string) => request<Sample>(`/sample/${id}`),
  getSampleFull: (id: string) => request<SampleFull>(`/sample/${id}/full`),
  createSample: (data: CreateSampleDTO) =>
    request<Sample>('/sample', { method: 'POST', body: JSON.stringify(data) }),
  updateSample: (id: string, data: UpdateSampleDTO) =>
    request<Sample>(`/sample/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSample: (id: string) =>
    request<{ message: string }>(`/sample/${id}`, { method: 'DELETE' }),
  getSamplesByGroup: (groupId: string) =>
    request<Sample[]>(`/sample/group/${groupId}`),

  // PDF группы
  downloadGroupPDF: (id: string) => requestBlob(`/report/group/${id}/pdf`),
};