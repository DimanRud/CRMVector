package ru.nko.crm.task;

import static org.junit.jupiter.api.Assertions.assertEquals;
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

// Порт задачной части «counts completed tasks once»: завершение один раз,
// видимость свои/менеджеры, назначение внутри проекта, комментарии.
@SpringBootTest
class TaskServiceTest extends IntegrationTestBase {

    private static final UUID OUTREACH = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final UUID OUTREACH_PETROV = UUID.fromString("00000000-0000-4000-8000-000000000002");
    private static final UUID COORD = UUID.fromString("00000000-0000-4000-8000-000000000004");
    private static final UUID CLIENT = UUID.fromString("00000000-0000-4000-8000-000000000401");

    @Autowired
    TaskService taskService;

    @Test
    @SuppressWarnings("unchecked")
    void completesTaskOnceAndTracksVisibility() {
        var task = taskService.create(OUTREACH, Map.of(
                "title", "Позвонить клиенту", "project", "hiv_testing",
                "cid", CLIENT.toString(), "type", "contact", "due", "2026-12-31"));
        assertEquals("open", task.get("status"));
        assertEquals("Тестова А.", task.get("assignee"));
        var taskId = task.get("id").toString();

        var done = taskService.complete(OUTREACH, taskId);
        assertEquals("done", done.get("status"));
        var again = assertThrows(DomainException.class, () -> taskService.complete(OUTREACH, taskId));
        assertEquals(409, again.getStatus().value());

        // Петров не видит чужую задачу, координатор (менеджер) — видит
        assertTrue(taskService.list(OUTREACH_PETROV).stream()
                .noneMatch(t -> taskId.equals(t.get("id").toString())));
        assertTrue(taskService.list(COORD).stream()
                .anyMatch(t -> taskId.equals(t.get("id").toString())));
    }

    @Test
    @SuppressWarnings("unchecked")
    void assignsWithinProjectAndComments() {
        var task = taskService.assign(COORD, Map.of(
                "title", "Выезд в ИК-7", "project", "hiv_testing",
                "assignee", "Петров В.", "type", "visit", "due", "2026-12-30"));
        assertEquals("Петров В.", task.get("assignee"));
        var taskId = task.get("id").toString();

        // исполнитель исполнение видит
        assertTrue(taskService.list(OUTREACH_PETROV).stream()
                .anyMatch(t -> taskId.equals(t.get("id").toString())));

        var withComment = taskService.comment(OUTREACH_PETROV, taskId, Map.of("text", "Уточнил время"));
        var comments = (List<Map<String, Object>>) withComment.get("comments");
        assertEquals(1, comments.size());
        assertEquals("Петров В.", comments.get(0).get("by"));

        // исполнитель не из проекта не подходит (директор видит все проекты)
        var director = UUID.fromString("00000000-0000-4000-8000-000000000008");
        var wrong = assertThrows(DomainException.class, () -> taskService.assign(director, Map.of(
                "title", "X", "project", "rehab_squad", "assignee", "Петров В.", "due", "2026-12-30")));
        assertEquals(400, wrong.getStatus().value());

        // аутрич не может назначать (нет manageTasks)
        var forbidden = assertThrows(DomainException.class, () -> taskService.assign(OUTREACH, Map.of(
                "title", "X", "project", "hiv_testing", "assignee", "Петров В.", "due", "2026-12-30")));
        assertEquals(403, forbidden.getStatus().value());
    }

    @Test
    void validatesTypeClientAndCancel() {
        var badType = assertThrows(DomainException.class, () -> taskService.create(OUTREACH, Map.of(
                "title", "X", "project", "hiv_testing", "type", "weird", "due", "2026-12-31")));
        assertEquals(400, badType.getStatus().value());

        var supportOnlyClient = UUID.fromString("00000000-0000-4000-8000-000000000419");
        var wrongClient = assertThrows(DomainException.class, () -> taskService.create(OUTREACH, Map.of(
                "title", "X", "project", "hiv_testing", "cid", supportOnlyClient.toString(),
                "type", "contact", "due", "2026-12-31")));
        assertEquals(400, wrongClient.getStatus().value());
        assertTrue(wrongClient.getMessage().contains("не в выбранном проекте"));

        var task = taskService.create(OUTREACH, Map.of(
                "title", "Отменяемая", "project", "hiv_testing", "type", "other", "due", "2026-12-31"));
        var cancelled = taskService.update(COORD, task.get("id").toString(), Map.of("cancel", true));
        assertEquals("cancelled", cancelled.get("status"));
    }
}
