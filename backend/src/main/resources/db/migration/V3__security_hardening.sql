-- Усиление безопасности и целостности по результатам сравнения с альтернативной
-- схемой (RLS-матрица, append-only журналы, частичные индексы, служебные колонки,
-- представления для отчётности). Базовая доменная модель (V1+V2) не меняется.
--
-- Роли PostgreSQL (создаются один раз вне миграций, т.к. CREATE ROLE недопустим
-- в транзакции; см. docs/DATABASE.md):
--   CREATE ROLE crm_owner NOLOGIN;
--   CREATE ROLE crm_app LOGIN PASSWORD 'crm_app_password';
--
-- Контекст запроса: SELECT crm.set_user('<uuid пользователя>') в транзакции API;
-- без контекста политики RLS дают default deny.

-- ============ Схема и функции контекста доступа ============

CREATE SCHEMA IF NOT EXISTS crm;
-- Детерминированная развязка: без этого непрефиксированные объекты попадают в
-- схему "crm" (search_path = "$user",public, а пользователь БД называется crm)
SET search_path TO public;

-- Владелец функций (crm_owner) должен видеть схему при выполнении SECURITY DEFINER
GRANT USAGE ON SCHEMA crm TO crm_owner;

CREATE OR REPLACE FUNCTION crm.current_user_id() RETURNS UUID
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$ SELECT NULLIF(current_setting('crm.user_id', TRUE), '')::uuid $$;

CREATE OR REPLACE FUNCTION crm.set_user(p_user_id UUID) RETURNS VOID
    LANGUAGE plpgsql SECURITY DEFINER AS
