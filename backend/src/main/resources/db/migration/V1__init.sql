CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    type VARCHAR(32) NOT NULL CHECK (type IN ('ufic', 'ik', 'liu', 'other'))
);

CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    short_name VARCHAR(64) NOT NULL,
    budget NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (budget >= 0),
    status VARCHAR(32) NOT NULL DEFAULT 'active'
);

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    base_role VARCHAR(32) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    keycloak_sub VARCHAR(128) UNIQUE,
    login VARCHAR(128) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    role_id UUID NOT NULL REFERENCES roles (id),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    first_login BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_projects (
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, project_id)
);

CREATE TABLE field_grants (
    role_id UUID NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
    form VARCHAR(32) NOT NULL CHECK (form IN ('client', 'hiv_test', 'follow_up')),
    field_key VARCHAR(64) NOT NULL,
    level VARCHAR(16) NOT NULL CHECK (level IN ('read', 'write')),
    PRIMARY KEY (role_id, form, field_key)
);

CREATE TABLE field_definitions (
    key VARCHAR(64) PRIMARY KEY,
    label VARCHAR(128) NOT NULL,
    type VARCHAR(32) NOT NULL,
    required BOOLEAN NOT NULL DEFAULT FALSE,
    is_extra BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    options JSONB
);

CREATE TABLE clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uik VARCHAR(64) NOT NULL,
    sys_code VARCHAR(64) NOT NULL,
    gender VARCHAR(8),
    age INT CHECK (age BETWEEN 0 AND 120),
    social VARCHAR(64),
    citizenship VARCHAR(128),
    region VARCHAR(128),
    district VARCHAR(128),
    pav VARCHAR(64),
    institution_id UUID REFERENCES institutions (id),
    extra JSONB NOT NULL DEFAULT '{}'::jsonb,
    planned_contact DATE,
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    version BIGINT NOT NULL DEFAULT 0,
    created_at DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE UNIQUE INDEX ux_clients_uik_lower ON clients (lower(trim(uik)));
CREATE INDEX ix_clients_uik_trgm ON clients USING gin (uik gin_trgm_ops);

CREATE TABLE client_projects (
    client_id UUID NOT NULL REFERENCES clients (id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects (id),
    enrolled DATE NOT NULL,
    excluded DATE,
    PRIMARY KEY (client_id, project_id)
);

CREATE TABLE hiv_tests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL REFERENCES clients (id),
    kind VARCHAR(16) NOT NULL CHECK (kind IN ('hiv', 'hcv')),
    test_date DATE NOT NULL CHECK (test_date <= CURRENT_DATE),
    conducted_by UUID NOT NULL REFERENCES users (id),
    institution_id UUID REFERENCES institutions (id),
    result VARCHAR(32) NOT NULL CHECK (result IN ('negative', 'positive', 'invalid')),
    is_repeat BOOLEAN NOT NULL DEFAULT FALSE,
    window_period BOOLEAN NOT NULL DEFAULT FALSE,
    comment TEXT NOT NULL CHECK (length(trim(comment)) > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users (id),
    actor_login VARCHAR(128) NOT NULL,
    action VARCHAR(128) NOT NULL,
    object_type VARCHAR(64),
    object_id VARCHAR(128),
    correlation_id VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_audit_log_created_at ON audit_log (created_at DESC);
