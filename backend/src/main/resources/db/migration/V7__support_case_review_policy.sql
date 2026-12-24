-- Решения руководителя проекта по сопровождению (завершение/флаг риска) —
-- UPDATE только базовой роли pm (как corrections_review). Раньше политики
-- не было: модуль 3.3 (реализация решений) выявил отсутствие.
CREATE POLICY support_cases_review ON support_cases FOR UPDATE TO crm_app
    USING (crm.is_clinical() AND crm.client_visible(client_id) AND crm.current_base() = 'pm')
    WITH CHECK (crm.is_clinical() AND crm.client_visible(client_id) AND crm.current_base() = 'pm');
