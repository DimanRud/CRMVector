package ru.nko.crm.fields;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

// Реестр полей анкеты (field_definitions) и попольные права текущего сотрудника
// (field_grants). Источник — база, чтобы администрирование вступало в силу
// немедленно, как в движке фронтенда.
@Component
public class FieldRegistry {

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public FieldRegistry(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    public List<FieldDef> clientFields() {
        return jdbc.query("""
                        SELECT key, label, type, required, is_extra, sort_order, options::text, min_val, max_val
                        FROM field_definitions ORDER BY sort_order
                        """,
                (rs, n) -> new FieldDef(
                        rs.getString("key"),
                        rs.getString("label"),
                        rs.getString("type"),
                        rs.getBoolean("required"),
                        rs.getBoolean("is_extra"),
                        rs.getInt("sort_order"),
                        parseOptions(rs.getString("options")),
                        (Integer) rs.getObject("min_val"),
                        (Integer) rs.getObject("max_val")));
    }

    public Map<String, Map<String, String>> grants(UUID userId) {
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

    public boolean canRead(Map<String, Map<String, String>> grants, String form, String key) {
        var level = level(grants, form, key);
        return "read".equals(level) || "write".equals(level);
    }

    public boolean canWrite(Map<String, Map<String, String>> grants, String form, String key) {
        return "write".equals(level(grants, form, key));
    }

    private String level(Map<String, Map<String, String>> grants, String form, String key) {
        return grants.getOrDefault(form, Map.of()).getOrDefault(key, "none");
    }

    private List<FieldDef.Option> parseOptions(String json) {
        if (json == null) {
            return List.of();
        }
        try {
            var tree = objectMapper.readTree(json);
            var options = new java.util.ArrayList<FieldDef.Option>();
            for (var node : tree) {
                options.add(new FieldDef.Option(node.get("value").asText(), node.get("label").asText()));
            }
            return options;
        } catch (Exception e) {
            throw new IllegalStateException("Некорректные опции поля анкеты: " + json, e);
        }
    }
}
