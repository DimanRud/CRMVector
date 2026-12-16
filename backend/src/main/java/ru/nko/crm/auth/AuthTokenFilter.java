package ru.nko.crm.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class AuthTokenFilter extends OncePerRequestFilter {

    private final AuthTokenStore tokenStore;

    public AuthTokenFilter(AuthTokenStore tokenStore) {
        this.tokenStore = tokenStore;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith("Bearer ")) {
            String login = tokenStore.resolve(header.substring(7).trim());
            if (login != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                var profile = HesheRoles.byLogin(login);
                var authorities = profile != null
                        ? List.of(new SimpleGrantedAuthority("ROLE_" + profile.id().toUpperCase()))
                        : List.of();
                SecurityContextHolder.getContext()
                        .setAuthentication(new UsernamePasswordAuthenticationToken(login, null, authorities));
            }
        }
        filterChain.doFilter(request, response);
    }
}
