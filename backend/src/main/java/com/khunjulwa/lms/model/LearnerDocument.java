package com.khunjulwa.lms.model;

public record LearnerDocument(
        String id,
        String type,
        String fileName,
        String contentType,
        long size
) {
    public LearnerDocument {
        id = id == null ? "" : id;
        type = type == null ? "" : type;
        fileName = fileName == null ? "" : fileName;
        contentType = contentType == null ? "" : contentType;
    }
}
