BEGIN;

ALTER TABLE linkedin_accounts
  ADD COLUMN IF NOT EXISTS selected_organization_id VARCHAR(255);

CREATE TABLE IF NOT EXISTS linkedin_organizations (
  account_id INTEGER NOT NULL
    REFERENCES linkedin_accounts(id) ON DELETE CASCADE,
  organization_id VARCHAR(255) NOT NULL,
  organization_name TEXT NOT NULL,
  role VARCHAR(100) NOT NULL,
  PRIMARY KEY (account_id, organization_id)
);

ALTER TABLE scheduled_posts
  ADD COLUMN IF NOT EXISTS organization_id VARCHAR(255);

COMMIT;
