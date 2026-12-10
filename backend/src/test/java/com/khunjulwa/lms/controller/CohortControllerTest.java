package com.khunjulwa.lms.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class CohortControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void shouldCreateCohortFromApprovedLearnersAndListIt() throws Exception {
        mockMvc.perform(post("/api/cohorts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Cape Town Cohort",
                                  "learnerIds": [1]
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Cape Town Cohort"))
                .andExpect(jsonPath("$.learnerIds[0]").value(1));

        mockMvc.perform(get("/api/cohorts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Cape Town Cohort"));
    }

    @Test
    void shouldRejectLearnersThatAreNotApproved() throws Exception {
        mockMvc.perform(post("/api/cohorts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Pending Cohort",
                                  "learnerIds": [2]
                                }
                                """))
                .andExpect(status().isBadRequest());
    }
}
