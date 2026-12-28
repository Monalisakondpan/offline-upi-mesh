package com.demo.upimesh.security;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
@ConditionalOnProperty(name = "upi.mesh.store", havingValue = "memory", matchIfMissing = true)
public class InMemoryTokenDenylist implements TokenDenylist {

    private final Map<String, Instant> revoked = new ConcurrentHashMap<>();
    private record Cutoff(Instant cutoff, Instant keepUntil) {}
    private final Map<String, Cutoff> userCutoffs = new ConcurrentHashMap<>();

    @Override
    public void revoke(String tokenId, Instant expiresAt) {
        revoked.entrySet().removeIf(e -> e.getValue().isBefore(Instant.now()));
        revoked.put(tokenId, expiresAt);
    }

    @Override
    public boolean isRevoked(String tokenId) {
        Instant until = revoked.get(tokenId);
        return until != null && until.isAfter(Instant.now());
    }

    @Override
    public void revokeAllIssuedBefore(String username, Instant cutoff, Instant keepUntil) {
        userCutoffs.entrySet().removeIf(e -> e.getValue().keepUntil().isBefore(Instant.now()));
        userCutoffs.put(username, new Cutoff(cutoff, keepUntil));
    }

    @Override
    public boolean isRevokedForUser(String username, Instant issuedAt) {
        Cutoff c = userCutoffs.get(username);
        return c != null && c.keepUntil().isAfter(Instant.now()) && issuedAt.isBefore(c.cutoff());
    }
}
