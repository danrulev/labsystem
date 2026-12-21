// === МАТЕРИАЛЫ ===

export interface Material {
  id: string;
  name: string;
  code?: string;
  description?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CreateMaterialDTO {
  name: string;
  code?: string;
  description?: string;
  is_active?: boolean;
}

export type UpdateMaterialDTO = Partial<CreateMaterialDTO>;

// === ГРУППЫ ===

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

// === ПРОТОКОЛЫ ===
export interface Protocol {
  id: string;
  sample_id: string;
  protocol_number?: string;
  lab_name?: string;
  operator_name?: string;
  responsible_person_name?: string;   // ← NEW
  test_date?: string;
  status: string;
  note?: string;
  created_at: string;
  updated_at?: string;
}

export interface CreateResultDTO {
  method_id: string;
  raw_inputs: Record<string, string>;
  note?: string;
}

export interface CreateProtocolForSampleDTO {
  lab_name: string;
  operator_name: string;
  responsible_person_name?: string;
  note: string;
  context_params?: Record<string, string>;
  results: CreateResultDTO[];
}

// === ОБРАЗЦЫ ===

export interface SieveAnalysis {
  id?: string;
  sample_id?: string;
  sieve_size_mm: number;
  passing_pct: number;
  retained_pct?: number | null;
  sort_order: number;
  created_at?: string;
}

export interface MixComponent {
  id?: string;
  sample_id?: string;
  material_id?: string | null;
  material_name: string;
  content_pct?: number | null;
  content_pct_100?: number | null;
  dosage_per_1000g?: number | null;
  is_additive: boolean;
  additive_type?: string;
  additive_name?: string;
  additive_pct_in_binder?: number | null;
  sort_order: number;
  created_at?: string;
}

export interface Sample {
  id: string;
  group_id: string;
  material_id: string;
  sample_number: string;
  collection_place?: string;
  collection_date?: string;
  context_params?: Record<string, string>;
  note?: string;

  mix_type?: string;
  recipe_number?: string;
  object_name?: string;
  standard_code?: string;

  photo_url?: string;
  length_mm?: number | null;
  width_mm?: number | null;
  height_mm?: number | null;
  shape?: string;
  weight_grams?: number | null;
  color?: string;
  batch_number?: string;
  manufacturer?: string;

  created_at: string;
  updated_at?: string;
}

export interface SampleFull {
  sample: Sample;
  sieve_analyses: SieveAnalysis[];
  mix_components: MixComponent[];
}

export interface CreateSampleDTO {
  group_id: string;
  sample_number: string;
  material_id: string;
  collection_place?: string;
  collection_date?: string | null;
  context_params?: Record<string, string>;
  note?: string;
  mix_type?: string;
  recipe_number?: string;
  object_name?: string;
  standard_code?: string;
  photo_url?: string;
  length_mm?: number | null;
  width_mm?: number | null;
  height_mm?: number | null;
  shape?: string;
  weight_grams?: number | null;
  color?: string;
  batch_number?: string;
  manufacturer?: string;
  sieve_analyses?: SieveAnalysis[];
  mix_components?: MixComponent[];
}

export type UpdateSampleDTO = Partial<CreateSampleDTO>;

export interface SampleListResponse {
  items: Sample[];
  meta: PaginatedMeta;
}

// === ПОЛЬЗОВАТЕЛЬ ===

export interface User {
  id: string;
  name: string;
  email: string;
  role?: string;          // ← добавить, если ещё нет
  created_at?: string;
  updated_at?: string;
}

// === ПРОТОКОЛЫ (расширенные) ===

export interface TestResultResponse {
  id: string;
  method_id: string;
  input_data?: Record<string, any>;
  calculated_value?: number | null;
  applied_limit_id?: string | null;
  is_compliant?: boolean | null;
  deviation_msg?: string;
  note?: string;
  created_at?: string;
  method_name?: string;
  method_unit?: string;
  limit_type?: string;
  min_value?: number | null;
  max_value?: number | null;
}

export interface ProtocolFull {
  protocol: Protocol;
  sample: Sample;
  sieve_analyses: SieveAnalysis[];
  mix_components: MixComponent[];
  material: Material;
  results: TestResultResponse[];
}

export interface ProtocolListResponse {
  items: Protocol[];
  meta: PaginatedMeta;
}

// === СОЗДАНИЕ ПРОТОКОЛА (мастер) ===

export interface CreateResultDTO {
  method_id: string;
  raw_inputs: Record<string, string>;
  note?: string;
}

export interface CreateProtocolRequest {
  group_id: string;
  sample: CreateSampleDTO;
  lab_name: string;
  operator_name: string;
  responsible_person_name?: string;
  note: string;
  results: CreateResultDTO[];
}

export interface CreateUserDTO {
  name: string;
  email: string;
  password: string;
  role: string;
}

export type UpdateUserDTO = Partial<CreateUserDTO>;

// === СТАНДАРТЫ ===

export interface Standard {
  id: string;
  material_id: string;
  name: string;
  description?: string;
  valid_from?: string;
  valid_to?: string;
}

export interface CreateStandardDTO {
  material_id: string;
  name: string;
  description?: string;
  dimensions?: ContextDimensionDTO[];
  methods?: CreateMethodDTO[];
}

export interface ContextDimensionDTO {
  key_name: string;
  label: string;
  data_type: string;
  possible_values?: string[];
}

export interface CreateMethodDTO {
  code: string;
  name: string;
  is_mandatory: boolean;
  formula_expr?: string;
  unit: string;
  inputs?: MethodInputDTO[];
  limits?: CreateLimitDTO[];
}

export interface MethodInputDTO {
  param_key: string;
  label: string;
  unit?: string;
  input_type: string;
  is_required: boolean;
}

export interface CreateLimitDTO {
  limit_type: string;
  min_value?: number | null;
  max_value?: number | null;
  discrete_values?: string[];
  conditions?: ConditionDTO[];
}

export interface ConditionDTO {
  dimension_key: string;
  operator: string;
  expected_value: string;
}

export interface Method {
  id: string;
  standard_id: string;
  code?: string;
  name: string;
  description?: string;
  formula_expr?: string;
  unit: string;
  result_type: string;
  is_mandatory: boolean;
}

export interface MethodFull {
  method: Method;
  inputs: MethodInput[];
  limits: NormativeLimit[];
  limit_conditions?: Record<string, LimitCondition[]>;
}

export interface MethodInput {
  id: string;
  method_id: string;
  param_key: string;
  label: string;
  unit?: string;
  input_type: string;
  is_required: boolean;
}

export interface NormativeLimit {
  id: string;
  method_id: string;
  limit_type: string;
  min_value?: number | null;
  max_value?: number | null;
  discrete_values?: string[];
  note?: string;
  priority: number;
}

export interface LimitCondition {
  id: string;
  limit_id: string;
  dimension_key: string;
  condition_operator: string;
  expected_value: string;
}

export interface ContextDimension {
  id: string;
  key_name: string;
  label: string;
  data_type: string;
  possible_values?: string[];
}

export interface StandardFull {
  standard_id: string;
  dimensions: ContextDimension[];
  methods: Record<string, MethodFull>;
}

export interface UpdateStandardDTO {
  material_id: string;
  name: string;
  description?: string;
  dimensions?: ContextDimensionDTO[];
  methods?: UpdateMethodDTO[];
}

export interface UpdateMethodDTO {
  id?: string;
  code: string;
  name: string;
  is_mandatory: boolean;
  formula_expr?: string;
  unit: string;
  inputs?: MethodInputDTO[];
  limits?: CreateLimitDTO[];
}