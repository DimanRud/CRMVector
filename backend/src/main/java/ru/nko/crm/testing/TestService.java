package ru.nko.crm.testing;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import ru.nko.crm.common.DomainException;
import ru.nko.crm.common.HistoryWriter;
import ru.nko.crm.fields.FieldRegistry;
import ru.nko.crm.iam.CrmTemplate;
import ru.nko.crm.iam.Permissions;

// Тесты ВИЧ/гепатит: правила 1:1 из CrmEngine. Видимость строк — RLS
// (психолог и роли без проекта тестирования не видят записей), маскировка
// результата — по field_grants, раскрытие журналируется (152-ФЗ).
@Service
public class TestService {

    private static final List<String> KINDS = List.of("hiv", "hcv");
    private static final List<String> RESULTS = List.of("negative", "positive", "invalid");

    private final CrmTemplate crmTemplate;
    private final JdbcTemplate jdbc;
    private final Permissions permissions;
    private final FieldRegistry fields;
    private final HistoryWriter historyWriter;

    public TestService(CrmTemplate crmTemplate, JdbcTemplate jdbc,
                       Permissions permissions, FieldRegistry fields, HistoryWriter historyWriter) {
        this.crmTemplate = crmTemplate;
        this.jdbc = jdbc;
        this.permissions = permissions;
        this.fields = fields;
        this.historyWriter = historyWriter;
    }

    public List<Map<String, Object>> list(UUID userId, String kind, String q) {
        return crmTemplate.inUserContext(userId, () -> {
            var args = new ArrayList<>();
            var where = new StringBuilder(" WHERE 1=1");
            if (kind != null && !kind.isBlank()) {
                where.append(" AND t.kind = ?");
                args.add(kind);
            }
            if (q != null && !q.isBlank()) {
                where.append(" AND lower(c.uik) LIKE '%' || lower(?) || '%'");
                args.add(q.trim());
            }
            var rows = jdbc.queryForList("""
                    SELECT t.id, t.client_id AS cid, t.kind, t.test_date, t.institution_id AS inst,
                           t.result, t.is_repeat, t.window_period, t.comment,
                           u.full_name AS by
                    FROM hiv_tests t
                    JOIN users u ON u.id = t.conducted_by
                    JOIN clients c ON c.id = t.client_id
                    %s
                    ORDER BY t.test_date DESC
                    """.formatted(where), args.toArray());
            var grants = fields.grants(userId);
            rows.forEach(r -> {
                r.put("date", r.remove("test_date"));
                r.put("repeat", r.remove("is_repeat"));
                r.put("window", r.remove("window_period"));
                if (!fields.canRead(grants, "hiv_test", "result")) {
                    r.remove("result");
                }
                if (!fields.canRead(grants, "hiv_test", "comment")) {
                    r.remove("comment");
                }
            });
            return rows;
        });
    }

    public Map<String, Object> create(UUID userId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doCreate(userId, body));
    }

    public Map<String, Object> reveal(UUID userId, String testId) {
        return crmTemplate.inUserContext(userId, () -> {
            permissions.requireClinical(userId);
            var grants = fields.grants(userId);
            if (!fields.canRead(grants, "hiv_test", "result")) {
                throw DomainException.forbidden("Тест недоступен");
            }
            var id = parseUuid(testId);
            var row = jdbc.queryForList("""
                    SELECT t.id, t.client_id AS cid, t.result
                    FROM hiv_tests t WHERE t.id = ?
                    """, id);
            if (row.isEmpty()) {
                // RLS скрыл запись (нет проекта, психолог, чужой клиент) — 403 как в движке
                throw DomainException.forbidden("Тест недоступен");
            }
            var cid = (UUID) row.get(0).get("cid");
            historyWriter.add(cid, userId, "Открыт результат теста");
            jdbc.update("""
                    INSERT INTO sensitive_access_log (user_id, entity, entity_id, client_id)
                    VALUES (?, 'test', ?, ?)
                    """, userId, id, cid);
            return Map.of("result", row.get(0).get("result"));
        });
    }

    private Map<String, Object> doCreate(UUID userId, Map<String, Object> body) {
        permissions.require(userId, "outreach");
        var grants = fields.grants(userId);
        if (!fields.canWrite(grants, "hiv_test", "result") || !fields.canWrite(grants, "hiv_test", "comment")) {
            throw DomainException.forbidden("Нет права записи полей теста");
        }

        var cid = parseUuid(body.get("cid"));
        var clientVisible = jdbc.queryForObject("SELECT COUNT(*) FROM clients WHERE id = ?", Long.class, cid);
        if (clientVisible == 0) {
            throw DomainException.notFound("Клиент недоступен в назначенных проектах");
        }
        var inProject = jdbc.queryForObject("""
                SELECT COUNT(*) FROM client_projects cp JOIN projects p ON p.id = cp.project_id
                WHERE cp.client_id = ? AND cp.excluded IS NULL
                  AND p.code = 'hiv_testing' AND crm.in_scope(p.code)
                """, Long.class, cid);
        if (inProject == 0) {
            throw DomainException.forbidden("Клиент не в проекте тестирования.");
        }

        var kind = String.valueOf(body.getOrDefault("kind", ""));
        var result = String.valueOf(body.getOrDefault("result", ""));
        if (!KINDS.contains(kind) || !RESULTS.contains(result)) {
            throw DomainException.badRequest("Выберите результат.");
        }
        var comment = String.valueOf(body.getOrDefault("comment", "")).trim();
        if (comment.isEmpty()) {
            throw DomainException.badRequest("Добавьте комментарий.");
        }
        var date = parseDate(body.get("date"), LocalDate.now(), "Укажите корректную дату не в будущем");
        var repeat = Boolean.TRUE.equals(body.get("repeat")) || "true".equals(String.valueOf(body.get("repeat")));
        var window = Boolean.TRUE.equals(body.get("window")) || "true".equals(String.valueOf(body.get("window")));
        var inst = parseUuid(body.get("inst"));

        var id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO hiv_tests (id, client_id, kind, test_date, conducted_by, institution_id,
                                       result, is_repeat, window_period, comment)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, cid, kind, date, userId, inst, result, repeat, window, comment);
        historyWriter.add(cid, userId, "Внесён тест");

        var out = new LinkedHashMap<String, Object>();
        out.put("id", id);
        out.put("cid", cid);
        out.put("kind", kind);
        out.put("date", date);
        out.put("by", jdbc.queryForObject("SELECT full_name FROM users WHERE id = ?", String.class, userId));
        out.put("inst", inst);
        out.put("result", result);
        out.put("repeat", repeat);
        out.put("window", window);
        out.put("comment", comment);
        return out;
    }

    private LocalDate parseDate(Object raw, LocalDate defaultValue, String errorMessage) {
        if (raw == null || String.valueOf(raw).isBlank()) {
            return defaultValue;
        }
        try {
            var date = LocalDate.parse(String.valueOf(raw));
            if (date.isAfter(LocalDate.now())) {
                throw DomainException.badRequest(errorMessage);
            }
            return date;
        } catch (DateTimeParseException e) {
            throw DomainException.badRequest(errorMessage);
        }
    }

    private UUID parseUuid(Object raw) {
        if (raw == null || String.valueOf(raw).isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(String.valueOf(raw));
        } catch (IllegalArgumentException e) {
            throw DomainException.badRequest("Некорректный идентификатор");
        }
    }
}
