const jwt = require("jsonwebtoken");
const AppError = require("../utils/appError");

const protect = (req, res, next) => {
  const token = req.cookies.token;

  if (!token) {
    return next(new AppError("Please login first", 401));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.accountId = decoded.accountId;

    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return next(new AppError("Session expired. Please login again.", 401));
    }

    return next(new AppError("Invalid authentication token", 401));
  }
};

module.exports = protect;