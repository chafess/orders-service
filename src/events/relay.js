// Publie dans Kafka les événements de la table outbox
const { Kafka, logLevel, Partitioners } = require("kafkajs");
const db = require("../db/database");

const brokers = process.env.KAFKA_BROKERS || "localhost:9092";
const TOPIC = "orders";
const producer = new Kafka({
  clientId: "orders-service", brokers: brokers.split(","), logLevel: logLevel.NOTHING, retry: { retries: 1 },
}).producer({ createPartitioner: Partitioners.DefaultPartitioner });
let connected = false;

async function publishPending() {
  await db.transaction(async (tx) => {
    const { rows } = await tx.query(
      "SELECT * FROM outbox WHERE published_at IS NULL ORDER BY id LIMIT 50 FOR UPDATE SKIP LOCKED");
    if (rows.length === 0) return;
    if (!connected) { await producer.connect(); connected = true; }
    await producer.send({
      topic: TOPIC,
      messages: rows.map((r) => ({
        key: r.order_id,
        value: JSON.stringify({ eventId: Number(r.id), type: r.type, order: r.payload }),
      })),
    });
    await tx.query("UPDATE outbox SET published_at = now() WHERE id = ANY($1)", [rows.map((r) => r.id)]);
    console.log(`Kafka : ${rows.map((r) => r.type).join(", ")}`);
  });
}

function every(ms, job, label) {
  let lastError;
  const run = async () => {
    try { await job(); lastError = null; }
    catch (e) {
      if (e.message !== lastError) console.error(`${label} : ${e.message}`);
      lastError = e.message;
    }
    setTimeout(run, ms).unref();
  };
  setTimeout(run, ms).unref();
}

module.exports = { publishPending, every, enabled: brokers !== "off" };