$$
BEGIN
    PERFORM set_config('crm.user_id', p_user_id::text, TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION crm.current_base() RETURNS TEXT
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$
SELECT r.base_role
FROM users u
JOIN roles r ON r.id = u.role_id
WHERE u.id = crm.current_user_id() AND u.active
$$;

CREATE OR REPLACE FUNCTION crm.has_op(p_op TEXT) RETURNS BOOLEAN
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$
SELECT EXISTS (
    SELECT 1 FROM roles r
    JOIN users u ON u.role_id = r.id
    WHERE u.id = crm.current_user_id() AND r.active AND p_op = ANY (r.ops)
)
$$;

CREATE OR REPLACE FUNCTION crm.is_clinical() RETURNS BOOLEAN
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$ SELECT crm.current_base() IN ('outreach', 'coord', 'pm', 'psych', 'admin') $$;

CREATE OR REPLACE FUNCTION crm.is_manager() RETURNS BOOLEAN
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$ SELECT crm.current_base() IN ('coord', 'pm', 'director', 'admin') $$;

-- Проект в области видимости: руководящие базы видят все неархивные проекты,
-- остальные — только назначенные (user_projects).
CREATE OR REPLACE FUNCTION crm.in_scope(p_code TEXT) RETURNS BOOLEAN
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$
SELECT CASE
    WHEN crm.current_base() IN ('admin', 'director', 'warehouse', 'fund') THEN
        EXISTS (SELECT 1 FROM projects p WHERE p.code = p_code AND p.status <> 'archived')
    ELSE
        EXISTS (
            SELECT 1 FROM user_projects up
            JOIN projects p ON p.id = up.project_id
            WHERE up.user_id = crm.current_user_id()
              AND p.code = p_code AND p.status <> 'archived'
        )
END
$$;

-- Клиент виден: клиническая роль + есть неисключённый проект клиента в области.
-- SECURITY DEFINER: функция читает client_projects в обход RLS (иначе рекурсия
-- политик), права на строки по-прежнему определяются контекстом crm.user_id.
CREATE OR REPLACE FUNCTION crm.client_visible(p_client_id UUID) RETURNS BOOLEAN
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$
SELECT crm.is_clinical() AND EXISTS (
    SELECT 1 FROM client_projects cp
    JOIN projects p ON p.id = cp.project_id
    WHERE cp.client_id = p_client_id
      AND cp.excluded IS NULL
      AND crm.in_scope(p.code)
)
$$;

ALTER FUNCTION crm.current_user_id() OWNER TO crm_owner;
ALTER FUNCTION crm.set_user(UUID) OWNER TO crm_owner;
ALTER FUNCTION crm.current_base() OWNER TO crm_owner;
ALTER FUNCTION crm.has_op(TEXT) OWNER TO crm_owner;
ALTER FUNCTION crm.is_clinical() OWNER TO crm_owner;
ALTER FUNCTION crm.is_manager() OWNER TO crm_owner;
ALTER FUNCTION crm.in_scope(TEXT) OWNER TO crm_owner;
ALTER FUNCTION crm.client_visible(UUID) OWNER TO crm_owner;

-- Мероприятие видно: нет участников вне области видимости. Отдельная функция
-- (SECURITY DEFINER), чтобы подзапрос к event_participants не резался RLS
-- состава участников — иначе скрытые участники "исчезают" и фильтр не работает.
CREATE OR REPLACE FUNCTION crm.event_visible(p_event_id UUID) RETURNS BOOLEAN
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$
SELECT NOT EXISTS (
    SELECT 1 FROM event_participants ep
    WHERE ep.event_id = p_event_id AND NOT crm.client_visible(ep.client_id)
)
$$;
ALTER FUNCTION crm.event_visible(UUID) OWNER TO crm_owner;

-- ============ Служебные колонки и тип времени ============

ALTER TABLE users ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE clients ADD COLUMN created_by UUID REFERENCES users (id);
ALTER TABLE clients ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE tasks ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE consultations ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Время расписания — тип TIME вместо строки
DO $$
DECLARE
    cname TEXT;
BEGIN
    SELECT conname INTO cname
    FROM pg_constraint
    WHERE conrelid = 'public.appointments'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%appt_time%';
    IF cname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE appointments DROP CONSTRAINT %I', cname);
    END IF;
END;
$$;
ALTER TABLE appointments ALTER COLUMN appt_time TYPE TIME USING appt_time::time;

-- Триггер автоматического updated_at
CREATE OR REPLACE FUNCTION crm.touch_updated_at() RETURNS TRIGGER
    LANGUAGE plpgsql SECURITY DEFINER AS
$$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;
ALTER FUNCTION crm.touch_updated_at() OWNER TO crm_owner;

CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION crm.touch_updated_at();
CREATE TRIGGER trg_clients_updated BEFORE UPDATE ON clients FOR EACH ROW EXECUTE FUNCTION crm.touch_updated_at();
CREATE TRIGGER trg_tasks_updated BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION crm.touch_updated_at();
CREATE TRIGGER trg_consultations_updated BEFORE UPDATE ON consultations FOR EACH ROW EXECUTE FUNCTION crm.touch_updated_at();

-- ============ Частичные уникальные индексы (правила предметной области) ============

-- Не более одного активного случая сопровождения на клиента
CREATE UNIQUE INDEX ux_support_cases_one_active ON support_cases (client_id) WHERE status = 'active';

-- Не более одного ожидающего запроса исправления на поле записи
CREATE UNIQUE INDEX ux_corrections_one_pending ON correction_requests (entity, target_id, field_key) WHERE status = 'pending';

-- ============ Append-only журналы ============

-- Журнал просмотров чувствительных записей (раскрытие результатов тестов) — 152-ФЗ
CREATE TABLE public.sensitive_access_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    at TIMESTAMPTZ NOT NULL DEFAULT now(),
    user_id UUID NOT NULL REFERENCES users (id),
    entity VARCHAR(32) NOT NULL,
    entity_id UUID NOT NULL,
    client_id UUID REFERENCES clients (id)
);

CREATE INDEX ix_sensitive_access_client ON sensitive_access_log (client_id, at DESC);
CREATE INDEX ix_sensitive_access_at ON sensitive_access_log (at DESC);

-- Запрет UPDATE/DELETE в журналах для прикладной роли (обслуживание — только
-- под служебным пользователем crm)
CREATE OR REPLACE FUNCTION crm.append_only() RETURNS TRIGGER
    LANGUAGE plpgsql SECURITY DEFINER AS
