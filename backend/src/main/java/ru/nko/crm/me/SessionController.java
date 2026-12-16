package ru.nko.crm.me;

import java.util.List;
import java.util.Map;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.nko.crm.auth.HesheRoles;

@RestController
@RequestMapping("/api/me")
public class SessionController {

    @GetMapping("/session")
    public Map<String, Object> session(Authentication authentication) {
        String login = authentication.getName();
        var profile = HesheRoles.byLogin(login);
        if (profile == null) {
            throw new IllegalArgumentException("Роль пользователя не найдена");
        }
        var user = Map.<String, Object>of(
                "id", "user-" + profile.id(),
                "name", profile.fullName(),
                "login", login,
                "role", profile.id(),
                "projects", profile.projects(),
                "active", true,
                "firstLogin", false);
        var role = Map.<String, Object>of(
                "id", profile.id(),
                "name", profile.name(),
                "base", profile.id(),
                "pages", profile.pages(),
                "ops", profile.ops(),
                "active", true);
        return Map.of(
                "user", user,
                "role", role,
                "users", List.of(user),
                "projects", profile.projects(),
                "pages", profile.pages(),
                "ops", profile.ops(),
                "grants", Map.of());
    }
}
