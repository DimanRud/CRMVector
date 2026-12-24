package ru.nko.crm.task;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.nko.crm.iam.UserContext;

@RestController
@RequestMapping("/api/tasks")
public class TaskController {

    private final TaskService taskService;

    public TaskController(TaskService taskService) {
        this.taskService = taskService;
    }

    @GetMapping
    public List<Map<String, Object>> list() {
        return taskService.list(UserContext.requireUserId());
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody Map<String, Object> body) {
        return taskService.create(UserContext.requireUserId(), body);
    }

    @PostMapping("/assign")
    public Map<String, Object> assign(@RequestBody Map<String, Object> body) {
        return taskService.assign(UserContext.requireUserId(), body);
    }

    @PatchMapping("/{id}")
    public Map<String, Object> update(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return taskService.update(UserContext.requireUserId(), id, body);
    }

    @PostMapping("/{id}/complete")
    public Map<String, Object> complete(@PathVariable String id) {
        return taskService.complete(UserContext.requireUserId(), id);
    }

    @PostMapping("/{id}/comments")
    public Map<String, Object> comment(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return taskService.comment(UserContext.requireUserId(), id, body);
    }
}
