const errorMiddleware = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = error.statusCode || 500;
  const status = error.status || "error";
  const message = error.isOperational
    ? error.message
    : "Internal server error";

  if (!error.isOperational) {
    console.error(error.message);
  }

  res.status(statusCode).json({ status, message });
};

module.exports = errorMiddleware;
