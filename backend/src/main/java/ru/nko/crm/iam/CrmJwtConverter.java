package ru.nko.crm.iam;

import java.util.List;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

@Component
public class CrmJwtConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final KeycloakUserLinker linker;

    public CrmJwtConverter(KeycloakUserLinker linker) {
        this.linker = linker;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        var user = linker.resolve(jwt.getSubject(), jwt.getClaimAsString("preferred_username"))
                .orElseThrow(() -> new BadCredentialsException("Сотрудник не найден в CRM"));
        if (!user.active()) {
            throw new BadCredentialsException("Сотрудник отключён");
        }
        var principal = new CrmUserPrincipal(user.id(), user.login(), user.base());
        var authorities = realmRoles(jwt).stream()
                .map(role -> new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()))
                .toList();
        return new UsernamePasswordAuthenticationToken(principal, null, authorities);
    }

    @SuppressWarnings("unchecked")
    private List<String> realmRoles(Jwt jwt) {
        var realmAccess = jwt.getClaimAsMap("realm_access");
        return realmAccess == null
                ? List.of()
                : (List<String>) realmAccess.getOrDefault("roles", List.of());
    }
}
