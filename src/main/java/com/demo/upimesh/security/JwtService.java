package com.demo.upimesh.security;

import com.demo.upimesh.model.AppUser;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.UUID;

/**
 * Issues access tokens. A token is a signed JSON document:
 *
 * <pre>
 *   { "iss": "upi-offline-mesh", "sub": "alice", "role": "USER", "vpa": "alice@demo",
 *     "iat": ..., "exp": ..., "jti": "random-uuid" }
 * </pre>
 *
 * Signed with HMAC-SHA256, so the server can check it on every request without
 * a database lookup, and nobody can change "role" or "vpa" without breaking
 * the signature.
 */
@Service
public class JwtService {

    /**
     * Issue time in milliseconds. The standard "iat" claim has whole seconds only,
     * which is too coarse to tell "before the password change" from "just after"
     * (see TokenDenylist.revokeAllIssuedBefore).
     */
    public static final String ISSUED_AT_MS = "iat_ms";

    private final JwtEncoder encoder;
    private final SecurityProperties props;

    public JwtService(JwtEncoder encoder, SecurityProperties props) {
        this.encoder = encoder;
        this.props = props;
    }

    public IssuedToken issue(AppUser user) {
        Instant now = Instant.now();
        Instant expiresAt = now.plus(props.jwtTtl());
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .issuer(SecurityProperties.ISSUER)
                .subject(user.getUsername())
                .issuedAt(now)
                .expiresAt(expiresAt)
                .id(UUID.randomUUID().toString())
                .claim(ISSUED_AT_MS, now.toEpochMilli())
                .claim("role", user.getRole().name());
        if (user.getVpa() != null) {
            claims.claim("vpa", user.getVpa());
        }
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        String token = encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
        return new IssuedToken(token, expiresAt);
    }

    public record IssuedToken(String value, Instant expiresAt) {}
}
