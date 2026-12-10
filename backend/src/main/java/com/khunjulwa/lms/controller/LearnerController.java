package com.khunjulwa.lms.controller;

import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import com.khunjulwa.lms.repository.LearnerRepository;
import com.khunjulwa.lms.service.KmsObjectStorage;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import com.khunjulwa.lms.model.Learner;
import com.khunjulwa.lms.model.LearnerDocument;

@RestController
@RequestMapping("/api/learners")
@CrossOrigin(origins = "*")
public class LearnerController {

    private static final long MAX_DOCUMENT_SIZE = 25L * 1024 * 1024;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("pdf", "png", "jpg", "jpeg", "gif", "webp");
    private static final List<String> DOCUMENT_TYPES = List.of("ID document", "Matric certificate", "Proof of address");

    private final LearnerRepository learnerRepository;
    private final KmsObjectStorage storageClient;

    public LearnerController(LearnerRepository learnerRepository, KmsObjectStorage storageClient) {
        this.learnerRepository = learnerRepository;
        this.storageClient = storageClient;
    }

    @GetMapping
    public List<Learner> getAllLearners() {
        return learnerRepository.findAll();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Learner> getLearner(@PathVariable Long id) {
        if (id == null) {
            return ResponseEntity.notFound().build();
        }
        Learner learner = learnerRepository.findById(id);
        return learner == null
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(learner);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Learner> createLearner(
            @RequestBody Learner learner,
            @AuthenticationPrincipal Jwt jwt
    ) {
        if (learner == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide learner details.");
        }
        validateCity(learner.city());
        Learner newLearner = new Learner(
                null,
                learner.fullName(),
                learner.email(),
                learner.idNumber(),
                learner.phoneNumber(),
                learner.dateOfBirth(),
                learner.address(),
                learner.city().trim(),
                learner.highestQualification(),
                learner.employmentStatus(),
                learner.employerName(),
                learner.emergencyContactName(),
                learner.emergencyContactPhone(),
                learner.learnershipProgram(),
                "Pending",
                List.of()
        );
        Learner createdLearner = learnerRepository.insert(newLearner, userId(jwt));
        return ResponseEntity.status(HttpStatus.CREATED).body(createdLearner);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Learner> submitLearnerApplication(
            @RequestPart("application") Learner application,
            @RequestPart(value = "idDocument", required = false) MultipartFile idDocument,
            @RequestPart(value = "matricCertificate", required = false) MultipartFile matricCertificate,
            @RequestPart(value = "proofOfAddress", required = false) MultipartFile proofOfAddress,
            @AuthenticationPrincipal Jwt jwt
    ) {
        if (application == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide learner application details.");
        }
        validateCity(application.city());
        List<MultipartFile> files = java.util.Arrays.asList(idDocument, matricCertificate, proofOfAddress);
        validateDocuments(files);

        UUID ownerId = userId(jwt);
        List<LearnerDocument> documents = saveDocuments(files, ownerId, jwt.getTokenValue());
        Learner applicationToStore = new Learner(
                null,
                application.fullName(),
                application.email(),
                application.idNumber(),
                application.phoneNumber(),
                application.dateOfBirth(),
                application.address(),
                application.city().trim(),
                application.highestQualification(),
                application.employmentStatus(),
                application.employerName(),
                application.emergencyContactName(),
                application.emergencyContactPhone(),
                application.learnershipProgram(),
                "Pending",
                List.of()
        );
        Learner createdLearner;
        try {
            createdLearner = learnerRepository.insert(applicationToStore, ownerId);
            learnerRepository.insertDocuments(createdLearner.id(), ownerId, documents);
            createdLearner = learnerRepository.findById(createdLearner.id());
        } catch (RuntimeException exception) {
            deleteStoredDocuments(documents, ownerId, jwt.getTokenValue(), exception);
            throw exception;
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(createdLearner);
    }

    @GetMapping("/{learnerId}/documents/{documentId}")
    public ResponseEntity<Resource> getLearnerDocument(
            @PathVariable Long learnerId,
            @PathVariable String documentId,
            @AuthenticationPrincipal Jwt jwt
    ) {
        if (learnerId == null || documentId == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Learner document was not found.");
        }
        Learner learner = learnerRepository.findById(learnerId);
        if (learner == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Learner was not found.");
        }
        LearnerDocument document = learner.documents().stream()
                .filter(item -> item.id().equals(documentId))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Learner document was not found."));
        UUID parsedDocumentId;
        try {
            parsedDocumentId = UUID.fromString(documentId);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Learner document was not found.");
        }
        String storagePath = learnerRepository.documentStoragePath(learnerId, parsedDocumentId);
        if (storagePath == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Learner document was not found.");
        }
        byte[] content = storageClient.download("learner-documents", storagePath, jwt.getTokenValue());

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(document.contentType()));
        headers.setContentDisposition(ContentDisposition.attachment().filename(document.fileName()).build());
        headers.setContentLength(content.length);
        headers.set("X-Content-Type-Options", "nosniff");
        return ResponseEntity.ok().headers(headers).body(new org.springframework.core.io.ByteArrayResource(content));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<Learner> updateLearnerStatus(
            @PathVariable Long id,
            @RequestBody Learner updatedLearner,
            @AuthenticationPrincipal Jwt jwt
    ) {
        if (id == null) {
            return ResponseEntity.notFound().build();
        }
        Learner current = learnerRepository.findById(id);
        if (current == null) {
            return ResponseEntity.notFound().build();
        }
        if (updatedLearner == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide an updated learner status.");
        }

        String status = updatedLearner.status() == null || updatedLearner.status().isBlank()
                ? current.status()
                : updatedLearner.status().trim();
        if (!Set.of("Pending", "Approved", "Declined").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a valid learner status.");
        }
        UUID approvedBy = jwt == null ? null : UUID.fromString(jwt.getSubject());
        Learner updated = learnerRepository.updateStatus(id, status, approvedBy);
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteLearner(
            @PathVariable Long id,
            @AuthenticationPrincipal Jwt jwt
    ) {
        if (id == null) {
            return ResponseEntity.notFound().build();
        }
        Learner learner = learnerRepository.findById(id);
        if (learner == null) {
            return ResponseEntity.notFound().build();
        }
        for (LearnerDocument document : learner.documents()) {
            String path = learnerRepository.documentStoragePath(id, UUID.fromString(document.id()));
            if (path != null) {
                storageClient.delete("learner-documents", path, jwt.getTokenValue());
            }
        }
        if (!learnerRepository.delete(id)) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.noContent().build();
    }

    private UUID userId(Jwt jwt) {
        return jwt == null ? null : UUID.fromString(jwt.getSubject());
    }

    private void deleteStoredDocuments(
            List<LearnerDocument> documents,
            UUID ownerId,
            String accessToken,
            Throwable originalException
    ) {
        for (LearnerDocument document : documents) {
            try {
                String path = ownerId + "/" + document.id() + fileExtension(document.fileName());
                storageClient.delete("learner-documents", path, accessToken);
            } catch (RuntimeException exception) {
                originalException.addSuppressed(exception);
            }
        }
    }

    private void validateCity(String city) {
        if (city == null || city.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter the learner's city.");
        }
        if (city.trim().length() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "City must be 100 characters or fewer.");
        }
    }

    private void validateDocuments(List<MultipartFile> files) {
        for (int index = 0; index < files.size(); index++) {
            MultipartFile file = files.get(index);
            if (file == null || file.isEmpty()) {
                continue;
            }
            if (file.getSize() > MAX_DOCUMENT_SIZE) {
                throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Learner documents must be 25 MB or smaller.");
            }
            String fileName = safeFileName(file.getOriginalFilename());
            int extensionIndex = fileName.lastIndexOf('.');
            if (extensionIndex < 0
                    || !ALLOWED_EXTENSIONS.contains(fileName.substring(extensionIndex + 1).toLowerCase(Locale.ROOT))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use PDF or image files for learner documents.");
            }
        }
    }

    private List<LearnerDocument> saveDocuments(List<MultipartFile> files, UUID ownerId, String accessToken) {
        List<LearnerDocument> documents = new java.util.ArrayList<>();
        for (int index = 0; index < files.size(); index++) {
            MultipartFile file = files.get(index);
            if (file == null || file.isEmpty()) {
                continue;
            }
            String fileName = safeFileName(file.getOriginalFilename());
            String extension = fileName.substring(fileName.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            String id = UUID.randomUUID().toString();
            LearnerDocument document = new LearnerDocument(
                    id,
                    DOCUMENT_TYPES.get(index),
                    fileName,
                    contentTypeFor(extension),
                    file.getSize()
            );
            String path = ownerId + "/" + id + fileExtension(fileName);
            try {
                storageClient.upload("learner-documents", path, file, accessToken);
                documents.add(document);
            } catch (IOException exception) {
                deleteStoredDocuments(documents, ownerId, accessToken, exception);
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Could not upload learner documents to Supabase Storage.",
                        exception
                );
            } catch (RuntimeException exception) {
                deleteStoredDocuments(documents, ownerId, accessToken, exception);
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Could not upload learner documents to Supabase Storage.",
                        exception
                );
            }
        }
        return List.copyOf(documents);
    }

    private String fileExtension(String fileName) {
        int extensionIndex = fileName.lastIndexOf('.');
        return extensionIndex < 0 ? "" : "." + fileName.substring(extensionIndex + 1).toLowerCase(Locale.ROOT);
    }

    private String safeFileName(String suppliedFileName) {
        String normalized = suppliedFileName == null ? "" : suppliedFileName.replace('\\', '/');
        String fileName = normalized.substring(normalized.lastIndexOf('/') + 1);
        if (fileName.isBlank() || fileName.equals(".") || fileName.equals("..")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a document with a valid file name.");
        }
        return fileName;
    }

    private String contentTypeFor(String extension) {
        return switch (extension) {
            case "pdf" -> MediaType.APPLICATION_PDF_VALUE;
            case "png" -> MediaType.IMAGE_PNG_VALUE;
            case "jpg", "jpeg" -> MediaType.IMAGE_JPEG_VALUE;
            case "gif" -> MediaType.IMAGE_GIF_VALUE;
            case "webp" -> "image/webp";
            default -> MediaType.APPLICATION_OCTET_STREAM_VALUE;
        };
    }
}
