package ru.nko.crm.iam;

import java.util.UUID;

public final class UserContext {

    private static final ThreadLocal<UUID> CURRENT = new ThreadLocal<>();

    private UserContext() {
    }

    public static void set(UUID userId) {
        CURRENT.set(userId);
    }

    public static UUID requireUserId() {
        var userId = CURRENT.get();
        if (userId == null) {
            throw new IllegalStateException("Контекст пользователя не установлен");
        }
        return userId;
    }

    public static void clear() {
        CURRENT.remove();
    }
}
