package ru.nko.crm.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import ru.nko.crm.common.DomainException;
import ru.nko.crm.fields.FieldDef;
import ru.nko.crm.fields.FieldRegistry;
import ru.nko.crm.iam.CrmTemplate;
import ru.nko.crm.iam.Permissions;

// Клиенты и анкета: правила 1:1 из CrmEngine (engine.ts). Запросы выполняются
// под crm_app в транзакции с crm.set_user — видимость строк решает RLS.
@Service
public class ClientService {

    private static final Pattern UIK_FORBIDDEN = Pattern.compile("[<>\"'&]");
    private static final List<String> SORT_COLUMNS = List.of("last", "uik", "age", "inst");

    private final CrmTemplate crmTemplate;
    private final JdbcTemplate jdbc;
    private final Permissions permissions;
    private final FieldRegistry fields;
    private final ObjectMapper objectMapper;

    public ClientService(CrmTemplate crmTemplate, JdbcTemplate jdbc,
                         Permissions permissions, FieldRegistry fields, ObjectMapper objectMapper) {
        this.crmTemplate = crmTemplate;
        this.jdbc = jdbc;
        this.permissions = permissions;
        this.fields = fields;
        this.objectMapper = objectMapper;
    }

    public Map<String, Object> list(UUID userId, Map<String, String> params) {
        return crmTemplate.inUserContext(userId, () -> buildList(userId, params));
    }

    public Map<String, Object> checkUik(UUID userId, String uik) {
        return crmTemplate.inUserContext(userId, () -> Map.of(
                "duplicate", uik != null && Boolean.TRUE.equals(
                        jdbc.queryForObject("SELECT crm.uik_taken(?)", Boolean.class, uik))));
    }

    public Map<String, Object> card(UUID userId, String clientId) {
        return crmTemplate.inUserContext(userId, () -> buildCard(userId, parseUuid(clientId)));
    }

