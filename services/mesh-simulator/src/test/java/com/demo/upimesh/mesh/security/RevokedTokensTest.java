package com.demo.upimesh.mesh.security;

import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.oauth2.jwt.Jwt;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

/** Logout and password-change revocation, as payment-service writes them to Redis. */
class RevokedTokensTest {

    @SuppressWarnings("unchecked")
    private final ValueOperations<String, String> values = mock(ValueOperations.class);
    private final StringRedisTemplate redis = mock(StringRedisTemplate.class);
    private final RevokedTokens revoked = new RevokedTokens(redis);

    RevokedTokensTest() {
        when(redis.opsForValue()).thenReturn(values);
    }

    private static Jwt token(String jti, String user, long issuedAtMs) {
        return Jwt.withTokenValue("t").header("alg", "HS256").subject(user).jti(jti)
                .issuedAt(Instant.ofEpochMilli(issuedAtMs)).claim("iat_ms", issuedAtMs).build();
    }

    @Test
    void aLoggedOutTokenIsRevoked() {
        when(redis.hasKey("upi:jwt:revoked:gone")).thenReturn(true);
        assertTrue(revoked.isRevoked(token("gone", "alice", 1_000)));
        assertFalse(revoked.isRevoked(token("fine", "alice", 1_000)));
    }

    @Test
    void tokensIssuedBeforeThePasswordChangeAreRevoked() {
        when(values.get("upi:jwt:user-cutoff:priya")).thenReturn("5000");
        assertTrue(revoked.isRevoked(token("a", "priya", 4_999)));
        assertFalse(revoked.isRevoked(token("b", "priya", 5_000)), "the token issued with the change");
        assertFalse(revoked.isRevoked(token("c", "alice", 1)), "other users are not affected");
    }

    @Test
    void redisDownMeansAllowed() {
        when(redis.hasKey(anyString())).thenThrow(new IllegalStateException("down"));
        when(values.get(anyString())).thenThrow(new IllegalStateException("down"));
        assertFalse(revoked.isRevoked(token("x", "priya", 1)));
    }
}
