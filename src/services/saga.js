// État de la saga et compensation (libération du stock)
const db = require("../db/database");
const inventoryClient = require("../clients/inventoryClient");

async function start(orderId, items) {
  await db.query("INSERT INTO saga_log (order_id, state, items) VALUES ($1,'RESERVING',$2)",
    [orderId, JSON.stringify(items)]);
}

async function setState(orderId, state) {
  await db.query("UPDATE saga_log SET state = $2, updated_at = now() WHERE order_id = $1", [orderId, state]);
}

// Une seule réplique peut prendre une compensation donnée
async function compensate(orderId) {
  const { rows } = await db.query(
    `UPDATE saga_log SET state = 'COMPENSATING', updated_at = now()
     WHERE order_id = $1 AND state IN ('RESERVED','COMPENSATION_PENDING') RETURNING items`, [orderId]);
  if (rows.length === 0) return;
  try {
    await inventoryClient.release(rows[0].items);
  } catch (e) {
    await setState(orderId, "COMPENSATION_PENDING");
    console.error(`Compensation à rejouer pour ${orderId} : ${e.message}`);
    return;
  }
  await setState(orderId, "COMPENSATED");
  console.log(`Saga ${orderId} : stock libéré`);
}

// Rejoue les compensations en attente et les sagas interrompues par un crash
async function recover() {
  const { rows } = await db.query(
    `SELECT order_id FROM saga_log WHERE state = 'COMPENSATION_PENDING'
     OR (state = 'RESERVED' AND updated_at < now() - interval '1 minute')`);
  for (const r of rows) await compensate(r.order_id);
}

module.exports = { start, setState, compensate, recover };
