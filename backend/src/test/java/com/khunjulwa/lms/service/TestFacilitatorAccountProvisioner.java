package com.khunjulwa.lms.service;

import java.util.UUID;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

@Service
@Profile("test")
public class TestFacilitatorAccountProvisioner implements FacilitatorAccountProvisioner {

    @Override
    public UUID createFacilitatorAccount(String email, String password, String fullName) {
        return UUID.randomUUID();
    }

    @Override
    public void deleteAccount(UUID userId) {
    }
}
