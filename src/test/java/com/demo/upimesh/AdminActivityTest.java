package com.demo.upimesh;

import com.demo.upimesh.model.MeshPacket;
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

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** GET /api/admin/activity: finished payments per minute, for the admin chart. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminActivityTest {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private DemoService demo;

    @Test
    void countsFinishedPaymentsPerMinuteWithoutGaps() throws Exception {
        String admin = bearer("admin", "admin1234");
        JsonNode before = lastMinute(admin);
        String alice = bearer("alice", "demo1234");
        pay(alice, "alice@demo", "bob@demo", "2.50");
        pay(alice, "alice@demo", "bob@demo", "99999999"); // more than her balance: rejected

        String body = mvc.perform(get("/api/admin/activity?minutes=10").header("Authorization", admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode buckets = json.readTree(body);
        assertEquals(10, buckets.size(), "one bucket per minute, empty ones included");
        Instant first = Instant.parse(buckets.get(0).get("minute").asText());
        Instant last = Instant.parse(buckets.get(9).get("minute").asText());
        assertEquals(9, ChronoUnit.MINUTES.between(first, last));

        JsonNode now = buckets.get(9);
        // The minute may have turned between the two reads; then "before" is the previous minute.
        boolean sameMinute = now.get("minute").asText().equals(before.get("minute").asText());
        long settledBefore = sameMinute ? before.get("settled").asLong() : 0;
        long rejectedBefore = sameMinute ? before.get("rejected").asLong() : 0;
        assertTrue(now.get("settled").asLong() >= settledBefore + 1);
        assertTrue(now.get("rejected").asLong() >= rejectedBefore + 1);
        assertTrue(now.get("settledAmount").decimalValue().compareTo(new BigDecimal("2.50")) >= 0);
    }

    @Test
    void onlyForAdminsAndWithinLimits() throws Exception {
        mvc.perform(get("/api/admin/activity").header("Authorization", bearer("alice", "demo1234")))
                .andExpect(status().isForbidden());
        String admin = bearer("admin", "admin1234");
        mvc.perform(get("/api/admin/activity?minutes=4").header("Authorization", admin))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("invalid_parameter"));
        mvc.perform(get("/api/admin/activity?minutes=181").header("Authorization", admin))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/activity").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(60));
    }

    private JsonNode lastMinute(String admin) throws Exception {
        String body = mvc.perform(get("/api/admin/activity?minutes=5").header("Authorization", admin))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get(4);
    }

    private void pay(String token, String from, String to, String amount) throws Exception {
        MeshPacket packet = demo.createPacket(from, to, new BigDecimal(amount), "1234", 5);
        mvc.perform(post("/api/bridge/ingest").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(packet)))
                .andExpect(status().isOk());
    }

    private String bearer(String username, String password) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).get("accessToken").asText();
    }
}
