package ru.nko.crm.iam;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import ru.nko.crm.common.DomainException;

@Component
public class Permissions {

    private final JdbcTemplate jdbc;

    public Permissions(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // Полномочия — из БД (roles.ops) в контексте текущего сотрудника; JWT роли не используются
    public void require(UUID userId, String op) {
        var ops = jdbc.query("""
                        SELECT r.ops FROM users u JOIN roles r ON r.id = u.role_id
                        WHERE u.id = ? AND u.active
                        """,
                rs -> rs.next() ? (String[]) rs.getArray("ops").getArray() : new String[0],
                userId);
        for (var granted : ops) {
            if (granted.equals(op)) {
                return;
            }
        }
        throw DomainException.forbidden("Действие недоступно для этой роли");
    }

    // Клинические роли (аналог clinicalRead движка): доступ к медицинским данным
    public void requireClinical(UUID userId) {
        var base = currentBase(userId);
        if (!java.util.List.of("outreach", "coord", "pm", "psych", "admin").contains(base)) {
            throw DomainException.forbidden("Действие недоступно для этой роли");
        }
    }

    public String currentBase(UUID userId) {
        return jdbc.query("""
                        SELECT r.base_role FROM users u JOIN roles r ON r.id = u.role_id
                        WHERE u.id = ? AND u.active
                        """,
                rs -> rs.next() ? rs.getString("base_role") : null,
                userId);
    }
}
