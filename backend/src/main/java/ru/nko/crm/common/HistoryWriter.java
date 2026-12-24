package ru.nko.crm.common;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

// Запись в ленту истории клиента (client_history) от имени текущего сотрудника
@Component
public class HistoryWriter {

    private final JdbcTemplate jdbc;

    public HistoryWriter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void add(UUID clientId, UUID userId, String text) {
        var author = jdbc.queryForObject("SELECT full_name FROM users WHERE id = ?", String.class, userId);
        jdbc.update("INSERT INTO client_history (client_id, author, text) VALUES (?, ?, ?)", clientId, author, text);
    }
}
