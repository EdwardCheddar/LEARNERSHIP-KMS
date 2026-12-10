package com.khunjulwa.lms.model;

public record FacilitatorTask(
        Long id,
        String title,
        String description,
        String action,
        String meta,
        String status
) {
    public FacilitatorTask {
        title = title == null ? "" : title;
        description = description == null ? "" : description;
        action = action == null ? "" : action;
        meta = meta == null ? "" : meta;
        if (status == null || status.isBlank()) {
            status = "Open";
        }
    }
}
