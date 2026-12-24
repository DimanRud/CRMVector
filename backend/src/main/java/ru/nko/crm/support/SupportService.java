package ru.nko.crm.support;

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
import ru.nko.crm.iam.CrmTemplate;
import ru.nko.crm.iam.Permissions;

// Сопровождение: правила 1:1 из CrmEngine — решение по согласию, этапы строго
// по порядку, один активный кейс на клиента, завершение/риск — только pm.
@Service
public class SupportService {

    private static final List<String> STAGE_ORDER = List.of("started", "center", "registered", "therapy", "suppressed");
    private static final Map<String, String> STAGE_LABELS = Map.of(
            "started", "Взят на сопровождение",
            "center", "Доведён до центра СПИД",
            "registered", "Встал на учёт",
            "therapy", "Начал АРВТ",
            "suppressed", "Неопределяемая нагрузка");

    private final CrmTemplate crmTemplate;
    private final JdbcTemplate jdbc;
    private final Permissions permissions;
    private final HistoryWriter historyWriter;

    public SupportService(CrmTemplate crmTemplate, JdbcTemplate jdbc,
                          Permissions permissions, HistoryWriter historyWriter) {
        this.crmTemplate = crmTemplate;
        this.jdbc = jdbc;
        this.permissions = permissions;
        this.historyWriter = historyWriter;
    }

    public List<Map<String, Object>> list(UUID userId) {
        return crmTemplate.inUserContext(userId, () -> {
            var rows = jdbc.queryForList("""
                    SELECT sc.id, sc.client_id AS cid, p.code AS project, sc.decision_date, sc.decision,
                           sc.status, sc.note, sc.risk, ub.full_name AS by, rb.full_name AS reviewedBy,
                           sc.reviewed_at
                    FROM support_cases sc
                    JOIN projects p ON p.id = sc.project_id
                    JOIN users ub ON ub.id = sc.created_by
                    LEFT JOIN users rb ON rb.id = sc.reviewed_by
                    ORDER BY sc.decision_date DESC
                    """);
            for (var row : rows) {
                row.put("date", row.remove("decision_date"));
                row.put("stages", jdbc.queryForList("""
                        SELECT stage_key AS key, stage_date AS date FROM support_case_stages
                        WHERE case_id = ? ORDER BY sort_order
                        """, row.get("id")));
            }
            return rows;
        });
    }

