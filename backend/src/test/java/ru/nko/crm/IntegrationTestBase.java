package ru.nko.crm;

import org.flywaydb.core.Flyway;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

// База для интеграционных тестов: отдельная база на 127.0.0.1:5435 (контейнер
// crm-test-pg, см. README разработчика), миграции V1-V4, провижининг прав и
// демо-сид — тот же набор, что и в dev. Приложение подключается под crm_app
// (RLS активен), миграции/setup — под crm.
//
// Поднять тестовую БД:
//   docker run -d --rm --name crm-test-pg -p 127.0.0.1:5435:5432 \
//     -e POSTGRES_DB=crm_nko -e POSTGRES_USER=crm -e POSTGRES_PASSWORD=crm_dev_password \
//     postgres:17-alpine
// Testcontainers на этом хосте не используется: Docker Desktop 29 по именованному
// каналу Windows отвечает Testcontainers 400 BadRequest (см. журнал разработки).
// В CI с Linux-Docker можно вернуть Testcontainers-вариант (зависимость в pom).
public abstract class IntegrationTestBase {

    protected static final String TEST_JDBC_URL =
            System.getenv().getOrDefault("TEST_JDBC_URL", "jdbc:postgresql://127.0.0.1:5435/crm_nko");
    protected static final String ADMIN_USER = "crm";
    protected static final String ADMIN_PASSWORD = "crm_dev_password";

    static {
        provision();
    }

    @DynamicPropertySource
    static void datasourceProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> TEST_JDBC_URL);
        registry.add("spring.datasource.username", () -> "crm_app");
        registry.add("spring.datasource.password", () -> "crm_app_password");
        registry.add("app.security.jwt-enabled", () -> "false");
    }

    private static void provision() {
        var admin = new JdbcTemplate(new DriverManagerDataSource(TEST_JDBC_URL, ADMIN_USER, ADMIN_PASSWORD));
        createRole(admin, "CREATE ROLE crm_owner NOLOGIN");
        createRole(admin, "CREATE ROLE crm_app LOGIN PASSWORD 'crm_app_password'");
        Flyway.configure()
                .dataSource(TEST_JDBC_URL, ADMIN_USER, ADMIN_PASSWORD)
                .schemas("public")
                .load()
                .migrate();
        applyProvisioning(admin);
        var clients = admin.queryForObject("SELECT COUNT(*) FROM clients", Long.class);
        if (clients == 0) {
            runScript(admin, "db/seed/demo_seed.sql");
        }
    }

    // Эквивалент db/provision/grants_and_ownership.sql. Выполнен кодом, т.к.
    // ScriptUtils разбивает скрипт по ";" и не понимает dollar-quoting (DO $$)
    private static void applyProvisioning(JdbcTemplate admin) {
        var tables = admin.queryForList("SELECT tablename FROM pg_tables WHERE schemaname = 'public'", String.class);
        for (var table : tables) {
            admin.execute("ALTER TABLE public.\"" + table + "\" OWNER TO crm_owner");
        }
        var views = admin.queryForList("""
                SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public' AND c.relkind = 'v'
                """, String.class);
        for (var view : views) {
            admin.execute("ALTER VIEW public.\"" + view + "\" OWNER TO crm_owner");
        }
        admin.execute("GRANT USAGE ON SCHEMA crm TO crm_app");
        admin.execute("GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA crm TO crm_app");
        admin.execute("GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO crm_app");
    }

    private static void createRole(JdbcTemplate admin, String sql) {
        try {
            admin.execute(sql);
        } catch (org.springframework.dao.DataAccessException ignored) {
            // роль уже существует
        }
    }

    private static void runScript(JdbcTemplate admin, String location) {
        var dataSource = admin.getDataSource();
        try (var connection = dataSource.getConnection()) {
            ScriptUtils.executeSqlScript(connection, new ClassPathResource(location));
        } catch (java.sql.SQLException e) {
            throw new IllegalStateException("Не удалось выполнить " + location, e);
        }
    }
}
