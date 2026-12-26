package com.demo.upimesh.security;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** With sign-up turned off, the endpoint answers 403 and creates nothing. */
@SpringBootTest(properties = "upi.signup.enabled=false")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SignupClosedTest {

    @Autowired private MockMvc mvc;

    @Test
    void signUpIsRefusedWhenTurnedOff() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Closed Case\",\"username\":\"closed1\",\"password\":\"secret123\",\"pin\":\"4321\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("signup_closed"));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"closed1\",\"password\":\"secret123\"}"))
                .andExpect(status().isUnauthorized());
    }
}
