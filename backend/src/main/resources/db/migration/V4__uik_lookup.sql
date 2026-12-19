-- Глобальная проверка уникальности УИК вне RLS: движок фронтенда считает
-- УИК уникальным по всему реестру (включая клиентов, невидимых текущей роли).
CREATE OR REPLACE FUNCTION crm.uik_taken(p_uik TEXT) RETURNS BOOLEAN
    LANGUAGE sql STABLE SECURITY DEFINER AS
$$ SELECT EXISTS (SELECT 1 FROM clients WHERE lower(trim(uik)) = lower(trim(p_uik))) $$;

ALTER FUNCTION crm.uik_taken(TEXT) OWNER TO crm_owner;
GRANT EXECUTE ON FUNCTION crm.uik_taken(TEXT) TO crm_app;