$$
BEGIN
    IF session_user NOT IN ('crm', 'postgres') THEN
        RAISE EXCEPTION 'Журнал % запрещает %', TG_TABLE_NAME, TG_OP;
    END IF;
    RETURN NULL;
END;
$$;
ALTER FUNCTION crm.append_only() OWNER TO crm_owner;

CREATE TRIGGER trg_audit_log_append BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION crm.append_only();
CREATE TRIGGER trg_client_history_append BEFORE UPDATE OR DELETE ON client_history FOR EACH ROW EXECUTE FUNCTION crm.append_only();
CREATE TRIGGER trg_sensitive_access_append BEFORE UPDATE OR DELETE ON sensitive_access_log FOR EACH ROW EXECUTE FUNCTION crm.append_only();
CREATE TRIGGER trg_error_log_append BEFORE UPDATE OR DELETE ON error_log FOR EACH ROW EXECUTE FUNCTION crm.append_only();

-- ============ Представления для отчётности ============

-- Остатки готовых наборов (формула CrmEngine: base + поступления - выдачи)
CREATE VIEW public.v_kit_stock AS
SELECT k.id, k.name, k.base_stock AS initial_stock,
       COALESCE(r.qty, 0) AS supplied,
       COALESCE(i.qty, 0) AS issued,
       k.base_stock + COALESCE(r.qty, 0) - COALESCE(i.qty, 0) AS available
FROM kit_definitions k
LEFT JOIN (SELECT kit_id, SUM(quantity) AS qty FROM kit_receipts WHERE NOT cancelled GROUP BY kit_id) r ON r.kit_id = k.id
LEFT JOIN (SELECT kit_id, SUM(quantity) AS qty FROM kit_issues GROUP BY kit_id) i ON i.kit_id = k.id;

-- Остатки комплектующих (initial + сумма неотменённых движений, включая списания на сборку)
CREATE VIEW public.v_good_stock AS
SELECT g.id, g.name, g.unit, g.initial_stock AS initial_qty,
       COALESCE(m.qty, 0) AS moved,
       g.initial_stock + COALESCE(m.qty, 0) AS available
FROM goods g
LEFT JOIN (SELECT good_id, SUM(quantity) AS qty FROM goods_moves WHERE NOT cancelled GROUP BY good_id) m ON m.good_id = g.id;

-- Сводка по проектам (только агрегаты; доступна управленческим ролям)
CREATE VIEW public.v_project_summary AS
SELECT p.id, p.code, p.name, p.status, p.budget,
    (SELECT COUNT(*) FROM client_projects cp
      WHERE cp.project_id = p.id AND cp.excluded IS NULL) AS clients_count,
    CASE WHEN p.code = 'hiv_testing' THEN
        (SELECT COUNT(*) FROM hiv_tests t
          JOIN client_projects cp ON cp.client_id = t.client_id
         WHERE cp.project_id = p.id AND cp.excluded IS NULL)
    ELSE 0 END AS tests_count,
    CASE WHEN p.code = 'support' THEN
        (SELECT COUNT(*) FROM support_cases sc
          JOIN client_projects cp ON cp.client_id = sc.client_id
         WHERE cp.project_id = p.id AND cp.excluded IS NULL AND sc.status = 'active')
    ELSE 0 END AS active_cases_count,
    (SELECT COUNT(*) FROM consultations c WHERE c.project_id = p.id) AS consultations_count,
    (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'open') AS open_tasks_count,
    (SELECT COALESCE(SUM(d.amount), 0) FROM donations d WHERE d.project_id = p.id) AS donations_total
FROM projects p
WHERE crm.current_base() IN ('coord', 'pm', 'director', 'admin', 'fund')
  AND crm.in_scope(p.code);

-- ============ RLS клиентского контура ============
-- Подключение бэкенда — под crm_app (не владелец таблиц), поэтому политики
-- применяются. Владелец (crm_owner) и суперпользователь их обходят.

ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
CREATE POLICY clients_select ON clients FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(id));
CREATE POLICY clients_insert ON clients FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical());
CREATE POLICY clients_update ON clients FOR UPDATE TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(id))
    WITH CHECK (crm.is_clinical() AND crm.client_visible(id));

