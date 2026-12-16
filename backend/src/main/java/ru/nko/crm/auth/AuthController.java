package ru.nko.crm.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record LoginRequest(@NotBlank String login, @NotBlank String password) {
    }

    public record LoginResponse(String token, String role) {
    }

    private final HesheUserRepository users;
    private final AuthTokenStore tokenStore;

    public AuthController(HesheUserRepository users, AuthTokenStore tokenStore) {
        this.users = users;
        this.tokenStore = tokenStore;
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request) {
        String login = request.login().trim();
        var user = users.findById(login).orElse(null);
        var profile = HesheRoles.byLogin(login);
        if (user == null || profile == null || !user.getPrID().equals(request.password())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Неверный логин или пароль"));
        }
        return ResponseEntity.ok(new LoginResponse(tokenStore.issue(user.getUsID()), profile.id()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith("Bearer ")) {
            tokenStore.revoke(header.substring(7).trim());
        }
        return ResponseEntity.noContent().build();
    }
}
