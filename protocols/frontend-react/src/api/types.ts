export interface Material {
  id: string;
  name: string;
  code?: string;
  created_at?: string;
}

export interface ExperimentGroup {
  id: string;
  name: string;
  material_id: string;
  project_name: string;
  object_type: string;
  customer?: string;
  contract_number?: string;
  status: string;
  responsible_person_name?: string;
  location?: string;
  description?: string;
  created_at: string;
  updated_at?: string;
}

export interface PaginatedMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
  has_prev_page: boolean;
  has_next_page: boolean;
}

export interface GroupListResponse {
  items: ExperimentGroup[];
  meta: PaginatedMeta;
}

export interface Protocol {
  id: string;
  sample_id: string;
  protocol_number?: string;
  lab_name?: string;
  operator_name?: string;
  test_date?: string;
  status: string;
  note?: string;
  created_at: string;
  updated_at?: string;
}

export interface Sample {
  id: string;
  group_id: string;
  material_id: string;
  sample_number: string;
  collection_place?: string;
  collection_date?: string;
  note?: string;
  created_at: string;
  updated_at?: string;
}

export interface CreateGroupDTO {
  name: string;
  project_name: string;
  material_id: string;
  object_type?: string;
  customer?: string;
  contract_number?: string;
  status?: string;
  responsible_person_name?: string;
  location?: string;
  description?: string;
}

export type UpdateGroupDTO = Partial<CreateGroupDTO>;

export interface GroupListFilter {
  name?: string;
  project_name?: string;
  object_type?: string;
  customer?: string;
  material_id?: string;
  status?: string;
  location?: string;
  responsible_person_name?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role?: string;
  created_at?: string;
}