package com.khunjulwa.lms.model;

import java.util.List;

public record Learner(
        Long id,
        String fullName,
        String email,
        String idNumber,
        String phoneNumber,
        String dateOfBirth,
        String address,
        String city,
        String highestQualification,
        String employmentStatus,
        String employerName,
        String emergencyContactName,
        String emergencyContactPhone,
        String learnershipProgram,
        String status,
        List<LearnerDocument> documents
) {
    public Learner {
        if (status == null || status.isBlank()) {
            status = "Pending";
        }
        documents = documents == null
                ? List.of()
                : documents.stream()
                        .filter(java.util.Objects::nonNull)
                        .toList();
    }

    public Learner(
            Long id,
            String fullName,
            String email,
            String idNumber,
            String phoneNumber,
            String dateOfBirth,
            String address,
            String city,
            String highestQualification,
            String employmentStatus,
            String employerName,
            String emergencyContactName,
            String emergencyContactPhone,
            String learnershipProgram,
            String status
    ) {
        this(
                id,
                fullName,
                email,
                idNumber,
                phoneNumber,
                dateOfBirth,
                address,
                city,
                highestQualification,
                employmentStatus,
                employerName,
                emergencyContactName,
                emergencyContactPhone,
                learnershipProgram,
                status,
                List.of()
        );
    }

    public Learner(
            Long id,
            String fullName,
            String email,
            String idNumber,
            String phoneNumber,
            String dateOfBirth,
            String address,
            String highestQualification,
            String employmentStatus,
            String employerName,
            String emergencyContactName,
            String emergencyContactPhone,
            String learnershipProgram,
            String status
    ) {
        this(
                id,
                fullName,
                email,
                idNumber,
                phoneNumber,
                dateOfBirth,
                address,
                null,
                highestQualification,
                employmentStatus,
                employerName,
                emergencyContactName,
                emergencyContactPhone,
                learnershipProgram,
                status,
                List.of()
        );
    }

    public Learner(
            Long id,
            String fullName,
            String email,
            String idNumber,
            String phoneNumber,
            String dateOfBirth,
            String address,
            String highestQualification,
            String employmentStatus,
            String employerName,
            String emergencyContactName,
            String emergencyContactPhone,
            String learnershipProgram,
            String status,
            List<LearnerDocument> documents
    ) {
        this(
                id,
                fullName,
                email,
                idNumber,
                phoneNumber,
                dateOfBirth,
                address,
                null,
                highestQualification,
                employmentStatus,
                employerName,
                emergencyContactName,
                emergencyContactPhone,
                learnershipProgram,
                status,
                documents
        );
    }
}
