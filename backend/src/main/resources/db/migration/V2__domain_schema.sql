-- Доменная схема CRM для НКО: полная модель данных фронтенда (React + CrmEngine).
-- Дополняет V1__init.sql, не изменяет его. Все даты — DATE (строки yyyy-MM-dd на API).

-- ============ Дополнения к таблицам V1 ============

ALTER TABLE projects
    ADD COLUMN color VARCHAR(64) NOT NULL DEFAULT 'oklch(0.6 0.13 152)',
    ADD CONSTRAINT ck_projects_status CHECK (status IN ('active', 'completed', 'archived'));

ALTER TABLE users
    ADD COLUMN phone VARCHAR(32),
    ADD COLUMN duties TEXT,
    ADD COLUMN skills TEXT;

-- Страницы и операции роли — массивы кодов (соответствуют RoleDefinition.pages/ops фронтенда)
ALTER TABLE roles
    ADD COLUMN pages TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN ops TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE audit_log
    ADD COLUMN role VARCHAR(32);

ALTER TABLE field_definitions
    ADD COLUMN min_val INT,
    ADD COLUMN max_val INT;

ALTER TABLE clients
    ADD CONSTRAINT ck_clients_status CHECK (status IN ('active', 'overdue', 'excluded')),
    ADD CONSTRAINT ck_clients_gender CHECK (gender IS NULL OR gender IN ('m', 'f')),
    ADD CONSTRAINT ck_clients_pav CHECK (pav IS NULL OR pav IN ('none', 'consultation', 'group', 'lecture', 'rehab'));

CREATE INDEX ix_hiv_tests_client ON hiv_tests (client_id);

-- ============ Мероприятия ============

CREATE TABLE events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type VARCHAR(32) NOT NULL CHECK (type IN ('consultation', 'lecture', 'group', 'patient_school', 'outreach', 'rehab_group')),
    event_date DATE NOT NULL,
    staff_id UUID NOT NULL REFERENCES users (id),
    institution_id UUID REFERENCES institutions (id),
    topic VARCHAR(255) NOT NULL,
    count INT NOT NULL CHECK (count >= 1),
    pav VARCHAR(32) NOT NULL DEFAULT 'none' CHECK (pav IN ('none', 'consultation', 'group', 'lecture', 'rehab')),
    comment TEXT NOT NULL DEFAULT ''
);

CREATE INDEX ix_events_date ON events (event_date DESC);

CREATE TABLE event_participants (
    event_id UUID NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES clients (id),
    institution_id UUID REFERENCES institutions (id),
    transferred BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (event_id, client_id)
);

CREATE INDEX ix_event_participants_client ON event_participants (client_id);

-- ============ Сопровождение ============

CREATE TABLE follow_ups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients (id),
    contact_date DATE NOT NULL,
    staff_id UUID NOT NULL REFERENCES users (id),
    type VARCHAR(32) NOT NULL CHECK (type IN ('Очно', 'По телефону')),
    result VARCHAR(64) NOT NULL CHECK (result IN ('Установлен контакт', 'Консультация по телефону', 'Не удалось связаться', 'Направлен в медучреждение')),
    consent BOOLEAN NOT NULL,
    comment TEXT NOT NULL DEFAULT ''
);

CREATE INDEX ix_follow_ups_client ON follow_ups (client_id);
CREATE INDEX ix_follow_ups_date ON follow_ups (contact_date DESC);

CREATE TABLE support_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients (id),
    project_id UUID NOT NULL REFERENCES projects (id),
    source_test_id UUID REFERENCES hiv_tests (id),
    created_by UUID NOT NULL REFERENCES users (id),
    decision_date DATE NOT NULL,
    decision VARCHAR(16) NOT NULL CHECK (decision IN ('accepted', 'refused', 'independent')),
    status VARCHAR(16) NOT NULL CHECK (status IN ('active', 'closed', 'refused', 'independent')),
    note TEXT NOT NULL DEFAULT '',
    risk BOOLEAN NOT NULL DEFAULT FALSE,
    reviewed_by UUID REFERENCES users (id),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX ix_support_cases_client ON support_cases (client_id);

-- Этапы сопровождения в фиксированном порядке (STAGES фронтенда):
-- started -> center -> registered -> therapy -> suppressed
CREATE TABLE support_case_stages (
    case_id UUID NOT NULL REFERENCES support_cases (id) ON DELETE CASCADE,
    stage_key VARCHAR(32) NOT NULL CHECK (stage_key IN ('started', 'center', 'registered', 'therapy', 'suppressed')),
    stage_date DATE NOT NULL,
    sort_order INT NOT NULL,
    PRIMARY KEY (case_id, stage_key)
);

-- ============ Запросы на исправление ============

