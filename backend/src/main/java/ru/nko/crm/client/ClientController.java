package ru.nko.crm.client;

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
@RequestMapping("/api/clients")
public class ClientController {

    private final ClientService clientService;

    public ClientController(ClientService clientService) {
        this.clientService = clientService;
    }

    @GetMapping
    public Map<String, Object> list(@RequestParam Map<String, String> params) {
        return clientService.list(UserContext.requireUserId(), params);
    }

    @GetMapping("/check-uik")
    public Map<String, Object> checkUik(@RequestParam String uik) {
        return clientService.checkUik(UserContext.requireUserId(), uik);
    }

    @GetMapping("/{id}")
    public Map<String, Object> card(@PathVariable String id) {
        return clientService.card(UserContext.requireUserId(), id);
    }

    @PostMapping
    public Map<String, Object> create(@RequestBody Map<String, Object> body) {
        return clientService.create(UserContext.requireUserId(), body);
    }

    @PostMapping("/bulk-project")
    public Map<String, Object> changeProjects(@RequestBody Map<String, Object> body) {
        return clientService.changeProjects(UserContext.requireUserId(), body);
    }
}
