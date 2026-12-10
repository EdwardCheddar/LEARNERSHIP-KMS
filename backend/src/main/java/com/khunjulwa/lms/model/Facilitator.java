package com.khunjulwa.lms.model;

import java.util.List;

public record Facilitator(
        Long id,
        String fullName,
        String email,
        String role,
        List<String> assignedCourses,
        List<FacilitatorTask> tasks
) {
    public Facilitator {
        fullName = fullName == null ? "" : fullName;
        email = email == null ? "" : email;
        role = role == null ? "" : role;
        assignedCourses = assignedCourses == null
                ? List.of()
                : assignedCourses.stream()
                        .filter(course -> course != null && !course.isBlank())
                        .toList();
        tasks = tasks == null
                ? List.of()
                : tasks.stream()
                        .filter(java.util.Objects::nonNull)
                        .toList();
    }
}
