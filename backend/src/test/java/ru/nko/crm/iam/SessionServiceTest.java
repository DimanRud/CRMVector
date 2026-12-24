package ru.nko.crm.iam;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import ru.nko.crm.IntegrationTestBase;

// Контракт сессии: полный SessionInfo фронтенда (domain.ts) — регрессия для
// инцидента «Cannot read properties of undefined (reading 'base')».
@SpringBootTest
class SessionServiceTest extends IntegrationTestBase {

    private static final UUID OUTREACH = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final UUID FUND = UUID.fromString("00000000-0000-4000-8000-000000000010");

    @Autowired
    SessionService sessionService;

    @Test
    @SuppressWarnings("unchecked")
    void returnsFullSessionInfoContract() {
        var session = sessionOf(OUTREACH);
        assertEquals(List.of("grants", "ops", "pages", "projects", "role", "user", "users"),
                session.keySet().stream().sorted().toList());

        var role = (Map<String, Object>) session.get("role");
        assertEquals("outreach", role.get("base"));
        assertEquals("Аутрич-сотрудник", role.get("name"));
        assertTrue(role.containsKey("pages") && role.containsKey("ops") && role.containsKey("active"));

        assertTrue(((List<String>) session.get("projects")).contains("rehab_squad"));
        assertTrue(((List<?>) session.get("users")).size() >= 10);
        assertTrue(((List<?>) session.get("pages")).contains("clients"));
        assertTrue(((List<?>) session.get("ops")).contains("outreach"));

        var user = (Map<String, Object>) session.get("user");
        assertEquals("demo.outreach", user.get("login"));
        assertEquals("Тестова А.", user.get("name"));

        // фандрайзер видит все неархивные проекты (руководящая база)
        var fund = sessionOf(FUND);
        assertEquals(List.of("hiv_testing", "rehab_squad", "support"),
                ((List<String>) fund.get("projects")).stream().sorted().toList());
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> sessionOf(UUID userId) {
        try {
            UserContext.set(userId);
            return (Map<String, Object>) sessionService.getSession();
        } finally {
            UserContext.clear();
        }
    }
}
