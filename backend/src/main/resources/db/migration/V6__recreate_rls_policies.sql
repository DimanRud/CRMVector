-- Пересоздание политик RLS клиентского контура.
--
-- Причина: политики, созданные в той же транзакции, что и SECURITY DEFINER-
-- функции схемы crm (V3 выполняется Flyway одной транзакцией), у экземпляров
-- в разных окружениях проверки WITH CHECK начинали молча вычисляться как
-- FALSE («new row violates row-level security policy» при корректном контексте).
-- Пересоздание политик после фиксации функций устраняет проблему (проверено
-- экспериментально на dev и тестовой БД, см. журнал разработки).
-- Определения идентичны V3/V5 — это техническая миграция-«перебивка».

-- clients
DROP POLICY IF EXISTS clients_select ON clients;
DROP POLICY IF EXISTS clients_insert ON clients;
DROP POLICY IF EXISTS clients_update ON clients;
CREATE POLICY clients_select ON clients FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(id));
CREATE POLICY clients_insert ON clients FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical());
CREATE POLICY clients_update ON clients FOR UPDATE TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(id))
    WITH CHECK (crm.is_clinical() AND crm.client_visible(id));

-- client_projects
DROP POLICY IF EXISTS client_projects_select ON client_projects;
DROP POLICY IF EXISTS client_projects_insert ON client_projects;
DROP POLICY IF EXISTS client_projects_update ON client_projects;
CREATE POLICY client_projects_select ON client_projects FOR SELECT TO crm_app
    USING (crm.client_visible(client_id));
CREATE POLICY client_projects_insert ON client_projects FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical()
                AND crm.in_scope((SELECT p.code FROM projects p WHERE p.id = project_id)));
CREATE POLICY client_projects_update ON client_projects FOR UPDATE TO crm_app
    USING (crm.client_visible(client_id))
    WITH CHECK (crm.client_visible(client_id));

-- hiv_tests
DROP POLICY IF EXISTS hiv_tests_select ON hiv_tests;
DROP POLICY IF EXISTS hiv_tests_write ON hiv_tests;
CREATE POLICY hiv_tests_select ON hiv_tests FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.current_base() <> 'psych'
       AND crm.in_scope('hiv_testing') AND crm.client_visible(client_id));
CREATE POLICY hiv_tests_write ON hiv_tests FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));

-- follow_ups
DROP POLICY IF EXISTS follow_ups_select ON follow_ups;
DROP POLICY IF EXISTS follow_ups_write ON follow_ups;
CREATE POLICY follow_ups_select ON follow_ups FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.in_scope('support') AND crm.client_visible(client_id));
CREATE POLICY follow_ups_write ON follow_ups FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));

-- support_cases
DROP POLICY IF EXISTS support_cases_select ON support_cases;
DROP POLICY IF EXISTS support_cases_write ON support_cases;
CREATE POLICY support_cases_select ON support_cases FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(client_id));
CREATE POLICY support_cases_write ON support_cases FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));

-- support_case_stages
DROP POLICY IF EXISTS support_case_stages_select ON support_case_stages;
DROP POLICY IF EXISTS support_case_stages_write ON support_case_stages;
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

-- events
DROP POLICY IF EXISTS events_select ON events;
DROP POLICY IF EXISTS events_write ON events;
CREATE POLICY events_select ON events FOR SELECT TO crm_app
    USING (crm.is_clinical() AND (
        staff_id = crm.current_user_id() OR crm.event_visible(id)
    ));
CREATE POLICY events_write ON events FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND staff_id = crm.current_user_id());

-- event_participants
DROP POLICY IF EXISTS event_participants_select ON event_participants;
DROP POLICY IF EXISTS event_participants_write ON event_participants;
CREATE POLICY event_participants_select ON event_participants FOR SELECT TO crm_app
    USING (crm.client_visible(client_id));
CREATE POLICY event_participants_write ON event_participants FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));

-- consultations
DROP POLICY IF EXISTS consultations_all ON consultations;
CREATE POLICY consultations_all ON consultations FOR ALL TO crm_app
    USING (psychologist_id = crm.current_user_id())
    WITH CHECK (psychologist_id = crm.current_user_id());

-- correction_requests
DROP POLICY IF EXISTS corrections_select ON correction_requests;
DROP POLICY IF EXISTS corrections_insert ON correction_requests;
DROP POLICY IF EXISTS corrections_review ON correction_requests;
CREATE POLICY corrections_select ON correction_requests FOR SELECT TO crm_app
    USING (created_by = crm.current_user_id() OR crm.is_manager());
CREATE POLICY corrections_insert ON correction_requests FOR INSERT TO crm_app
    WITH CHECK (crm.has_op('outreach') AND crm.client_visible(client_id));
CREATE POLICY corrections_review ON correction_requests FOR UPDATE TO crm_app
    USING (TRUE)
    WITH CHECK (crm.current_base() = 'pm');

-- client_history
DROP POLICY IF EXISTS client_history_select ON client_history;
DROP POLICY IF EXISTS client_history_insert ON client_history;
CREATE POLICY client_history_select ON client_history FOR SELECT TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(client_id));
CREATE POLICY client_history_insert ON client_history FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical() AND crm.client_visible(client_id));

-- sensitive_access_log
DROP POLICY IF EXISTS sensitive_access_select ON sensitive_access_log;
DROP POLICY IF EXISTS sensitive_access_insert ON sensitive_access_log;
CREATE POLICY sensitive_access_select ON sensitive_access_log FOR SELECT TO crm_app
    USING (crm.current_base() IN ('pm', 'admin'));
CREATE POLICY sensitive_access_insert ON sensitive_access_log FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical() AND user_id = crm.current_user_id());
