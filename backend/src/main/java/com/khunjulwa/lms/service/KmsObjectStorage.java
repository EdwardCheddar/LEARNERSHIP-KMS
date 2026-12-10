package com.khunjulwa.lms.service;

import java.io.IOException;

import org.springframework.web.multipart.MultipartFile;

public interface KmsObjectStorage {

    void upload(String bucket, String path, MultipartFile file, String accessToken) throws IOException;

    byte[] download(String bucket, String path, String accessToken);

    void delete(String bucket, String path, String accessToken);
}
