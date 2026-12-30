module.exports = {
  PORT: process.env.PORT || 8084,
  MTLS_PORT: process.env.MTLS_PORT || 8444,
  MTLS_DIR: process.env.MTLS_DIR || "certs",
  FRONTEND_ORIGINS: ["http://localhost:5173", "http://localhost:5174"],
  CATALOG_URL: process.env.CATALOG_URL || "http://localhost:8082",
  INVENTORY_URL: process.env.INVENTORY_URL || "http://localhost:8083",
  SHIPPING_URL: process.env.SHIPPING_URL || "http://localhost:8086",
  INVENTORY_GRPC_URL: process.env.INVENTORY_GRPC_URL || "localhost:50051",
  USE_GRPC_CHECK: process.env.USE_GRPC_CHECK !== "false",
  TIMEOUT_MS: 3000,
};
