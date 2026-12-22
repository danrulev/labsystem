-- ============================================================================
-- Миграция MVP БД (SQLite)
-- Формат времени: 'YYYY-MM-DD HH:MM:SS' (UTC)
-- Включение FK: в DSN — file:...?_foreign_keys=on
-- ============================================================================

-- ============================================================================
-- 1. СПРАВОЧНИКИ И БАЗОВЫЕ СУЩНОСТИ
-- ============================================================================

-- Материалы (Асфальтобетон, Бетон, Грунт и т.д.)
CREATE TABLE IF NOT EXISTS materials (
    id TEXT PRIMARY KEY,                          -- UUID
    name TEXT NOT NULL UNIQUE,
    code TEXT,                                    -- nullable
    description TEXT,                             -- nullable
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT                               -- nullable
);

-- ГОСТы и другие стандарты
CREATE TABLE IF NOT EXISTS standards (
    id TEXT PRIMARY KEY,                          -- UUID
    material_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,                             -- nullable
    valid_from DATE,                              -- nullable
    valid_to DATE,                                -- nullable
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
    UNIQUE (material_id, name)
);
CREATE INDEX IF NOT EXISTS idx_standards_material ON standards(material_id);

-- Измерения контекста (Dimensions)
CREATE TABLE IF NOT EXISTS context_dimensions (
    id TEXT PRIMARY KEY,
    key_name TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    data_type TEXT NOT NULL DEFAULT 'enum',
    possible_values TEXT,                         -- JSON: ["I", "II", "III"], nullable
    description TEXT                              -- nullable
);

CREATE TABLE IF NOT EXISTS material_context_dims (
    id TEXT PRIMARY KEY,
    material_id TEXT NOT NULL,
    dimension_id TEXT NOT NULL,
    is_required INTEGER DEFAULT 1,

    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
    FOREIGN KEY (dimension_id) REFERENCES context_dimensions(id) ON DELETE CASCADE,
    UNIQUE (material_id, dimension_id)
);
CREATE INDEX IF NOT EXISTS idx_mat_ctx_mat ON material_context_dims(material_id);
CREATE INDEX IF NOT EXISTS idx_mat_ctx_dim ON material_context_dims(dimension_id);

CREATE TABLE IF NOT EXISTS standard_context_dims (
    id TEXT PRIMARY KEY,
    standard_id TEXT NOT NULL,
    dimension_id TEXT NOT NULL,

    FOREIGN KEY (standard_id) REFERENCES standards(id) ON DELETE CASCADE,
    FOREIGN KEY (dimension_id) REFERENCES context_dimensions(id) ON DELETE CASCADE,
    UNIQUE (standard_id, dimension_id)
);
CREATE INDEX IF NOT EXISTS idx_std_ctx_std ON standard_context_dims(standard_id);
CREATE INDEX IF NOT EXISTS idx_std_ctx_dim ON standard_context_dims(dimension_id);

-- ============================================================================
-- 2. МЕТОДЫ И НОРМАТИВЫ
-- ============================================================================

CREATE TABLE IF NOT EXISTS test_methods (
    id TEXT PRIMARY KEY,                          -- UUID
    standard_id TEXT NOT NULL,
    code TEXT,                                    -- nullable
    name TEXT NOT NULL,
    description TEXT,                             -- nullable
    formula_expr TEXT,                            -- nullable
    unit TEXT NOT NULL,
    result_type TEXT NOT NULL DEFAULT 'scalar',
    is_mandatory INTEGER DEFAULT 1,
    FOREIGN KEY (standard_id) REFERENCES standards(id) ON DELETE CASCADE,
    UNIQUE (standard_id, code)
);
CREATE INDEX IF NOT EXISTS idx_methods_standard ON test_methods(standard_id);

