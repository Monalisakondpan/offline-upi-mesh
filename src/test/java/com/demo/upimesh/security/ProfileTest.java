package com.demo.upimesh.security;

import com.demo.upimesh.service.BridgeIngestionService;
import com.demo.upimesh.service.BridgeIngestionService.Outcome;
import com.demo.upimesh.service.DemoService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** The profile page's API: GET /api/me/profile, POST /api/me/password, POST /api/me/pin. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ProfileTest {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private BridgeIngestionService bridge;
    @Autowired private DemoService demo;

    @Test
    void profileShowsWhoIAmAndWhetherICanChangeMySecrets() throws Exception {
        String own = signUp("Neha Gupta", "neha1", "secret123", "4321");
        mvc.perform(get("/api/me/profile").header("Authorization", "Bearer " + own))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("neha1"))
                .andExpect(jsonPath("$.vpa").value("neha1@demo"))
                .andExpect(jsonPath("$.holderName").value("Neha Gupta"))
                .andExpect(jsonPath("$.memberSince").exists())
                .andExpect(jsonPath("$.canChangeCredentials").value(true));

        String alice = token(login("alice", "demo1234"));
        mvc.perform(get("/api/me/profile").header("Authorization", "Bearer " + alice))
                .andExpect(jsonPath("$.canChangeCredentials").value(false));
    }

    @Test
    void changingThePasswordSignsOutOtherSessionsButKeepsThisOne() throws Exception {
        String first = signUp("Rohan Das", "rohan1", "secret123", "4321");
        String otherDevice = token(login("rohan1", "secret123"));

        String fresh = token(changePassword(first, "secret123", "newpass456")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("rohan1")));

        // Both older sessions are signed out; the token from the answer works.
        me(first).andExpect(status().isUnauthorized());
        me(otherDevice).andExpect(status().isUnauthorized());
        me(fresh).andExpect(status().isOk());
        // Only the new password logs in now.
        login("rohan1", "secret123").andExpect(status().isUnauthorized());
        login("rohan1", "newpass456").andExpect(status().isOk());
    }

    @Test
    void aWrongOrWeakOrUnchangedPasswordIsRefused() throws Exception {
        String t = signUp("Isha Menon", "isha1", "secret123", "4321");
        changePassword(t, "notmine99", "newpass456")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("wrong_password"));
        changePassword(t, "secret123", "short")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.newPassword").exists());
        changePassword(t, "secret123", "secret123")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("same_password"));
        // Nothing changed, and the session still works.
        me(t).andExpect(status().isOk());
        login("isha1", "secret123").andExpect(status().isOk());
    }

    @Test
    void theNewPinIsTheOneThatPays() throws Exception {
        String t = signUp("Arav Shah", "arav1", "secret123", "4321");
        changePin(t, "4321", "8765").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("pin_changed"));

        var old = bridge.ingest(demo.createPacket("arav1@demo", "alice@demo", new BigDecimal("5.00"), "4321", 5), "bridge-profile", 1);
        assertEquals(Outcome.REJECTED, old.outcome(), "the old PIN no longer works");
        var ok = bridge.ingest(demo.createPacket("arav1@demo", "alice@demo", new BigDecimal("5.00"), "8765", 5), "bridge-profile", 1);
        assertEquals(Outcome.SETTLED, ok.outcome(), ok.reason());
    }

    @Test
    void wrongCurrentPinsCountTowardsTheLockout() throws Exception {
        String t = signUp("Diya Bose", "diya1", "secret123", "4321");
        changePin(t, "0000", "8765").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("wrong_pin"))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("2 tries left")));
        changePin(t, "0000", "8765").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("1 try left")));
        changePin(t, "0000", "8765").andExpect(status().isLocked()).andExpect(jsonPath("$.error").value("pin_locked"));
        // Locked: even the right PIN is refused now, and the account shows it.
        changePin(t, "4321", "8765").andExpect(status().isLocked());
        me(t).andExpect(jsonPath("$.account.pinLocked").value(true));
    }

    @Test
    void aRightPinResetsTheWrongPinCount() throws Exception {
        String t = signUp("Kiran Pal", "kiran1", "secret123", "4321");
        changePin(t, "0000", "8765").andExpect(status().isBadRequest());
        changePin(t, "4321", "4321").andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("same_pin"));
        me(t).andExpect(jsonPath("$.account.pinFailedAttempts").value(0));
        changePin(t, "4321", "12a4").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.newPin").exists());
    }

    @Test
    void theSharedDemoAccountsCannotChangeTheirSecrets() throws Exception {
        String alice = token(login("alice", "demo1234"));
        changePassword(alice, "demo1234", "newpass456")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("demo_account"));
        changePin(alice, "1234", "8765")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error").value("demo_account"));
        String admin = token(login("admin", "admin1234"));
        changePassword(admin, "admin1234", "newpass456").andExpect(status().isForbidden());
        login("alice", "demo1234").andExpect(status().isOk());
        me(alice).andExpect(status().isOk());
    }

    @Test
    void profileEndpointsNeedASignedInUser() throws Exception {
        mvc.perform(get("/api/me/profile")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/me/password").contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"x\",\"newPassword\":\"newpass456\"}")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/me/pin").contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPin\":\"1234\",\"newPin\":\"5678\"}")).andExpect(status().isUnauthorized());
    }

    private String signUp(String fullName, String username, String password, String pin) throws Exception {
        return token(mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "fullName", fullName, "username", username, "password", password, "pin", pin))))
                .andExpect(status().isCreated()));
    }

    private ResultActions login(String username, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("username", username, "password", password))));
    }

    private ResultActions me(String token) throws Exception {
        return mvc.perform(get("/api/me").header("Authorization", "Bearer " + token));
    }

    private ResultActions changePassword(String token, String current, String next) throws Exception {
        return mvc.perform(post("/api/me/password").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("currentPassword", current, "newPassword", next))));
    }

    private ResultActions changePin(String token, String current, String next) throws Exception {
        return mvc.perform(post("/api/me/pin").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("currentPin", current, "newPin", next))));
    }

    private String token(ResultActions result) throws Exception {
        JsonNode body = json.readTree(result.andReturn().getResponse().getContentAsString());
        return body.get("accessToken").asText();
    }
}
