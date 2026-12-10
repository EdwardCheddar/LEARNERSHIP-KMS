package com.khunjulwa.lms.service;

import java.util.UUID;

public interface FacilitatorAccountProvisioner {

    UUID createFacilitatorAccount(String email, String password, String fullName);

    void deleteAccount(UUID userId);
}
