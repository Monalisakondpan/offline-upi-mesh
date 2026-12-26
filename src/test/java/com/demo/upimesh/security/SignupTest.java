package com.demo.upimesh.security;

import com.demo.upimesh.jobs.ReconciliationService;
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

/** Self-service sign-up: POST /api/auth/register. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SignupTest {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private BridgeIngestionService bridge;
    @Autowired private DemoService demo;
    @Autowired private ReconciliationService reconciliation;

    @Test
    void signUpOpensAnAccountAndSignsTheUserIn() throws Exception {
        String token = token(register("Priya Sharma", "priya", "secret123", "4321")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("priya"))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.vpa").value("priya@demo")));

        mvc.perform(get("/api/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.account.holderName").value("Priya Sharma"))
                .andExpect(jsonPath("$.account.balance").value(5000.00));

        // The password works for a normal login afterwards.
        login("priya", "secret123").andExpect(status().isOk());
        // The new account is in the payee directory.
        mvc.perform(get("/api/directory").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$[?(@.vpa == 'priya@demo')].holderName").value("Priya Sharma"));
    }

    @Test
    void aNewAccountCanPayWithItsOwnPinAndTheLedgerStillBalances() throws Exception {
        register("Ravi Kumar", "ravi7", "rupee2024", "9876").andExpect(status().isCreated());

        var wrong = bridge.ingest(demo.createPacket("ravi7@demo", "alice@demo", new BigDecimal("10.00"), "1234", 5), "bridge-signup", 1);
        assertEquals(Outcome.REJECTED, wrong.outcome(), "the demo PIN 1234 is not this account's PIN");
        var ok = bridge.ingest(demo.createPacket("ravi7@demo", "alice@demo", new BigDecimal("10.00"), "9876", 5), "bridge-signup", 1);
        assertEquals(Outcome.SETTLED, ok.outcome(), ok.reason());

        // Reconciliation agrees: opening balance 5000 minus the settled 10.
        // (Only this account is checked: ReconciliationTest unbalances another one on purpose.)
        var ravi = reconciliation.run().details().stream()
                .filter(c -> c.vpa().equals("ravi7@demo")).findFirst().orElseThrow();
        assertEquals(true, ravi.ok(), ravi.toString());
        assertEquals(0, new BigDecimal("4990.00").compareTo(ravi.balance()), ravi.toString());
    }

    @Test
    void aTakenUsernameIsRefused() throws Exception {
        register("Someone Else", "alice", "secret123", "4321")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("username_taken"));
        register("Meera Iyer", "meera", "secret123", "4321").andExpect(status().isCreated());
        register("Meera Again", "meera", "other1234", "1111").andExpect(status().isConflict());
        // The first sign-up is untouched.
        login("meera", "secret123").andExpect(status().isOk());
    }

    @Test
    void badInputIsRefusedFieldByField() throws Exception {
        register(" ", "Bad Name!", "short", "12a4")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("validation_failed"))
                .andExpect(jsonPath("$.fields.fullName").exists())
                .andExpect(jsonPath("$.fields.username").exists())
                .andExpect(jsonPath("$.fields.password").exists())
                .andExpect(jsonPath("$.fields.pin").exists());
        register("Arjun Rao", "arjun", "onlyletters", "1234")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.password").exists());
        login("arjun", "onlyletters").andExpect(status().isUnauthorized());
    }

    @Test
    void signUpNeedsNoTokenButGivesNoAdminRights() throws Exception {
        String token = token(register("Kavya Nair", "kavya", "secret123", "4321").andExpect(status().isCreated()));
        mvc.perform(get("/api/accounts").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    private ResultActions register(String fullName, String username, String password, String pin) throws Exception {
        return mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                        "fullName", fullName, "username", username, "password", password, "pin", pin))));
    }

    private ResultActions login(String username, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("username", username, "password", password))));
    }

    private String token(ResultActions result) throws Exception {
        JsonNode body = json.readTree(result.andReturn().getResponse().getContentAsString());
        return body.get("accessToken").asText();
    }
}
