package ru.nko.crm.iam;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

// Сессия текущего сотрудника — полный контракт SessionInfo фронтенда
// (frontend/src/types/domain.ts): user, role, users, projects, pages, ops, grants.
@Service
public class SessionService {

    private final CrmTemplate crmTemplate;
    private final JdbcTemplate jdbc;

    public SessionService(CrmTemplate crmTemplate, JdbcTemplate jdbc) {
        this.crmTemplate = crmTemplate;
        this.jdbc = jdbc;
    }

    public Map<String, Object> getSession() {
        var userId = UserContext.requireUserId();
        return crmTemplate.inUserContext(userId, () -> buildSession(userId));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> buildSession(UUID userId) {
        var userRow = jdbc.queryForList("""
                SELECT u.id, u.login, u.full_name, u.first_login, u.phone, u.duties, u.skills, u.active,
                       r.id AS role_id, r.name AS role_name, r.base_role, r.pages, r.ops, r.active AS role_active
                FROM users u JOIN roles r ON r.id = u.role_id
                WHERE u.id = ?
                """, userId).get(0);

        var projects = projectCodes(userId, (String) userRow.get("base_role"));
        List<String> pages;
        List<String> ops;
        try {
            pages = List.of((String[]) ((java.sql.Array) userRow.get("pages")).getArray());
            ops = List.of((String[]) ((java.sql.Array) userRow.get("ops")).getArray());
        } catch (java.sql.SQLException e) {
            throw new IllegalStateException("Не удалось прочитать pages/ops роли", e);
        }
        var user = new LinkedHashMap<String, Object>();
        user.put("id", userRow.get("id"));
        user.put("login", userRow.get("login"));
        user.put("name", userRow.get("full_name"));
        user.put("role", userRow.get("role_id"));
        user.put("projects", projects);
        user.put("active", userRow.get("active"));
        user.put("firstLogin", userRow.get("first_login"));
        user.put("phone", userRow.get("phone"));
        user.put("duties", userRow.get("duties"));
        user.put("skills", userRow.get("skills"));

        var role = new LinkedHashMap<String, Object>();
        role.put("id", userRow.get("role_id"));
        role.put("name", userRow.get("role_name"));
        role.put("base", userRow.get("base_role"));
        role.put("pages", pages);
        role.put("ops", ops);
        role.put("active", userRow.get("role_active"));

        return Map.of(
                "user", user,
                "role", role,
                "users", activeUsers(),
                "projects", projects,
                "pages", pages,
                "ops", ops,
                "grants", grants(userId));
    }

    // Проекты в области видимости: руководящие базы — все неархивные, остальные — назначенные
    private List<String> projectCodes(UUID userId, String base) {
        if (List.of("admin", "director", "warehouse", "fund").contains(base)) {
            return jdbc.queryForList(
                    "SELECT code FROM projects WHERE status <> 'archived' ORDER BY code", String.class);
        }
        return jdbc.queryForList("""
                SELECT p.code FROM user_projects up JOIN projects p ON p.id = up.project_id
                WHERE up.user_id = ? AND p.status <> 'archived' ORDER BY p.code
                """, String.class, userId);
    }

    private List<Map<String, Object>> activeUsers() {
        var rows = jdbc.queryForList("""
                SELECT u.id, u.full_name, u.role_id FROM users u WHERE u.active ORDER BY u.full_name
                """);
        var projectsByUser = new LinkedHashMap<UUID, List<String>>();
        jdbc.queryForList("""
                SELECT up.user_id, p.code FROM user_projects up JOIN projects p ON p.id = up.project_id
                WHERE p.status <> 'archived' ORDER BY p.code
                """).forEach(r -> projectsByUser
                .computeIfAbsent((UUID) r.get("user_id"), k -> new ArrayList<>())
                .add((String) r.get("code")));
        return rows.stream().map(r -> {
            var id = (UUID) r.get("id");
            Map<String, Object> user = new LinkedHashMap<>();
            user.put("id", id);
            user.put("name", r.get("full_name"));
            user.put("role", r.get("role_id"));
            user.put("projects", projectsByUser.getOrDefault(id, List.of()));
            return user;
        }).toList();
    }

    private Map<String, Map<String, String>> grants(UUID userId) {
        Map<String, Map<String, String>> grants = new LinkedHashMap<>();
        jdbc.query("""
                        SELECT form, field_key, level FROM field_grants
                        WHERE role_id = (SELECT role_id FROM users WHERE id = ?)
                        ORDER BY form, field_key
                        """,
                (org.springframework.jdbc.core.RowCallbackHandler) rs ->
                        grants.computeIfAbsent(rs.getString("form"), k -> new LinkedHashMap<>())
                                .put(rs.getString("field_key"), rs.getString("level")),
                userId);
        return grants;
    }
}
