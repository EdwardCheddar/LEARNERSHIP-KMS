package com.khunjulwa.lms.service;

import java.io.IOException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("test")
public class TestKmsObjectStorage implements KmsObjectStorage {

    private final ConcurrentMap<String, byte[]> objects = new ConcurrentHashMap<>();

    @Override
    public void upload(String bucket, String path, MultipartFile file, String accessToken) throws IOException {
        objects.put(key(bucket, path), file.getBytes());
    }

    @Override
    public byte[] download(String bucket, String path, String accessToken) {
        byte[] content = objects.get(key(bucket, path));
        if (content == null) {
            throw new IllegalStateException("Test object was not found.");
        }
        return content.clone();
    }

    @Override
    public void delete(String bucket, String path, String accessToken) {
        objects.remove(key(bucket, path));
    }

    private String key(String bucket, String path) {
        return bucket + "/" + path;
    }
}
