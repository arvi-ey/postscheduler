const express = require("express");

const {
  linkedinAuth,
  linkedinCallback,
  getCurrentUser,
  logout,
} = require("../controllers/authController");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/linkedin", linkedinAuth);

router.get("/linkedin/callback", linkedinCallback);

router.get("/me", protect, getCurrentUser);
router.post("/logout", logout);

module.exports = router;