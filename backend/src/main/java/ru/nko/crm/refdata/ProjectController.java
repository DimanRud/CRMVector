package ru.nko.crm.refdata;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.nko.crm.iam.CrmTemplate;
import ru.nko.crm.iam.UserContext;

// Справочник проектов в области видимости сотрудника (контракт domain.ts
// Project: id — это КОД проекта). Нужен формам создания клиента/мероприятий.
@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final CrmTemplate crmTemplate;
    private final JdbcTemplate jdbc;

    public ProjectController(CrmTemplate crmTemplate, JdbcTemplate jdbc) {
        this.crmTemplate = crmTemplate;
        this.jdbc = jdbc;
    }

    @GetMapping
    public List<Map<String, Object>> list() {
        UUID userId = UserContext.requireUserId();
        return crmTemplate.inUserContext(userId, () -> jdbc.queryForList("""
                SELECT p.code AS id, p.name, p.short_name AS short, p.color, p.budget, p.status
                FROM projects p
                WHERE p.status <> 'archived' AND crm.in_scope(p.code)
                ORDER BY p.code
                """));
    }
}