    public Map<String, Object> create(UUID userId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doCreate(userId, body));
    }

    public Map<String, Object> changeProjects(UUID userId, Map<String, Object> body) {
        return crmTemplate.inUserContext(userId, () -> doChangeProjects(userId, body));
    }

    // ---------- список ----------

    private Map<String, Object> buildList(UUID userId, Map<String, String> params) {
        var where = new StringBuilder(" WHERE 1=1");
        var args = new ArrayList<>();
        var q = trimToNull(params.get("q"));
        if (q != null) {
            where.append(" AND lower(c.uik) LIKE '%' || lower(?) || '%'");
            args.add(q);
        }
        var project = trimToNull(params.get("project"));
        if (project != null) {
            where.append(" AND EXISTS (SELECT 1 FROM client_projects cp JOIN projects pr ON pr.id = cp.project_id"
                    + " WHERE cp.client_id = c.id AND pr.code = ?)");
            args.add(project);
        }
        var inst = trimToNull(params.get("inst"));
        if (inst != null) {
            if ("none".equals(inst)) {
                where.append(" AND c.institution_id IS NULL");
            } else {
                where.append(" AND c.institution_id = ?");
                args.add(UUID.fromString(inst));
            }
        }
        var status = trimToNull(params.get("status"));
        if (status != null) {
            where.append(" AND c.status = ?");
            args.add(status);
        }

        var per = Math.min(100, Math.max(1, parseInt(params.get("per"), 10)));
        var total = jdbc.queryForObject(
                "SELECT COUNT(*) FROM clients c LEFT JOIN institutions i ON i.id = c.institution_id" + where,
                Long.class, args.toArray());
        var pages = Math.max(1, (int) Math.ceil((double) total / per));
        var page = Math.min(pages, Math.max(1, parseInt(params.get("page"), 1)));

        var sort = params.getOrDefault("sort", "last");
        if (!SORT_COLUMNS.contains(sort)) {
            sort = "last";
        }
        var dir = "desc".equals(params.get("dir")) ? "DESC" : "ASC";
        var orderBy = switch (sort) {
            case "uik" -> "c.uik " + dir;
            case "age" -> "c.age " + dir + " NULLS FIRST";
            case "inst" -> "i.name " + dir + ("ASC".equals(dir) ? " NULLS FIRST" : " NULLS LAST");
            default -> "last_contact " + dir;
        };

        var rows = jdbc.queryForList("""
                SELECT c.id, c.uik, c.sys_code, c.gender, c.age, c.social, c.citizenship, c.region,
                       c.district, c.pav, c.institution_id, c.extra::text AS extra_json,
                       c.planned_contact, c.status, c.version, c.created_at,
                       GREATEST(c.created_at,
                           COALESCE((SELECT MAX(e.event_date) FROM event_participants ep
                                     JOIN events e ON e.id = ep.event_id WHERE ep.client_id = c.id), c.created_at),
                           COALESCE((SELECT MAX(t.test_date) FROM hiv_tests t WHERE t.client_id = c.id), c.created_at),
                           COALESCE((SELECT MAX(f.contact_date) FROM follow_ups f WHERE f.client_id = c.id), c.created_at)
                       ) AS last_contact
                FROM clients c LEFT JOIN institutions i ON i.id = c.institution_id
                %s ORDER BY %s LIMIT %d OFFSET %d
                """.formatted(where, orderBy, per, (page - 1) * per), args.toArray());

        var grants = fields.grants(userId);
        var projectsByClient = projectsOf(rows.stream().map(r -> (UUID) r.get("id")).toList());
        var items = rows.stream()
                .map(r -> toClientDto(r, grants, projectsByClient.getOrDefault(r.get("id"), List.of())))
                .toList();
        return Map.of("items", items, "total", total, "page", page, "per", per, "pages", pages);
    }

    // ---------- карточка ----------

    private Map<String, Object> buildCard(UUID userId, UUID clientId) {
        var rows = jdbc.queryForList("""
                SELECT c.id, c.uik, c.sys_code, c.gender, c.age, c.social, c.citizenship, c.region,
                       c.district, c.pav, c.institution_id, c.extra::text AS extra_json,
                       c.planned_contact, c.status, c.version, c.created_at,
                       GREATEST(c.created_at,
                           COALESCE((SELECT MAX(e.event_date) FROM event_participants ep
                                     JOIN events e ON e.id = ep.event_id WHERE ep.client_id = c.id), c.created_at),
                           COALESCE((SELECT MAX(t.test_date) FROM hiv_tests t WHERE t.client_id = c.id), c.created_at),
                           COALESCE((SELECT MAX(f.contact_date) FROM follow_ups f WHERE f.client_id = c.id), c.created_at)
                       ) AS last_contact
                FROM clients c WHERE c.id = ?
                """, clientId);
        if (rows.isEmpty()) {
            // RLS скрыл строку или id не существует — снаружи это одинаковый 404
            throw DomainException.notFound("Клиент недоступен в назначенных проектах");
        }
        var grants = fields.grants(userId);
        var client = toClientDto(rows.get(0), grants, projectsOf(List.of(clientId)).getOrDefault(clientId, List.of()));
        return Map.of(
                "client", client,
                "events", eventsOf(clientId),
                "tests", testsOf(clientId, grants),
                "followups", followupsOf(clientId, grants),
                "cases", casesOf(clientId),
                "history", historyOf(clientId));
    }

    private List<Map<String, Object>> eventsOf(UUID clientId) {
        var events = jdbc.queryForList("""
                SELECT e.id, e.type, e.event_date, e.topic, e.count, e.pav, e.comment, e.institution_id,
                       u.full_name AS staff
                FROM events e JOIN users u ON u.id = e.staff_id
                WHERE EXISTS (SELECT 1 FROM event_participants ep WHERE ep.event_id = e.id AND ep.client_id = ?)
                ORDER BY e.event_date DESC
                """, clientId);
        for (var event : events) {
            event.put("date", event.remove("event_date"));
            event.put("participants", jdbc.queryForList("""
                    SELECT ep.client_id AS cid, ep.institution_id AS inst, ep.transferred
                    FROM event_participants ep WHERE ep.event_id = ?
                    """, event.get("id")));
        }
        return events;
    }

    private List<Map<String, Object>> testsOf(UUID clientId, Map<String, Map<String, String>> grants) {
        var rows = jdbc.queryForList("""
                SELECT t.id, t.kind, t.test_date, t.institution_id, t.result, t.is_repeat, t.window_period,
                       t.comment, u.full_name AS by
                FROM hiv_tests t JOIN users u ON u.id = t.conducted_by
                WHERE t.client_id = ? ORDER BY t.test_date DESC
                """, clientId);
        rows.forEach(r -> {
            r.put("date", r.remove("test_date"));
            r.put("window", r.remove("window_period"));
            r.put("repeat", r.remove("is_repeat"));
            if (!fields.canRead(grants, "hiv_test", "result")) {
                r.remove("result");
            }
            if (!fields.canRead(grants, "hiv_test", "comment")) {
                r.remove("comment");
            }
        });
        return rows;
    }

    private List<Map<String, Object>> followupsOf(UUID clientId, Map<String, Map<String, String>> grants) {
        var rows = jdbc.queryForList("""
                SELECT f.id, f.contact_date, f.type, f.result, f.consent, f.comment, u.full_name AS staff
                FROM follow_ups f JOIN users u ON u.id = f.staff_id
                WHERE f.client_id = ? ORDER BY f.contact_date DESC
                """, clientId);
        rows.forEach(r -> {
            r.put("date", r.remove("contact_date"));
            if (!fields.canRead(grants, "follow_up", "result")) {
                r.remove("result");
            }
            if (!fields.canRead(grants, "follow_up", "consent")) {
                r.remove("consent");
            }
        });
        return rows;
    }

    private List<Map<String, Object>> casesOf(UUID clientId) {
        var rows = jdbc.queryForList("""
                SELECT sc.id, sc.decision_date, sc.decision, sc.status, sc.note, sc.risk,
                       ub.full_name AS by, rb.full_name AS reviewedBy, sc.reviewed_at
                FROM support_cases sc
                JOIN users ub ON ub.id = sc.created_by
                LEFT JOIN users rb ON rb.id = sc.reviewed_by
                WHERE sc.client_id = ? ORDER BY sc.decision_date DESC
                """, clientId);
        for (var row : rows) {
            row.put("date", row.remove("decision_date"));
            row.put("stages", jdbc.queryForList("""
                    SELECT stage_key AS key, stage_date AS date FROM support_case_stages
                    WHERE case_id = ? ORDER BY sort_order
                    """, row.get("id")));
        }
        return rows;
    }

    private List<Map<String, Object>> historyOf(UUID clientId) {
        return jdbc.queryForList("""
                SELECT at, author, text FROM client_history WHERE client_id = ? ORDER BY at DESC
                """, clientId);
    }

    // ---------- создание ----------

    @SuppressWarnings("unchecked")
    private Map<String, Object> doCreate(UUID userId, Map<String, Object> body) {
        permissions.require(userId, "outreach");

        var uik = String.valueOf(body.getOrDefault("uik", "")).trim();
        if (uik.isEmpty() || UIK_FORBIDDEN.matcher(uik).find()) {
            throw DomainException.badRequest("УИК отсутствует или содержит недопустимые символы");
        }
        if (Boolean.TRUE.equals(jdbc.queryForObject("SELECT crm.uik_taken(?)", Boolean.class, uik))) {
            throw DomainException.conflict("Такой УИК уже используется. Проверьте данные.");
        }

        var rawProjects = (List<Map<String, Object>>) body.get("projects");
        if (rawProjects == null || rawProjects.isEmpty()) {
            throw DomainException.badRequest("Выберите назначенные проекты");
        }
        var codes = rawProjects.stream().map(p -> String.valueOf(p.get("code"))).toList();
        var projectRows = jdbc.queryForList("""
                SELECT p.id, p.code FROM projects p WHERE p.code IN (%s) AND crm.in_scope(p.code)
                """.formatted(placeholders(codes.size())), codes.toArray());
        if (projectRows.size() != codes.stream().distinct().count()) {
            throw DomainException.badRequest("Выберите назначенные проекты");
        }

        var created = parseDate(body.get("created"), LocalDate.now(), "Укажите корректную дату не в будущем");
        var enrolledDefault = LocalDate.now();
        var institutionId = parseUuid(body.get("inst"));
        if (institutionId != null && codes.contains("rehab_squad")) {
            var type = jdbc.queryForObject("SELECT type FROM institutions WHERE id = ?", String.class, institutionId);
            if (!"ufic".equals(type)) {
                throw DomainException.badRequest("Для реабилитационного отряда выберите УФИЦ.");
            }
        }

        var defs = fields.clientFields();
        var grants = fields.grants(userId);
        var extraInput = body.get("extra") instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.<String, Object>of();
        var fixed = new LinkedHashMap<String, Object>();
        var extra = new LinkedHashMap<String, Object>();

        for (var def : defs) {
            var raw = def.extra() ? extraInput.get(def.key()) : body.get(def.key());
            var text = raw == null ? null : String.valueOf(raw).trim();
            if (text == null || text.isEmpty()) {
                if (def.required()) {
                    throw DomainException.badRequest("Обязательное поле: " + def.label());
                }
                if ("pav".equals(def.key())) {
                    fixed.put("pav", "none");
                }
                continue;
            }
            if (!fields.canWrite(grants, "client", def.key())) {
                throw DomainException.forbidden("Нет права записи поля: " + def.label());
            }
            Object value = switch (def.type()) {
                case "number" -> parseInteger(text, def);
                default -> validateString(text, def);
            };
            if (def.extra()) {
                extra.put(def.key(), value);
            } else {
                fixed.put(def.key(), value);
            }
        }
        for (var key : extraInput.keySet()) {
            if (defs.stream().noneMatch(d -> d.extra() && d.key().equals(key))) {
                throw DomainException.badRequest("Неизвестное поле анкеты");
            }
        }

        var sysCode = randomFragment(4) + "…" + randomFragment(3);
        var planned = codes.contains("support") ? created.plusDays(14) : null;
        // id генерируем в Java: RETURNING на INSERT подвержен SELECT-политике,
        // а новый клиент без строк client_projects ещё невидим (client_visible)
        var clientId = UUID.randomUUID();
        try {
            jdbc.update("""
                    INSERT INTO clients (id, uik, sys_code, gender, age, social, citizenship, region, district, pav,
                                         institution_id, extra, planned_contact, status, version, created_at, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, 'active', 0, ?, ?)
                    """,
                    clientId, uik, sysCode, fixed.get("gender"), fixed.get("age"), fixed.get("social"),
                    fixed.get("citizenship"), fixed.get("region"), fixed.get("district"), fixed.getOrDefault("pav", "none"),
                    institutionId, toJson(extra), planned, created, userId);
        } catch (DuplicateKeyException e) {
            throw DomainException.conflict("Такой УИК уже используется. Проверьте данные.");
        }

        for (var rawProject : rawProjects) {
            var enrolled = parseDate(rawProject.get("enrolled"), enrolledDefault, "Дата не может быть в будущем.");
            var projectId = projectRows.stream()
                    .filter(r -> r.get("code").equals(String.valueOf(rawProject.get("code"))))
                    .findFirst().map(r -> (UUID) r.get("id")).orElseThrow();
            jdbc.update("INSERT INTO client_projects (client_id, project_id, enrolled, excluded) VALUES (?, ?, ?, NULL)",
                    clientId, projectId, enrolled);
        }
        addHistory(clientId, userId, "Создана карточка клиента");
        return Map.of("client", buildCard(userId, clientId).get("client"));
    }

    // ---------- массовое назначение проекта ----------

    @SuppressWarnings("unchecked")
    private Map<String, Object> doChangeProjects(UUID userId, Map<String, Object> body) {
        permissions.require(userId, "outreach");
        var code = String.valueOf(body.getOrDefault("code", ""));
        if ("support".equals(code)) {
            throw DomainException.badRequest("Для сопровождения необходимо отдельное согласие клиента");
        }
        var projectIds = jdbc.query("""
                        SELECT p.id FROM projects p WHERE p.code = ? AND crm.in_scope(p.code)
                        """,
                rs -> {
                    List<UUID> ids = new ArrayList<>();
                    while (rs.next()) {
                        ids.add(rs.getObject("id", UUID.class));
                    }
                    return ids;
                },
                code);
        if (projectIds.isEmpty()) {
            throw DomainException.forbidden("Проект недоступен");
        }
        var ids = (List<String>) body.get("ids");
        if (ids == null || ids.isEmpty()) {
            throw DomainException.badRequest("Выберите клиентов");
        }
        var updated = 0;
        for (var id : ids) {
            var clientId = parseUuid(id);
            var exists = jdbc.queryForObject("SELECT COUNT(*) FROM clients WHERE id = ?", Long.class, clientId);
            if (exists == 0) {
                throw DomainException.notFound("Клиент недоступен в назначенных проектах");
            }
            jdbc.update("""
                    INSERT INTO client_projects (client_id, project_id, enrolled, excluded)
                    VALUES (?, ?, CURRENT_DATE, NULL)
                    ON CONFLICT (client_id, project_id) DO UPDATE SET excluded = NULL
                    """, clientId, projectIds.get(0));
            jdbc.update("UPDATE clients SET version = version + 1 WHERE id = ?", clientId);
            addHistory(clientId, userId, "Добавлен в проект " + code);
            updated++;
        }
        return Map.of("updated", updated);
    }

    // ---------- общее ----------

    private Map<String, Object> toClientDto(Map<String, Object> row,
                                            Map<String, Map<String, String>> grants,
                                            List<Map<String, Object>> projects) {
        var out = new LinkedHashMap<String, Object>();
        out.put("id", row.get("id"));
        out.put("uik", row.get("uik"));
        out.put("sys", row.get("sys_code"));
        Map<String, Object> extra = parseJson(String.valueOf(row.get("extra_json")));
        for (var def : fields.clientFields()) {
            if (!fields.canRead(grants, "client", def.key())) {
                continue;
            }
            if (def.extra()) {
                continue;
            }
            out.put(def.key(), row.get(def.key()));
        }
        var visibleExtra = new LinkedHashMap<String, Object>();
        for (var def : fields.clientFields()) {
            if (def.extra() && fields.canRead(grants, "client", def.key()) && extra.get(def.key()) != null) {
                visibleExtra.put(def.key(), extra.get(def.key()));
            }
        }
        out.put("extra", visibleExtra);
        out.put("projects", projects);
        out.put("created", row.get("created_at"));
        out.put("last", row.get("last_contact"));
        out.put("planned", row.get("planned_contact"));
        out.put("status", row.get("status"));
        out.put("version", row.get("version"));
        return out;
    }

    private Map<UUID, List<Map<String, Object>>> projectsOf(List<UUID> clientIds) {
        if (clientIds.isEmpty()) {
            return Map.of();
        }
        var rows = jdbc.queryForList("""
                SELECT cp.client_id, p.code, cp.enrolled, cp.excluded
                FROM client_projects cp JOIN projects p ON p.id = cp.project_id
                WHERE cp.client_id IN (%s) AND crm.in_scope(p.code)
                ORDER BY p.code
                """.formatted(placeholders(clientIds.size())), clientIds.toArray());
        var byClient = new LinkedHashMap<UUID, List<Map<String, Object>>>();
        for (var row : rows) {
            var project = new LinkedHashMap<String, Object>();
            project.put("code", row.get("code"));
            project.put("enrolled", row.get("enrolled"));
            project.put("excluded", row.get("excluded"));
            byClient.computeIfAbsent((UUID) row.get("client_id"), k -> new ArrayList<>()).add(project);
        }
        return byClient;
    }

    private void addHistory(UUID clientId, UUID userId, String text) {
        var author = jdbc.queryForObject("SELECT full_name FROM users WHERE id = ?", String.class, userId);
        jdbc.update("INSERT INTO client_history (client_id, author, text) VALUES (?, ?, ?)", clientId, author, text);
    }

    private Object validateString(String value, FieldDef def) {
        if (value.length() > 2000) {
            throw DomainException.badRequest("Слишком длинное значение: " + def.label());
        }
        if (!def.options().isEmpty() && def.options().stream().noneMatch(o -> o.value().equals(value))) {
            throw DomainException.badRequest("Проверьте поле: " + def.label());
        }
        return value;
    }

    private Object parseInteger(String value, FieldDef def) {
        int n;
        try {
            n = Integer.parseInt(value);
        } catch (NumberFormatException e) {
            throw DomainException.badRequest("Проверьте поле: " + def.label());
        }
        if (n < (def.min() == null ? 0 : def.min()) || n > (def.max() == null ? 120 : def.max())) {
            throw DomainException.badRequest("Проверьте поле: " + def.label());
        }
        return n;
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
        } catch (java.time.format.DateTimeParseException e) {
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

    private Map<String, Object> parseJson(String json) {
        try {
            return objectMapper.readValue(json == null || json.isBlank() ? "{}" : json,
                    new com.fasterxml.jackson.core.type.TypeReference<LinkedHashMap<String, Object>>() {
                    });
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }

    private String toJson(Map<String, Object> map) {
        try {
            return objectMapper.writeValueAsString(map);
        } catch (Exception e) {
            throw new IllegalStateException("Не удалось сериализовать extra-поля", e);
        }
    }

    private String randomFragment(int chars) {
        var alphabet = "0123456789abcdef";
        var sb = new StringBuilder();
        for (var i = 0; i < chars; i++) {
            sb.append(alphabet.charAt(java.util.concurrent.ThreadLocalRandom.current().nextInt(16)));
        }
        return sb.toString();
    }

    private String placeholders(int n) {
        return String.join(", ", java.util.Collections.nCopies(n, "?"));
    }

    private int parseInt(String raw, int defaultValue) {
        if (raw == null) {
            return defaultValue;
        }
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
