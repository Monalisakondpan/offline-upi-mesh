package com.demo.upimesh.service;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.math.BigDecimal;

/**
 * Self-service sign-up (POST /api/auth/register).
 *
 * @param enabled         turn sign-up off entirely
 * @param startingBalance demo money every new account opens with
 * @param maxUsers        stop accepting sign-ups once this many logins exist, so a
 *                        public demo cannot be filled with throwaway accounts
 */
@ConfigurationProperties(prefix = "upi.signup")
public record SignupProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("5000.00") BigDecimal startingBalance,
        @DefaultValue("500") int maxUsers) {
}
