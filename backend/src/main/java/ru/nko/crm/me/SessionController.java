package ru.nko.crm.me;

import java.util.List;
import java.util.Map;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
public class SessionController {

    private static final List<String> ADMIN_PAGES = List.of(
            "role-home", "projects", "team", "role-settings", "kit-catalog", "assets", "tokens", "audit", "error-log", "reports");
    private static final List<String> ADMIN_OPS = List.of("admin", "projects", "team", "reports");
    private static final List<String> ALL_PROJECTS = List.of("hiv_testing", "support", "rehab_squad");

    @GetMapping("/session")
    public Map<String, Object> session(Authentication authentication) {
        String login = authentication.getName();
        var user = Map.<String, Object>of(
                "id", "admin",
                "name", "Администратор С.",
                "login", login,
                "role", "admin",
                "projects", ALL_PROJECTS,
                "active", true,
                "firstLogin", false);
        var role = Map.<String, Object>of(
                "id", "admin",
                "name", "Суперадминистратор",
                "base", "admin",
                "pages", ADMIN_PAGES,
                "ops", ADMIN_OPS,
                "active", true);
        return Map.of(
                "user", user,
                "role", role,
                "users", List.of(user),
                "projects", ALL_PROJECTS,
                "pages", ADMIN_PAGES,
                "ops", ADMIN_OPS,
                "grants", Map.of());
    }
}