CREATE TABLE correction_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity VARCHAR(16) NOT NULL CHECK (entity IN ('client', 'test', 'followup', 'event')),
    target_id UUID NOT NULL,
    client_id UUID NOT NULL REFERENCES clients (id),
    field_key VARCHAR(64) NOT NULL,
    before_value JSONB,
    new_value JSONB,
    reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
    status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    created_by UUID NOT NULL REFERENCES users (id),
    created_at DATE NOT NULL,
    project_id UUID REFERENCES projects (id),
    review_note TEXT,
    reviewed_by UUID REFERENCES users (id),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX ix_corrections_status ON correction_requests (status) WHERE status = 'pending';

-- ============ Задачи ============

CREATE TABLE tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    project_id UUID NOT NULL REFERENCES projects (id),
    client_id UUID REFERENCES clients (id),
    type VARCHAR(32) NOT NULL CHECK (type IN ('contact', 'visit', 'report', 'other')),
    due_date DATE NOT NULL,
    created_at DATE NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done', 'cancelled')),
    assignee_id UUID NOT NULL REFERENCES users (id),
    created_by UUID NOT NULL REFERENCES users (id),
    done_at DATE
);

CREATE INDEX ix_tasks_project_status ON tasks (project_id, status);

CREATE TABLE task_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
    text TEXT NOT NULL CHECK (length(trim(text)) > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    author_id UUID NOT NULL REFERENCES users (id)
);

-- ============ Склад ============

CREATE TABLE goods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    unit VARCHAR(32) NOT NULL,
    initial_stock INT NOT NULL DEFAULT 0 CHECK (initial_stock >= 0)
);

CREATE TABLE kit_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    base_stock INT NOT NULL DEFAULT 0 CHECK (base_stock >= 0)
);

-- Рецепт набора: какие товары и в каком количестве нужны на один набор
CREATE TABLE kit_recipe_items (
    kit_id UUID NOT NULL REFERENCES kit_definitions (id) ON DELETE CASCADE,
    good_id UUID NOT NULL REFERENCES goods (id),
    qty INT NOT NULL CHECK (qty > 0),
    PRIMARY KEY (kit_id, good_id)
);

-- Движения товаров: положительное количество — поставка, отрицательное — списание на сборку наборов
CREATE TABLE goods_moves (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    good_id UUID NOT NULL REFERENCES goods (id),
    quantity INT NOT NULL CHECK (quantity <> 0),
    move_date DATE NOT NULL,
    supplier VARCHAR(255) NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    cancelled BOOLEAN NOT NULL DEFAULT FALSE,
    assembly_id UUID,
    created_by UUID NOT NULL REFERENCES users (id)
);

CREATE INDEX ix_goods_moves_good ON goods_moves (good_id);

-- Поступления наборов (поставка или результат сборки)
CREATE TABLE kit_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kit_id UUID NOT NULL REFERENCES kit_definitions (id),
    quantity INT NOT NULL CHECK (quantity > 0),
    receipt_date DATE NOT NULL,
    supplier VARCHAR(255) NOT NULL,
    cancelled BOOLEAN NOT NULL DEFAULT FALSE,
    assembly_id UUID,
    created_by UUID NOT NULL REFERENCES users (id)
);

CREATE TABLE assemblies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kit_id UUID NOT NULL REFERENCES kit_definitions (id),
    quantity INT NOT NULL CHECK (quantity > 0),
    assembly_date DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users (id)
);

ALTER TABLE goods_moves
    ADD CONSTRAINT fk_goods_moves_assembly FOREIGN KEY (assembly_id) REFERENCES assemblies (id);
ALTER TABLE kit_receipts
    ADD CONSTRAINT fk_kit_receipts_assembly FOREIGN KEY (assembly_id) REFERENCES assemblies (id);

-- Выдача наборов клиентам
CREATE TABLE kit_issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients (id),
    project_id UUID NOT NULL REFERENCES projects (id),
    kit_id UUID NOT NULL REFERENCES kit_definitions (id),
    quantity INT NOT NULL CHECK (quantity > 0),
    issue_date DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users (id)
);

CREATE INDEX ix_kit_issues_client ON kit_issues (client_id);

-- ============ Навыки сотрудников ============

CREATE TABLE skill_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users (id),
    skill VARCHAR(32) NOT NULL CHECK (skill IN ('testing', 'counseling', 'support')),
    status VARCHAR(16) NOT NULL CHECK (status IN ('planned', 'learning', 'ready')),
    note TEXT NOT NULL DEFAULT '',
    record_date DATE NOT NULL,
    UNIQUE (user_id, skill)
);

-- ============ Выполненная работа (таблица создана; демо-данные не наполняются) ============

CREATE TABLE work_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source VARCHAR(128) NOT NULL UNIQUE,
    kind VARCHAR(32) NOT NULL,
    client_id UUID REFERENCES clients (id),
    project_id UUID NOT NULL REFERENCES projects (id),
    work_date DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users (id),
    title VARCHAR(255) NOT NULL,
    quantity NUMERIC(10, 2) NOT NULL DEFAULT 1,
    rate NUMERIC(12, 2) NOT NULL DEFAULT 0,
    amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    logged_by UUID REFERENCES users (id)
);

