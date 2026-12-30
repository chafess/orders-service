const config = require("../config");
const { call } = require("./http");
const { HttpError } = require("../errors");

// null = aucune expédition. Toute autre erreur bloque l'annulation (on refuse par défaut).
async function getShipmentByOrder(orderId) {
  const res = await call(
    `${config.SHIPPING_URL}/api/shipments/order/${encodeURIComponent(orderId)}`
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new HttpError(503, "Impossible de vérifier l'expédition");
  return res.json();
}

module.exports = { getShipmentByOrder };
