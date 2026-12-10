package com.khunjulwa.lms.controller;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import com.khunjulwa.lms.model.CourseMaterial;
import com.khunjulwa.lms.repository.CourseMaterialRepository;
import com.khunjulwa.lms.service.KmsObjectStorage;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.client.RestClientException;

@RestController
@RequestMapping("/api/course-materials")
@CrossOrigin(origins = "*")
public class CourseMaterialController {

    private static final long MAX_FILE_SIZE = 25L * 1024 * 1024;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "csv",
            "png", "jpg", "jpeg"
    );

    private final CourseMaterialRepository materialRepository;
    private final KmsObjectStorage storageClient;

    public CourseMaterialController(
            CourseMaterialRepository materialRepository,
            KmsObjectStorage storageClient
    ) {
        this.materialRepository = materialRepository;
        this.storageClient = storageClient;
    }

    @GetMapping
    public List<CourseMaterial> getCourseMaterials() {
        return materialRepository.findAll();
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<CourseMaterial> uploadCourseMaterial(
            @RequestParam("title") String title,
            @RequestParam("courseName") String courseName,
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal Jwt jwt
    ) {
        String trimmedTitle = title == null ? "" : title.trim();
        String trimmedCourseName = courseName == null ? "" : courseName.trim();
        if (trimmedTitle.isEmpty() || trimmedTitle.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Title must be between 1 and 120 characters.");
        }
        if (trimmedCourseName.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a course for this material.");
        }
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a course material file.");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Course material files must be 25 MB or smaller.");
        }

        String fileName = safeFileName(file.getOriginalFilename());
        int extensionIndex = fileName.lastIndexOf('.');
        if (extensionIndex < 0
                || !ALLOWED_EXTENSIONS.contains(fileName.substring(extensionIndex + 1).toLowerCase(Locale.ROOT))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use PDF, Office, text, CSV, or image files.");
        }
        if (jwt == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A Supabase access token is required.");
        }

        String extension = fileName.substring(extensionIndex + 1).toLowerCase(Locale.ROOT);
        UUID id = UUID.randomUUID();
        UUID userId = UUID.fromString(jwt.getSubject());
        String storagePath = userId + "/" + courseFolder(trimmedCourseName) + "/" + id + "." + extension;
        CourseMaterial material = materialRepository.insert(
                id,
                userId,
                trimmedCourseName,
                trimmedTitle,
                fileName,
                contentTypeFor(extension),
                file.getSize(),
                storagePath
        );
        try {
            storageClient.upload("course-materials", storagePath, file, jwt.getTokenValue());
        } catch (java.io.IOException | RestClientException exception) {
            try {
                materialRepository.delete(id);
            } catch (RuntimeException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Could not upload this course material to Supabase Storage.",
                    exception
            );
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(material);
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<byte[]> downloadCourseMaterial(
            @PathVariable String id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        UUID materialId;
        try {
            materialId = UUID.fromString(id);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Course material was not found.");
        }
        CourseMaterial material = materialRepository.findById(materialId);
        String storagePath = materialRepository.storagePath(materialId);
        if (material == null || storagePath == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Course material was not found.");
        }
        if (jwt == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A Supabase access token is required.");
        }
        byte[] content = storageClient.download("course-materials", storagePath, jwt.getTokenValue());
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(parseMediaType(material.contentType()));
        headers.setContentDisposition(ContentDisposition.attachment().filename(material.fileName()).build());
        headers.setContentLength(content.length);
        headers.set("X-Content-Type-Options", "nosniff");
        return ResponseEntity.ok().headers(headers).body(content);
    }

    private String safeFileName(String suppliedFileName) {
        String normalized = suppliedFileName == null ? "" : suppliedFileName.replace('\\', '/');
        String fileName = normalized.substring(normalized.lastIndexOf('/') + 1);
        if (fileName.isBlank() || fileName.equals(".") || fileName.equals("..")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a file with a valid name.");
        }
        return fileName;
    }

    private String courseFolder(String courseName) {
        return courseName.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
    }

    private MediaType parseMediaType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        try {
            return MediaType.parseMediaType(contentType);
        } catch (IllegalArgumentException exception) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    private String contentTypeFor(String extension) {
        return switch (extension) {
            case "pdf" -> "application/pdf";
            case "doc" -> "application/msword";
            case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "ppt" -> "application/vnd.ms-powerpoint";
            case "pptx" -> "application/vnd.openxmlformats-officedocument.presentationml.presentation";
            case "xls" -> "application/vnd.ms-excel";
            case "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            case "txt" -> "text/plain";
            case "csv" -> "text/csv";
            case "png" -> "image/png";
            case "jpg", "jpeg" -> "image/jpeg";
            default -> MediaType.APPLICATION_OCTET_STREAM_VALUE;
        };
    }
}
