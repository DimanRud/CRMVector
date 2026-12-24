package ru.nko.crm.support;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.nko.crm.iam.UserContext;

@RestController
@RequestMapping("/api/support-cases")
public class SupportController {

    private final SupportService supportService;

    public SupportController(SupportService supportService) {
        this.supportService = supportService;
    }

    @GetMapping
    public List<Map<String, Object>> list() {
        return supportService.list(UserContext.requireUserId());
    }

    @PostMapping
    public Map<String, Object> decide(@RequestBody Map<String, Object> body) {
        return supportService.decide(UserContext.requireUserId(), body);
    }

    @PostMapping("/{id}/milestones")
    public Map<String, Object> addMilestone(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return supportService.addMilestone(UserContext.requireUserId(), id, body);
    }

    @PostMapping("/{id}/decision")
    public Map<String, Object> review(@PathVariable String id, @RequestBody Map<String, Object> body) {
        return supportService.review(UserContext.requireUserId(), id, body);
    }
}
