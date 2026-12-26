package com.demo.upimesh.service;

import com.demo.upimesh.crypto.HybridCryptoService;
import com.demo.upimesh.model.Account;
import com.demo.upimesh.model.AccountRepository;
import com.demo.upimesh.model.AppUser;
import com.demo.upimesh.model.AppUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

/**
 * Opens a demo bank account and its login in one database transaction.
 *
 * In real UPI the bank opens the account after identity (KYC) checks; here
 * anyone may sign up, get {@code <username>@demo} and a starting balance.
 * The password and the PIN are stored the same way as for the seeded users:
 * BCrypt(password) and BCrypt(SHA-256-hex(PIN)), so payments from a new
 * account go through exactly the same settlement checks.
 */
@Service
public class RegistrationService {

    private static final Logger log = LoggerFactory.getLogger(RegistrationService.class);
    public static final String VPA_SUFFIX = "@demo";

    private final AppUserRepository users;
    private final AccountRepository accounts;
    private final PasswordEncoder passwordEncoder;
    private final SignupProperties props;

    public RegistrationService(AppUserRepository users, AccountRepository accounts,
                               PasswordEncoder passwordEncoder, SignupProperties props) {
        this.users = users;
        this.accounts = accounts;
        this.passwordEncoder = passwordEncoder;
        this.props = props;
    }

    /** Why a sign-up was refused. */
    public static class SignupRefused extends RuntimeException {
        private final String code;

        public SignupRefused(String code, String message) {
            super(message);
            this.code = code;
        }

        public String code() { return code; }
    }

    /**
     * Creates the account and the login. The caller has already validated the
     * formats (see AuthController.RegisterRequest).
     *
     * @throws SignupRefused "signup_closed" or "username_taken"
     */
    @Transactional
    public AppUser register(String fullName, String username, String password, String pin) {
        if (!props.enabled() || users.count() >= props.maxUsers()) {
            throw new SignupRefused("signup_closed", "Sign-up is closed on this server. Use a demo account.");
        }
        String vpa = username + VPA_SUFFIX;
        if (users.findByUsername(username).isPresent() || accounts.existsById(vpa)) {
            throw new SignupRefused("username_taken", "That username is taken. Try another.");
        }
        String pinHash = passwordEncoder.encode(HybridCryptoService.sha256Hex(pin.getBytes(StandardCharsets.UTF_8)));
        try {
            accounts.saveAndFlush(new Account(vpa, fullName, props.startingBalance(), pinHash));
            AppUser user = users.saveAndFlush(AppUser.newUser(username, passwordEncoder.encode(password), vpa));
            log.info("Sign-up: {} ({})", username, vpa);
            return user;
        } catch (DataIntegrityViolationException e) {
            // Two sign-ups for the same name at the same moment: the unique keys decide.
            throw new SignupRefused("username_taken", "That username is taken. Try another.");
        }
    }
}
