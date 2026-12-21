-- Включаем поддержку внешних ключей
PRAGMA foreign_keys = ON;

-- ============================================================================
-- 1. СПРАВОЧНИКИ И БАЗОВЫЕ СУЩНОСТИ
-- ============================================================================

-- Материалы (Асфальтобетон, Бетон, Грунт и т.д.)
CREATE TABLE IF NOT EXISTS materials (
    id TEXT PRIMARY KEY, -- UUID
    name TEXT NOT NULL UNIQUE,
    code TEXT, -- Краткий код, например 'AB', 'PB'
    description TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT
);

-- ГОСТы и другие стандарты
CREATE TABLE IF NOT EXISTS standards (
    id TEXT PRIMARY KEY, -- UUID
    material_id TEXT NOT NULL,
    name TEXT NOT NULL, -- Например: "ГОСТ 9128-2013"
    description TEXT,
    valid_from DATE,
    valid_to DATE,
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
    UNIQUE (material_id, name)
);
CREATE INDEX IF NOT EXISTS idx_standards_material ON standards(material_id);

-- Измерения контекста (Dimensions)
-- Описывает, от чего зависят нормы: "Климатическая зона", "Марка смеси", "Тип слоя"
-- Словарь типов контекстных параметров (Измерения)
-- Пример записей: "climate_zone", "layer_type", "temperature"
CREATE TABLE IF NOT EXISTS context_dimensions (
    id TEXT PRIMARY KEY,
    key_name TEXT NOT NULL UNIQUE, -- Уникальный ключ: 'climate_zone'
    label TEXT NOT NULL,           -- Читаемое имя: 'Климатическая зона'
    data_type TEXT NOT NULL DEFAULT 'enum',
    possible_values TEXT,          -- JSON: ["I", "II", "III"]
    description TEXT               -- Описание параметра
);

CREATE TABLE IF NOT EXISTS material_context_dims (
    id TEXT PRIMARY KEY,
    material_id TEXT NOT NULL,
    dimension_id TEXT NOT NULL,
    is_required INTEGER DEFAULT 1, -- Обязательно ли заполнять это поле для пробы?
    
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
    FOREIGN KEY (dimension_id) REFERENCES context_dimensions(id) ON DELETE CASCADE,
    UNIQUE (material_id, dimension_id)
);
CREATE INDEX IF NOT EXISTS idx_mat_ctx_mat ON material_context_dims(material_id);

CREATE TABLE IF NOT EXISTS standard_context_dims (
    id TEXT PRIMARY KEY,
    standard_id TEXT NOT NULL,
    dimension_id TEXT NOT NULL,
    
    FOREIGN KEY (standard_id) REFERENCES standards(id) ON DELETE CASCADE,
    FOREIGN KEY (dimension_id) REFERENCES context_dimensions(id) ON DELETE CASCADE,
    UNIQUE (standard_id, dimension_id)
);
CREATE INDEX IF NOT EXISTS idx_std_ctx_std ON standard_context_dims(standard_id);

-- ============================================================================
-- 2. МЕТОДЫ И НОРМАТИВЫ
-- ============================================================================

-- Методы испытаний (Шаблоны)
CREATE TABLE IF NOT EXISTS test_methods (
    id TEXT PRIMARY KEY, -- UUID
    standard_id TEXT NOT NULL,
    code TEXT, -- Уникальный код метода внутри стандарта, например 'COMP_50'
    name TEXT NOT NULL, -- "Предел прочности при сжатии при 50°C"
    description TEXT,
    formula_expr TEXT, -- Выражение для расчета, например: "(F / A)"
    unit TEXT NOT NULL, -- "МПа", "%", "мм"
    result_type TEXT NOT NULL DEFAULT 'scalar', -- 'scalar' (одно число), 'complex' (набор чисел)
    is_mandatory INTEGER DEFAULT 1, -- Обязательный ли метод для этого стандарта
    FOREIGN KEY (standard_id) REFERENCES standards(id) ON DELETE CASCADE,
    UNIQUE (standard_id, code)
);
CREATE INDEX IF NOT EXISTS idx_methods_standard ON test_methods(standard_id);

