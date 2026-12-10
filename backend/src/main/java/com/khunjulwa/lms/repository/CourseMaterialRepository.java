package com.khunjulwa.lms.repository;

import java.util.List;
import java.util.UUID;

import com.khunjulwa.lms.model.CourseMaterial;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CourseMaterialRepository {

    private final JdbcTemplate jdbcTemplate;

    public CourseMaterialRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<CourseMaterial> findAll() {
        return jdbcTemplate.query("""
                select id, title, file_name, content_type, size_bytes, uploaded_at
                from public.course_materials
                order by uploaded_at desc, id
                """,
                (result, rowNumber) -> new CourseMaterial(
                        result.getString("id"),
                        result.getString("title"),
                        result.getString("file_name"),
                        result.getString("content_type"),
                        result.getLong("size_bytes"),
                        result.getTimestamp("uploaded_at").toInstant()
                )
        );
    }

    public CourseMaterial insert(
            UUID id,
            UUID uploadedBy,
            String courseName,
            String title,
            String fileName,
            String contentType,
            long size,
            String storagePath
    ) {
        jdbcTemplate.update("""
                insert into public.course_materials (
                    id, uploaded_by, course_name, title, file_name, content_type,
                    size_bytes, storage_path
                ) values (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                id,
                uploadedBy,
                courseName,
                title,
                fileName,
                contentType,
                size,
                storagePath
        );
        return findById(id);
    }

    public CourseMaterial findById(UUID id) {
        List<CourseMaterial> materials = jdbcTemplate.query("""
                select id, title, file_name, content_type, size_bytes, uploaded_at
                from public.course_materials
                where id = ?
                """,
                (result, rowNumber) -> new CourseMaterial(
                        result.getString("id"),
                        result.getString("title"),
                        result.getString("file_name"),
                        result.getString("content_type"),
                        result.getLong("size_bytes"),
                        result.getTimestamp("uploaded_at").toInstant()
                ),
                id
        );
        return materials.isEmpty() ? null : materials.get(0);
    }

    public String storagePath(UUID id) {
        List<String> paths = jdbcTemplate.query(
                "select storage_path from public.course_materials where id = ?",
                (result, rowNumber) -> result.getString("storage_path"),
                id
        );
        return paths.isEmpty() ? null : paths.get(0);
    }

    public boolean delete(UUID id) {
        return jdbcTemplate.update("delete from public.course_materials where id = ?", id) > 0;
    }
}
