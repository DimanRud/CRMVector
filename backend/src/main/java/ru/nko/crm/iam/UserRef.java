package ru.nko.crm.iam;

import java.util.UUID;

public record UserRef(UUID id, String login, String fullName, String base, boolean active) {
}
