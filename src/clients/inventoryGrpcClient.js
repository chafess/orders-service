const path = require("path");
const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");
const config = require("../config");
const { HttpError } = require("../errors");

const definition = protoLoader.loadSync(
  path.join(__dirname, "..", "..", "proto", "inventory.proto"),
  { keepCase: true, longs: String, enums: String, defaults: true }
);
const pkg = grpc.loadPackageDefinition(definition).inventory;

// Le canal reste ouvert et est réutilisé (connexion HTTP/2 persistante)
const client = new pkg.InventoryService(
  config.INVENTORY_GRPC_URL,
  grpc.credentials.createInsecure()
);

// Traduit un code gRPC en erreur HTTP pour le frontend
function toHttpError(err) {
  switch (err.code) {
    case grpc.status.UNAVAILABLE:
    case grpc.status.DEADLINE_EXCEEDED:
      return new HttpError(503, "Service Inventory indisponible");
    case grpc.status.NOT_FOUND:
      return new HttpError(404, "Produit introuvable dans Inventory");
    case grpc.status.INVALID_ARGUMENT:
      return new HttpError(400, "Requête de stock invalide");
    default:
      return new HttpError(503, "Erreur du service Inventory");
  }
}

function checkOne(productId, quantity) {
  return new Promise((resolve, reject) => {
    client.CheckAvailability(
      { productId: String(productId), quantity },
      { deadline: new Date(Date.now() + config.TIMEOUT_MS) },
      (err, res) => (err ? reject(toHttpError(err)) : resolve(res))
    );
  });
}

// true = tout est disponible, false = au moins un article manque
async function checkAvailability(items) {
  const results = await Promise.all(
    items.map((i) => checkOne(i.productId, i.quantity))
  );
  return results.every((r) => r.available);
}

module.exports = { checkAvailability };