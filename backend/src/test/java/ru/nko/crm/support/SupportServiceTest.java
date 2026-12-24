package ru.nko.crm.support;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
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
import ru.nko.crm.testing.TestService;

// Порт сценария «runs support flow through milestones and allows closure only
// by project manager» + правило одного активного кейса и проверка testId.
@SpringBootTest
class SupportServiceTest extends IntegrationTestBase {

    private static final UUID OUTREACH = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final UUID PM = UUID.fromString("00000000-0000-4000-8000-000000000005");
    private static final UUID CLIENT = UUID.fromString("00000000-0000-4000-8000-000000000410");

    @Autowired
    SupportService supportService;

    @Autowired
    TestService testService;

    @Test
    @SuppressWarnings("unchecked")
    void runsSupportFlowAndClosesOnlyByPm() {
        var test = testService.create(OUTREACH, Map.of(
                "cid", CLIENT.toString(), "kind", "hiv", "result", "positive", "comment", "Первичный"));

        var created = supportService.decide(OUTREACH, Map.of(
                "cid", CLIENT.toString(), "testId", test.get("id").toString(),
                "decision", "accepted", "date", java.time.LocalDate.now().toString()));
        assertEquals("active", created.get("status"));
        assertEquals(1, ((List<Map<String, Object>>) created.get("stages")).size());
        var caseId = created.get("id").toString();

        var planned = plannedContact(CLIENT);
        assertEquals(java.time.LocalDate.now().plusDays(14), planned);

        var outOfOrder = assertThrows(DomainException.class, () -> supportService.addMilestone(
                OUTREACH, caseId, Map.of("key", "therapy", "date", java.time.LocalDate.now().toString())));
        assertEquals(400, outOfOrder.getStatus().value());

        var today = java.time.LocalDate.now().toString();
        supportService.addMilestone(OUTREACH, caseId, Map.of("key", "center", "date", today));
        supportService.addMilestone(OUTREACH, caseId, Map.of("key", "registered", "date", today));
        supportService.addMilestone(OUTREACH, caseId, Map.of("key", "therapy", "date", today));
        supportService.addMilestone(OUTREACH, caseId, Map.of("key", "suppressed", "date", today));

        var byOutreach = assertThrows(DomainException.class, () -> supportService.review(
                OUTREACH, caseId, Map.of("decision", "closed")));
        assertEquals(403, byOutreach.getStatus().value());

        var closed = supportService.review(PM, caseId, Map.of("decision", "closed"));
        assertEquals("closed", closed.get("status"));
        assertNull(plannedContact(CLIENT));
    }

    @Test
    void rejectsSecondActiveCaseAndWrongTest() {
        var active = supportService.list(OUTREACH).stream()
                .filter(c -> "active".equals(c.get("status")))
                .findFirst().orElseThrow();
        var again = assertThrows(DomainException.class, () -> supportService.decide(OUTREACH, Map.of(
                "cid", active.get("cid").toString(), "decision", "accepted",
                "date", java.time.LocalDate.now().toString())));
        assertEquals(409, again.getStatus().value());
        assertTrue(again.getMessage().contains("уже на сопровождении"));

        // отрицательный тест не принимается как основание
        var negative = testService.create(OUTREACH, Map.of(
                "cid", CLIENT.toString(), "kind", "hiv", "result", "negative", "comment", "Контроль"));
        var wrongTest = assertThrows(DomainException.class, () -> supportService.decide(OUTREACH, Map.of(
                "cid", CLIENT.toString(), "testId", negative.get("id").toString(), "decision", "accepted",
                "date", java.time.LocalDate.now().toString())));
        assertEquals(400, wrongTest.getStatus().value());
    }

    @Test
    @SuppressWarnings("unchecked")
    void riskDecisionKeepsCaseActiveAndIsReviewed() {
        var active = supportService.list(OUTREACH).stream()
                .filter(c -> "active".equals(c.get("status")))
                .findFirst().orElseThrow();
        var caseId = active.get("id").toString();

        var risked = supportService.review(PM, caseId, Map.of("decision", "risk"));
        assertEquals("active", risked.get("status"));
        assertEquals(Boolean.TRUE, risked.get("risk"));
        assertFalse(risked.get("reviewedBy") == null || risked.get("reviewedBy").toString().isBlank());
    }

    private java.time.LocalDate plannedContact(UUID clientId) {
        var list = new org.springframework.jdbc.core.JdbcTemplate(
                new org.springframework.jdbc.datasource.DriverManagerDataSource(
                        TEST_JDBC_URL, "crm", "crm_dev_password"))
                .queryForList("SELECT planned_contact FROM clients WHERE id = ?", clientId);
        var value = list.get(0).get("planned_contact");
        return value == null ? null : ((java.sql.Date) value).toLocalDate();
    }
}
