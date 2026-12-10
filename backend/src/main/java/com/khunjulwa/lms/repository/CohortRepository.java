package com.khunjulwa.lms.repository;

import java.sql.Statement;
import java.time.Instant;
import java.util.List;

import com.khunjulwa.lms.model.Cohort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class CohortRepository {

    private final JdbcTemplate jdbcTemplate;

    public CohortRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Cohort> findAll() {
        List<Cohort> cohorts = jdbcTemplate.query(
                "select id, name, created_at from public.cohorts order by id",
                (result, rowNumber) -> new Cohort(
                        result.getLong("id"),
                        result.getString("name"),
                        result.getTimestamp("created_at").toInstant(),
                        List.of()
                )
        );
        return cohorts.stream().map(cohort -> new Cohort(
                cohort.id(),
                cohort.name(),
                cohort.createdAt(),
                jdbcTemplate.queryForList(
                        "select learner_id from public.cohort_learners where cohort_id = ? order by learner_id",
                        Long.class,
                        cohort.id()
                )
        )).toList();
    }

    public boolean nameExists(String name) {
        Integer count = jdbcTemplate.queryForObject(
                "select count(*) from public.cohorts where lower(name) = lower(?)",
                Integer.class,
                name
        );
        return count != null && count > 0;
    }

    public boolean isLearnerAssigned(long learnerId) {
        Integer count = jdbcTemplate.queryForObject(
                "select count(*) from public.cohort_learners where learner_id = ?",
                Integer.class,
                learnerId
        );
        return count != null && count > 0;
    }

    public Cohort create(String name, List<Long> learnerIds) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            var statement = connection.prepareStatement(
                    "insert into public.cohorts (name) values (?)",
                    Statement.RETURN_GENERATED_KEYS
            );
            statement.setString(1, name);
            return statement;
        }, keyHolder);
        long cohortId = JdbcGeneratedKeys.requireLong(keyHolder, "id");
        for (Long learnerId : learnerIds) {
            jdbcTemplate.update(
                    "insert into public.cohort_learners (cohort_id, learner_id) values (?, ?)",
                    cohortId,
                    learnerId
            );
        }
        return new Cohort(cohortId, name, Instant.now(), learnerIds);
    }

    public void removeUnapprovedLearners() {
        jdbcTemplate.update("""
                delete from public.cohort_learners cl
                where exists (
                    select 1 from public.learners l
                    where l.id = cl.learner_id and lower(l.status) <> 'approved'
                )
                """);
    }
}
