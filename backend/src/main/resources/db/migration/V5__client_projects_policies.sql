-- Исправление политик client_contour, выявленное модулем 3.1:
-- 1) INSERT client_projects требовал client_visible(client_id), но видимость
--    клиента выводится из той самой строки — при создании клиента циклическая
--    проверка. Проверяем скоуп добавляемого проекта.
-- 2) UPSERT excluded=NULL (возврат в проект) — это UPDATE, политики не было.
DROP POLICY IF EXISTS client_projects_write ON client_projects;

CREATE POLICY client_projects_insert ON client_projects FOR INSERT TO crm_app
    WITH CHECK (crm.is_clinical()
                AND crm.in_scope((SELECT p.code FROM projects p WHERE p.id = project_id)));

CREATE POLICY client_projects_update ON client_projects FOR UPDATE TO crm_app
    USING (crm.client_visible(client_id))
    WITH CHECK (crm.client_visible(client_id));
