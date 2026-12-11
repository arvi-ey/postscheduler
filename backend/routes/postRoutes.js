const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const {
  createPost,
  getPosts,
  getPreviousPosts,
} = require("../controllers/postController");

router.post("/", protect, createPost);
router.get("/", protect, getPosts);
router.get("/previous", protect, getPreviousPosts);

module.exports = router;