package ru.nko.crm.auth;

import org.springframework.data.jpa.repository.JpaRepository;

public interface HesheUserRepository extends JpaRepository<HesheUser, String> {
}