ALTER TABLE client_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY client_projects_select ON client_projects FOR SELECT TO crm_app
    USING (crm.client_visible(client_id));
CREATE POLICY client_projects_write ON client_projects FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical() AND crm.client_visible(client_id));

ALTER TABLE hiv_tests ENABLE ROW LEVEL SECURITY;
CREATE POLICY hiv_tests_select ON hiv_tests FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.current_base() <> 'psych'
       AND crm.in_scope('hiv_testing') AND crm.client_visible(client_id));
CREATE POLICY hiv_tests_write ON hiv_tests FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));

ALTER TABLE follow_ups ENABLE ROW LEVEL SECURITY;
CREATE POLICY follow_ups_select ON follow_ups FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.in_scope('support') AND crm.client_visible(client_id));
CREATE POLICY follow_ups_write ON follow_ups FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));

ALTER TABLE support_cases ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_cases_select ON support_cases FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(client_id));
CREATE POLICY support_cases_write ON support_cases FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));

ALTER TABLE support_case_stages ENABLE ROW LEVEL SECURITY;
CREATE POLICY support_case_stages_select ON support_case_stages FOR SELECT TO crm_app
    USING (EXISTS (
        SELECT 1 FROM support_cases sc
        WHERE sc.id = case_id AND crm.client_visible(sc.client_id)
    ));
CREATE POLICY support_case_stages_write ON support_case_stages FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND EXISTS (
        SELECT 1 FROM support_cases sc
        WHERE sc.id = case_id AND crm.client_visible(sc.client_id)
    ));

ALTER TABLE events ENABLE ROW LEVEL SECURITY;
CREATE POLICY events_select ON events FOR SELECT TO crm_app
    USING (crm.is_clinical() AND (
        staff_id = crm.current_user_id() OR crm.event_visible(id)
    ));
CREATE POLICY events_write ON events FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND staff_id = crm.current_user_id());

ALTER TABLE event_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY event_participants_select ON event_participants FOR SELECT TO crm_app
    USING (crm.client_visible(client_id));
CREATE POLICY event_participants_write ON event_participants FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));

-- Консультации видит только автор-психолог (остальным — счётчики через v_project_summary)
ALTER TABLE consultations ENABLE ROW LEVEL SECURITY;
CREATE POLICY consultations_all ON consultations FOR ALL TO crm_app
    USING (psychologist_id = crm.current_user_id())
    WITH CHECK (psychologist_id = crm.current_user_id());

ALTER TABLE correction_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY corrections_select ON correction_requests FOR SELECT TO crm_app
    USING (created_by = crm.current_user_id() OR crm.is_manager());
CREATE POLICY corrections_insert ON correction_requests FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));
-- Решения по исправлениям — только руководитель проекта (операция review)
CREATE POLICY corrections_review ON correction_requests FOR UPDATE TO crm_app
    USING (TRUE)
    WITH CHECK (crm.current_base() = 'pm');

ALTER TABLE client_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY client_history_select ON client_history FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(client_id));
CREATE POLICY client_history_insert ON client_history FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical() AND crm.client_visible(client_id));

ALTER TABLE sensitive_access_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY sensitive_access_select ON sensitive_access_log FOR SELECT TO crm_app
    USING (crm.current_base() IN ('pm', 'admin'));
CREATE POLICY sensitive_access_insert ON sensitive_access_log FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical() AND user_id = crm.current_user_id());

-- ============ Владение и доступ прикладной роли ============

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    LOOP
        EXECUTE format('ALTER TABLE public.%I OWNER TO crm_owner', r.tablename);
    END LOOP;
    FOR r IN SELECT c.relname AS viewname
             FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relkind = 'v'
    LOOP
        EXECUTE format('ALTER VIEW public.%I OWNER TO crm_owner', r.viewname);
    END LOOP;
END;
$$;

GRANT USAGE ON SCHEMA crm TO crm_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA crm TO crm_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO crm_app;
