package ru.nko.crm.testing;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.nko.crm.iam.UserContext;

@RestController
@RequestMapping("/api/tests")
public class TestController {

    private final TestService testService;

    public TestController(TestService testService) {
        this.testService = testService;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) String kind,
                                          @RequestParam(required = false) String q) {
        return testService.list(UserContext.requireUserId(), kind, q);
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody Map<String, Object> body) {
        return testService.create(UserContext.requireUserId(), body);
    }

    @PostMapping("/{id}/reveal")
    public Map<String, Object> reveal(@PathVariable String id) {
        return testService.reveal(UserContext.requireUserId(), id);
    }
}
