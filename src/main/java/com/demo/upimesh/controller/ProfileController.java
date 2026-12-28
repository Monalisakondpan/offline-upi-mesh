package com.demo.upimesh.controller;

import com.demo.upimesh.model.AppUser;
import com.demo.upimesh.security.CurrentUser;
import com.demo.upimesh.security.JwtService;
import com.demo.upimesh.service.ProfileService;
import com.demo.upimesh.service.ProfileService.ProfileRefused;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** The signed-in user's profile page: who am I, change password, change UPI PIN. */
@RestController
@RequestMapping("/api/me")
public class ProfileController {

    private final ProfileService profiles;
    private final JwtService jwtService;

    public ProfileController(ProfileService profiles, JwtService jwtService) {
        this.profiles = profiles;
        this.jwtService = jwtService;
    }

    /** The new password follows the sign-up rules (AuthController.RegisterRequest). */
    public record ChangePasswordRequest(
            @NotBlank @Size(max = 100) String currentPassword,
            @NotNull @Pattern(regexp = "(?=.*[A-Za-z])(?=.*\\d).{8,100}",
                    message = "Use at least 8 characters, with a letter and a number.")
            String newPassword) {}

    public record ChangePinRequest(
            @NotNull @Pattern(regexp = "\\d{4,6}", message = "Enter your current UPI PIN.") String currentPin,
            @NotNull @Pattern(regexp = "\\d{4}", message = "The new UPI PIN is exactly 4 digits.") String newPin) {}

    @GetMapping("/profile")
    public ProfileService.Profile profile(@AuthenticationPrincipal Jwt jwt) {
        return profiles.profile(jwt.getSubject());
    }

    /**
     * Changes the password and signs out the user's other sessions. Returns a new
     * token (same shape as login) so this browser stays signed in.
     */
    @PostMapping("/password")
    public ResponseEntity<?> changePassword(@Valid @RequestBody ChangePasswordRequest req,
                                            @AuthenticationPrincipal Jwt jwt) {
        AppUser user;
        try {
            user = profiles.changePassword(jwt.getSubject(), req.currentPassword(), req.newPassword());
        } catch (ProfileRefused e) {
            return refused(e);
        }
        return ResponseEntity.ok(AuthController.LoginResponse.of(user, jwtService.issue(user)));
    }

    @PostMapping("/pin")
    public ResponseEntity<?> changePin(@Valid @RequestBody ChangePinRequest req, @AuthenticationPrincipal Jwt jwt) {
        CurrentUser me = CurrentUser.from(jwt);
        try {
            profiles.changePin(me.username(), me.vpa(), req.currentPin(), req.newPin());
        } catch (ProfileRefused e) {
            return refused(e);
        }
        return ResponseEntity.ok(Map.of("status", "pin_changed"));
    }

    /** 403 for a demo account, 423 for a locked PIN, 400 for a wrong or unchanged secret. */
    private static ResponseEntity<Map<String, String>> refused(ProfileRefused e) {
        HttpStatus status = switch (e.code()) {
            case "demo_account" -> HttpStatus.FORBIDDEN;
            case "pin_locked" -> HttpStatus.LOCKED;
            default -> HttpStatus.BAD_REQUEST;
        };
        return ResponseEntity.status(status).body(Map.of("error", e.code(), "message", e.getMessage()));
    }
}
