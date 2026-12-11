BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'scheduled_posts'
      AND column_name = 'organization_id'
  ) THEN
    UPDATE scheduled_posts
    SET status = 'failed',
        last_error = 'Company Page posting was removed. Reschedule this post for your personal profile.'
    WHERE organization_id IS NOT NULL
      AND status IN ('scheduled', 'queued', 'retrying');

    UPDATE scheduled_posts
    SET status = 'verification_required',
        last_error = 'Company Page posting was removed while this post was processing. Verify its LinkedIn outcome before rescheduling.'
    WHERE organization_id IS NOT NULL
      AND status = 'processing';

    ALTER TABLE scheduled_posts DROP COLUMN organization_id;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'linkedin_accounts'
      AND column_name = 'selected_organization_id'
  ) THEN
    ALTER TABLE linkedin_accounts DROP COLUMN selected_organization_id;
  END IF;
END $$;

DROP TABLE IF EXISTS linkedin_organizations;

COMMIT;
