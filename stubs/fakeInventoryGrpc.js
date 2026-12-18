const path = require("path");
const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");

const def = protoLoader.loadSync(
  path.join(__dirname, "..", "proto", "inventory.proto"),
  { keepCase: true, defaults: true }
);
const pkg = grpc.loadPackageDefinition(def).inventory;

const stock = { 1: 12, 2: 20, 3: 8, 4: 25, 5: 10, 6: 15 };

function CheckAvailability(call, callback) {
  const { productId, quantity } = call.request;
  if (quantity <= 0)
    return callback({ code: grpc.status.INVALID_ARGUMENT, message: "quantity must be > 0" });
  const available = stock[productId];
  if (available === undefined)
    return callback({ code: grpc.status.NOT_FOUND, message: "unknown product" });
  console.log(`CheckAvailability(${productId}, ${quantity}) -> ${available >= quantity}`);
  callback(null, { available: available >= quantity, availableQuantity: available });
}

const server = new grpc.Server();
server.addService(pkg.InventoryService.service, { CheckAvailability });
server.bindAsync("0.0.0.0:50051", grpc.ServerCredentials.createInsecure(), (err) => {
  if (err) throw err;
  console.log("Fake Inventory gRPC sur 50051");
});