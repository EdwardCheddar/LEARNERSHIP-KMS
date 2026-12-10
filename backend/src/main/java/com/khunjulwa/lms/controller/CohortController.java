package com.khunjulwa.lms.controller;

import java.util.List;

import com.khunjulwa.lms.repository.CohortRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.khunjulwa.lms.model.Cohort;
import com.khunjulwa.lms.repository.LearnerRepository;

@RestController
@RequestMapping("/api/cohorts")
@CrossOrigin(origins = "*")
public class CohortController {

    private final LearnerRepository learnerRepository;
    private final CohortRepository cohortRepository;

    public CohortController(LearnerRepository learnerRepository, CohortRepository cohortRepository) {
        this.learnerRepository = learnerRepository;
        this.cohortRepository = cohortRepository;
    }

    @GetMapping
    public List<Cohort> getCohorts() {
        return cohortRepository.findAll();
    }

    @PostMapping
    public synchronized ResponseEntity<Cohort> createCohort(@RequestBody CreateCohortRequest request) {
        cohortRepository.removeUnapprovedLearners();
        String name = request == null || request.name() == null ? "" : request.name().trim();
        if (name.isEmpty() || name.length() > 120) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cohort name must be between 1 and 120 characters.");
        }
        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide cohort details.");
        }
        if (request.learnerIds() == null || request.learnerIds().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at least one approved learner.");
        }
        if (cohortRepository.nameExists(name)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A cohort with this name already exists.");
        }

        List<Long> learnerIds = request.learnerIds().stream().distinct().toList();
        if (learnerIds.size() != request.learnerIds().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A learner can only be selected once.");
        }
        for (Long learnerId : learnerIds) {
            if (learnerId == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select valid learners.");
            }
            var learner = learnerRepository.findById(learnerId);
            if (learner == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A selected learner was not found.");
            }
            if (!"Approved".equalsIgnoreCase(learner.status())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only approved learners can be added to a cohort.");
            }
            if (cohortRepository.isLearnerAssigned(learnerId)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "A selected learner is already enrolled in a cohort.");
            }
        }

        Cohort cohort = cohortRepository.create(name, learnerIds);
        return ResponseEntity.status(HttpStatus.CREATED).body(cohort);
    }

    public record CreateCohortRequest(String name, List<Long> learnerIds) {
    }
}
