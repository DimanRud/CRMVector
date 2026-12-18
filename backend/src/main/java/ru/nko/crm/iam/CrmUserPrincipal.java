package ru.nko.crm.iam;

import java.util.UUID;

public class CrmUserPrincipal {

    private final UUID userId;
    private final String login;
    private final String base;

    public CrmUserPrincipal(UUID userId, String login, String base) {
        this.userId = userId;
        this.login = login;
        this.base = base;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getLogin() {
        return login;
    }

    public String getBase() {
        return base;
    }
}
