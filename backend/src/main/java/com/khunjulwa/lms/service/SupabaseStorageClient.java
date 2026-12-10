package com.khunjulwa.lms.service;

import java.net.URI;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("!test")
public class SupabaseStorageClient implements KmsObjectStorage {

    private final RestClient restClient;
    private final String supabaseUrl;
    private final String publishableKey;

    public SupabaseStorageClient(
            RestClient.Builder restClientBuilder,
            @Value("${SUPABASE_URL}") String supabaseUrl,
            @Value("${SUPABASE_PUBLISHABLE_KEY:}") String publishableKey
    ) {
        this.restClient = restClientBuilder.baseUrl(supabaseUrl).build();
        this.supabaseUrl = supabaseUrl;
        this.publishableKey = publishableKey;
    }

    @Override
    public void upload(String bucket, String path, MultipartFile file, String accessToken) throws java.io.IOException {
        validateConfiguration(accessToken);
        restClient.post()
                .uri(objectUri(bucket, path))
                .headers(headers -> addUserHeaders(headers, accessToken))
                .contentType(mediaType(file.getContentType()))
                .header("x-upsert", "false")
                .body(file.getBytes())
                .retrieve()
                .toBodilessEntity();
    }

    @Override
    public byte[] download(String bucket, String path, String accessToken) {
        validateConfiguration(accessToken);
        byte[] content = restClient.get()
                .uri(authenticatedObjectUri(bucket, path))
                .headers(headers -> addUserHeaders(headers, accessToken))
                .retrieve()
                .body(byte[].class);
        if (content == null) {
            throw new IllegalStateException("Supabase Storage returned an empty response.");
        }
        return content;
    }

    @Override
    public void delete(String bucket, String path, String accessToken) {
        validateConfiguration(accessToken);
        restClient.delete()
                .uri(objectUri(bucket, path))
                .headers(headers -> addUserHeaders(headers, accessToken))
                .retrieve()
                .toBodilessEntity();
    }

    private URI objectUri(String bucket, String path) {
        return storageUri("/storage/v1/object/" + bucket + "/", path);
    }

    private URI authenticatedObjectUri(String bucket, String path) {
        return storageUri("/storage/v1/object/authenticated/" + bucket + "/", path);
    }

    private URI storageUri(String prefix, String path) {
        return UriComponentsBuilder.fromUriString(supabaseUrl)
                .path(prefix)
                .path(path)
                .build()
                .encode()
                .toUri();
    }

    private void addUserHeaders(HttpHeaders headers, String accessToken) {
        headers.set("apikey", publishableKey);
        headers.setBearerAuth(accessToken);
    }

    private void validateConfiguration(String accessToken) {
        if (publishableKey == null || publishableKey.isBlank()) {
            throw new IllegalStateException("SUPABASE_PUBLISHABLE_KEY must be configured for Supabase Storage.");
        }
        if (accessToken == null || accessToken.isBlank()) {
            throw new IllegalStateException("A Supabase access token is required for file storage.");
        }
    }

    private MediaType mediaType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        try {
            return MediaType.parseMediaType(contentType);
        } catch (IllegalArgumentException exception) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }
}
