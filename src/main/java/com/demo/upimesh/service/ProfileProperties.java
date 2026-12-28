package com.demo.upimesh.service;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.util.Set;

/**
 * Profile settings (POST /api/me/password, /api/me/pin).
 *
 * @param protectedUsers logins whose password and PIN cannot be changed: the
 *                       shared demo accounts, so their published passwords
 *                       keep working for everyone who tries the demo
 */
@ConfigurationProperties(prefix = "upi.profile")
public record ProfileProperties(
        @DefaultValue({"alice", "bob", "carol", "dave", "admin"}) Set<String> protectedUsers) {

    public boolean isProtected(String username) {
        return protectedUsers.contains(username);
    }
}
