package com.khunjulwa.lms.service;

import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
@Profile("!test")
public class SupabaseFacilitatorAccountProvisioner implements FacilitatorAccountProvisioner {

    private final RestClient restClient;
    private final String serviceRoleKey;

    public SupabaseFacilitatorAccountProvisioner(
            RestClient.Builder restClientBuilder,
            @Value("${SUPABASE_URL}") String supabaseUrl,
            @Value("${SUPABASE_SERVICE_ROLE_KEY:}") String serviceRoleKey
    ) {
        this.restClient = restClientBuilder.baseUrl(supabaseUrl).build();
        this.serviceRoleKey = serviceRoleKey;
    }

    @Override
    public UUID createFacilitatorAccount(String email, String password, String fullName) {
        requireServiceKey();
        JsonNode user = restClient.post()
                .uri("/auth/v1/admin/users")
                .headers(this::addAdminHeaders)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of(
                        "email", email,
                        "password", password,
                        "email_confirm", true,
                        "user_metadata", Map.of("full_name", fullName)
                ))
                .retrieve()
                .body(JsonNode.class);
        if (user == null || !user.hasNonNull("id")) {
            throw new IllegalStateException("Supabase Auth did not return a facilitator user id.");
        }

        UUID userId = UUID.fromString(user.get("id").asText());
        try {
            restClient.patch()
                    .uri("/rest/v1/user_profiles?id=eq.{id}", userId)
                    .headers(this::addAdminHeaders)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("role", "facilitator", "display_name", fullName))
                    .retrieve()
                    .toBodilessEntity();
            return userId;
        } catch (RuntimeException exception) {
            try {
                deleteAccount(userId);
            } catch (RuntimeException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw exception;
        }
    }

    @Override
    public void deleteAccount(UUID userId) {
        requireServiceKey();
        restClient.delete()
                .uri("/auth/v1/admin/users/{id}", userId)
                .headers(this::addAdminHeaders)
                .retrieve()
                .toBodilessEntity();
    }

    private void addAdminHeaders(HttpHeaders headers) {
        headers.set("apikey", serviceRoleKey);
        headers.setBearerAuth(serviceRoleKey);
    }

    private void requireServiceKey() {
        if (serviceRoleKey == null || serviceRoleKey.isBlank()) {
            throw new IllegalStateException(
                    "SUPABASE_SERVICE_ROLE_KEY is required for facilitator account provisioning."
            );
        }
    }
}
