package com.khunjulwa.lms.repository;

import java.util.Map;

import org.springframework.jdbc.support.KeyHolder;

final class JdbcGeneratedKeys {

    private JdbcGeneratedKeys() {
    }

    static long requireLong(KeyHolder keyHolder, String columnName) {
        Map<String, Object> keys = keyHolder.getKeys();
        if (keys != null) {
            for (Map.Entry<String, Object> entry : keys.entrySet()) {
                if (entry.getKey().equalsIgnoreCase(columnName) && entry.getValue() instanceof Number number) {
                    return number.longValue();
                }
            }
        }
        Number key = keyHolder.getKey();
        if (key != null) {
            return key.longValue();
        }
        throw new IllegalStateException("The database did not return the generated " + columnName + ".");
    }
}
