// Copie data/orders.db (SQLite) vers PostgreSQL. Peut être relancé sans créer de doublons.
const path = require("path");
const Database = require("better-sqlite3");
const db = require("../src/db/database");

(async () => {
  const sqlite = new Database(path.join(__dirname, "..", "data", "orders.db"), { readonly: true });
  const orders = sqlite.prepare("SELECT * FROM orders").all();
  const items = sqlite.prepare("SELECT * FROM order_items").all();

  await db.transaction(async (tx) => {
    for (const o of orders) {
      await tx.query("INSERT INTO orders VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING",
        [o.id, o.user_id, o.customer_name, o.customer_address, o.customer_city, o.total, o.status, o.created_at]);
    }
    for (const i of items) {
      await tx.query("INSERT INTO order_items VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING",
        [i.id, i.order_id, i.product_id, i.name, i.price, i.quantity]);
    }
    await tx.query(
      "SELECT setval(pg_get_serial_sequence('order_items','id'), COALESCE(MAX(id),0)+1, false) FROM order_items");
    // Le tableau de bord doit aussi recevoir les anciennes commandes
    for (const o of orders) {
      const known = await tx.query("SELECT 1 FROM outbox WHERE order_id = $1 LIMIT 1", [o.id]);
      if (known.rowCount === 0)
        await db.getOrderById(o.id, tx).then((order) => tx.query(
          "INSERT INTO outbox (order_id, type, payload) VALUES ($1,'OrderImported',$2)",
          [o.id, JSON.stringify(order)]));
    }
  });

  for (const table of ["orders", "order_items"]) {
    const n = (await db.query(`SELECT count(*) FROM ${table}`)).rows[0].count;
    const source = table === "orders" ? orders.length : items.length;
    console.log(`${table} : SQLite = ${source}, PostgreSQL = ${n}`);
  }
  await db.pool.end();
})().catch((e) => { console.error("Migration échouée :", e.message); process.exit(1); });
