package com.demo.upimesh.security;

import java.time.Instant;

/**
 * Revoked access tokens.
 *
 * JWTs are self-contained: the server does not store them, so it cannot
 * "delete" one on logout. Instead the token's unique id (jti) is put on a
 * denylist until the moment the token would have expired anyway; after that
 * the expiry check rejects it and the entry can disappear.
 *
 * Changing the password signs out every other session of that user too: the
 * server remembers "tokens of this user issued before time T are no longer
 * valid", again only for as long as such a token could still be unexpired.
 */
public interface TokenDenylist {

    void revoke(String tokenId, Instant expiresAt);

    boolean isRevoked(String tokenId);

    /**
     * Every token of {@code username} issued before {@code cutoff} stops working.
     * The rule is kept until {@code keepUntil} (cutoff + token lifetime).
     */
    void revokeAllIssuedBefore(String username, Instant cutoff, Instant keepUntil);

    /** True if {@code username} revoked all tokens issued before a time later than {@code issuedAt}. */
    boolean isRevokedForUser(String username, Instant issuedAt);
}
