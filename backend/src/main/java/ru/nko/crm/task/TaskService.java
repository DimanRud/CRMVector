package ru.nko.crm.task;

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

// Задачи: правила 1:1 из CrmEngine. Видимость: менеджеры — все в скоупе,
// остальные — назначенные или созданные ими. Начисление часов (work_records) —
// модуль 3.8.
@Service
public class TaskService {

    private static final List<String> TYPES = List.of("contact", "visit", "report", "other");

    private final CrmTemplate crmTemplate;
    private final JdbcTemplate jdbc;
    private final Permissions permissions;
    private final HistoryWriter historyWriter;

    public TaskService(CrmTemplate crmTemplate, JdbcTemplate jdbc,
                       Permissions permissions, HistoryWriter historyWriter) {
        this.crmTemplate = crmTemplate;
        this.jdbc = jdbc;
        this.permissions = permissions;
        this.historyWriter = historyWriter;
    }

    public List<Map<String, Object>> list(UUID userId) {
        return crmTemplate.inUserContext(userId, () -> {
            var rows = jdbc.queryForList("""
                    SELECT t.id, t.title, p.code AS project, t.client_id AS cid, t.type,
                           t.due_date AS due, t.created_at AS date, t.status, t.done_at AS doneAt,
                           ub.full_name AS by, ua.full_name AS assignee, uc.full_name AS createdBy
                    FROM tasks t
                    JOIN projects p ON p.id = t.project_id
                    JOIN users ub ON ub.id = t.created_by
                    JOIN users ua ON ua.id = t.assignee_id
                    JOIN users uc ON uc.id = t.created_by
                    WHERE crm.in_scope(p.code)
                      AND (crm.is_manager() OR t.assignee_id = crm.current_user_id()
                           OR t.created_by = crm.current_user_id())
                    ORDER BY t.due_date
                    """);
            attachComments(rows);
            return rows;
        });
    }

