const pool = require("../config/db");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

const createPost = catchAsync(async (req, res) => {
  const body = req.body || {};
  if (Object.hasOwn(body, "organizationId")) {
    throw new AppError(
      "Only personal-profile LinkedIn publishing is supported.",
      400
    );
  }
  const { content, scheduledAt } = body;

  if (!content || !scheduledAt) {
    throw new AppError("Content and schedule time are required", 400);
  }

  const scheduledDate = new Date(scheduledAt);
  if (
    Number.isNaN(scheduledDate.getTime()) ||
    scheduledDate.getTime() <= Date.now()
  ) {
    throw new AppError("Schedule time must be a valid future date", 400);
  }

  const result = await pool.query(
    `INSERT INTO scheduled_posts (account_id, content, scheduled_at)
     VALUES ($1, $2, $3::timestamptz AT TIME ZONE 'UTC')
     RETURNING id, account_id, content,
               scheduled_at AT TIME ZONE 'UTC' AS scheduled_at,
               status, retry_count, linkedin_post_id, last_error, created_at`,
    [req.accountId, content, scheduledDate.toISOString()]
  );

  res.status(201).json({
    message: "Post scheduled successfully",
    post: result.rows[0],
  });
});

const getPosts = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, account_id, content,
              scheduled_at AT TIME ZONE 'UTC' AS scheduled_at,
              status, retry_count, linkedin_post_id, last_error, created_at
       FROM scheduled_posts
       WHERE account_id = $1
       ORDER BY scheduled_at ASC`,
      [req.accountId]
    );

    res.status(200).json({
      success: true,
      posts: result.rows,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getPreviousPosts = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, account_id, content,
              scheduled_at AT TIME ZONE 'UTC' AS scheduled_at,
              status, retry_count, linkedin_post_id, last_error, created_at
       FROM scheduled_posts
       WHERE account_id = $1
       AND status IN ('published', 'failed', 'verification_required')
       ORDER BY scheduled_at DESC`,
      [req.accountId]
    );

    res.status(200).json({
      success: true,
      posts: result.rows,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { createPost, getPosts,getPreviousPosts };