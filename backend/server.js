require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const postRoutes = require("./routes/postRoutes");
const authRoutes = require("./routes/authRoutes");
const errorMiddleware = require("./utils/errorMiddleware");
const pool = require("./config/db");
const startBackgroundProcessing = require("./workers/backgroundProcessing");

const app = express();

app.use(express.json(), cookieParser());
app.use(
  cors({
    origin: ["http://localhost:5173", "http://localhost:5174"],
    credentials: true,
  })
);

app.get("/", (req, res) => {
  res.send("Hello from PostScheduler");
});

app.use("/auth", authRoutes);
app.use("/posts", postRoutes);
app.use(errorMiddleware);

const PORT = Number(process.env.PORT ?? 5000);

pool.query("SELECT 1")
  .then(() => {
    console.log("PostgreSQL connected");
  })
  .catch((error) => {
    console.error("PostgreSQL connection error:", error.message);
  });

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  startBackgroundProcessing();
});