package com.khunjulwa.lms.repository;

import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.khunjulwa.lms.model.Learner;
import com.khunjulwa.lms.model.LearnerDocument;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class LearnerRepository {

    private static final String LEARNER_COLUMNS = """
            id, full_name, email, id_number, phone_number, date_of_birth, address, city,
            highest_qualification, employment_status, employer_name, emergency_contact_name,
            emergency_contact_phone, learnership_program, status
            """;

    private final JdbcTemplate jdbcTemplate;

    public LearnerRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Learner> findAll() {
        List<Learner> learners = jdbcTemplate.query(
                "select " + LEARNER_COLUMNS + " from public.learners order by id",
                (result, rowNumber) -> mapLearner(result.getLong("id"), result)
        );
        return learners.stream().map(this::attachDocuments).toList();
    }

    public List<Learner> findApproved() {
        List<Learner> learners = jdbcTemplate.query("""
                select l.id, l.full_name, l.email, l.id_number, l.phone_number,
                       l.date_of_birth, l.address, l.city, l.highest_qualification,
                       l.employment_status, l.employer_name, l.emergency_contact_name,
                       l.emergency_contact_phone, l.learnership_program, l.status
                from public.learners l
                inner join public.approved_learners approved on approved.learner_id = l.id
                order by l.id
                """, (result, rowNumber) -> mapLearner(result.getLong("id"), result));
        return learners.stream().map(this::attachDocuments).toList();
    }

    public Learner findById(long id) {
        List<Learner> learners = jdbcTemplate.query(
                "select " + LEARNER_COLUMNS + " from public.learners where id = ?",
                (result, rowNumber) -> mapLearner(result.getLong("id"), result),
                id
        );
        return learners.isEmpty() ? null : attachDocuments(learners.get(0));
    }

    public Learner insert(Learner learner, UUID userId) {
        int updated = jdbcTemplate.update("""
                update public.learners set
                    full_name = ?,
                    email = ?,
                    id_number = ?,
                    phone_number = ?,
                    date_of_birth = ?,
                    address = ?,
                    city = ?,
                    highest_qualification = ?,
                    employment_status = ?,
                    employer_name = ?,
                    emergency_contact_name = ?,
                    emergency_contact_phone = ?,
                    learnership_program = ?,
                    status = 'Pending',
                    updated_at = now()
                where user_id = ?
                """,
                learner.fullName(),
                learner.email(),
                learner.idNumber(),
                learner.phoneNumber(),
                parseDate(learner.dateOfBirth()),
                learner.address(),
                learner.city(),
                learner.highestQualification(),
                learner.employmentStatus(),
                learner.employerName(),
                learner.emergencyContactName(),
                learner.emergencyContactPhone(),
                learner.learnershipProgram(),
                userId
        );
        if (updated > 0) {
            return findByUserId(userId);
        }

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement statement = connection.prepareStatement("""
                    insert into public.learners (
                        user_id, full_name, email, id_number, phone_number, date_of_birth,
                        address, city, highest_qualification, employment_status, employer_name,
                        emergency_contact_name, emergency_contact_phone, learnership_program, status
                    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, Statement.RETURN_GENERATED_KEYS);
            statement.setObject(1, userId);
            statement.setString(2, learner.fullName());
            statement.setString(3, learner.email());
            statement.setString(4, learner.idNumber());
            statement.setString(5, learner.phoneNumber());
            statement.setObject(6, parseDate(learner.dateOfBirth()));
            statement.setString(7, learner.address());
            statement.setString(8, learner.city());
            statement.setString(9, learner.highestQualification());
            statement.setString(10, learner.employmentStatus());
            statement.setString(11, learner.employerName());
            statement.setString(12, learner.emergencyContactName());
            statement.setString(13, learner.emergencyContactPhone());
            statement.setString(14, learner.learnershipProgram());
            statement.setString(15, "Pending");
            return statement;
        }, keyHolder);
        return findById(JdbcGeneratedKeys.requireLong(keyHolder, "id"));
    }

    private Learner findByUserId(UUID userId) {
        List<Learner> learners = jdbcTemplate.query(
                "select " + LEARNER_COLUMNS + " from public.learners where user_id = ?",
                (result, rowNumber) -> mapLearner(result.getLong("id"), result),
                userId
        );
        if (learners.isEmpty()) {
            throw new IllegalStateException("The learner application was not found after updating it.");
        }
        return attachDocuments(learners.get(0));
    }

    @Transactional
    public Learner updateStatus(long id, String status, UUID approvedBy) {
        if (!List.of("Pending", "Approved", "Declined").contains(status)) {
            throw new IllegalArgumentException("Unsupported learner status.");
        }
        int updated = jdbcTemplate.update(
                "update public.learners set status = ?, updated_at = now() where id = ?",
                status,
                id
        );
        if (updated > 0 && "Approved".equals(status)) {
            int approvedUpdated = jdbcTemplate.update("""
                    update public.approved_learners
                    set approved_at = now(),
                        approved_by = coalesce(?, approved_by)
                    where learner_id = ?
                    """, approvedBy, id);
            if (approvedUpdated == 0) {
                jdbcTemplate.update("""
                        insert into public.approved_learners (learner_id, approved_by)
                        values (?, ?)
                        """, id, approvedBy);
            }
        } else if (updated > 0) {
            jdbcTemplate.update(
                    "delete from public.approved_learners where learner_id = ?",
                    id
            );
        }
        return updated == 0 ? null : findById(id);
    }

    public boolean delete(long id) {
        return jdbcTemplate.update("delete from public.learners where id = ?", id) > 0;
    }

    public void insertDocuments(long learnerId, UUID ownerId, List<LearnerDocument> documents) {
        for (LearnerDocument document : documents) {
            String fileName = document.fileName();
            int extensionIndex = fileName.lastIndexOf('.');
            String extension = extensionIndex < 0
                    ? ""
                    : fileName.substring(extensionIndex + 1).toLowerCase(java.util.Locale.ROOT);
            String storagePath = ownerId + "/" + document.id() + (extension.isBlank() ? "" : "." + extension);
            jdbcTemplate.update("""
                    insert into public.learner_documents (
                        id, learner_id, owner_id, document_type, file_name, content_type,
                        size_bytes, storage_path
                    ) values (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    UUID.fromString(document.id()),
                    learnerId,
                    ownerId,
                    document.type(),
                    document.fileName(),
                    document.contentType(),
                    document.size(),
                    storagePath
            );
        }
    }

    public String documentStoragePath(long learnerId, UUID documentId) {
        List<String> paths = jdbcTemplate.query(
                "select storage_path from public.learner_documents where learner_id = ? and id = ?",
                (result, rowNumber) -> result.getString("storage_path"),
                learnerId,
                documentId
        );
        return paths.isEmpty() ? null : paths.get(0);
    }

    private Learner mapLearner(long id, java.sql.ResultSet result) throws java.sql.SQLException {
        return new Learner(
                id,
                result.getString("full_name"),
                result.getString("email"),
                result.getString("id_number"),
                result.getString("phone_number"),
                toIsoDate(result.getDate("date_of_birth")),
                result.getString("address"),
                result.getString("city"),
                result.getString("highest_qualification"),
                result.getString("employment_status"),
                result.getString("employer_name"),
                result.getString("emergency_contact_name"),
                result.getString("emergency_contact_phone"),
                result.getString("learnership_program"),
                result.getString("status"),
                List.of()
        );
    }

    private Learner attachDocuments(Learner learner) {
        return new Learner(
                learner.id(),
                learner.fullName(),
                learner.email(),
                learner.idNumber(),
                learner.phoneNumber(),
                learner.dateOfBirth(),
                learner.address(),
                learner.city(),
                learner.highestQualification(),
                learner.employmentStatus(),
                learner.employerName(),
                learner.emergencyContactName(),
                learner.emergencyContactPhone(),
                learner.learnershipProgram(),
                learner.status(),
                findDocuments(learner.id())
        );
    }

    private List<LearnerDocument> findDocuments(long learnerId) {
        return jdbcTemplate.query("""
                select id, document_type, file_name, content_type, size_bytes
                from public.learner_documents
                where learner_id = ?
                order by uploaded_at, id
                """,
                (result, rowNumber) -> new LearnerDocument(
                        result.getString("id"),
                        result.getString("document_type"),
                        result.getString("file_name"),
                        result.getString("content_type"),
                        result.getLong("size_bytes")
                ),
                learnerId
        );
    }

    private Date parseDate(String value) {
        return value == null || value.isBlank() ? null : Date.valueOf(LocalDate.parse(value));
    }

    private String toIsoDate(Date date) {
        return date == null ? null : date.toLocalDate().toString();
    }
}
