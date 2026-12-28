package com.demo.upimesh.service;

import com.demo.upimesh.crypto.HybridCryptoService;
import com.demo.upimesh.model.Account;
import com.demo.upimesh.model.AccountRepository;
import com.demo.upimesh.model.AppUser;
import com.demo.upimesh.model.AppUserRepository;
import com.demo.upimesh.security.SecurityProperties;
import com.demo.upimesh.security.TokenDenylist;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

/**
 * The signed-in user's own settings: change password, change UPI PIN.
 *
 * Both ask for the current secret first, so a session left open on a shared
 * computer is not enough to take over the account. A wrong current PIN counts
 * towards the same lockout as a wrong PIN in a payment.
 */
@Service
public class ProfileService {

    private static final Logger log = LoggerFactory.getLogger(ProfileService.class);

    private final AppUserRepository users;
    private final AccountRepository accounts;
    private final AccountService accountService;
    private final PasswordEncoder passwordEncoder;
    private final TokenDenylist denylist;
    private final SecurityProperties security;
    private final ProfileProperties props;

    public ProfileService(AppUserRepository users, AccountRepository accounts, AccountService accountService,
                          PasswordEncoder passwordEncoder, TokenDenylist denylist,
                          SecurityProperties security, ProfileProperties props) {
        this.users = users;
        this.accounts = accounts;
        this.accountService = accountService;
        this.passwordEncoder = passwordEncoder;
        this.denylist = denylist;
        this.security = security;
        this.props = props;
    }

    /** Why a change was refused; {@code code} goes to the client as "error". */
    public static class ProfileRefused extends RuntimeException {
        private final String code;

        public ProfileRefused(String code, String message) {
            super(message);
            this.code = code;
        }

        public String code() { return code; }
    }

    /** What the profile page shows. */
    public record Profile(String username, String role, String vpa, String holderName,
                          Instant memberSince, boolean canChangeCredentials) {}

    @Transactional(readOnly = true)
    public Profile profile(String username) {
        AppUser user = users.findByUsername(username).orElseThrow();
        String holderName = user.getVpa() == null ? null
                : accounts.findById(user.getVpa()).map(Account::getHolderName).orElse(null);
        return new Profile(user.getUsername(), user.getRole().name(), user.getVpa(), holderName,
                user.getCreatedAt(), !props.isProtected(username));
    }

    /**
     * Sets a new password and signs out every session of this user that started
     * before now. The caller then issues a fresh token for the current session.
     */
    @Transactional
    public AppUser changePassword(String username, String currentPassword, String newPassword) {
        refuseDemoAccount(username);
        AppUser user = users.findByUsername(username).orElseThrow();
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            log.warn("Password change for '{}': wrong current password", username);
            throw new ProfileRefused("wrong_password", "Your current password is not right.");
        }
        if (currentPassword.equals(newPassword)) {
            throw new ProfileRefused("same_password", "Choose a password different from your current one.");
        }
        user.changePassword(passwordEncoder.encode(newPassword));
        Instant now = Instant.now();
        denylist.revokeAllIssuedBefore(username, now, now.plus(security.jwtTtl()));
        log.info("Password changed: {} (other sessions signed out)", username);
        return user;
    }

    /**
     * Sets a new UPI PIN. Locks the account row, like a payment does, so a PIN
     * change and a payment from the same account cannot interleave.
     * Not rolled back on a wrong PIN: the failed attempt must be saved.
     */
    @Transactional(noRollbackFor = ProfileRefused.class)
    public void changePin(String username, String vpa, String currentPin, String newPin) {
        refuseDemoAccount(username);
        if (vpa == null) {
            throw new ProfileRefused("no_account", "This login has no bank account, so it has no UPI PIN.");
        }
        Account account = accounts.lockByVpa(vpa).orElseThrow();
        if (account.isPinLocked()) {
            throw new ProfileRefused("pin_locked",
                    "Your UPI PIN is locked after too many wrong attempts. An administrator can unlock it.");
        }
        if (!passwordEncoder.matches(pinHash(currentPin), account.getPinHash())) {
            account.recordWrongPin(security.maxPinAttempts());
            accountService.evictAfterCommit(vpa);
            log.warn("PIN change for {}: wrong current PIN ({} of {})", vpa,
                    account.getPinFailedAttempts(), security.maxPinAttempts());
            if (account.isPinLocked()) {
                throw new ProfileRefused("pin_locked",
                        "Wrong PIN. Your UPI PIN is now locked; an administrator can unlock it.");
            }
            int left = security.maxPinAttempts() - account.getPinFailedAttempts();
            throw new ProfileRefused("wrong_pin",
                    "Your current UPI PIN is not right. " + left + (left == 1 ? " try" : " tries") + " left before it locks.");
        }
        account.recordCorrectPin();
        if (currentPin.equals(newPin)) {
            throw new ProfileRefused("same_pin", "Choose a PIN different from your current one.");
        }
        account.changePin(passwordEncoder.encode(pinHash(newPin)));
        accountService.evictAfterCommit(vpa);
        log.info("UPI PIN changed: {}", vpa);
    }

    private void refuseDemoAccount(String username) {
        if (props.isProtected(username)) {
            throw new ProfileRefused("demo_account",
                    "This is a shared demo account, so its password and PIN stay as published. Create your own account to try this.");
        }
    }

    /** The PIN is stored as BCrypt(SHA-256-hex(PIN)), the form a phone sends it in. */
    private static String pinHash(String pin) {
        return HybridCryptoService.sha256Hex(pin.getBytes(StandardCharsets.UTF_8));
    }
}
