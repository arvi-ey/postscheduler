BEGIN;

ALTER TABLE scheduled_posts
  ALTER COLUMN status TYPE VARCHAR(32);

UPDATE scheduled_posts
SET status = 'scheduled'
WHERE status IS NULL;

UPDATE scheduled_posts
SET status = 'verification_required',
    last_error = COALESCE(
      NULLIF(last_error, ''),
      'Legacy published state has no valid LinkedIn post ID; verify manually.'
    )
WHERE status = 'published'
  AND (
    linkedin_post_id IS NULL
    OR linkedin_post_id !~ '^urn:li:(share|ugcPost):[0-9]+$'
  );

ALTER TABLE scheduled_posts
  ALTER COLUMN status SET DEFAULT 'scheduled',
  ALTER COLUMN status SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'scheduled_posts_status_allowed_check'
      AND conrelid = 'scheduled_posts'::regclass
  ) THEN
    ALTER TABLE scheduled_posts
      ADD CONSTRAINT scheduled_posts_status_allowed_check
      CHECK (
        status IN (
          'scheduled',
          'queued',
          'processing',
          'retrying',
          'published',
          'failed',
          'verification_required'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'scheduled_posts_published_requires_linkedin_id'
      AND conrelid = 'scheduled_posts'::regclass
  ) THEN
    ALTER TABLE scheduled_posts
      ADD CONSTRAINT scheduled_posts_published_requires_linkedin_id
      CHECK (
        status <> 'published'
        OR (
          linkedin_post_id IS NOT NULL
          AND linkedin_post_id ~ '^urn:li:(share|ugcPost):[0-9]+$'
        )
      );
  END IF;
END $$;

COMMIT;
