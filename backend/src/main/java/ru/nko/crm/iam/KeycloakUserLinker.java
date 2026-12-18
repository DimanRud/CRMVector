package ru.nko.crm.iam;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class KeycloakUserLinker {

    private static final String SELECT_USER = """
            SELECT u.id, u.login, u.full_name, r.base_role, u.active
            FROM users u JOIN roles r ON r.id = u.role_id
            WHERE %s
            """;

    private final JdbcTemplate jdbc;

    public KeycloakUserLinker(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UserRef> resolve(String keycloakSub, String username) {
        var bySub = find(SELECT_USER.formatted("u.keycloak_sub = ?"), keycloakSub);
        if (bySub.isPresent()) {
            return bySub;
        }
        if (username == null || username.isBlank()) {
            return Optional.empty();
        }
        var byLogin = find(SELECT_USER.formatted("u.login = ?"), username);
        byLogin.ifPresent(u -> jdbc.update(
                "UPDATE users SET keycloak_sub = ? WHERE id = ? AND keycloak_sub IS NULL",
                UUID.fromString(keycloakSub), u.id()));
        return byLogin;
    }

    private Optional<UserRef> find(String sql, Object arg) {
        return jdbc.query(sql, rs -> {
            if (!rs.next()) {
                return Optional.<UserRef>empty();
            }
            return Optional.of(new UserRef(
                    rs.getObject("id", UUID.class),
                    rs.getString("login"),
                    rs.getString("full_name"),
                    rs.getString("base_role"),
                    rs.getBoolean("active")));
        }, arg);
    }
}
