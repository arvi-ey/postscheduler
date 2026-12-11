const { once } = require("node:events");
const pool = require("../config/db");
const { connectRabbitMQ } = require("../config/rabbitmq");
const startScheduler = require("./scheduler");
const startPostWorker = require("./postWorker");

const rabbitTarget = new URL(process.env.RABBITMQ_URL || "amqp://localhost");
const lockKey = `postscheduler-background-processing:${rabbitTarget.host}${rabbitTarget.pathname}`;

const retry = () => setTimeout(startBackgroundProcessing, 5000);

const startBackgroundProcessing = async () => {
  let lockClient;
  let lockClientError;
  let rabbit;
  let connectionClosed = false;
  let stopScheduler;
  let lockErrorController;

  try {
    lockClient = await pool.connect();
    const { rows } = await lockClient.query(
      "SELECT pg_try_advisory_lock(hashtext($1)::bigint) AS acquired",
      [lockKey]
    );

    if (!rows[0].acquired) {
      lockClient.release();
      lockClient = null;
      retry();
      return;
    }

    lockErrorController = new AbortController();
    const lockLost = once(lockClient, "error", {
      signal: lockErrorController.signal,
    }).then(
      ([error]) => error,
      () => null
    );

    rabbit = await connectRabbitMQ();
    const connectionLost = once(rabbit.connection, "close").then(
      () => {
        connectionClosed = true;
        return null;
      },
      (error) => error
    );
    const channelLost = once(rabbit.channel, "close").then(
      () => new Error("RabbitMQ channel closed; reconnecting"),
      (error) => error
    );

    stopScheduler = await startScheduler(rabbit.channel);
    await startPostWorker(rabbit.channel);

    const failure = await Promise.race([
      lockLost,
      connectionLost,
      channelLost,
    ]);
    if (failure) {
      lockClientError = failure;
      throw failure;
    }
    console.error("RabbitMQ connection closed; reconnecting");
  } catch (error) {
    console.error("Background processing error:", error.message);
  } finally {
    lockErrorController?.abort();
    stopScheduler?.();
    if (rabbit && !connectionClosed) {
      await rabbit.connection.close().catch((error) => {
        console.error("RabbitMQ shutdown error:", error.message);
      });
    }
    if (lockClient) {
      if (!lockClientError) {
        await lockClient
          .query("SELECT pg_advisory_unlock(hashtext($1)::bigint)", [lockKey])
          .catch((error) => {
            console.error("Background lock release error:", error.message);
            lockClientError = error;
          });
      }
      lockClient.release(lockClientError || undefined);
    }
  }

  retry();
};

module.exports = startBackgroundProcessing;