CREATE TABLE IF NOT EXISTS method_inputs (
    id TEXT PRIMARY KEY,
    method_id TEXT NOT NULL,
    param_key TEXT NOT NULL,
    label TEXT NOT NULL,
    unit TEXT,                                    -- nullable
    input_type TEXT DEFAULT 'number',
    is_required INTEGER DEFAULT 1,
    FOREIGN KEY (method_id) REFERENCES test_methods(id) ON DELETE CASCADE,
    UNIQUE (method_id, param_key)
);
CREATE INDEX IF NOT EXISTS idx_inputs_method ON method_inputs(method_id);

CREATE TABLE IF NOT EXISTS normative_limits (
    id TEXT PRIMARY KEY,
    method_id TEXT NOT NULL,
    limit_type TEXT NOT NULL,                     -- 'min', 'max', 'range', 'discrete'
    min_value REAL,                               -- nullable
    max_value REAL,                               -- nullable
    discrete_values TEXT,                         -- JSON-массив, nullable
    note TEXT,                                    -- nullable
    priority INTEGER DEFAULT 0,
    FOREIGN KEY (method_id) REFERENCES test_methods(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_limits_method ON normative_limits(method_id);

CREATE TABLE IF NOT EXISTS limit_conditions (
    id TEXT PRIMARY KEY,
    limit_id TEXT NOT NULL,
    dimension_key TEXT NOT NULL,
    condition_operator TEXT DEFAULT '=',
    expected_value TEXT NOT NULL,
    FOREIGN KEY (limit_id) REFERENCES normative_limits(id) ON DELETE CASCADE,
    UNIQUE (limit_id, dimension_key)
);
CREATE INDEX IF NOT EXISTS idx_conditions_limit ON limit_conditions(limit_id);
CREATE INDEX IF NOT EXISTS idx_conditions_dim ON limit_conditions(dimension_key);

-- ============================================================================
-- 3. ЭКСПЕРИМЕНТАЛЬНЫЕ ДАННЫЕ (ПРОТОКОЛЫ)
-- ============================================================================

CREATE TABLE IF NOT EXISTS experiment_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    material_id TEXT NOT NULL,
    project_name TEXT NOT NULL,
    object_type TEXT NOT NULL,
    customer TEXT,                                -- nullable
    contract_number TEXT,                         -- nullable
    status TEXT NOT NULL DEFAULT 'draft',
    responsible_person_name TEXT,                 -- nullable
    location TEXT,                                -- nullable
    description TEXT,                             -- nullable
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_groups_material ON experiment_groups(material_id);
CREATE INDEX IF NOT EXISTS idx_groups_status ON experiment_groups(status);
CREATE INDEX IF NOT EXISTS idx_groups_project ON experiment_groups(project_name);
CREATE INDEX IF NOT EXISTS idx_groups_created_at ON experiment_groups(created_at DESC);

-- Пробы (Образцы)
CREATE TABLE IF NOT EXISTS samples (
    id TEXT PRIMARY KEY,
    group_id TEXT,                                -- nullable, FK ниже
    material_id TEXT NOT NULL,
    sample_number TEXT NOT NULL,
    collection_date TEXT DEFAULT (datetime('now')),
    collection_place TEXT,                        -- nullable

    mix_type TEXT,                                -- nullable
    recipe_number TEXT,                           -- nullable
    object_name TEXT,                             -- nullable
    standard_code TEXT,                           -- nullable

    context_params TEXT NOT NULL DEFAULT '{}',

    photo_url TEXT,                               -- nullable
    length_mm REAL,                               -- nullable
    width_mm REAL,                                -- nullable
    height_mm REAL,                               -- nullable
    shape TEXT,                                   -- nullable
    weight_grams REAL,                            -- nullable
    color TEXT,                                   -- nullable
    batch_number TEXT,                            -- nullable
    manufacturer TEXT,                            -- nullable
    note TEXT,                                    -- nullable
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),

    FOREIGN KEY (group_id) REFERENCES experiment_groups(id) ON DELETE SET NULL,
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_samples_group ON samples(group_id);
CREATE INDEX IF NOT EXISTS idx_samples_material ON samples(material_id);
CREATE INDEX IF NOT EXISTS idx_samples_mix_type ON samples(mix_type);
CREATE INDEX IF NOT EXISTS idx_samples_recipe_number ON samples(recipe_number);
CREATE INDEX IF NOT EXISTS idx_samples_created_at ON samples(created_at DESC);

-- Гранулометрический состав
CREATE TABLE IF NOT EXISTS sieve_analyses (
    id TEXT PRIMARY KEY,
    sample_id TEXT NOT NULL,
    sieve_size_mm REAL NOT NULL,
    passing_pct REAL NOT NULL,
    retained_pct REAL,                            -- nullable
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (sample_id) REFERENCES samples(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sieve_sample ON sieve_analyses(sample_id, sort_order);

-- Состав смеси
CREATE TABLE IF NOT EXISTS mix_components (
    id TEXT PRIMARY KEY,
    sample_id TEXT NOT NULL,
    material_id TEXT,                             -- nullable
    material_name TEXT NOT NULL,
    content_pct REAL,                             -- nullable
    content_pct_100 REAL,                         -- nullable
    dosage_per_1000g REAL,                        -- nullable
    is_additive INTEGER NOT NULL DEFAULT 0,
    additive_type TEXT,                           -- nullable
    additive_name TEXT,                           -- nullable
    additive_pct_in_binder REAL,                  -- nullable
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (sample_id) REFERENCES samples(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_mix_sample ON mix_components(sample_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_mix_material ON mix_components(material_id);

-- Протоколы
CREATE TABLE IF NOT EXISTS protocols (
    id TEXT PRIMARY KEY,
    sample_id TEXT NOT NULL,
    protocol_number TEXT,                         -- nullable
    responsible_person_name TEXT,                 -- nullable
    lab_name TEXT,                                -- nullable
    operator_name TEXT,                           -- nullable
    test_date TEXT DEFAULT (datetime('now')),
    status TEXT NOT NULL DEFAULT 'draft',
    note TEXT,                                    -- nullable
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),

    FOREIGN KEY (sample_id) REFERENCES samples(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_protocols_sample ON protocols(sample_id);
CREATE INDEX IF NOT EXISTS idx_protocols_status ON protocols(status);
CREATE INDEX IF NOT EXISTS idx_protocols_test_date ON protocols(test_date);
CREATE INDEX IF NOT EXISTS idx_protocols_created_at ON protocols(created_at DESC);

-- Результаты испытаний
CREATE TABLE IF NOT EXISTS test_results (
    id TEXT PRIMARY KEY,
    protocol_id TEXT NOT NULL,
    method_id TEXT NOT NULL,

    input_data TEXT NOT NULL DEFAULT '{}',

    calculated_value REAL,                        -- nullable
    applied_limit_id TEXT,                        -- nullable
    is_compliant INTEGER,                         -- nullable: 1/0/NULL
    deviation_msg TEXT,                           -- nullable
    note TEXT,                                    -- nullable
    created_at TEXT NOT NULL DEFAULT (datetime('now')),

    FOREIGN KEY (protocol_id) REFERENCES protocols(id) ON DELETE CASCADE,
    FOREIGN KEY (method_id) REFERENCES test_methods(id) ON DELETE RESTRICT,
    FOREIGN KEY (applied_limit_id) REFERENCES normative_limits(id) ON DELETE SET NULL,
    UNIQUE (protocol_id, method_id)
);
CREATE INDEX IF NOT EXISTS idx_results_protocol ON test_results(protocol_id);
CREATE INDEX IF NOT EXISTS idx_results_method ON test_results(method_id);
CREATE INDEX IF NOT EXISTS idx_results_limit ON test_results(applied_limit_id);

-- ============================================================================
-- 4. ПОЛЬЗОВАТЕЛИ, ТОКЕНЫ, АУДИТ, ВЕРСИИ, ШАБЛОНЫ
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'technician',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    deleted_at TEXT,                              -- nullable (soft delete)
    UNIQUE (email)
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_deleted_at ON users(deleted_at);

CREATE TABLE IF NOT EXISTS tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    role TEXT,
    expires_at TEXT DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tokens_user_id ON tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_tokens_expires_at ON tokens(expires_at);

-- Аудит действий пользователей.
-- user_id и resource_id — TEXT (UUID), чтобы соответствовать users.id / protocols.id и т.д.
-- Если нужна денормализация числовых ID — добавьте отдельные колонки user_id_num / resource_id_num.
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    user_name TEXT,                               -- nullable
    action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'view', 'print', 'export', 'status_change')),
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    old_values TEXT,                              -- JSON, nullable
    new_values TEXT,                              -- JSON, nullable
    ip_address TEXT,                              -- nullable
    user_agent TEXT,                              -- nullable
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- Версии протоколов.
-- protocol_id и changed_by — TEXT (UUID), соответствуют protocols.id / users.id.
-- id версии — INTEGER AUTOINCREMENT (внутренний).
CREATE TABLE IF NOT EXISTS protocol_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    protocol_id TEXT NOT NULL REFERENCES protocols(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number > 0),
    content_snapshot TEXT NOT NULL,
    pdf_snapshot BLOB,                            -- nullable
    changed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    changed_by_name TEXT,                         -- nullable
    changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    comment TEXT,                                 -- nullable
    is_current INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_protocol_versions_unique
    ON protocol_versions(protocol_id, version_number);
CREATE INDEX IF NOT EXISTS idx_protocol_versions_current
    ON protocol_versions(protocol_id, is_current) WHERE is_current = 1;
CREATE INDEX IF NOT EXISTS idx_protocol_versions_changed_at
    ON protocol_versions(changed_at DESC);

-- Шаблоны протоколов.
-- organization_id — TEXT без FK (таблица organizations в этой миграции отсутствует).
-- Если добавите organizations — добавьте FK вручную.
-- test_method_id и created_by — TEXT (UUID).
CREATE TABLE IF NOT EXISTS protocol_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id TEXT NOT NULL,
    test_method_id TEXT NOT NULL REFERENCES test_methods(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,                             -- nullable
    template_html TEXT NOT NULL,
    template_css TEXT,                            -- nullable
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_protocol_templates_org ON protocol_templates(organization_id);
CREATE INDEX IF NOT EXISTS idx_protocol_templates_method ON protocol_templates(test_method_id);
CREATE INDEX IF NOT EXISTS idx_protocol_templates_active
    ON protocol_templates(is_active) WHERE is_active = 1;
CREATE INDEX IF NOT EXISTS idx_protocol_templates_org_method
    ON protocol_templates(organization_id, test_method_id) WHERE is_active = 1;

-- Триггер обновления updated_at.
-- WHEN OLD.updated_at = NEW.updated_at защищает от рекурсии:
-- второй UPDATE (из самого триггера) уже имеет NEW.updated_at != OLD.updated_at,
-- поэтому триггер не сработает повторно.
DROP TRIGGER IF EXISTS trigger_protocol_templates_updated_at;
CREATE TRIGGER IF NOT EXISTS trigger_protocol_templates_updated_at
    AFTER UPDATE ON protocol_templates
    FOR EACH ROW
    WHEN OLD.updated_at = NEW.updated_at
BEGIN
    UPDATE protocol_templates
    SET updated_at = CURRENT_TIMESTAMP
    WHERE id = NEW.id;
END;

-- ============================================================================
-- 5. ОПЦИОНАЛЬНЫЕ ТАБЛИЦЫ (справочники, шаблоны отчётов)
-- ============================================================================

CREATE TABLE IF NOT EXISTS report_templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    material_id TEXT,                             -- nullable, без FK (глобальный шаблон)
    template_content TEXT,
    is_default INTEGER DEFAULT 0,
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS reference_data (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    key_val TEXT NOT NULL,
    label_val TEXT NOT NULL,
    metadata TEXT,                                -- JSON, nullable
    UNIQUE (category, key_val)
);
CREATE INDEX IF NOT EXISTS idx_ref_category ON reference_data(category);