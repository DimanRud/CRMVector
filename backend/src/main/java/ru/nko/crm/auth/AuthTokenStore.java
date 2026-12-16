package ru.nko.crm.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

@Component
public class AuthTokenStore {

    private static final Duration TTL = Duration.ofHours(12);

    private record Entry(String login, Instant expiresAt) {
    }

    private final Map<String, Entry> tokens = new ConcurrentHashMap<>();

    public String issue(String login) {
        String token = UUID.randomUUID().toString();
        tokens.put(token, new Entry(login, Instant.now().plus(TTL)));
        return token;
    }

    public String resolve(String token) {
        if (token == null || token.isBlank()) {
            return null;
        }
        Entry entry = tokens.get(token);
        if (entry == null) {
            return null;
        }
        if (entry.expiresAt().isBefore(Instant.now())) {
            tokens.remove(token);
            return null;
        }
        return entry.login();
    }

    public void revoke(String token) {
        if (token != null) {
            tokens.remove(token);
        }
    }
}
