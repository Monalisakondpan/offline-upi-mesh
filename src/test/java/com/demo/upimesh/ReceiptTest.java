package com.demo.upimesh;

import com.demo.upimesh.service.BridgeIngestionService;
import com.demo.upimesh.service.BridgeIngestionService.Outcome;
import com.demo.upimesh.service.DemoService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.openpdf.text.pdf.PdfReader;
import org.openpdf.text.pdf.parser.PdfTextExtractor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** GET /api/transactions/{id}/receipt: a PDF, only for the payer, the payee and the admin. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ReceiptTest {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private BridgeIngestionService bridge;
    @Autowired private DemoService demo;

    @Test
    void payerGetsAPdfReceiptWithThePaymentDetails() throws Exception {
        signUp("Receipt Payer", "rcpt2");
        long id = settle("rcpt2@demo", "carol@demo", "1250.00", "4321");

        MvcResult res = mvc.perform(get("/api/transactions/" + id + "/receipt").header("Authorization", bearer("rcpt2", "secret123")))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"upi-receipt-" + id + ".pdf\""))
                .andReturn();

        byte[] pdf = res.getResponse().getContentAsByteArray();
        assertEquals("%PDF", new String(pdf, 0, 4));
        String text = new PdfTextExtractor(new PdfReader(pdf)).getTextFromPage(1);
        assertTrue(text.contains("Payment receipt"), text);
        assertTrue(text.contains("INR 1,250.00"), text);
        assertTrue(text.contains("#" + id), text);
        assertTrue(text.contains("SETTLED"), text);
        assertTrue(text.contains("Receipt Payer") && text.contains("rcpt2@demo") && text.contains("carol@demo"), text);
        assertTrue(text.contains("No real money moved"), text);
    }

    @Test
    void payeeAndAdminCanDownloadItButNobodyElse() throws Exception {
        long id = settle("bob@demo", "carol@demo", "3.00", "1234");
        String url = "/api/transactions/" + id + "/receipt";
        mvc.perform(get(url).header("Authorization", bearer("carol", "demo1234"))).andExpect(status().isOk());
        mvc.perform(get(url).header("Authorization", bearer("admin", "admin1234"))).andExpect(status().isOk());
        // Someone else's payment looks the same as a missing one.
        mvc.perform(get(url).header("Authorization", bearer("dave", "demo1234"))).andExpect(status().isNotFound());
        mvc.perform(get("/api/transactions/999999/receipt").header("Authorization", bearer("bob", "demo1234")))
                .andExpect(status().isNotFound());
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
    }

    @Test
    void aRefusedPaymentStillHasAReceiptThatSaysSo() throws Exception {
        // Its own account, so the wrong PIN does not count against a shared demo user.
        signUp("Receipt Tester", "rcpt1");
        var r = bridge.ingest(demo.createPacket("rcpt1@demo", "carol@demo", new BigDecimal("2.00"), "0000", 5), "bridge-receipt", 2);
        assertEquals(Outcome.REJECTED, r.outcome());
        byte[] pdf = mvc.perform(get("/api/transactions/" + r.transactionId() + "/receipt")
                        .header("Authorization", bearer("rcpt1", "secret123")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        String text = new PdfTextExtractor(new PdfReader(pdf)).getTextFromPage(1);
        assertTrue(text.contains("Refused by the bank") && text.contains("REJECTED"), text);
        assertTrue(text.contains("2 hops"), text);
    }

    /** A new account with password secret123, PIN 4321 and the ₹5,000 starting balance. */
    private void signUp(String fullName, String username) throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "fullName", fullName, "username", username, "password", "secret123", "pin", "4321"))))
                .andExpect(status().isCreated());
    }

    private long settle(String from, String to, String amount, String pin) throws Exception {
        var r = bridge.ingest(demo.createPacket(from, to, new BigDecimal(amount), pin, 5), "bridge-receipt", 1);
        assertEquals(Outcome.SETTLED, r.outcome(), r.reason());
        return r.transactionId();
    }

    private String bearer(String username, String password) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("username", username, "password", password))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(body).get("accessToken").asText();
    }
}
