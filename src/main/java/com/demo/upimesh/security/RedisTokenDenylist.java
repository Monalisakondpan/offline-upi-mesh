package com.demo.upimesh.security;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;

/**
 * SET upi:jwt:revoked:{jti} 1 EX {seconds until the token expires}
 * SET upi:jwt:user-cutoff:{username} {epoch ms} EX {token lifetime}
 *
 * Shared by all server instances, and Redis deletes each entry by itself once
 * the tokens it covers are expired anyway.
 */
@Component
@ConditionalOnProperty(name = "upi.mesh.store", havingValue = "redis")
public class RedisTokenDenylist implements TokenDenylist {

    static final String PREFIX = "upi:jwt:revoked:";
    static final String USER_CUTOFF_PREFIX = "upi:jwt:user-cutoff:";

    private final StringRedisTemplate redis;

    public RedisTokenDenylist(StringRedisTemplate redis) {
        this.redis = redis;
    }

    @Override
    public void revoke(String tokenId, Instant expiresAt) {
        Duration remaining = Duration.between(Instant.now(), expiresAt);
        if (!remaining.isNegative() && !remaining.isZero()) {
            redis.opsForValue().set(PREFIX + tokenId, "1", remaining);
        }
    }

    @Override
    public boolean isRevoked(String tokenId) {
        return Boolean.TRUE.equals(redis.hasKey(PREFIX + tokenId));
    }

    @Override
    public void revokeAllIssuedBefore(String username, Instant cutoff, Instant keepUntil) {
        Duration keep = Duration.between(Instant.now(), keepUntil);
        if (!keep.isNegative() && !keep.isZero()) {
            redis.opsForValue().set(USER_CUTOFF_PREFIX + username, String.valueOf(cutoff.toEpochMilli()), keep);
        }
    }

    @Override
    public boolean isRevokedForUser(String username, Instant issuedAt) {
        String cutoff = redis.opsForValue().get(USER_CUTOFF_PREFIX + username);
        return cutoff != null && issuedAt.toEpochMilli() < Long.parseLong(cutoff);
    }
}
