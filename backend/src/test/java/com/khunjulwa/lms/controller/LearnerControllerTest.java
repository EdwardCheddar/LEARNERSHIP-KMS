package com.khunjulwa.lms.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.hamcrest.Matchers.nullValue;
import static org.hamcrest.Matchers.hasSize;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.khunjulwa.lms.model.Learner;

@SpringBootTest
@AutoConfigureMockMvc
class LearnerControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void shouldCreateLearnerApplicationAsPending() throws Exception {
        Learner newLearner = new Learner(
                null,
                "Demo Learner",
                "learner@example.invalid",
                "TEST-ID-101",
                "TEST-PHONE",
                "2000-01-01",
                "Test Address",
                "Johannesburg",
                "Diploma",
                "Employed",
                "Digital Skills",
                "Demo Emergency Contact",
                "TEST-PHONE",
                "Data Analytics",
                "Pending"
        );

        mockMvc.perform(post("/api/learners")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(newLearner)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("Pending"))
                .andExpect(jsonPath("$.city").value("Johannesburg"));
    }

    @Test
    void shouldCompleteTriggerCreatedLearnerWithAllApplicationDetails() throws Exception {
        String userId = "00000000-0000-0000-0000-000000000321";
        jdbcTemplate.update("""
                insert into learners (user_id, full_name, email, status)
                values (?, ?, ?, 'Pending')
                """, java.util.UUID.fromString(userId), "Complete Demo Learner", "complete@example.invalid");

        Learner application = new Learner(
                null,
                "Complete Demo Learner",
                "complete@example.invalid",
                "TEST-ID-321",
                "0712345678",
                "1995-06-15",
                "321 Test Street",
                "Johannesburg",
                "National Diploma",
                "Employed",
                "Demo Employer",
                "Emergency Contact",
                "0798765432",
                "Software Development",
                "Pending"
        );

        mockMvc.perform(post("/api/learners")
                        .with(jwt().jwt(token -> token.subject(userId)))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(application)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.idNumber").value("TEST-ID-321"))
                .andExpect(jsonPath("$.phoneNumber").value("0712345678"))
                .andExpect(jsonPath("$.dateOfBirth").value("1995-06-15"))
                .andExpect(jsonPath("$.address").value("321 Test Street"))
                .andExpect(jsonPath("$.city").value("Johannesburg"))
                .andExpect(jsonPath("$.highestQualification").value("National Diploma"))
                .andExpect(jsonPath("$.employmentStatus").value("Employed"))
                .andExpect(jsonPath("$.employerName").value("Demo Employer"))
                .andExpect(jsonPath("$.emergencyContactName").value("Emergency Contact"))
                .andExpect(jsonPath("$.emergencyContactPhone").value("0798765432"))
                .andExpect(jsonPath("$.learnershipProgram").value("Software Development"));
    }

    @Test
    void shouldRequireCityWhenCreatingLearner() throws Exception {
        mockMvc.perform(post("/api/learners")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Learner Without City",
                                  "email": "no-city@example.invalid"
                                }
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void shouldPreserveNullOptionalLearnerDetails() throws Exception {
        mockMvc.perform(post("/api/learners")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "city": "Cape Town"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value(nullValue()))
                .andExpect(jsonPath("$.phoneNumber").value(nullValue()))
                .andExpect(jsonPath("$.address").value(nullValue()))
                .andExpect(jsonPath("$.status").value("Pending"));
    }

    @Test
    void shouldSaveAndServeDocumentsSubmittedWithLearnerApplication() throws Exception {
        Learner application = new Learner(
                null,
                "Documented Learner",
                "documents@example.invalid",
                "TEST-ID-104",
                "TEST-PHONE",
                "2000-01-01",
                "Test Address",
                "Cape Town",
                "Matric",
                "Unemployed",
                "",
                "",
                "",
                "Data Analytics",
                "Pending"
        );
        MockMultipartFile applicationPart = new MockMultipartFile(
                "application",
                "",
                MediaType.APPLICATION_JSON_VALUE,
                objectMapper.writeValueAsBytes(application)
        );
        MockMultipartFile idDocument = new MockMultipartFile(
                "idDocument",
                "identity.pdf",
                MediaType.APPLICATION_PDF_VALUE,
                "test document".getBytes()
        );

        String created = mockMvc.perform(multipart("/api/learners")
                        .file(applicationPart)
                        .file(idDocument)
                        .with(jwt().jwt(token -> token.subject("00000000-0000-0000-0000-000000000123"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.documents[0].type").value("ID document"))
                .andExpect(jsonPath("$.documents[0].fileName").value("identity.pdf"))
                .andReturn()
                .getResponse()
                .getContentAsString();
        Learner learner = objectMapper.readValue(created, Learner.class);
        String documentId = learner.documents().get(0).id();

        String directoryResponse = mockMvc.perform(get("/api/learners")
                        .with(jwt().jwt(token -> token.subject("00000000-0000-0000-0000-000000000123"))))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        boolean documentListed = false;
        for (com.fasterxml.jackson.databind.JsonNode listedLearner : objectMapper.readTree(directoryResponse)) {
            if (listedLearner.path("id").asLong() == learner.id()) {
                documentListed = listedLearner.path("documents").findValuesAsText("id").contains(documentId)
                        && listedLearner.path("documents").path(0).path("type").asText().equals("ID document");
                break;
            }
        }
        org.junit.jupiter.api.Assertions.assertTrue(
                documentListed,
                "The learner directory response should include the submitted document."
        );

        mockMvc.perform(get("/api/learners/{learnerId}/documents/{documentId}", learner.id(), documentId)
                        .with(jwt().jwt(token -> token.subject("00000000-0000-0000-0000-000000000123"))))
                .andExpect(status().isOk())
                .andExpect(content().bytes("test document".getBytes()));

        mockMvc.perform(patch("/api/learners/{id}/status", learner.id())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"Approved\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documents[0].id").value(documentId));

        mockMvc.perform(delete("/api/learners/{id}", learner.id())
                        .with(jwt().jwt(token -> token.subject("00000000-0000-0000-0000-000000000123"))))
                .andExpect(status().isNoContent());

        Integer remainingApprovedCount = jdbcTemplate.queryForObject(
                "select count(*) from approved_learners where learner_id = ?",
                Integer.class,
                learner.id()
        );
        org.junit.jupiter.api.Assertions.assertEquals(0, remainingApprovedCount);
    }

    @Test
    void shouldUpdateLearnerStatusToApproved() throws Exception {
        Learner newLearner = new Learner(
                null,
                "Approved Demo Learner",
                "approved@example.invalid",
                "TEST-ID-102",
                "TEST-PHONE",
                "2000-01-01",
                "Test Address",
                "Durban",
                "Certificate",
                "Unemployed",
                "",
                "Demo Emergency Contact",
                "TEST-PHONE",
                "Software Development",
                "Pending"
        );

        String created = mockMvc.perform(post("/api/learners")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(newLearner)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        Learner learner = objectMapper.readValue(created, Learner.class);

        mockMvc.perform(patch("/api/learners/{id}/status", learner.id())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"Approved\"}")
                        .with(jwt().jwt(token -> token.subject("00000000-0000-0000-0000-000000000999"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("Approved"));

        Integer approvedCount = jdbcTemplate.queryForObject(
                "select count(*) from approved_learners where learner_id = ?",
                Integer.class,
                learner.id()
        );
        org.junit.jupiter.api.Assertions.assertEquals(1, approvedCount);

        mockMvc.perform(patch("/api/learners/{id}/status", learner.id())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"Declined\"}")
                        .with(jwt().jwt(token -> token.subject("00000000-0000-0000-0000-000000000999"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("Declined"));

        Integer removedApprovedCount = jdbcTemplate.queryForObject(
                "select count(*) from approved_learners where learner_id = ?",
                Integer.class,
                learner.id()
        );
        org.junit.jupiter.api.Assertions.assertEquals(0, removedApprovedCount);
    }

    @Test
    void shouldReturnExistingApprovedLearnersSeparately() throws Exception {
        mockMvc.perform(get("/api/approved-learners"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].status").value("Approved"))
                .andExpect(jsonPath("$[1].status").value("Approved"));
    }

    @Test
    void shouldLoadSelectedLearnerDetails() throws Exception {
        Learner newLearner = new Learner(
                null,
                "Selected Demo Learner",
                "selected@example.invalid",
                "TEST-ID-103",
                "TEST-PHONE",
                "2000-01-01",
                "Test Address",
                "Pretoria",
                "Diploma",
                "Student",
                "",
                "Demo Emergency Contact",
                "TEST-PHONE",
                "Project Management",
                "Pending"
        );

        String created = mockMvc.perform(post("/api/learners")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(newLearner)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();

        Learner learner = objectMapper.readValue(created, Learner.class);

        mockMvc.perform(get("/api/learners/{id}", learner.id()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Selected Demo Learner"));
    }
}
