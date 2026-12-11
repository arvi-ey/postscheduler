const axios = require("axios");
const crypto = require("node:crypto");
const pool = require("../config/db");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");
const jwt = require("jsonwebtoken");
const { getLinkedInPersonUrn } = require("../utils/linkedin");
const LINKEDIN_OAUTH_STATE_COOKIE = "linkedin_oauth_state";
const LINKEDIN_OAUTH_STATE_MAX_AGE_MS = 10 * 60 * 1000;
const LINKEDIN_SCOPES = "openid profile w_member_social";

const authCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

const createLinkedInAuthorizationState = () =>
  jwt.sign(
    { nonce: crypto.randomBytes(16).toString("hex") },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );

const redirectToLinkedInAuthorization = (res) => {
  const state = createLinkedInAuthorizationState();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LINKEDIN_CLIENT_ID,
    redirect_uri: process.env.LINKEDIN_REDIRECT_URI,
    scope: LINKEDIN_SCOPES,
    state,
  });

  res.cookie(LINKEDIN_OAUTH_STATE_COOKIE, state, {
    ...authCookieOptions,
    maxAge: LINKEDIN_OAUTH_STATE_MAX_AGE_MS,
  });
  res.redirect(
    `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`
  );
};

const linkedinAuth = catchAsync((req, res) => {
  redirectToLinkedInAuthorization(res);
});

const linkedinCallback = catchAsync(async (req, res) => {
  const { code, error: authorizationError, error_description: errorDescription } =
    req.query;

  const clearOAuthState = () =>
    res.clearCookie(LINKEDIN_OAUTH_STATE_COOKIE, authCookieOptions);
  const queryState =
    typeof req.query.state === "string" ? req.query.state : "";
  const cookieState = req.cookies?.[LINKEDIN_OAUTH_STATE_COOKIE];
  if (!queryState || !cookieState || queryState !== cookieState) {
    clearOAuthState();
    throw new AppError(
      "LinkedIn sign-in state is missing or invalid. Please try signing in again.",
      400
    );
  }

  try {
    jwt.verify(queryState, process.env.JWT_SECRET);
  } catch {
    clearOAuthState();
    throw new AppError(
      "LinkedIn sign-in state expired or is invalid. Please try signing in again.",
      400
    );
  }

  clearOAuthState();
  if (typeof authorizationError === "string" && authorizationError) {
    const detail =
      typeof errorDescription === "string" && errorDescription
        ? `: ${errorDescription}`
        : "";
    throw new AppError(
      `LinkedIn authorization failed (${authorizationError})${detail}`,
      400
    );
  }

  if (typeof code !== "string" || !code) {
    throw new AppError(
      "LinkedIn returned neither an authorization code nor an error. Verify the authorized redirect URL in the LinkedIn Developer Portal.",
      400
    );
  }

  const tokenResponse = await axios.post(
    "https://www.linkedin.com/oauth/v2/accessToken",
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.LINKEDIN_REDIRECT_URI,
      client_id: process.env.LINKEDIN_CLIENT_ID,
      client_secret: process.env.LINKEDIN_CLIENT_SECRET,
    }).toString(),
    {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    }
  );

  const accessToken = tokenResponse.data.access_token;
  const expiresIn = tokenResponse.data.expires_in;

  if (
    typeof accessToken !== "string" ||
    !accessToken ||
    !Number.isFinite(Number(expiresIn)) ||
    Number(expiresIn) <= 0
  ) {
    throw new AppError("LinkedIn returned invalid access token data", 502);
  }

  const userResponse = await axios.get(
    "https://api.linkedin.com/v2/userinfo",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const personUrn = getLinkedInPersonUrn(userResponse.data?.sub);
  if (!personUrn) {
    throw new AppError("LinkedIn did not return a valid member ID", 502);
  }

  const linkedinUserId = personUrn.slice("urn:li:person:".length);
  const tokenExpiresAt = new Date(Date.now() + expiresIn * 1000);

  const result = await pool.query(
    `INSERT INTO linkedin_accounts
       (linkedin_user_id, access_token, token_expires_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (linkedin_user_id)
     DO UPDATE SET
       access_token = EXCLUDED.access_token,
       token_expires_at = EXCLUDED.token_expires_at
     RETURNING id`,
    [linkedinUserId, accessToken, tokenExpiresAt]
  );

  const accountId = result.rows[0].id;
  const token = jwt.sign({ accountId }, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });

  res.cookie("token", token, {
    ...authCookieOptions,
    maxAge: 24 * 60 * 60 * 1000,
  });

  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  res.redirect(new URL("/dashboard", frontendUrl).toString());
});

const getCurrentUser = catchAsync(async (req, res) => {
  const result = await pool.query(
    "SELECT id FROM linkedin_accounts WHERE id = $1",
    [req.accountId]
  );

  if (result.rows.length === 0) {
    throw new AppError("Account not found", 401);
  }

  res.status(200).json({
    status: "success",
    data: { accountId: result.rows[0].id },
  });
});

const logout = catchAsync((req, res) => {
  res.clearCookie("token", authCookieOptions);
  res.status(200).json({
    status: "success",
    message: "Logged out successfully",
  });
});

module.exports = {
  linkedinAuth,
  linkedinCallback,
  getCurrentUser,
  logout,
};