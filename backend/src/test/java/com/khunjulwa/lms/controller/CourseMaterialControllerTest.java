package com.khunjulwa.lms.controller;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class CourseMaterialControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void shouldPersistCourseMaterialMetadataAndFile() throws Exception {
        UUID userId = UUID.fromString("00000000-0000-0000-0000-000000000124");
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "handbook.pdf",
                MediaType.APPLICATION_PDF_VALUE,
                "course material".getBytes()
        );

        String created = mockMvc.perform(multipart("/api/course-materials")
                        .file(file)
                        .param("title", "Safety handbook")
                        .param("courseName", "Software Development")
                        .with(jwt().jwt(token -> token.subject(userId.toString()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Safety handbook"))
                .andExpect(jsonPath("$.fileName").value("handbook.pdf"))
                .andReturn()
                .getResponse()
                .getContentAsString();
        String materialId = new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(created)
                .get("id")
                .asText();

        mockMvc.perform(get("/api/course-materials/{id}/download", materialId)
                        .with(jwt().jwt(token -> token.subject(userId.toString()))))
                .andExpect(status().isOk())
                .andExpect(content().bytes("course material".getBytes()));
    }
}
