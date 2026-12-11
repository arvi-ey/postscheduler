const pool = require("../config/db");
const { POST_QUEUE, publishConfirmed } = require("../config/rabbitmq");

const POLL_INTERVAL_MS = 5000;
const BATCH_SIZE = 50;

const assertStatusSchema = async () => {
  const { rows } = await pool.query(
    `SELECT character_maximum_length
     FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'scheduled_posts'
       AND column_name = 'status'`
  );

  const maxLength = rows[0]?.character_maximum_length;
  if (!rows.length || (maxLength !== null && Number(maxLength) < 21)) {
    throw new Error(
      "scheduled_posts.status must support verification_required; apply backend/sql/migrations/20261211_publish_verification.sql"
    );
  }
};

const startScheduler = async (channel) => {
  await assertStatusSchema();

  const recovered = await pool.query(`
    UPDATE scheduled_posts
    SET status = 'verification_required',
        last_error = COALESCE(
          NULLIF(last_error, ''),
          'Worker stopped during a LinkedIn publish attempt; verify before retrying.'
        )
    WHERE status = 'processing'
  `);

  if (recovered.rowCount > 0) {
    console.warn(
      `${recovered.rowCount} interrupted post(s) require LinkedIn verification`
    );
  }

  let polling = false;

  const poll = async () => {
    if (polling) return;
    polling = true;

    let client;
    let transactionStarted = false;

    try {
      client = await pool.connect();
      await client.query("BEGIN");
      transactionStarted = true;

      const { rows } = await client.query(
        `SELECT id
         FROM scheduled_posts
         WHERE status = 'scheduled'
           AND scheduled_at <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
         ORDER BY scheduled_at, id
         LIMIT $1
         FOR UPDATE SKIP LOCKED`,
        [BATCH_SIZE]
      );

      for (const post of rows) {
        await publishConfirmed(
          channel,
          POST_QUEUE,
          { postId: post.id, attempt: 0 },
          { messageId: `post-${post.id}-attempt-0` }
        );

        const updated = await client.query(
          `UPDATE scheduled_posts
           SET status = 'queued', last_error = NULL
           WHERE id = $1 AND status = 'scheduled'`,
          [post.id]
        );

        if (updated.rowCount !== 1) {
          throw new Error(`Could not mark post ${post.id} as queued`);
        }
      }

      await client.query("COMMIT");
      transactionStarted = false;

      if (rows.length > 0) {
        console.log(`Queued ${rows.length} due post(s)`);
      }
    } catch (error) {
      if (transactionStarted) {
        await client.query("ROLLBACK").catch((rollbackError) => {
          console.error("Scheduler rollback error:", rollbackError.message);
        });
      }
      console.error("Scheduler error:", error.message);
    } finally {
      client?.release();
      polling = false;
    }
  };

  await poll();
  const timer = setInterval(poll, POLL_INTERVAL_MS);
  return () => clearInterval(timer);
};

module.exports = startScheduler;
