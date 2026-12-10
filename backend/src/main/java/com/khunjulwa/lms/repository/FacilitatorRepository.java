package com.khunjulwa.lms.repository;

import java.sql.Statement;
import java.util.List;
import java.util.UUID;

import com.khunjulwa.lms.model.Facilitator;
import com.khunjulwa.lms.model.FacilitatorTask;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class FacilitatorRepository {

    private final JdbcTemplate jdbcTemplate;

    public FacilitatorRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Facilitator> findAll() {
        List<Facilitator> facilitators = jdbcTemplate.query(
                "select id, full_name, email from public.facilitators order by id",
                (result, rowNumber) -> new Facilitator(
                        result.getLong("id"),
                        result.getString("full_name"),
                        result.getString("email"),
                        "Facilitator",
                        List.of(),
                        List.of()
                )
        );
        return facilitators.stream().map(this::attachRelations).toList();
    }

    public Facilitator findById(long id) {
        List<Facilitator> facilitators = jdbcTemplate.query(
                "select id, full_name, email from public.facilitators where id = ?",
                (result, rowNumber) -> new Facilitator(
                        result.getLong("id"),
                        result.getString("full_name"),
                        result.getString("email"),
                        "Facilitator",
                        List.of(),
                        List.of()
                ),
                id
        );
        return facilitators.isEmpty() ? null : attachRelations(facilitators.get(0));
    }

    public Facilitator findByUserId(UUID userId) {
        List<Facilitator> facilitators = jdbcTemplate.query(
                "select id, full_name, email from public.facilitators where user_id = ?",
                (result, rowNumber) -> new Facilitator(
                        result.getLong("id"),
                        result.getString("full_name"),
                        result.getString("email"),
                        "Facilitator",
                        List.of(),
                        List.of()
                ),
                userId
        );
        return facilitators.isEmpty() ? null : attachRelations(facilitators.get(0));
    }

    public boolean emailExists(String email) {
        Integer count = jdbcTemplate.queryForObject(
                "select count(*) from public.facilitators where lower(email) = lower(?)",
                Integer.class,
                email
        );
        return count != null && count > 0;
    }

    public Facilitator insert(UUID userId, String fullName, String email, List<String> assignedCourses, List<FacilitatorTask> tasks) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            var statement = connection.prepareStatement("""
                    insert into public.facilitators (user_id, full_name, email)
                    values (?, ?, ?)
                    """, Statement.RETURN_GENERATED_KEYS);
            statement.setObject(1, userId);
            statement.setString(2, fullName);
            statement.setString(3, email);
            return statement;
        }, keyHolder);
        long facilitatorId = JdbcGeneratedKeys.requireLong(keyHolder, "id");

        for (String course : assignedCourses) {
            jdbcTemplate.update(
                    "insert into public.facilitator_courses (facilitator_id, course_name) values (?, ?)",
                    facilitatorId,
                    course
            );
        }
        for (FacilitatorTask task : tasks) {
            jdbcTemplate.update("""
                    insert into public.facilitator_tasks (
                        facilitator_id, title, description, action, meta, status
                    ) values (?, ?, ?, ?, ?, ?)
                    """,
                    facilitatorId,
                    task.title(),
                    task.description(),
                    task.action(),
                    task.meta(),
                    task.status()
            );
        }
        return findById(facilitatorId);
    }

    public FacilitatorTask updateTaskStatus(UUID userId, long taskId, String status) {
        int updated = jdbcTemplate.update("""
                update public.facilitator_tasks
                set status = ?
                where id = ?
                  and facilitator_id in (
                      select id from public.facilitators where user_id = ?
                  )
                """,
                status,
                taskId,
                userId
        );
        if (updated == 0) return null;
        List<FacilitatorTask> tasks = jdbcTemplate.query("""
                select t.id, t.title, t.description, t.action, t.meta, t.status
                from public.facilitator_tasks t
                join public.facilitators f on f.id = t.facilitator_id
                where t.id = ? and f.user_id = ?
                """,
                (result, rowNumber) -> new FacilitatorTask(
                        result.getLong("id"),
                        result.getString("title"),
                        result.getString("description"),
                        result.getString("action"),
                        result.getString("meta"),
                        result.getString("status")
                ),
                taskId,
                userId
        );
        return tasks.isEmpty() ? null : tasks.get(0);
    }

    public FacilitatorTask updateTaskStatus(long facilitatorId, long taskId, String status) {
        int updated = jdbcTemplate.update("""
                update public.facilitator_tasks
                set status = ?
                where id = ? and facilitator_id = ?
                """,
                status,
                taskId,
                facilitatorId
        );
        if (updated == 0) return null;
        List<FacilitatorTask> tasks = jdbcTemplate.query("""
                select id, title, description, action, meta, status
                from public.facilitator_tasks
                where id = ? and facilitator_id = ?
                """,
                (result, rowNumber) -> new FacilitatorTask(
                        result.getLong("id"),
                        result.getString("title"),
                        result.getString("description"),
                        result.getString("action"),
                        result.getString("meta"),
                        result.getString("status")
                ),
                taskId,
                facilitatorId
        );
        return tasks.isEmpty() ? null : tasks.get(0);
    }

    private Facilitator attachRelations(Facilitator facilitator) {
        List<String> courses = jdbcTemplate.queryForList(
                "select course_name from public.facilitator_courses where facilitator_id = ? order by course_name",
                String.class,
                facilitator.id()
        );
        List<FacilitatorTask> tasks = jdbcTemplate.query("""
                select id, title, description, action, meta, status
                from public.facilitator_tasks
                where facilitator_id = ?
                order by id
                """,
                (result, rowNumber) -> new FacilitatorTask(
                        result.getLong("id"),
                        result.getString("title"),
                        result.getString("description"),
                        result.getString("action"),
                        result.getString("meta"),
                        result.getString("status")
                ),
                facilitator.id()
        );
        return new Facilitator(
                facilitator.id(),
                facilitator.fullName(),
                facilitator.email(),
                facilitator.role(),
                courses,
                tasks
        );
    }
}