    public Map<String, Object> decide(UUID userId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doDecide(userId, body));
    }

    public Map<String, Object> addMilestone(UUID userId, String caseId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doAddMilestone(userId, caseId, body));
    }

    public Map<String, Object> review(UUID userId, String caseId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doReview(userId, caseId, body));
    }

    // ---------- решение по согласию ----------

    private Map<String, Object> doDecide(UUID userId, Map<String, Object> body) {
        permissions.require(userId, "outreach");
        var supportInScope = jdbc.queryForObject(
                "SELECT COUNT(*) FROM projects WHERE code = 'support' AND crm.in_scope(code)", Long.class);
        if (supportInScope == 0) {
            throw DomainException.forbidden("Проект недоступен");
        }
        var cid = parseUuid(body.get("cid"));
        var visible = jdbc.queryForObject("SELECT COUNT(*) FROM clients WHERE id = ?", Long.class, cid);
        if (visible == 0) {
            throw DomainException.notFound("Клиент недоступен в назначенных проектах");
        }
        var date = parseDate(body.get("date"), LocalDate.now(), "Укажите корректную дату не в будущем");
        var decision = String.valueOf(body.getOrDefault("decision", ""));
        if (!List.of("accepted", "refused", "independent").contains(decision)) {
            throw DomainException.badRequest("Выберите решение");
        }
        var testId = parseUuid(body.get("testId"));
        if (testId != null) {
            var positive = jdbc.queryForObject("""
                    SELECT COUNT(*) FROM hiv_tests WHERE id = ? AND client_id = ? AND result = 'positive'
                    """, Long.class, testId, cid);
            if (positive == 0) {
                throw DomainException.badRequest("Положительный тест не найден");
            }
        }
        var activeExists = jdbc.queryForObject(
                "SELECT COUNT(*) FROM support_cases WHERE client_id = ? AND status = 'active'", Long.class, cid);
        if (activeExists > 0) {
            throw DomainException.conflict("Клиент уже на сопровождении");
        }

        var note = body.get("note") == null ? "" : String.valueOf(body.get("note"));
        var caseId = UUID.randomUUID();
        var supportProjectId = jdbc.queryForObject(
                "SELECT id FROM projects WHERE code = 'support'", UUID.class);
        var status = "accepted".equals(decision) ? "active" : decision;
        jdbc.update("""
                INSERT INTO support_cases (id, client_id, project_id, source_test_id, created_by,
                                           decision_date, decision, status, note)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, caseId, cid, supportProjectId, testId, userId, date, decision, status, note);
        if ("accepted".equals(decision)) {
            jdbc.update("""
                    INSERT INTO client_projects (client_id, project_id, enrolled, excluded)
                    VALUES (?, ?, ?, NULL)
                    ON CONFLICT (client_id, project_id) DO UPDATE SET excluded = NULL
                    """, cid, supportProjectId, date);
            jdbc.update("UPDATE clients SET planned_contact = ?, version = version + 1 WHERE id = ?",
                    date.plusDays(14), cid);
            jdbc.update("INSERT INTO support_case_stages (case_id, stage_key, stage_date, sort_order)"
                    + " VALUES (?, 'started', ?, 1)", caseId, date);
        }
        var historyText = switch (decision) {
            case "accepted" -> "Получено согласие, начато сопровождение";
            case "refused" -> "Отказ от сопровождения";
            default -> "Самостоятельное обращение";
        };
        historyWriter.add(cid, userId, historyText);
        return caseOf(caseId);
    }

    // ---------- этапы ----------

    private Map<String, Object> doAddMilestone(UUID userId, String caseId, Map<String, Object> body) {
        permissions.require(userId, "outreach");
        var id = parseUuid(caseId);
        var rows = jdbc.queryForList(
                "SELECT id, client_id, status FROM support_cases WHERE id = ?", id);
        if (rows.isEmpty()) {
            throw DomainException.notFound("Запись недоступна");
        }
        var cid = (UUID) rows.get(0).get("client_id");
        if (!"active".equals(rows.get(0).get("status"))) {
            throw DomainException.badRequest("Сопровождение не активно");
        }
        var when = parseDate(body.get("date"), LocalDate.now(), "Укажите корректную дату не в будущем");
        var key = String.valueOf(body.getOrDefault("key", ""));
        var stages = jdbc.queryForList(
                "SELECT stage_key, stage_date FROM support_case_stages WHERE case_id = ? ORDER BY sort_order",
                id);
        var next = STAGE_ORDER.size() > stages.size() ? STAGE_ORDER.get(stages.size()) : null;
        if (next == null || !next.equals(key)) {
            throw DomainException.badRequest("Соблюдайте порядок этапов");
        }
        if (!stages.isEmpty()) {
            var lastDate = ((java.sql.Date) stages.get(stages.size() - 1).get("stage_date")).toLocalDate();
            if (when.isBefore(lastDate)) {
                throw DomainException.badRequest("Дата раньше предыдущего этапа");
            }
        }
        jdbc.update("INSERT INTO support_case_stages (case_id, stage_key, stage_date, sort_order) VALUES (?, ?, ?, ?)",
                id, key, when, stages.size() + 1);
        historyWriter.add(cid, userId, "Этап сопровождения: " + STAGE_LABELS.get(key));
        return caseOf(id);
    }

    // ---------- решения руководителя (только pm) ----------

    private Map<String, Object> doReview(UUID userId, String caseId, Map<String, Object> body) {
        if (!"pm".equals(permissions.currentBase(userId))) {
            throw DomainException.forbidden("Действие недоступно для этой роли");
        }
        var id = parseUuid(caseId);
        var rows = jdbc.queryForList(
                "SELECT id, client_id, status FROM support_cases WHERE id = ?", id);
        if (rows.isEmpty()) {
            throw DomainException.notFound("Запись недоступна");
        }
        var cid = (UUID) rows.get(0).get("client_id");
        var decision = String.valueOf(body.getOrDefault("decision", ""));
        if (!"active".equals(rows.get(0).get("status")) || !List.of("closed", "risk").contains(decision)) {
            throw DomainException.badRequest("Решение недоступно");
        }
        var stages = jdbc.queryForObject(
                "SELECT COUNT(*) FROM support_case_stages WHERE case_id = ?", Long.class, id);
        if ("closed".equals(decision) && stages < STAGE_ORDER.size()) {
            throw DomainException.badRequest("Не все этапы пройдены");
        }
        var closed = "closed".equals(decision);
        jdbc.update("""
                UPDATE support_cases SET status = ?, risk = ?, reviewed_by = ?, reviewed_at = now()
                WHERE id = ?
                """, closed ? "closed" : "active", !closed, userId, id);
        if (closed) {
            jdbc.update("UPDATE clients SET planned_contact = NULL WHERE id = ?", cid);
        }
        historyWriter.add(cid, userId, "Решение руководителя: "
                + (closed ? "сопровождение завершено" : "риск, контакт продолжается"));
        return caseOf(id);
    }

    // ---------- общее ----------

    private Map<String, Object> caseOf(UUID caseId) {
        var rows = jdbc.queryForList("""
                SELECT sc.id, sc.client_id AS cid, p.code AS project, sc.decision_date, sc.decision,
                       sc.status, sc.note, sc.risk, ub.full_name AS by, rb.full_name AS reviewedBy,
                       sc.reviewed_at
                FROM support_cases sc
                JOIN projects p ON p.id = sc.project_id
                JOIN users ub ON ub.id = sc.created_by
                LEFT JOIN users rb ON rb.id = sc.reviewed_by
                WHERE sc.id = ?
                """, caseId);
        var row = rows.get(0);
        row.put("date", row.remove("decision_date"));
        row.put("stages", jdbc.queryForList("""
                SELECT stage_key AS key, stage_date AS date FROM support_case_stages
                WHERE case_id = ? ORDER BY sort_order
                """, caseId));
        return row;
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
