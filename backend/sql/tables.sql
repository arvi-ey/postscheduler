CREATE TABLE linkedin_accounts (
    id SERIAL PRIMARY KEY,
    linkedin_user_id VARCHAR(255) UNIQUE NOT NULL,
    access_token TEXT NOT NULL,
    token_expires_at TIMESTAMP NOT NULL
);

CREATE TABLE scheduled_posts (
    id SERIAL PRIMARY KEY,
    account_id INTEGER REFERENCES linkedin_accounts(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    scheduled_at TIMESTAMP NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'scheduled'
        CONSTRAINT scheduled_posts_status_allowed_check CHECK (status IN (
            'scheduled',
            'queued',
            'processing',
            'retrying',
            'published',
            'failed',
            'verification_required'
        )),
    retry_count INTEGER DEFAULT 0,
    linkedin_post_id TEXT,
    last_error TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT scheduled_posts_published_requires_linkedin_id CHECK (
        status <> 'published'
        OR (
            linkedin_post_id IS NOT NULL
            AND linkedin_post_id ~ '^urn:li:(share|ugcPost):[0-9]+$'
        )
    )
);