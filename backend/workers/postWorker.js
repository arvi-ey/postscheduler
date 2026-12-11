const axios = require("axios");
const pool = require("../config/db");
const {
  POST_QUEUE,
  RETRY_DELAYS_MS,
  retryQueueName,
  publishConfirmed,
} = require("../config/rabbitmq");
const {
  classifyLinkedInFailure,
  getLinkedInPersonUrn,
  getPostCreateResult,
  isValidLinkedInPostId,
} = require("../utils/linkedin");

const LINKEDIN_POSTS_URL = "https://api.linkedin.com/rest/posts";
const LINKEDIN_API_VERSION =
  process.env.LINKEDIN_API_VERSION || "202611";
const MAX_RETRIES = RETRY_DELAYS_MS.length;

const getAttempt = (payload) =>
  Number.isInteger(payload.attempt) && payload.attempt >= 0
    ? payload.attempt
    : 0;

const getLinkedInError = (error) => {
  const status = error.response?.status;
  const message =
    error.response?.data?.message ||
    error.message ||
    "LinkedIn request failed without an error message";
  return `${status ? `LinkedIn HTTP ${status}: ` : ""}${message}`.slice(
    0,
    1000
  );
};

const claimPost = async (postId, attempt) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `SELECT sp.id, sp.account_id, sp.content, sp.scheduled_at, sp.status,
              sp.scheduled_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS is_future,
              sp.retry_count, sp.linkedin_post_id, la.access_token,
              la.linkedin_user_id, la.token_expires_at
       FROM scheduled_posts sp
       LEFT JOIN linkedin_accounts la ON la.id = sp.account_id
       WHERE sp.id = $1
       FOR UPDATE OF sp`,
      [postId]
    );

    if (rows.length === 0) {
      await client.query("COMMIT");
      return null;
    }

    const post = rows[0];
    const retryCount = Number(post.retry_count) || 0;

    if (post.status === "published") {
      if (!isValidLinkedInPostId(post.linkedin_post_id)) {
        await client.query(
          `UPDATE scheduled_posts
           SET status = 'verification_required',
               last_error = 'Published state has no valid LinkedIn post ID; verify manually.'
           WHERE id = $1`,
          [postId]
        );
      }
      await client.query("COMMIT");
      return null;
    }

    if (post.status === "failed" || post.status === "verification_required") {
      await client.query("COMMIT");
      return null;
    }

    if (post.linkedin_post_id || post.status === "processing") {
      await client.query(
        `UPDATE scheduled_posts
         SET status = 'verification_required',
             last_error = 'A previous LinkedIn publish attempt has an uncertain outcome; verify it before retrying.'
         WHERE id = $1`,
        [postId]
      );
      await client.query("COMMIT");
      return null;
    }

    if (!["scheduled", "queued", "retrying"].includes(post.status)) {
      await client.query("COMMIT");
      return null;
    }

    if (post.status === "retrying" && attempt < retryCount) {
      await client.query("COMMIT");
      return { recoveryAttempt: retryCount };
    }

    if (post.is_future) {
      await client.query(
        `UPDATE scheduled_posts
         SET status = 'scheduled'
         WHERE id = $1 AND status IN ('queued', 'retrying')`,
        [postId]
      );
      await client.query("COMMIT");
      return null;
    }

    await client.query(
      `UPDATE scheduled_posts
       SET status = 'processing', last_error = NULL
       WHERE id = $1`,
      [postId]
    );

    await client.query("COMMIT");
    return { ...post, retry_count: retryCount };
  } catch (error) {
    await client.query("ROLLBACK").catch((rollbackError) => {
      console.error("Worker rollback error:", rollbackError.message);
    });
    throw error;
  } finally {
    client.release();
  }
};

const markFailed = async (postId, message, retryCount) => {
  const result = await pool.query(
    `UPDATE scheduled_posts
     SET status = 'failed', retry_count = GREATEST(retry_count, $2),
         last_error = $3
     WHERE id = $1 AND status = 'processing'`,
    [postId, retryCount, message]
  );

  if (result.rowCount !== 1) {
    console.warn(`Post ${postId} was not marked failed; its state changed`);
  }
};

const markVerificationRequired = async (postId, message, linkedinPostId = null) => {
  const result = await pool.query(
    `UPDATE scheduled_posts
     SET status = 'verification_required',
         linkedin_post_id = COALESCE(linkedin_post_id, $3),
         last_error = $2
     WHERE id = $1
       AND status IN ('processing', 'verification_required')
     RETURNING id`,
    [postId, message.slice(0, 1000), linkedinPostId]
  );

  if (result.rowCount !== 1) {
    console.warn(
      `Post ${postId} was not marked for verification; its state changed`
    );
  }
};

const handlePublishFailure = async (channel, post, payload, error) => {
  const errorMessage = getLinkedInError(error);
  const disposition = classifyLinkedInFailure(error);

  if (disposition === "verification_required") {
    await markVerificationRequired(
      post.id,
      `${errorMessage}. LinkedIn may have accepted the post; verify it before retrying.`
    );
    console.error(
      `Post ${post.id} requires LinkedIn verification: ${errorMessage}`
    );
    return;
  }

  const attempt = Math.max(getAttempt(payload), Number(post.retry_count) || 0) + 1;

  if (disposition === "failed" || attempt > MAX_RETRIES) {
    await markFailed(post.id, errorMessage, Number(post.retry_count) || 0);
    console.error(`Post ${post.id} failed permanently: ${errorMessage}`);
    return;
  }

  const updated = await pool.query(
    `UPDATE scheduled_posts
     SET status = 'retrying', retry_count = $2, last_error = $3
     WHERE id = $1 AND status = 'processing'
     RETURNING id`,
    [post.id, attempt, errorMessage]
  );

  if (updated.rowCount !== 1) {
    console.warn(`Post ${post.id} was not scheduled for retry; its state changed`);
    return;
  }

  await publishConfirmed(
    channel,
    retryQueueName(attempt),
    { postId: post.id, attempt },
    {
      messageId: `post-${post.id}-attempt-${attempt}`,
    }
  );

  console.warn(
    `Post ${post.id} will retry in ${RETRY_DELAYS_MS[attempt - 1]}ms (attempt ${attempt})`
  );
};