-- Параметры ввода для метода (Переменные формулы)
CREATE TABLE IF NOT EXISTS method_inputs (
    id TEXT PRIMARY KEY,
    method_id TEXT NOT NULL,
    param_key TEXT NOT NULL, -- Переменная в формуле, например 'F', 'A'
    label TEXT NOT NULL,
    unit TEXT,
    input_type TEXT DEFAULT 'number', -- 'number', 'select', 'text'
    is_required INTEGER DEFAULT 1,
    FOREIGN KEY (method_id) REFERENCES test_methods(id) ON DELETE CASCADE,
    UNIQUE (method_id, param_key)
);
CREATE INDEX IF NOT EXISTS idx_inputs_method ON method_inputs(method_id);

-- Нормативные требования (Лимиты)
-- Здесь хранятся конкретные цифры (мин/макс) для конкретных условий
CREATE TABLE IF NOT EXISTS normative_limits (
    id TEXT PRIMARY KEY,
    method_id TEXT NOT NULL,
    limit_type TEXT NOT NULL, -- 'min', 'max', 'range', 'discrete'
    min_value REAL,
    max_value REAL,
    discrete_values TEXT, -- JSON массив для дискретных значений
    note TEXT, -- Ссылка на таблицу в ГОСТе, комментарий
    priority INTEGER DEFAULT 0, -- Приоритет, если условия пересекаются
    FOREIGN KEY (method_id) REFERENCES test_methods(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_limits_method ON normative_limits(method_id);

-- Условия применения норматива (Фильтры)
-- Связывает лимит с конкретными значениями измерений (Dimensions)
-- Пример: Limit_ID=1 требует Climate_Zone='I' AND Mix_Grade='I'
CREATE TABLE IF NOT EXISTS limit_conditions (
    id TEXT PRIMARY KEY,
    limit_id TEXT NOT NULL,
    dimension_key TEXT NOT NULL, -- Должен совпадать с key_name в context_dimensions
    condition_operator TEXT DEFAULT '=', -- '=', 'IN', '!='
    expected_value TEXT NOT NULL, -- Значение, которое должно быть у пробы
    FOREIGN KEY (limit_id) REFERENCES normative_limits(id) ON DELETE CASCADE,
    UNIQUE (limit_id, dimension_key)
);
CREATE INDEX IF NOT EXISTS idx_conditions_limit ON limit_conditions(limit_id);

-- ============================================================================
-- 3. ЭКСПЕРИМЕНТАЛЬНЫЕ ДАННЫЕ (ПРОТОКОЛЫ)
-- ============================================================================

-- Группы экспериментов (Объекты, Участки дорог)
CREATE TABLE IF NOT EXISTS experiment_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    material_id TEXT NOT NULL,
    project_name TEXT NOT NULL,
    object_type TEXT NOT NULL,
    customer TEXT,
    contract_number TEXT,
    status TEXT NOT NULL DEFAULT 'draft',
    responsible_person_name TEXT,
    location TEXT,
    description TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT
);

-- Пробы (Образцы)
-- Здесь фиксируется КОНТЕКСТ пробы, необходимый для подбора норм
CREATE TABLE IF NOT EXISTS samples (
    id TEXT PRIMARY KEY,
    group_id TEXT,
    material_id TEXT NOT NULL,
    sample_number TEXT NOT NULL, -- Номер пробы в журнале
    collection_date TEXT DEFAULT (datetime('now')),
    collection_place TEXT,

    -- Идентификация смеси / рецепта / объекта / стандарта
    -- (используется в протоколах типа "Рецепт асфальтобетонной смеси")
    mix_type TEXT,        -- Тип смеси, напр. 'А16 Вл'
    recipe_number TEXT,   -- Номер рецепта, напр. '27'
    object_name TEXT,     -- Объект/участок, напр. 'Ремонт а/д по ул. Калинина...'
    standard_code TEXT,   -- Стандарт, напр. 'ГОСТ Р 58406.2-2020'

    -- Контекстные параметры пробы (значения Dimensions)
    -- Хранятся как JSON для гибкости: {"climate_zone": "II", "mix_grade": "I", "layer": "upper"}
    context_params TEXT NOT NULL DEFAULT '{}',

    photo_url TEXT,
    length_mm REAL,
    width_mm REAL,
    height_mm REAL,
    shape TEXT,
    weight_grams REAL,
    color TEXT,
    batch_number TEXT,
    manufacturer TEXT,
    note TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_samples_group ON samples(group_id);
CREATE INDEX IF NOT EXISTS idx_samples_mix_type ON samples(mix_type);
CREATE INDEX IF NOT EXISTS idx_samples_recipe_number ON samples(recipe_number);
-- Индекс для поиска проб по параметрам (потребуется функциональный индекс или поиск по JSON в коде)

-- Гранулометрический (зерновой) состав пробы
-- Одна строка = одно сито для одной пробы
CREATE TABLE IF NOT EXISTS sieve_analyses (
    id TEXT PRIMARY KEY,                 -- UUID
    sample_id TEXT NOT NULL,
    sieve_size_mm REAL NOT NULL,         -- Размер сита, мм: 22.4, 16, 11.2, 8, 4, 2, 0.125, 0.063
    passing_pct REAL NOT NULL,           -- Содержание зерен мельче данного размера, % по массе
    retained_pct REAL,                   -- Содержание зерен крупнее (остаток на сите), % (опционально)
    sort_order INTEGER NOT NULL DEFAULT 0, -- Порядок вывода (по убыванию размера сита)
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (sample_id) REFERENCES samples(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sieve_sample ON sieve_analyses(sample_id, sort_order);

-- Состав смеси (рецепт): компоненты и аддитивы
-- Одна строка = один компонент смеси для одной пробы
CREATE TABLE IF NOT EXISTS mix_components (
    id TEXT PRIMARY KEY,                    -- UUID
    sample_id TEXT NOT NULL,
    material_id TEXT,                       -- FK на materials (может быть NULL для аддитивов)
    material_name TEXT NOT NULL,            -- Денормализация для отчёта
    content_pct REAL,                       -- Состав смеси (битум сверх 100 %), %
    content_pct_100 REAL,                   -- Состав смеси (битум в 100 %), %
    dosage_per_1000g REAL,                  -- Дозировка на замес 1000 кг
    is_additive INTEGER NOT NULL DEFAULT 0, -- 0 = обычный компонент, 1 = аддитив (ПАВ/стабилизатор)
    additive_type TEXT,                     -- 'ПАВ', 'Стабилизатор'
    additive_name TEXT,                     -- 'ДАД-1С'
    additive_pct_in_binder REAL,            -- % в битуме
    sort_order INTEGER NOT NULL DEFAULT 0,  -- Порядок вывода
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (sample_id) REFERENCES samples(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_mix_sample ON mix_components(sample_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_mix_material ON mix_components(material_id);

-- Протоколы испытаний (Заголовок протокола)
CREATE TABLE IF NOT EXISTS protocols (
    id TEXT PRIMARY KEY,
    sample_id TEXT NOT NULL,
    protocol_number TEXT, -- Номер документа
    responsible_person_name TEXT,
    lab_name TEXT,
    operator_name TEXT,
    test_date TEXT DEFAULT (datetime('now')),
    status TEXT DEFAULT 'draft', -- 'draft', 'completed', 'approved'
    note TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    
    FOREIGN KEY (sample_id) REFERENCES samples(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_protocols_sample ON protocols(sample_id);

-- Результаты испытаний (Строки протокола)
CREATE TABLE IF NOT EXISTS test_results (
    id TEXT PRIMARY KEY,
    protocol_id TEXT NOT NULL,
    method_id TEXT NOT NULL,
    
    -- Входные данные (JSON): {"F": 1500, "A": 28.3}
    input_data TEXT NOT NULL DEFAULT '{}', 
    
    -- Расчетное значение
    calculated_value REAL, 
    
    -- Результат валидации
    applied_limit_id TEXT, -- Какой именно лимит был применен
    is_compliant INTEGER, -- 1 = Норма, 0 = Не норма, NULL = Не проверено
    deviation_msg TEXT, -- Сообщение об отклонении
    
    note TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    
    FOREIGN KEY (protocol_id) REFERENCES protocols(id) ON DELETE CASCADE,
    FOREIGN KEY (method_id) REFERENCES test_methods(id) ON DELETE RESTRICT,
    FOREIGN KEY (applied_limit_id) REFERENCES normative_limits(id) ON DELETE SET NULL,
    UNIQUE (protocol_id, method_id)
);
CREATE INDEX IF NOT EXISTS idx_results_protocol ON test_results(protocol_id);
CREATE INDEX IF NOT EXISTS idx_results_method ON test_results(method_id);

-- ============================================================================
-- 4. ДОПОЛНИТЕЛЬНЫЕ ТАБЛИЦЫ ДЛЯ ОТЧЕТОВ И НАСТРОЕК
-- ============================================================================

-- Шаблоны отчетов (опционально, если будете хранить конфиги PDF в БД)
CREATE TABLE IF NOT EXISTS report_templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    material_id TEXT, -- null для глобального
    template_content TEXT, -- HTML/Jinja2 шаблон или путь к файлу
    is_default INTEGER DEFAULT 0
);

-- Таблица для хранения справочников значений (если не хотите хардкодить в JSON)
-- Например, список всех регионов для климатических зон
CREATE TABLE IF NOT EXISTS reference_data (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL, -- 'climate_zones', 'mix_grades', 'regions'
    key_val TEXT NOT NULL,
    label_val TEXT NOT NULL,
    metadata TEXT, -- Доп. инфо в JSON
    UNIQUE (category, key_val)
);
CREATE INDEX IF NOT EXISTS idx_ref_category ON reference_data(category);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'technician',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    deleted_at TEXT,
    UNIQUE (email)
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_id ON users(id);

CREATE TABLE IF NOT EXISTS tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    role TEXT,
    expires_at TEXT DEFAULT (datetime('now')),
    created_at TEXT DEFAULT (datetime('now')) 
);

CREATE INDEX IF NOT EXISTS idx_tokens_user_id ON tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_tokens_id ON tokens(id); 

-- Миграция для таблиц контроля качества: аудит, версии протоколов, шаблоны протоколов (SQLite версия)

-- Таблица аудита действий пользователей
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    user_name TEXT, -- Денормализация для истории
    action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'view', 'print', 'export', 'status_change')),
    resource_type TEXT NOT NULL, -- e.g., 'protocol', 'order', 'sample'
    resource_id INTEGER NOT NULL,
    old_values TEXT, -- JSON предыдущее состояние
    new_values TEXT, -- JSON новое состояние
    ip_address TEXT, -- IP адрес
    user_agent TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Индексы для быстрого поиска по логам
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

-- Таблица версий протоколов испытаний
CREATE TABLE IF NOT EXISTS protocol_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    protocol_id INTEGER NOT NULL REFERENCES protocols(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number > 0),
    content_snapshot TEXT NOT NULL, -- JSON полное состояние протокола
    pdf_snapshot BLOB, -- Бинарный PDF срез (опционально)
    changed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE SET NULL,
    changed_by_name TEXT, -- Денормализация имени
    changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    comment TEXT, -- Причина изменений
    is_current INTEGER DEFAULT 0 -- Флаг текущей версии (0/1)
);

-- Уникальный индекс: один протокол + одна версия = одна запись
CREATE UNIQUE INDEX IF NOT EXISTS idx_protocol_versions_unique 
ON protocol_versions(protocol_id, version_number);

-- Индекс для быстрого поиска текущей версии
CREATE INDEX IF NOT EXISTS idx_protocol_versions_current 
ON protocol_versions(protocol_id, is_current) WHERE is_current = 1;

-- Индекс для поиска по дате изменения
CREATE INDEX IF NOT EXISTS idx_protocol_versions_changed_at 
ON protocol_versions(changed_at DESC);

-- Таблица шаблонов протоколов
CREATE TABLE IF NOT EXISTS protocol_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    test_method_id INTEGER NOT NULL REFERENCES test_methods(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    template_html TEXT NOT NULL, -- HTML шаблон с переменными {{.Variable}}
    template_css TEXT, -- CSS стили для шаблона
    is_active INTEGER DEFAULT 1,
    created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Индексы для шаблонов
CREATE INDEX IF NOT EXISTS idx_protocol_templates_org ON protocol_templates(organization_id);
CREATE INDEX IF NOT EXISTS idx_protocol_templates_method ON protocol_templates(test_method_id);
CREATE INDEX IF NOT EXISTS idx_protocol_templates_active ON protocol_templates(is_active) WHERE is_active = 1;
CREATE INDEX IF NOT EXISTS idx_protocol_templates_org_method 
ON protocol_templates(organization_id, test_method_id) WHERE is_active = 1;

-- Триггер для обновления updated_at в SQLite
DROP TRIGGER IF EXISTS trigger_protocol_templates_updated_at;
CREATE TRIGGER IF NOT EXISTS trigger_protocol_templates_updated_at
    AFTER UPDATE ON protocol_templates
    FOR EACH ROW
BEGIN
    UPDATE protocol_templates SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;