CREATE TABLE assignments (
  topic_id bigint PRIMARY KEY REFERENCES public.topics ON DELETE CASCADE,
  user_id bigint NOT NULL REFERENCES public.users ON DELETE CASCADE,
  by_id bigint REFERENCES public.users ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);
CREATE INDEX assignments_open ON assignments (user_id) WHERE done_at IS NULL;