const publishPost = async (channel, post, payload) => {
  if (!post.access_token || !post.linkedin_user_id) {
    await markFailed(
      post.id,
      "LinkedIn account credentials are missing; reconnect the account.",
      post.retry_count
    );
    return;
  }

  const tokenExpiresAt = new Date(post.token_expires_at).getTime();
  if (!Number.isFinite(tokenExpiresAt) || tokenExpiresAt <= Date.now()) {
    await markFailed(
      post.id,
      "LinkedIn access token has expired or is invalid; reconnect the account.",
      post.retry_count
    );
    return;
  }

  if (!/^\d{6}$/.test(LINKEDIN_API_VERSION)) {
    await markFailed(
      post.id,
      "LINKEDIN_API_VERSION must use the YYYYMM format.",
      post.retry_count
    );
    return;
  }

  const author = getLinkedInPersonUrn(post.linkedin_user_id);
  if (!author) {
    await markFailed(
      post.id,
      "LinkedIn returned an invalid member ID; reconnect the account.",
      post.retry_count
    );
    return;
  }

  let response;
  try {
    response = await axios.post(
      LINKEDIN_POSTS_URL,
      {
        author,
        commentary: post.content,
        visibility: "PUBLIC",
        distribution: {
          feedDistribution: "MAIN_FEED",
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false,
      },
      {
        timeout: 15000,
        headers: {
          Authorization: `Bearer ${post.access_token}`,
          "Content-Type": "application/json",
          "X-Restli-Protocol-Version": "2.0.0",
          "LinkedIn-Version": LINKEDIN_API_VERSION,
        },
      }
    );
  } catch (error) {
    await handlePublishFailure(channel, post, payload, error);
    return;
  }

  const confirmation = getPostCreateResult(response);
  if (!confirmation.confirmed) {
    await markVerificationRequired(
      post.id,
      confirmation.reason
    );
    console.error(
      `Post ${post.id} requires LinkedIn verification: ${confirmation.reason}`
    );
    return;
  }

  const { linkedinPostId } = confirmation;
  try {
    const updated = await pool.query(
      `UPDATE scheduled_posts
       SET status = 'published', linkedin_post_id = $2, last_error = NULL
       WHERE id = $1 AND (linkedin_post_id IS NULL OR linkedin_post_id = $2)
       RETURNING id`,
      [post.id, linkedinPostId]
    );

    if (updated.rowCount !== 1) {
      const current = await pool.query(
        "SELECT status, linkedin_post_id FROM scheduled_posts WHERE id = $1",
        [post.id]
      );
      if (
        current.rows[0]?.status === "published" &&
        current.rows[0]?.linkedin_post_id === linkedinPostId
      ) {
        return;
      }

      await markVerificationRequired(
        post.id,
        `LinkedIn returned HTTP 201 and ${linkedinPostId}, but the post state could not be safely updated.`,
        linkedinPostId
      );
      return;
    }
  } catch (error) {
    try {
      await markVerificationRequired(
        post.id,
        `LinkedIn returned HTTP 201 and ${linkedinPostId}, but saving the published state failed: ${error.message}`,
        linkedinPostId
      );
    } catch (verificationError) {
      console.error(
        `Could not persist LinkedIn confirmation for post ${post.id} (${linkedinPostId}):`,
        verificationError.message
      );
      throw error;
    }
    console.error(
      `Post ${post.id} has LinkedIn ID ${linkedinPostId} but requires database verification`
    );
    return;
  }

  console.log(`Post ${post.id} published to LinkedIn (${linkedinPostId})`);
};

const processMessage = async (channel, message) => {
  let payload;
  try {
    payload = JSON.parse(message.content.toString());
  } catch (error) {
    console.error("Discarding invalid post queue message:", error.message);
    channel.reject(message, false);
    return;
  }

  if (!Number.isSafeInteger(payload.postId) || payload.postId < 1) {
    console.error("Discarding post queue message with an invalid postId");
    channel.reject(message, false);
    return;
  }

  const post = await claimPost(payload.postId, getAttempt(payload));

  if (!post) {
    channel.ack(message);
    return;
  }

  if (post.recoveryAttempt) {
    await publishConfirmed(
      channel,
      retryQueueName(post.recoveryAttempt),
      { postId: payload.postId, attempt: post.recoveryAttempt },
      {
        messageId: `post-${payload.postId}-attempt-${post.recoveryAttempt}`,
      }
    );
    channel.ack(message);
    return;
  }

  await publishPost(channel, post, payload);
  channel.ack(message);
};

const startPostWorker = async (channel) => {
  await channel.prefetch(1);
  const { consumerTag } = await channel.consume(
    POST_QUEUE,
    (message) => {
      if (!message) return;

      processMessage(channel, message).catch((error) => {
        console.error("Post worker error:", error.message);
        try {
          channel.nack(message, false, true);
        } catch (nackError) {
          console.error("Could not requeue post message:", nackError.message);
        }
      });
    },
    { noAck: false }
  );

  console.log(`LinkedIn post worker started (${consumerTag})`);
};

module.exports = startPostWorker;
