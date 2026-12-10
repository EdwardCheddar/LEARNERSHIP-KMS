package com.khunjulwa.lms.model;

import java.time.Instant;
import java.util.List;

public record Cohort(
        Long id,
        String name,
        Instant createdAt,
        List<Long> learnerIds
) {
    public Cohort {
        name = name == null ? "" : name;
        learnerIds = learnerIds == null
                ? List.of()
                : learnerIds.stream()
                        .filter(java.util.Objects::nonNull)
                        .toList();
    }
}
