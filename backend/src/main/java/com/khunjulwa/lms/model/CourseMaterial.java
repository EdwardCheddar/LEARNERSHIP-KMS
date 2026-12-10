package com.khunjulwa.lms.model;

import java.time.Instant;

import org.springframework.lang.NonNull;

public record CourseMaterial(
        @NonNull String id,
        @NonNull String title,
        @NonNull String fileName,
        @NonNull String contentType,
        long size,
        Instant uploadedAt
) {
    public CourseMaterial {
        id = id == null ? "" : id;
        title = title == null ? "" : title;
        fileName = fileName == null ? "" : fileName;
        contentType = contentType == null ? "" : contentType;
    }
}
