package ru.nko.crm.client;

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

// Порт сценариев frontend/src/test: области видимости и поля, уникальность УИК,
// правило УФИЦ для реабилитационного отряда, фильтры и пагинация.
@SpringBootTest
class ClientServiceTest extends IntegrationTestBase {

    private static final UUID OUTREACH = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final UUID PSYCH = UUID.fromString("00000000-0000-4000-8000-000000000006");
    private static final UUID FUND = UUID.fromString("00000000-0000-4000-8000-000000000010");
    private static final UUID INSTITUTION_IK7 = UUID.fromString("00000000-0000-4000-8000-000000000203");
    private static final UUID INSTITUTION_UF1 = UUID.fromString("00000000-0000-4000-8000-000000000201");

    @Autowired
    ClientService clientService;

    @Autowired
    CrmTemplate crmTemplate;

    @Test
    void scopesClientsAndStripsFieldsWithoutReadGrants() {
        var outreach = clientService.list(OUTREACH, Map.of("per", "100"));
        var total = (Long) outreach.get("total");
        assertTrue(total >= 23);
        @SuppressWarnings("unchecked")
        var items = (List<Map<String, Object>>) outreach.get("items");
        assertTrue(items.stream().allMatch(c -> ((List<?>) c.get("projects")).size() > 0));

        var psych = clientService.list(PSYCH, Map.of("per", "100"));
        @SuppressWarnings("unchecked")
        var psychItems = (List<Map<String, Object>>) psych.get("items");
        assertTrue(psychItems.size() > 0);
        assertTrue(psychItems.stream().noneMatch(c -> c.containsKey("citizenship")));
        assertTrue(psychItems.stream().noneMatch(c -> c.containsKey("social")));
        assertTrue(psychItems.stream().allMatch(c -> !c.containsKey("note") || ((Map<?, ?>) c.get("extra")).isEmpty()));

        var fund = clientService.list(FUND, Map.of());
        assertEquals(0L, fund.get("total"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void enforcesUikUniquenessAndRehabUficRule() {
        var suffix = "-" + Integer.toHexString(java.util.concurrent.ThreadLocalRandom.current().nextInt(4096));
        var duplicate = assertThrows(DomainException.class, () -> clientService.create(OUTREACH, Map.of(
                "uik", "УИК-0001",
                "projects", List.of(Map.of("code", "hiv_testing")))));
        assertEquals(409, duplicate.getStatus().value());

        var wrongInstitution = assertThrows(DomainException.class, () -> clientService.create(OUTREACH, Map.of(
                "uik", "NEW-REHAB-1" + suffix,
                "inst", INSTITUTION_IK7.toString(),
                "projects", List.of(Map.of("code", "rehab_squad")))));
        assertEquals(400, wrongInstitution.getStatus().value());
        assertTrue(wrongInstitution.getMessage().contains("УФИЦ"));

        var created = clientService.create(OUTREACH, Map.of(
                "uik", "  new-rehab-1" + suffix + " ",
                "inst", INSTITUTION_UF1.toString(),
                "age", "30",
                "extra", Map.of("phone", "+70000000000"),
                "projects", List.of(Map.of("code", "rehab_squad"))));
        var client = (Map<String, Object>) created.get("client");
        assertEquals("new-rehab-1" + suffix, client.get("uik"));
        assertEquals(30, client.get("age"));
        assertEquals("active", client.get("status"));
        assertEquals(1, ((List<?>) client.get("projects")).size());

        var check = clientService.checkUik(OUTREACH, "  УИК-0001 ");
        assertEquals(Boolean.TRUE, check.get("duplicate"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void filtersSortsAndPaginatesList() {
        var byQuery = clientService.list(OUTREACH, Map.of("q", "уик-0001"));
        assertEquals(1L, byQuery.get("total"));

        var all = clientService.list(OUTREACH, Map.of("per", "100"));
        var total = (Long) all.get("total");

        var byProject = clientService.list(OUTREACH, Map.of("project", "support", "per", "100"));
        var supportItems = (List<Map<String, Object>>) byProject.get("items");
        assertTrue(supportItems.stream().allMatch(c ->
                ((List<Map<String, Object>>) c.get("projects")).stream()
                        .anyMatch(p -> "support".equals(p.get("code")))));

        var byStatus = clientService.list(OUTREACH, Map.of("status", "overdue", "per", "100"));
        assertEquals(2L, byStatus.get("total"));

        var page1 = clientService.list(OUTREACH, Map.of("per", "5", "page", "1", "sort", "uik", "dir", "asc"));
        assertEquals(5, ((List<?>) page1.get("items")).size());
        assertEquals(total, page1.get("total"));
        assertEquals((int) ((total + 4) / 5), page1.get("pages"));

        // выдача карточки чужого клиента под неподходящей ролью = 404 (RLS)
        var cardOfExcluded = assertThrows(DomainException.class, () ->
                clientService.card(OUTREACH, "00000000-0000-4000-8000-000000000412"));
        assertEquals(404, cardOfExcluded.getStatus().value());

        // психологу в карточке маскируются поля анкеты по field_grants
        var psychCard = clientService.card(PSYCH, "00000000-0000-4000-8000-000000000401");
        var psychClient = (Map<String, Object>) psychCard.get("client");
        assertFalse(psychClient.containsKey("citizenship"));
        assertFalse(psychClient.containsKey("social"));
    }
}
