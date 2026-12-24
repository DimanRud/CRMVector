package ru.nko.crm.refdata;

import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.nko.crm.iam.CrmTemplate;
import ru.nko.crm.iam.UserContext;

// Справочники, необходимые формам фронтенда (учреждения, поля анкеты)
@RestController
@RequestMapping("/api")
public class RefdataController {

    private final CrmTemplate crmTemplate;
    private final JdbcTemplate jdbc;

    public RefdataController(CrmTemplate crmTemplate, JdbcTemplate jdbc) {
        this.crmTemplate = crmTemplate;
        this.jdbc = jdbc;
    }

    @GetMapping("/institutions")
    public List<Map<String, Object>> institutions() {
        var userId = UserContext.requireUserId();
        return crmTemplate.inUserContext(userId, () -> jdbc.queryForList("""
                SELECT id, name, type FROM institutions ORDER BY name
                """));
    }

    @SuppressWarnings("unchecked")
    @GetMapping("/fields")
    public List<Map<String, Object>> fields() {
        var userId = UserContext.requireUserId();
        return crmTemplate.inUserContext(userId, () -> {
            var rows = jdbc.queryForList("""
                    SELECT key, label, type, required, is_extra, sort_order, options::text, min_val, max_val
                    FROM field_definitions ORDER BY sort_order
                    """);
            for (var row : rows) {
                row.put("extra", row.remove("is_extra"));
                row.remove("sort_order");
                row.put("min", row.remove("min_val"));
                row.put("max", row.remove("max_val"));
            }
            return rows;
        });
    }
}
