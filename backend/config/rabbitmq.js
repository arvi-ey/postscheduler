const amqp = require("amqplib");

const POST_QUEUE = "linkedin-posts";
const RETRY_DELAYS_MS = [5000, 10000, 20000, 40000, 80000];

const retryQueueName = (attempt) => `${POST_QUEUE}.retry.${attempt}`;

const publishConfirmed = (channel, queue, payload, options = {}) =>
  new Promise((resolve, reject) => {
    try {
      channel.sendToQueue(
        queue,
        Buffer.from(JSON.stringify(payload)),
        {
          persistent: true,
          contentType: "application/json",
          ...options,
        },
        (error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        }
      );
    } catch (error) {
      reject(error);
    }
  });

const connectRabbitMQ = async () => {
  let connection;

  try {
    connection = await amqp.connect(
      process.env.RABBITMQ_URL || "amqp://localhost"
    );
    connection.on("error", (error) => {
      console.error("RabbitMQ connection error:", error.message);
    });
    const channel = await connection.createConfirmChannel();

    channel.on("error", (error) => {
      console.error("RabbitMQ channel error:", error.message);
    });
    channel.on("close", () => {
      console.error("RabbitMQ channel closed");
    });

    await channel.assertQueue(POST_QUEUE, { durable: true });

    for (let attempt = 1; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
      await channel.assertQueue(retryQueueName(attempt), {
        durable: true,
        arguments: {
          "x-message-ttl": RETRY_DELAYS_MS[attempt - 1],
          "x-dead-letter-exchange": "",
          "x-dead-letter-routing-key": POST_QUEUE,
        },
      });
    }

    console.log("RabbitMQ connected");
    return { connection, channel };
  } catch (error) {
    if (connection) {
      await connection.close().catch((closeError) => {
        console.error("RabbitMQ cleanup error:", closeError.message);
      });
    }
    throw error;
  }
};

module.exports = {
  connectRabbitMQ,
  POST_QUEUE,
  RETRY_DELAYS_MS,
  retryQueueName,
  publishConfirmed,
};
