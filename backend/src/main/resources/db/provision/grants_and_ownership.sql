-- Провижининг прав после миграций (НЕ Flyway-миграция).
-- Применять один раз под crm (суперпользователь) ПОСЛЕ старта бэкенда
-- (Flyway применил V1–V3) и ПОКА приложение не держит открытых транзакций
-- на таблицах — ALTER TABLE ... OWNER требует ACCESS EXCLUSIVE.
--
--   docker compose exec -T postgres psql -U crm -d crm_nko -f - < backend/src/main/resources/db/provision/grants_and_ownership.sql
--
-- Почему вне миграций: на старте приложения пул HikariCP держит сессию
-- «idle in transaction» с ACCESS SHARE-локами, и вложенный в Flyway
-- ALTER TABLE ... OWNER встаёт в очередь (зафиксировано 18.12.2026).

-- Таблицы и представления — в собственность crm_owner (NOLOGIN): владелец
-- обходит RLS для обслуживания, definer-представления читают агрегаты.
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

-- Прикладная роль: схема функций, исполнение функций доступа, чтение/запись
-- таблиц без DELETE.
GRANT USAGE ON SCHEMA crm TO crm_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA crm TO crm_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO crm_app;
