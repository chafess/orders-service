// Accès aux données d'Orders sur PostgreSQL (remplace SQLite)
const { Pool } = require("pg");
const crypto = require("crypto");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgres://orders:orders@localhost:5433/orders",
});
pool.on("error", (e) => console.error("PostgreSQL :", e.message));

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, customer_name TEXT NOT NULL,
    customer_address TEXT NOT NULL, customer_city TEXT NOT NULL,
    total DOUBLE PRECISION NOT NULL CHECK (total >= 0),
    status TEXT NOT NULL CHECK (status IN ('PENDING_PAYMENT','PAID','SHIPPED','DELIVERED','CANCELLED')),
    created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
    product_id INTEGER NOT NULL, name TEXT NOT NULL,
    price DOUBLE PRECISION NOT NULL CHECK (price >= 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0));
  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
  CREATE TABLE IF NOT EXISTS saga_log (
    order_id TEXT PRIMARY KEY, state TEXT NOT NULL, items JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
  CREATE TABLE IF NOT EXISTS outbox (
    id BIGSERIAL PRIMARY KEY, order_id TEXT NOT NULL, type TEXT NOT NULL,
    payload JSONB NOT NULL, published_at TIMESTAMPTZ);
`;

let initialized;
function ready() {
  if (!initialized) {
    initialized = pool.query(SCHEMA).catch((e) => { initialized = null; throw e; });
  }
  return initialized;
}

async function transaction(work) {
  await ready();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function query(sql, params) {
  await ready();
  return pool.query(sql, params);
}

async function toOrders(db, rows) {
  if (rows.length === 0) return [];
  const items = (await db.query(
    "SELECT * FROM order_items WHERE order_id = ANY($1) ORDER BY id",
    [rows.map((r) => r.id)]
  )).rows;
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    customer: { name: r.customer_name, address: r.customer_address, city: r.customer_city },
    items: items.filter((i) => i.order_id === r.id).map((i) => ({
      productId: i.product_id, name: i.name, price: i.price, quantity: i.quantity,
    })),
    total: r.total,
    status: r.status,
    createdAt: r.created_at,
  }));
}

async function getOrderById(id, db) {
  await ready();
  const conn = db || pool;
  const { rows } = await conn.query("SELECT * FROM orders WHERE id = $1", [id]);
  return (await toOrders(conn, rows))[0] || null;
}

async function getOrdersByUser(userId) {
  const { rows } = await query(
    "SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC", [userId]);
  return toOrders(pool, rows);
}

// L'événement est écrit dans la MÊME transaction que la donnée (Transactional Outbox)
async function addEvent(db, type, order) {
  await db.query("INSERT INTO outbox (order_id, type, payload) VALUES ($1, $2, $3)",
    [order.id, type, JSON.stringify(order)]);
}

const newOrderId = () => "order-" + crypto.randomUUID();

async function createOrder({ id, userId, customer, lines, total }) {
  return transaction(async (db) => {
    await db.query(
      `INSERT INTO orders VALUES ($1,$2,$3,$4,$5,$6,'PENDING_PAYMENT',$7)`,
      [id, userId, customer.name, customer.address, customer.city, total, new Date().toISOString()]);
    for (const l of lines) {
      await db.query(
        "INSERT INTO order_items (order_id, product_id, name, price, quantity) VALUES ($1,$2,$3,$4,$5)",
        [id, l.productId, l.name, l.unitPrice, l.quantity]);
    }
    await db.query("UPDATE saga_log SET state = 'COMPLETED', updated_at = now() WHERE order_id = $1", [id]);
    const order = await getOrderById(id, db);
    await addEvent(db, "OrderCreated", order);
    return order;
  });
}

// Change le statut seulement s'il n'a pas bougé entre-temps (évite une double annulation)
async function changeStatus(id, from, to) {
  return transaction(async (db) => {
    const r = await db.query("UPDATE orders SET status = $1 WHERE id = $2 AND status = $3", [to, id, from]);
    if (r.rowCount === 0) return null;
    const order = await getOrderById(id, db);
    if (to === "CANCELLED") {
      const items = order.items.map((i) => ({ productId: i.productId, quantity: i.quantity }));
      await db.query(
        `INSERT INTO saga_log (order_id, state, items) VALUES ($1,'COMPENSATION_PENDING',$2)
         ON CONFLICT (order_id) DO UPDATE SET state = 'COMPENSATION_PENDING', items = $2, updated_at = now()`,
        [id, JSON.stringify(items)]);
    }
    await addEvent(db, to === "CANCELLED" ? "OrderCancelled" : "OrderStatusChanged", order);
    return order;
  });
}

module.exports = { pool, ready, query, transaction, newOrderId, createOrder, getOrderById, getOrdersByUser, changeStatus };
