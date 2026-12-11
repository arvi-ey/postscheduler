const PERSON_URN_PREFIX = "urn:li:person:";
const PERSON_URN_PATTERN = /^urn:li:person:[A-Za-z0-9_-]+$/;
const POST_URN_PATTERN = /^urn:li:(?:share|ugcPost):[0-9]+$/;
const SAFE_RETRY_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "EAI_AGAIN",
  "ENOTFOUND",
]);

const getLinkedInPersonUrn = (linkedinUserId) => {
  if (typeof linkedinUserId !== "string") return null;

  const value = linkedinUserId.trim();
  const personUrn = value.startsWith(PERSON_URN_PREFIX)
    ? value
    : `${PERSON_URN_PREFIX}${value}`;

  return PERSON_URN_PATTERN.test(personUrn) ? personUrn : null;
};

const isValidLinkedInPostId = (postId) =>
  typeof postId === "string" && POST_URN_PATTERN.test(postId.trim());

const getRestliPostId = (headers = {}) => {
  const header =
    (typeof headers.get === "function"
      ? headers.get("x-restli-id")
      : undefined) ??
    Object.entries(headers).find(
      ([name]) => name.toLowerCase() === "x-restli-id"
    )?.[1];

  return typeof header === "string" ? header.trim() : null;
};

const getPostCreateResult = (response) => {
  if (response?.status !== 201) {
    return {
      confirmed: false,
      reason: `LinkedIn returned HTTP ${response?.status ?? "unknown"}; expected HTTP 201.`,
    };
  }

  const linkedinPostId = getRestliPostId(response.headers);
  if (!isValidLinkedInPostId(linkedinPostId)) {
    return {
      confirmed: false,
      reason: "LinkedIn returned HTTP 201 without a valid x-restli-id.",
    };
  }

  return { confirmed: true, linkedinPostId };
};

const classifyLinkedInFailure = (error) => {
  const status = error.response?.status;

  if (
    status === 429 ||
    (!status && SAFE_RETRY_ERROR_CODES.has(error.code))
  ) {
    return "retry";
  }

  if (!status || status === 408 || status === 409 || status >= 500) {
    return "verification_required";
  }

  return "failed";
};

module.exports = {
  classifyLinkedInFailure,
  getLinkedInPersonUrn,
  getPostCreateResult,
  isValidLinkedInPostId,
};
