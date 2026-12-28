package com.demo.upimesh.mesh.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * Logout writes the token id to Redis (payment-service, key upi:jwt:revoked:{jti}),
 * and a password change writes "every token of this user issued before T"
 * (key upi:jwt:user-cutoff:{username}, T in epoch milliseconds). Every service
 * checks the same keys, so a signed-out token stops working everywhere.
 *
 * If Redis is unreachable the token is treated as valid (fail open): anything
 * that touches money goes on to payment-service with the same token, and is
 * checked again there.
 */
@Component
public class RevokedTokens {

    private static final Logger log = LoggerFactory.getLogger(RevokedTokens.class);
    static final String PREFIX = "upi:jwt:revoked:";
    static final String USER_CUTOFF_PREFIX = "upi:jwt:user-cutoff:";

    private final StringRedisTemplate redis;

    public RevokedTokens(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public boolean isRevoked(String tokenId) {
        try {
            return Boolean.TRUE.equals(redis.hasKey(PREFIX + tokenId));
        } catch (RuntimeException e) {
            log.warn("Cannot reach Redis to check token revocation ({}); allowing", e.getMessage());
            return false;
        }
    }

    /** Revoked by logout, or issued before the user's last password change. */
    public boolean isRevoked(Jwt jwt) {
        if (jwt.getId() != null && isRevoked(jwt.getId())) return true;
        if (jwt.getSubject() == null) return false;
        try {
            String cutoff = redis.opsForValue().get(USER_CUTOFF_PREFIX + jwt.getSubject());
            return cutoff != null && issuedAtMillis(jwt) < Long.parseLong(cutoff);
        } catch (RuntimeException e) {
            log.warn("Cannot reach Redis to check token revocation ({}); allowing", e.getMessage());
            return false;
        }
    }

    /** payment-service puts the issue time in milliseconds in "iat_ms"; "iat" has whole seconds. */
    static long issuedAtMillis(Jwt jwt) {
        Object ms = jwt.getClaim("iat_ms");
        if (ms instanceof Number n) return n.longValue();
        return jwt.getIssuedAt() != null ? jwt.getIssuedAt().toEpochMilli() : 0L;
    }
}
