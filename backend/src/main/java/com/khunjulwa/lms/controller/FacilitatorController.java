package com.khunjulwa.lms.controller;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

import com.khunjulwa.lms.model.Facilitator;
import com.khunjulwa.lms.model.FacilitatorTask;
import com.khunjulwa.lms.repository.FacilitatorRepository;
import com.khunjulwa.lms.service.FacilitatorAccountProvisioner;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/facilitators")
@CrossOrigin(origins = "*")
public class FacilitatorController {

    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final int MAX_PASSWORD_LENGTH = 128;
    private static final List<String> AVAILABLE_COURSES = List.of(
            "Software Development",
            "Business Administration",
            "Project Management",
            "Data Analytics"
    );
    private static final List<FacilitatorTask> DEFAULT_TASKS = List.of(
            task("Review learner submissions", "Review submitted portfolios", "Review queue", "Assess evidence and assignments", "Open"),
            task("Record today's attendance", "Software Development · 09:00", "Take attendance", "Confirm learner presence and absences", "Open"),
            task("Schedule learner check-ins", "4 check-ins this week", "Open calendar", "Plan follow-up meetings", "Open"),
            task("Manage learner support plans", "Review support requests and record follow-ups", "Open support plans", "Document barriers and interventions", "In progress"),
            task("Upload course materials", "Share learning resources for learners to download", "Manage materials", "Publish learning packs and notes", "Open"),
            task("Track learner progress", "Compare activity completion and performance", "View progress", "Monitor milestones and attendance", "Open"),
            task("Provide learner feedback", "Give feedback on activities and workplace evidence", "Give feedback", "Capture coaching notes and direction", "Open"),
            task("Escalate at-risk learners", "Notify coordinators about barriers or missed milestones", "Raise concern", "Flag learners needing intervention", "Open")
    );

    private final FacilitatorRepository facilitatorRepository;
    private final FacilitatorAccountProvisioner accountProvisioner;

    public FacilitatorController(
            FacilitatorRepository facilitatorRepository,
            FacilitatorAccountProvisioner accountProvisioner
    ) {
        this.facilitatorRepository = facilitatorRepository;
        this.accountProvisioner = accountProvisioner;
    }

    @GetMapping
    public List<Facilitator> getFacilitators() {
        return facilitatorRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<Facilitator> createFacilitator(
            @RequestBody FacilitatorOnboardingRequest request
    ) {
        if (request == null || request.fullName() == null || request.fullName().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter the facilitator's full name.");
        }
        String email = request.email() == null ? "" : request.email().trim();
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid facilitator email address.");
        }
        validatePassword(request.password());
        if (request.assignedCourses() == null || request.assignedCourses().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Assign at least one course to the facilitator.");
        }
        if (request.assignedCourses().stream().anyMatch(course -> course == null || course.isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select valid courses for the facilitator.");
        }
        List<String> assignedCourses = request.assignedCourses().stream()
                .map(String::trim)
                .distinct()
                .toList();
        if (assignedCourses.stream().anyMatch(course -> !AVAILABLE_COURSES.contains(course))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select courses from the available course list.");
        }

        String normalizedEmail = email.toLowerCase(Locale.ROOT);
        if (facilitatorRepository.emailExists(normalizedEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A facilitator with this email is already onboarded.");
        }
        UUID userId = accountProvisioner.createFacilitatorAccount(
                normalizedEmail,
                request.password(),
                request.fullName().trim()
        );
        List<FacilitatorTask> tasks = tasksForCourses(assignedCourses);
        try {
            Facilitator facilitator = facilitatorRepository.insert(
                    userId,
                    request.fullName().trim(),
                    normalizedEmail,
                    assignedCourses,
                    tasks
            );
            return ResponseEntity.status(HttpStatus.CREATED).body(facilitator);
        } catch (RuntimeException exception) {
            try {
                accountProvisioner.deleteAccount(userId);
            } catch (RuntimeException cleanupException) {
                exception.addSuppressed(cleanupException);
            }
            throw exception;
        }
    }

    @GetMapping("/{id}")
    public ResponseEntity<Facilitator> getFacilitator(@PathVariable Long id) {
        Facilitator facilitator = id == null ? null : facilitatorRepository.findById(id);
        return facilitator == null
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(facilitator);
    }

    @GetMapping({"/me", "/default"})
    public ResponseEntity<Facilitator> getCurrentFacilitator(@AuthenticationPrincipal Jwt jwt) {
        Facilitator facilitator = facilitatorRepository.findByUserId(userId(jwt));
        return facilitator == null
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(facilitator);
    }

    @GetMapping({"/me/tasks", "/default/tasks"})
    public ResponseEntity<List<FacilitatorTask>> getCurrentTasks(@AuthenticationPrincipal Jwt jwt) {
        Facilitator facilitator = facilitatorRepository.findByUserId(userId(jwt));
        return facilitator == null
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(facilitator.tasks());
    }

    @PatchMapping({"/me/tasks/{taskId}/status", "/default/tasks/{taskId}/status"})
    public ResponseEntity<FacilitatorTask> updateTaskStatus(
            @PathVariable Long taskId,
            @RequestBody TaskUpdateRequest request,
            @AuthenticationPrincipal Jwt jwt
    ) {
        if (taskId == null) {
            return ResponseEntity.notFound().build();
        }
        String status = request == null || request.status() == null || request.status().isBlank()
                ? "Open"
                : request.status().trim();
        FacilitatorTask updatedTask = facilitatorRepository.updateTaskStatus(userId(jwt), taskId, status);
        return updatedTask == null
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(updatedTask);
    }

    @PatchMapping("/{facilitatorId}/tasks/{taskId}/status")
    public ResponseEntity<FacilitatorTask> updateFacilitatorTaskStatus(
            @PathVariable Long facilitatorId,
            @PathVariable Long taskId,
            @RequestBody TaskUpdateRequest request
    ) {
        if (facilitatorId == null || taskId == null) {
            return ResponseEntity.notFound().build();
        }
        String status = request == null || request.status() == null || request.status().isBlank()
                ? "Open"
                : request.status().trim();
        FacilitatorTask updatedTask = facilitatorRepository.updateTaskStatus(facilitatorId, taskId, status);
        return updatedTask == null
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(updatedTask);
    }

    private static FacilitatorTask task(String title, String description, String action, String meta, String status) {
        return new FacilitatorTask(null, title, description, action, meta, status);
    }

    private List<FacilitatorTask> tasksForCourses(List<String> assignedCourses) {
        String courseDescription = String.join(", ", assignedCourses) + " · 09:00";
        return DEFAULT_TASKS.stream()
                .map(task -> task.title().startsWith("Record today's attendance")
                        ? new FacilitatorTask(
                                task.id(),
                                task.title(),
                                courseDescription,
                                task.action(),
                                task.meta(),
                                task.status()
                        )
                        : task)
                .toList();
    }

    private void validatePassword(String password) {
        if (password == null
                || password.isBlank()
                || password.length() < MIN_PASSWORD_LENGTH
                || password.length() > MAX_PASSWORD_LENGTH) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Password must be between 8 and 128 characters."
            );
        }
    }

    private UUID userId(Jwt jwt) {
        if (jwt == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A Supabase access token is required.");
        }
        return UUID.fromString(jwt.getSubject());
    }

    public record FacilitatorOnboardingRequest(
            String fullName,
            String email,
            String password,
            List<String> assignedCourses
    ) {
    }

    public record TaskUpdateRequest(String status) {
    }
}