CREATE INDEX ix_work_records_date ON work_records (work_date DESC);

-- ============ Ставки оплаты работ ============

CREATE TABLE rate_plans (
    project_id UUID NOT NULL REFERENCES projects (id),
    kind VARCHAR(32) NOT NULL,
    rate NUMERIC(12, 2) NOT NULL CHECK (rate >= 0),
    unit VARCHAR(64) NOT NULL DEFAULT 'за запись',
    PRIMARY KEY (project_id, kind)
);

-- ============ Выезды ============

CREATE TABLE trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects (id),
    trip_date DATE NOT NULL,
    location VARCHAR(255) NOT NULL,
    driver VARCHAR(128) NOT NULL DEFAULT '',
    area VARCHAR(128) NOT NULL DEFAULT '',
    contact VARCHAR(128) NOT NULL DEFAULT '',
    status VARCHAR(16) NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'reported', 'approved')),
    created_by UUID NOT NULL REFERENCES users (id),
    hours NUMERIC(6, 2) NOT NULL DEFAULT 0,
    tests_count INT NOT NULL DEFAULT 0,
    report_note TEXT NOT NULL DEFAULT '',
    review_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE trip_staff (
    trip_id UUID NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users (id),
    PRIMARY KEY (trip_id, user_id)
);

-- ============ Расписание и консультации психолога ============

CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects (id),
    client_id UUID REFERENCES clients (id),
    title VARCHAR(255) NOT NULL,
    type VARCHAR(32) NOT NULL DEFAULT '',
    assignee_id UUID NOT NULL REFERENCES users (id),
    appt_date DATE NOT NULL,
    appt_time VARCHAR(5) NOT NULL CHECK (appt_time ~ '^\d{2}:\d{2}$'),
    status VARCHAR(16) NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'done')),
    created_by UUID NOT NULL REFERENCES users (id)
);

-- Одно активное событие на слот сотрудника (правило двойной записи)
CREATE UNIQUE INDEX ux_appointments_slot ON appointments (assignee_id, appt_date, appt_time) WHERE status = 'planned';

CREATE TABLE consultations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients (id),
    project_id UUID NOT NULL REFERENCES projects (id),
    consult_date DATE NOT NULL,
    request TEXT NOT NULL CHECK (length(trim(request)) > 0),
    diagnostics TEXT NOT NULL DEFAULT '',
    questionnaires TEXT NOT NULL DEFAULT '',
    comment TEXT NOT NULL DEFAULT '',
    score INT CHECK (score IS NULL OR score BETWEEN 0 AND 10),
    status VARCHAR(32) NOT NULL DEFAULT '',
    psychologist_id UUID NOT NULL REFERENCES users (id),
    appointment_id UUID REFERENCES appointments (id)
);

-- ============ Административные разделы ============

CREATE TABLE institution_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects (id),
    name VARCHAR(255) NOT NULL,
    institution VARCHAR(255) NOT NULL,
    phone VARCHAR(64) NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_by UUID NOT NULL REFERENCES users (id)
);

CREATE TABLE assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    inventory_no VARCHAR(64) NOT NULL UNIQUE,
    user_id UUID NOT NULL REFERENCES users (id),
    note TEXT NOT NULL DEFAULT '',
    issued_at DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users (id)
);

CREATE TABLE api_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(128) NOT NULL,
    preview VARCHAR(64) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    created_at DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users (id)
);

CREATE TABLE error_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    message TEXT NOT NULL,
    author VARCHAR(128) NOT NULL
);

-- ============ Фандрайзинг ============

CREATE TABLE leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    type VARCHAR(16) NOT NULL CHECK (type IN ('individual', 'company', 'grant')),
    stage VARCHAR(16) NOT NULL CHECK (stage IN ('new', 'contact', 'proposal', 'won', 'lost')),
    email VARCHAR(255) NOT NULL DEFAULT '',
    phone VARCHAR(64) NOT NULL DEFAULT '',
    consent BOOLEAN NOT NULL DEFAULT FALSE,
    note TEXT NOT NULL DEFAULT '',
    created_at DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users (id)
);

CREATE TABLE donations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads (id),
    project_id UUID NOT NULL REFERENCES projects (id),
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    donation_date DATE NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_by UUID NOT NULL REFERENCES users (id)
);

CREATE TABLE campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    segment VARCHAR(16) NOT NULL CHECK (segment IN ('all', 'individual', 'company', 'grant')),
    status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'simulated')),
    created_at DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users (id),
    recipient_count INT,
    simulated_at TIMESTAMPTZ
);

-- ============ История клиента ============

CREATE TABLE client_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    author VARCHAR(255) NOT NULL,
    text TEXT NOT NULL
);

CREATE INDEX ix_client_history_client ON client_history (client_id, at DESC);
