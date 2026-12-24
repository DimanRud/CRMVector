package ru.nko.crm.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import ru.nko.crm.iam.CrmJwtConverter;
import ru.nko.crm.iam.UserContextFilter;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    // Этап 1: Keycloak ещё не подключён — API открыто. Этап 2: JWT_ENABLED=true
    // и KEYCLOAK_ISSUER (см. application.yml и docker-compose).
    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            @Value("${app.security.jwt-enabled:false}") boolean jwtEnabled,
            CrmJwtConverter crmJwtConverter,
            UserContextFilter userContextFilter) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(e -> e.authenticationEntryPoint((request, response, ex) -> {
                    response.setStatus(401);
                    response.setContentType("application/json;charset=UTF-8");
                    response.getWriter().write("{\"message\":\"Требуется авторизация\"}");
                }))
                .authorizeHttpRequests(auth -> {
                    auth.requestMatchers("/actuator/health", "/actuator/info",
                            "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll();
                    if (jwtEnabled) {
                        auth.requestMatchers("/api/dev/token", "/api/auth/login", "/api/auth/logout").permitAll();
                        auth.anyRequest().authenticated();
                    } else {
                        auth.anyRequest().permitAll();
                    }
                });
        if (jwtEnabled) {
            http.oauth2ResourceServer(oauth2 -> oauth2
                            .jwt(jwt -> jwt.jwtAuthenticationConverter(crmJwtConverter)))
                    .addFilterAfter(userContextFilter, BearerTokenAuthenticationFilter.class);
        }
        return http.build();
    }
}
