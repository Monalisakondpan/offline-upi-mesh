package com.demo.upimesh.controller;

import com.demo.upimesh.model.AppUser;
import com.demo.upimesh.model.AppUserRepository;
import com.demo.upimesh.observability.PaymentMetrics;
import com.demo.upimesh.security.JwtService;
import com.demo.upimesh.security.TokenDenylist;
import com.demo.upimesh.service.RegistrationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);

    private final AuthenticationManager authenticationManager;
    private final AppUserRepository users;
    private final JwtService jwtService;
    private final TokenDenylist denylist;
    private final PaymentMetrics metrics;
    private final RegistrationService registration;

    public AuthController(AuthenticationManager authenticationManager, AppUserRepository users,
                          JwtService jwtService, TokenDenylist denylist, PaymentMetrics metrics,
                          RegistrationService registration) {
        this.authenticationManager = authenticationManager;
        this.users = users;
        this.jwtService = jwtService;
        this.denylist = denylist;
        this.metrics = metrics;
        this.registration = registration;
    }

    public record LoginRequest(@NotBlank @Size(max = 50) String username,
                               @NotBlank @Size(max = 100) String password) {}

    /** The same rules as the web app's sign-up form (frontend/src/features/auth/signupRules.ts). */
    public record RegisterRequest(
            @NotNull @Pattern(regexp = "\\S.{0,58}\\S", message = "Enter your name (2 to 60 characters).")
            String fullName,
            @NotNull @Pattern(regexp = "[a-z0-9]{3,20}", message = "Use 3 to 20 lowercase letters or digits.")
            String username,
            @NotNull @Pattern(regexp = "(?=.*[A-Za-z])(?=.*\\d).{8,100}",
                    message = "Use at least 8 characters, with a letter and a number.")
            String password,
            @NotNull @Pattern(regexp = "\\d{4}", message = "The UPI PIN is exactly 4 digits.")
            String pin) {}

    public record LoginResponse(String accessToken, String tokenType, long expiresInSeconds,
                                String username, String role, String vpa) {

        /** The answer to a successful login, sign-up or password change. */
        public static LoginResponse of(AppUser user, JwtService.IssuedToken token) {
            return new LoginResponse(token.value(), "Bearer",
                    Duration.between(Instant.now(), token.expiresAt()).toSeconds(),
                    user.getUsername(), user.getRole().name(), user.getVpa());
        }
    }

    /**
     * Username + password in, signed access token out. Wrong username and wrong
     * password give the same answer, so the endpoint does not reveal which
     * usernames exist.
     */
    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest req) {
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(req.username(), req.password()));
        } catch (AuthenticationException e) {
            log.warn("Failed login for '{}'", req.username());
            metrics.login(false);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "invalid_credentials", "message", "Wrong username or password."));
        }
        AppUser user = users.findByUsername(req.username()).orElseThrow();
        JwtService.IssuedToken token = jwtService.issue(user);
        log.info("Login: {} ({})", user.getUsername(), user.getRole());
        metrics.login(true);
        return ResponseEntity.ok(LoginResponse.of(user, token));
    }

    /**
     * Sign-up: opens {@code <username>@demo} with the demo starting balance and
     * signs the new user in (same answer as login). 409 if the username is
     * taken, 403 if sign-up is closed on this server.
     */
    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest req) {
        AppUser user;
        try {
            user = registration.register(req.fullName().trim(), req.username(), req.password(), req.pin());
        } catch (RegistrationService.SignupRefused e) {
            HttpStatus status = e.code().equals("username_taken") ? HttpStatus.CONFLICT : HttpStatus.FORBIDDEN;
            return ResponseEntity.status(status).body(Map.of("error", e.code(), "message", e.getMessage()));
        }
        JwtService.IssuedToken token = jwtService.issue(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(LoginResponse.of(user, token));
    }

    /** Revokes the token used for this request; it stops working immediately. */
    @PostMapping("/logout")
    public Map<String, String> logout(@AuthenticationPrincipal Jwt jwt) {
        denylist.revoke(jwt.getId(), jwt.getExpiresAt());
        log.info("Logout: {}", jwt.getSubject());
        return Map.of("status", "logged_out");
    }
}
