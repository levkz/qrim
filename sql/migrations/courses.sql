CREATE TABLE courses (
    id UUID PRIMARY KEY,

    title TEXT NOT NULL,

    description TEXT NOT NULL,

    author_id UUID NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
