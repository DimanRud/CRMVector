package ru.nko.crm.testing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import ru.nko.crm.IntegrationTestBase;
import ru.nko.crm.common.DomainException;
import ru.nko.crm.iam.CrmTemplate;

// Порт сценариев frontend/src/test: валидация тестов и комментария, аудит
// раскрытия результата, запрет психологу, клиент вне проекта тестирования.
@SpringBootTest
class TestServiceTest extends IntegrationTestBase {

    private static final UUID OUTREACH = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final UUID PM = UUID.fromString("00000000-0000-4000-8000-000000000005");
    private static final UUID PSYCH = UUID.fromString("00000000-0000-4000-8000-000000000006");
    private static final UUID CLIENT_HIV = UUID.fromString("00000000-0000-4000-8000-000000000401");
    private static final UUID CLIENT_SUPPORT_ONLY = UUID.fromString("00000000-0000-4000-8000-000000000419");

    @Autowired
    TestService testService;

    @Autowired
    ru.nko.crm.iam.CrmTemplate crmTemplate;

    @Autowired
    org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    @SuppressWarnings("unchecked")
    void validatesTestsRequiresCommentAndAuditsReveal() {
        var noComment = assertThrows(DomainException.class, () -> testService.create(OUTREACH, Map.of(
                "cid", CLIENT_HIV.toString(), "kind", "hiv", "result", "positive", "comment", "  ")));
        assertEquals(400, noComment.getStatus().value());

        var created = testService.create(OUTREACH, Map.of(
                "cid", CLIENT_HIV.toString(), "kind", "hiv", "result", "positive",
                "window", true, "comment", "Экспресс-тест"));
        assertEquals("positive", created.get("result"));
        var testId = created.get("id").toString();

        var revealed = testService.reveal(PM, testId);
        assertEquals("positive", revealed.get("result"));

        // история клиента содержит записи о внесении и раскрытии
        assertTrue(historyOf(CLIENT_HIV, PM).stream()
                .anyMatch(h -> "Открыт результат теста".equals(h.get("text"))));
        assertTrue(historyOf(CLIENT_HIV, PM).stream()
                .anyMatch(h -> "Внесён тест".equals(h.get("text"))));

        // журнал просмотров чувствительных данных (152-ФЗ) — pm видит
        var logged = crmTemplate.inUserContext(PM, () ->
                jdbc.queryForObject("""
                        SELECT COUNT(*) FROM sensitive_access_log
                        WHERE entity = 'test' AND entity_id = ?::uuid
                        """, Long.class, testId));
        assertEquals(1L, logged);
    }

    @Test
    void deniesPsychologistAndNonTestingClient() {
        var psychCreate = assertThrows(DomainException.class, () -> testService.create(PSYCH, Map.of(
                "cid", CLIENT_HIV.toString(), "kind", "hiv", "result", "negative", "comment", "x")));
        assertEquals(403, psychCreate.getStatus().value());

        var psychList = testService.list(PSYCH, null, null);
        assertEquals(0, psychList.size());

        var notInProject = assertThrows(DomainException.class, () -> testService.create(OUTREACH, Map.of(
                "cid", CLIENT_SUPPORT_ONLY.toString(), "kind", "hiv", "result", "negative", "comment", "x")));
        assertEquals(403, notInProject.getStatus().value());
        assertTrue(notInProject.getMessage().contains("не в проекте тестирования"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void listsWithFiltersAndKeepsResultForReaders() {
        var all = testService.list(PM, null, null);
        assertTrue(all.size() >= 20); // 20 клиентов в скоупе pm, по ним — 20 тестов сида
        assertTrue(all.stream().allMatch(t -> t.containsKey("result")));

        var dates = all.stream().map(t -> t.get("date").toString()).toList();
        var sorted = dates.stream().sorted(java.util.Comparator.reverseOrder()).toList();
        assertEquals(sorted, dates);

        var hcv = testService.list(PM, "hcv", null);
        assertTrue(hcv.stream().allMatch(t -> "hcv".equals(t.get("kind"))));

        var clientUik0002 = UUID.fromString("00000000-0000-4000-8000-000000000402");
        var byQuery = testService.list(PM, null, "уик-0002");
        assertTrue(byQuery.size() >= 1);
        assertTrue(byQuery.stream().allMatch(t -> clientUik0002.equals(t.get("cid"))));

        // фандрайзер (не клиническая роль) — пусто (RLS)
        var fund = testService.list(UUID.fromString("00000000-0000-4000-8000-000000000010"), null, null);
        assertEquals(0, fund.size());
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> historyOf(UUID clientId, UUID viewer) {
        return crmTemplate.inUserContext(viewer, () -> jdbc.queryForList("""
                SELECT text FROM client_history WHERE client_id = ? ORDER BY at DESC
                """, clientId));
    }
}
