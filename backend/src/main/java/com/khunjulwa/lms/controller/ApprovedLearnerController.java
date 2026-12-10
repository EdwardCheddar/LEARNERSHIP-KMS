package com.khunjulwa.lms.controller;

import java.util.List;

import com.khunjulwa.lms.model.Learner;
import com.khunjulwa.lms.repository.LearnerRepository;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/approved-learners")
@CrossOrigin(origins = "*")
public class ApprovedLearnerController {

    private final LearnerRepository learnerRepository;

    public ApprovedLearnerController(LearnerRepository learnerRepository) {
        this.learnerRepository = learnerRepository;
    }

    @GetMapping
    public List<Learner> getApprovedLearners() {
        return learnerRepository.findApproved();
    }
}
