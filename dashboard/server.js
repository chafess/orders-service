// Tableau de bord (CQRS) : consomme Kafka, remplit un Read Model, l'expose en REST
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");
const { Kafka, logLevel } = require("kafkajs");
const { authenticate, requireAdmin } = require("../src/security/auth");
const errorHandler = require("../src/errorHandler");

const pool = new Pool({
  connectionString: process.env.DASHBOARD_DATABASE_URL || "postgres://orders:orders@localhost:5433/dashboard",
});

// Idempotent : un événement déjà reçu ou plus ancien est ignoré
async function apply({ eventId, order }) {
  await pool.query(
    `INSERT INTO order_view (id, user_id, total, status, items, event_id) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (id) DO UPDATE SET total = $3, status = $4, items = $5, event_id = $6
     WHERE order_view.event_id < $6`,
    [order.id, order.userId, order.total, order.status, JSON.stringify(order.items), eventId]);
}

async function summary() {
  const byStatus = (await pool.query(
    "SELECT status, count(*)::int AS count FROM order_view GROUP BY status")).rows;
  const totals = (await pool.query(
    `SELECT count(*)::int AS orders,
     COALESCE(sum(total) FILTER (WHERE status IN ('PAID','SHIPPED','DELIVERED')),0) AS revenue
     FROM order_view`)).rows[0];
  const topProducts = (await pool.query(
    `SELECT i->>'name' AS name, sum((i->>'quantity')::int)::int AS quantity
     FROM order_view, jsonb_array_elements(items) AS i
     WHERE status <> 'CANCELLED' GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 5`)).rows;
  return { totalOrders: totals.orders, revenue: totals.revenue, byStatus, topProducts };
}

async function main() {
  await pool.query(`CREATE TABLE IF NOT EXISTS order_view (
    id TEXT PRIMARY KEY, user_id TEXT, total DOUBLE PRECISION, status TEXT, items JSONB, event_id BIGINT)`);
  const app = express();
  app.use(cors());
  app.get("/api/dashboard", authenticate, requireAdmin, (req, res, next) => summary().then((s) => res.json(s), next));
  app.use(errorHandler);
  app.listen(8091, () => console.log("Dashboard sur http://localhost:8091/api/dashboard"));

  const consumer = new Kafka({
    clientId: "dashboard", brokers: (process.env.KAFKA_BROKERS || "localhost:9092").split(","),
    logLevel: logLevel.ERROR,
  }).consumer({ groupId: "dashboard" });
  await consumer.connect();
  await consumer.subscribe({ topic: "orders", fromBeginning: true });
  await consumer.run({
    eachMessage: async ({ message }) => {
      const event = JSON.parse(message.value.toString());
      await apply(event);
      console.log(`Reçu ${event.type} ${event.order.id}`);
    },
  });
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { apply, summary, pool };
