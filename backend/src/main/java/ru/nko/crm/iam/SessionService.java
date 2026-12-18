package ru.nko.crm.iam;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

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

    private Map<String, Object> buildSession(UUID userId) {
        var user = jdbc.queryForMap("""
                SELECT u.id, u.login, u.full_name AS name, u.first_login AS firstLogin,
                       r.base_role AS base
                FROM users u JOIN roles r ON r.id = u.role_id
                WHERE u.id = ?
                """, userId);
        var projects = jdbc.queryForList("""
                SELECT p.code FROM user_projects up JOIN projects p ON p.id = up.project_id
                WHERE up.user_id = ? AND p.status <> 'archived'
                ORDER BY p.code
                """, String.class, userId);
        var grantRows = jdbc.queryForList("""
                SELECT form, field_key, level FROM field_grants
                WHERE role_id = (SELECT role_id FROM users WHERE id = ?)
                ORDER BY form, field_key
                """, userId);
        // Запрос идёт под RLS: число видимых клиентов зависит от роли и скоупа
        var clientsVisible = jdbc.queryForObject("SELECT COUNT(*) FROM clients", Long.class);
        return Map.of(
                "user", user,
                "base", user.get("base"),
                "projects", projects,
                "grants", toGrantMap(grantRows),
                "clientsVisible", clientsVisible);
    }

    private Map<String, Map<String, String>> toGrantMap(List<Map<String, Object>> rows) {
        Map<String, Map<String, String>> grants = new LinkedHashMap<>();
        for (var row : rows) {
            grants.computeIfAbsent((String) row.get("form"), k -> new LinkedHashMap<>())
                    .put((String) row.get("field_key"), (String) row.get("level"));
        }
        return grants;
    }
}
