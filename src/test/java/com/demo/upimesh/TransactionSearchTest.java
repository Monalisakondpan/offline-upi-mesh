package com.demo.upimesh;

import com.demo.upimesh.model.MeshPacket;
import com.demo.upimesh.service.DemoService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** GET /api/transactions/search: filters, paging, who sees what, and bad input. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TransactionSearchTest {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private DemoService demo;

    private String alice;
    private int aliceToBob;
    private int bobToAlice;
    private int carolToDave;
    private int aliceRejected;

    @BeforeEach
    void payments() throws Exception {
        alice = bearer("alice", "demo1234");
        aliceToBob = pay("alice@demo", "bob@demo", "3");
        bobToAlice = pay("bob@demo", "alice@demo", "4");
        carolToDave = pay("carol@demo", "dave@demo", "6");
        aliceRejected = pay("alice@demo", "bob@demo", "99999999"); // more than her balance
    }

    @Test
    void aUserFindsOnlyTheirOwnPaymentsNewestFirst() throws Exception {
        mvc.perform(get("/api/transactions/search").header("Authorization", alice))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id", hasItems(aliceToBob, bobToAlice, aliceRejected)))
                .andExpect(jsonPath("$.items[*].id", not(hasItem(carolToDave))))
                .andExpect(jsonPath("$.items[0].id").value(aliceRejected))
                .andExpect(jsonPath("$.items[0].history").doesNotExist())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20));
    }

    @Test
    void filtersByDirectionAndStatus() throws Exception {
        mvc.perform(get("/api/transactions/search?direction=received").header("Authorization", alice))
                .andExpect(jsonPath("$.items[*].receiverVpa", everyItem(is("alice@demo"))))
                .andExpect(jsonPath("$.items[*].id", hasItem(bobToAlice)));
        mvc.perform(get("/api/transactions/search?direction=SENT&status=REJECTED").header("Authorization", alice))
                .andExpect(jsonPath("$.items[*].status", everyItem(is("REJECTED"))))
                .andExpect(jsonPath("$.items[*].senderVpa", everyItem(is("alice@demo"))))
                .andExpect(jsonPath("$.items[*].id", hasItem(aliceRejected)));
        mvc.perform(get("/api/transactions/search?status=SETTLED,FAILED").header("Authorization", alice))
                .andExpect(jsonPath("$.items[*].status", everyItem(is(oneOf("SETTLED", "FAILED")))))
                .andExpect(jsonPath("$.items[*].id", hasItems(aliceToBob, bobToAlice)));
    }

    @Test
    void searchesByUpiIdOrTransactionId() throws Exception {
        mvc.perform(get("/api/transactions/search?q=BOB@").header("Authorization", alice))
                .andExpect(jsonPath("$.items[*].id", hasItems(aliceToBob, bobToAlice)));
        mvc.perform(get("/api/transactions/search?q=" + bobToAlice).header("Authorization", alice))
                .andExpect(jsonPath("$.items[*].id", hasItem(bobToAlice)));
        // Wildcards in the text are matched literally, not as "anything".
        mvc.perform(get("/api/transactions/search?q=%25").header("Authorization", alice))
                .andExpect(jsonPath("$.totalItems").value(0));
        // Searching for Carol's payment id does not reveal it to Alice.
        mvc.perform(get("/api/transactions/search?q=" + carolToDave).header("Authorization", alice))
                .andExpect(jsonPath("$.items[*].id", not(hasItem(carolToDave))));
    }

    @Test
    void pagesThroughResults() throws Exception {
        mvc.perform(get("/api/transactions/search?size=1&page=1").header("Authorization", alice))
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.totalItems", greaterThanOrEqualTo(3)))
                .andExpect(jsonPath("$.totalPages", greaterThanOrEqualTo(3)));
    }

    @Test
    void anAdminSearchesEveryone() throws Exception {
        mvc.perform(get("/api/transactions/search?q=carol").header("Authorization", bearer("admin", "admin1234")))
                .andExpect(jsonPath("$.items[*].id", hasItem(carolToDave)));
    }

    @Test
    void badInputGetsAClearError() throws Exception {
        for (String query : new String[]{"status=PAID", "direction=SIDEWAYS", "size=0", "size=51", "page=-1", "q=" + "x".repeat(101)}) {
            mvc.perform(get("/api/transactions/search?" + query).header("Authorization", alice))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error").value("invalid_filter"));
        }
        mvc.perform(get("/api/transactions/search?page=abc").header("Authorization", alice))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("invalid_parameter"));
        mvc.perform(get("/api/transactions/search")).andExpect(status().isUnauthorized());
    }

    private int pay(String from, String to, String amount) throws Exception {
        MeshPacket packet = demo.createPacket(from, to, new BigDecimal(amount), "1234", 5);
        String body = mvc.perform(post("/api/bridge/ingest").header("Authorization", alice)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(packet)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("transactionId").asInt();
    }

    private String bearer(String username, String password) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).get("accessToken").asText();
    }
}
