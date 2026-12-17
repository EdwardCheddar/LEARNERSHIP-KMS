package com.khunjulwa.lms.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.hamcrest.Matchers.hasSize;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class FacilitatorControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void shouldLoadFacilitatorTasks() throws Exception {
        mockMvc.perform(get("/api/facilitators/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].title").value("Review learner submissions"));
    }

    @Test
    void shouldExposeFacilitatorAssignedCourses() throws Exception {
        mockMvc.perform(get("/api/facilitators/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedCourses[0]").value("Software Development"));
    }

    @Test
    void shouldOnboardFacilitatorWithAssignedCourses() throws Exception {
        mockMvc.perform(post("/api/facilitators")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "New Facilitator",
                                  "email": "new.facilitator@example.invalid",
                                  "password": "ValidPassword123!",
                                  "assignedCourses": ["Data Analytics", "Project Management"]
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fullName").value("New Facilitator"))
                .andExpect(jsonPath("$.role").value("Facilitator"))
                .andExpect(jsonPath("$.assignedCourses.length()").value(2))
                .andExpect(jsonPath("$.assignedCourses[0]").value("Data Analytics"))
                .andExpect(jsonPath("$.tasks[1].description").value("Data Analytics, Project Management · 09:00"))
                .andExpect(jsonPath("$.tasks[?(@.title == 'Schedule learner check-ins')]", hasSize(0)))
                .andExpect(jsonPath("$.id").value(2));

        mockMvc.perform(get("/api/facilitators"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));

        mockMvc.perform(get("/api/facilitators/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Demo Facilitator"));
    }

    @Test
    void shouldRejectFacilitatorWithoutAssignedCourses() throws Exception {
        mockMvc.perform(post("/api/facilitators")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Unassigned Facilitator",
                                  "email": "unassigned@example.invalid",
                                  "assignedCourses": []
                                }
                                """))
                .andExpect(status().isBadRequest());
    }

    @SuppressWarnings("null")
    @Test
    void shouldUpdateTaskStatus() throws Exception {
        mockMvc.perform(patch("/api/facilitators/1/tasks/1/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"Completed\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("Completed"));

        mockMvc.perform(get("/api/facilitators/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tasks[0].status").value("Completed"));
    }
}
