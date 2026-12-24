package ru.nko.crm.iam;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import ru.nko.crm.common.DomainException;

// ДЕМО-РЕЖИМ (app.demo-mode=true, только dev/демо-стенды): обмен логина/пароля
// демо-пользователя Keycloak на JWT через direct grant. Позволяет фронтенду
// переключать роли без полноценного экрана входа. Выключается свойством.
@RestController
@RequestMapping("/api/dev")
@ConditionalOnProperty(name = "app.demo-mode", havingValue = "true")
public class DevTokenController {

    private final RestClient restClient;

    public DevTokenController(@Value("${app.keycloak-internal:http://keycloak:8180}") String keycloakBase) {
        this.restClient = RestClient.builder().baseUrl(keycloakBase).build();
    }

    @PostMapping("/token")
    @SuppressWarnings("unchecked")
    public Map<String, String> token(@RequestBody Map<String, String> body) {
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