    public Map<String, Object> create(UUID userId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doCreate(userId, body));
    }

    public Map<String, Object> assign(UUID userId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doAssign(userId, body));
    }

    public Map<String, Object> update(UUID userId, String taskId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doUpdate(userId, taskId, body));
    }

    public Map<String, Object> complete(UUID userId, String taskId) {
        return crmTemplate.inUserContext(userId, () -> {
            permissions.require(userId, "tasks");
            var id = parseUuid(taskId);
            var rows = jdbc.queryForList("SELECT id, client_id, status FROM tasks WHERE id = ?", id);
            if (rows.isEmpty()) {
                throw DomainException.notFound("Запись недоступна");
            }
            if (!"open".equals(rows.get(0).get("status"))) {
                throw DomainException.conflict("Задача уже завершена");
            }
            jdbc.update("UPDATE tasks SET status = 'done', done_at = CURRENT_DATE WHERE id = ?", id);
            var cid = (UUID) rows.get(0).get("client_id");
            if (cid != null) {
                historyWriter.add(cid, userId, "Завершена задача");
            }
            return taskOf(id);
        });
    }

    public Map<String, Object> comment(UUID userId, String taskId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> {
            permissions.require(userId, "tasks");
            var id = parseUuid(taskId);
            var exists = jdbc.queryForObject("SELECT COUNT(*) FROM tasks WHERE id = ?", Long.class, id);
            if (exists == 0) {
                throw DomainException.notFound("Запись недоступна");
            }
            var text = String.valueOf(body.getOrDefault("text", "")).trim();
            if (text.isEmpty()) {
                throw DomainException.badRequest("Введите комментарий");
            }
            jdbc.update("INSERT INTO task_comments (id, task_id, text, author_id) VALUES (gen_random_uuid(), ?, ?, ?)",
                    id, text, userId);
            return taskOf(id);
        });
    }

    // ---------- создание (сотрудник — себе) ----------

    private Map<String, Object> doCreate(UUID userId, Map<String, Object> body) {
        permissions.require(userId, "tasks");
        var title = String.valueOf(body.getOrDefault("title", "")).trim();
        if (title.isEmpty()) {
            throw DomainException.badRequest("Укажите задачу");
        }
        var projectCode = String.valueOf(body.getOrDefault("project", ""));
        var projectId = projectInScope(projectCode);
        var cid = validateClientInProject(body.get("cid"), projectCode);
        var type = String.valueOf(body.getOrDefault("type", ""));
        if (!TYPES.contains(type)) {
            throw DomainException.badRequest("Выберите тип задачи");
        }
        var due = parseDue(body.get("due"));
        var id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO tasks (id, title, project_id, client_id, type, due_date, created_at, status,
                                   assignee_id, created_by)
                VALUES (?, ?, ?, ?, ?, ?, CURRENT_DATE, 'open', ?, ?)
                """, id, title, projectId, cid, type, due, userId, userId);
        if (cid != null) {
            historyWriter.add(cid, userId, "Создана задача");
        }
        return taskOf(id);
    }

    // ---------- назначение (manageTasks) ----------

    private Map<String, Object> doAssign(UUID userId, Map<String, Object> body) {
        permissions.require(userId, "manageTasks");
        var title = String.valueOf(body.getOrDefault("title", "")).trim();
        if (title.isEmpty()) {
            throw DomainException.badRequest("Укажите задачу");
        }
        var projectCode = String.valueOf(body.getOrDefault("project", ""));
        var projectId = projectInScope(projectCode);
        var cid = validateClientInProject(body.get("cid"), projectCode);
        var assigneeName = String.valueOf(body.getOrDefault("assignee", "")).trim();
        var assigneeId = findUserInProject(assigneeName, projectCode);
        var type = TYPES.contains(String.valueOf(body.getOrDefault("type", "")))
                ? String.valueOf(body.get("type")) : "other";
        var due = parseDue(body.get("due"));
        var id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO tasks (id, title, project_id, client_id, type, due_date, created_at, status,
                                   assignee_id, created_by)
                VALUES (?, ?, ?, ?, ?, ?, CURRENT_DATE, 'open', ?, ?)
                """, id, title, projectId, cid, type, due, assigneeId, userId);
        if (cid != null) {
            historyWriter.add(cid, userId, "Создана задача");
        }
        return taskOf(id);
    }

    // ---------- изменение/отмена (manageTasks) ----------

    private Map<String, Object> doUpdate(UUID userId, String taskId, Map<String, Object> body) {
        permissions.require(userId, "manageTasks");
        var id = parseUuid(taskId);
        var rows = jdbc.queryForList(
                "SELECT t.id, t.status, p.code AS project FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = ?",
                id);
        if (rows.isEmpty()) {
            throw DomainException.notFound("Запись не найдена");
        }
        if (!"open".equals(rows.get(0).get("status"))) {
            throw DomainException.conflict("Задача уже закрыта");
        }
        if (Boolean.TRUE.equals(body.get("cancel"))) {
            jdbc.update("UPDATE tasks SET status = 'cancelled' WHERE id = ?", id);
            return taskOf(id);
        }
        var project = (String) rows.get(0).get("project");
        var assigneeName = String.valueOf(body.getOrDefault("assignee", "")).trim();
        var assigneeId = findUserInProject(assigneeName, project);
        var due = parseDue(body.get("due"));
        var title = String.valueOf(body.getOrDefault("title", "")).trim();
        jdbc.update("""
                UPDATE tasks SET title = COALESCE(NULLIF(?, ''), title), assignee_id = ?, due_date = ?
                WHERE id = ?
                """, title, assigneeId, due, id);
        return taskOf(id);
    }

    // ---------- общее ----------

    private UUID projectInScope(String code) {
        var ids = jdbc.query("SELECT id FROM projects WHERE code = ? AND crm.in_scope(code)",
                rs -> {
                    List<UUID> found = new ArrayList<>();
                    while (rs.next()) {
                        found.add(rs.getObject("id", UUID.class));
                    }
                    return found;
                },
                code);
        if (ids.isEmpty()) {
            throw DomainException.forbidden("Проект недоступен");
        }
        return ids.get(0);
    }

    private UUID validateClientInProject(Object rawCid, String projectCode) {
        var cid = parseUuid(rawCid);
        if (cid == null) {
            return null;
        }
        var visible = jdbc.queryForObject("SELECT COUNT(*) FROM clients WHERE id = ?", Long.class, cid);
        if (visible == 0) {
            throw DomainException.notFound("Клиент недоступен в назначенных проектах");
        }
        var inProject = jdbc.queryForObject("""
                SELECT COUNT(*) FROM client_projects cp JOIN projects p ON p.id = cp.project_id
                WHERE cp.client_id = ? AND p.code = ? AND cp.excluded IS NULL
                """, Long.class, cid, projectCode);
        if (inProject == 0) {
            throw DomainException.badRequest("Клиент не в выбранном проекте");
        }
        return cid;
    }

    private UUID findUserInProject(String fullName, String projectCode) {
        var ids = jdbc.query("""
                SELECT u.id FROM users u
                WHERE u.active AND u.full_name = ?
                  AND EXISTS (SELECT 1 FROM user_projects up JOIN projects p ON p.id = up.project_id
                              WHERE up.user_id = u.id AND p.code = ?)
                """,
                rs -> {
                    List<UUID> found = new ArrayList<>();
                    while (rs.next()) {
                        found.add(rs.getObject("id", UUID.class));
                    }
                    return found;
                },
                fullName, projectCode);
        if (ids.isEmpty()) {
            throw DomainException.badRequest("Исполнитель не назначен в проект");
        }
        return ids.get(0);
    }

    private Map<String, Object> taskOf(UUID id) {
        var rows = jdbc.queryForList("""
                SELECT t.id, t.title, p.code AS project, t.client_id AS cid, t.type,
                       t.due_date AS due, t.created_at AS date, t.status, t.done_at AS doneAt,
                       ub.full_name AS by, ua.full_name AS assignee, uc.full_name AS createdBy
                FROM tasks t
                JOIN projects p ON p.id = t.project_id
                JOIN users ub ON ub.id = t.created_by
                JOIN users ua ON ua.id = t.assignee_id
                JOIN users uc ON uc.id = t.created_by
                WHERE t.id = ?
                """, id);
        attachComments(rows);
        return rows.get(0);
    }

    private void attachComments(List<Map<String, Object>> tasks) {
        if (tasks.isEmpty()) {
            return;
        }
        var byTask = new LinkedHashMap<UUID, List<Map<String, Object>>>();
        var placeholders = String.join(", ", java.util.Collections.nCopies(tasks.size(), "?"));
        var args = tasks.stream().map(t -> t.get("id")).toArray();
        jdbc.queryForList("""
                SELECT tc.task_id, tc.text, tc.created_at AS at, u.full_name AS by
                FROM task_comments tc JOIN users u ON u.id = tc.author_id
                WHERE tc.task_id IN (%s) ORDER BY tc.created_at
                """.formatted(placeholders), args).forEach(c -> byTask
                .computeIfAbsent((UUID) c.get("task_id"), k -> new ArrayList<>())
                .add(Map.of("text", c.get("text"), "at", c.get("at"), "by", c.get("by"))));
        tasks.forEach(t -> t.put("comments", byTask.getOrDefault(t.get("id"), List.of())));
    }

    private LocalDate parseDue(Object raw) {
        try {
            return LocalDate.parse(String.valueOf(raw));
        } catch (Exception e) {
            throw DomainException.badRequest("Укажите срок");
        }
    }

    private UUID parseUuid(Object raw) {
        if (raw == null || String.valueOf(raw).isBlank() || "null".equals(String.valueOf(raw))) {
            return null;
        }
        try {
            return UUID.fromString(String.valueOf(raw));
        } catch (IllegalArgumentException e) {
            throw DomainException.badRequest("Некорректный идентификатор");
        }
    }
}
