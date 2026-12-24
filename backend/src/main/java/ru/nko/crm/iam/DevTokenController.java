package ru.nko.crm.iam;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import ru.nko.crm.common.DomainException;

// ДЕМО-РЕЖИМ (app.demo-mode=true, только dev/демо-стенды): обмен логина/пароля
// демо-пользователя Keycloak на JWT через direct grant. Позволяет фронтенду
// работать с настоящими токенами и правами без полноценного OIDC-входа.
// Маршруты /api/auth/* совместимы с контрактом фронтенда; /api/dev/token —
// прямой алиас. Выключается снятием app.demo-mode.
@RestController
@ConditionalOnProperty(name = "app.demo-mode", havingValue = "true")
public class DevTokenController {

    private final RestClient restClient;

    public DevTokenController(@Value("${app.keycloak-internal:http://keycloak:8180}") String keycloakBase) {
        this.restClient = RestClient.builder().baseUrl(keycloakBase).build();
    }

    @PostMapping("/api/dev/token")
    public Map<String, String> token(@RequestBody Map<String, String> body) {
        return issue(body);
    }

    // Контракт фронтенда (frontend/src/lib/api.ts): POST /api/auth/login -> {token, role}
    @PostMapping("/api/auth/login")
    public Map<String, Object> authLogin(@RequestBody Map<String, String> body) {
        var result = new java.util.LinkedHashMap<String, Object>();
        result.put("token", issue(body).get("access_token"));
        result.put("role", null); // фронт берёт роль из сессии; Map.of null не принимает
        return result;
    }

    // Выход локальный (токен удаляется на фронте); серверной сессии у JWT нет
    @PostMapping("/api/auth/logout")
    public Map<String, Object> authLogout() {
        return Map.of("ok", true);
    }

    @SuppressWarnings("unchecked")
    private Map<String, String> issue(Map<String, String> body) {
        var form = new LinkedMultiValueMap<String, String>();
        form.add("grant_type", "password");
        form.add("client_id", "crm-backend");
        form.add("client_secret", "crm-backend-secret");
        form.add("username", body.getOrDefault("login", ""));
        form.add("password", body.getOrDefault("password", ""));
        try {
            var response = restClient.post()
                    .uri("/realms/crm-nko/protocol/openid-connect/token")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .onStatus(HttpStatusCode::isError, (req, res) -> {
                        throw DomainException.forbidden("Неверный логин или пароль");
                    })
                    .body(Map.class);
            return Map.of("access_token", String.valueOf(response.get("access_token")));
        } catch (DomainException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Keycloak недоступен: " + e.getMessage(), e);
        }
    }
}
