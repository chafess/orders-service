const inventoryGrpc = require("../clients/inventoryGrpcClient");
const config = require("../config");
const db = require("../db/database");
const saga = require("./saga");
const relay = require("../events/relay");
const catalogClient = require("../clients/catalogClient");
const inventoryClient = require("../clients/inventoryClient");
const shippingClient = require("../clients/shippingClient");
const { HttpError } = require("../errors");

const TRANSITIONS = {
  PENDING_PAYMENT: ["PAID", "CANCELLED"],
  PAID: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

async function listOrders(userId) {
  if (!userId) throw new HttpError(400, "userId est obligatoire");
  return db.getOrdersByUser(userId);
}

async function getOrder(id) {
  const order = await db.getOrderById(id);
  if (!order) throw new HttpError(404, "Commande introuvable");
  return order;
}

// Saga orchestrée : Orders pilote les étapes et les compensations
async function createOrder({ userId, customer, items }) {
  if (!userId) throw new HttpError(400, "userId est obligatoire");
  if (!customer || !customer.name || !customer.address || !customer.city)
    throw new HttpError(400, "customer (name, address, city) est obligatoire");
  if (!Array.isArray(items) || items.length === 0)
    throw new HttpError(400, "La commande doit contenir au moins un article");
  for (const i of items) {
    if (!Number.isInteger(i.productId) || !Number.isInteger(i.quantity) || i.quantity <= 0)
      throw new HttpError(400, "Chaque article doit avoir productId et quantity > 0");
  }

  const lines = await catalogClient.getPricedItems(items);
  const total = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);

  if (config.USE_GRPC_CHECK) {
    const enough = await inventoryGrpc.checkAvailability(items);
    if (!enough) throw new HttpError(409, "Stock insuffisant");
  }

  const id = db.newOrderId();
  await saga.start(id, items);

  // Étape 1 : réserver le stock
  let reserved;
  try {
    reserved = await inventoryClient.reserve(items);
  } catch (e) {
    await saga.setState(id, "NEEDS_REVIEW"); // résultat inconnu : ne pas libérer à l'aveugle
    throw e;
  }
  if (!reserved) {
    await saga.setState(id, "REJECTED");
    throw new HttpError(409, "Stock insuffisant");
  }

  // Étape 2 : enregistrer la commande, sinon compenser l'étape 1
  try {
    await saga.setState(id, "RESERVED");
    return await db.createOrder({ id, userId, customer, lines, total });
  } catch (e) {
    console.error(e.message);
    await saga.compensate(id).catch((err) => console.error(err.message));
    throw new HttpError(500, "Erreur lors de l'enregistrement de la commande");
  }
}

async function updateStatus(id, status) {
  if (!Object.keys(TRANSITIONS).includes(status))
    throw new HttpError(400, `Statut invalide : ${status}`);
  const order = await getOrder(id);
  if (!TRANSITIONS[order.status].includes(status))
    throw new HttpError(409, `Transition interdite : ${order.status} → ${status}`);
  const updated = await db.changeStatus(id, order.status, status);
  if (!updated) throw new HttpError(409, "La commande a changé, réessayez");
  if (status === "CANCELLED") await saga.compensate(id);
  return updated;
}

async function cancelOrder(id) {
  const order = await getOrder(id);
  if (!["PENDING_PAYMENT", "PAID"].includes(order.status))
    throw new HttpError(409, "Cette commande ne peut plus être annulée");
  const shipment = await shippingClient.getShipmentByOrder(id);
  if (shipment && !["PREPARING", "CANCELLED"].includes(shipment.status))
    throw new HttpError(409, "Impossible d'annuler une commande déjà expédiée");
  return updateStatus(id, "CANCELLED");
}

relay.every(5000, saga.recover, "Saga");
if (relay.enabled) relay.every(2000, relay.publishPending, "Kafka");

module.exports = { listOrders, getOrder, createOrder, updateStatus, cancelOrder };
