-- name: GetCourse :one
SELECT *
FROM courses
WHERE id = $1;

-- name: ListCourses :many
SELECT *
FROM courses
ORDER BY created_at DESC;

-- name: CreateCourse :one
INSERT INTO courses (
    id,
    title,
    description,
    author_id
)
VALUES (
    $1,
    $2,
    $3,
    $4
)
RETURNING *;

-- name: DeleteCourse :exec
DELETE FROM courses
WHERE id = $1;
