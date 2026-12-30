const fs = require("fs");
const express = require("express");
const cors = require("cors");
const config = require("./config");
const ordersRouter = require("./routes/orders");
const errorHandler = require("./errorHandler");
const { createInternalServer } = require("./internal");

const app = express();
app.use(cors({ origin: config.FRONTEND_ORIGINS }));
app.use(express.json());
app.use((req, res, next) => { req.body ??= {}; next(); });

app.get("/health", (req, res) =>
  res.json({ service: "orders", status: "UP" })
);

app.use("/api/orders", ordersRouter);
app.use(errorHandler);

if (require.main === module) {
  app.listen(config.PORT, () =>
    console.log(`Orders service sur http://localhost:${config.PORT}`)
  );
  if (fs.existsSync(`${config.MTLS_DIR}/orders-service.key`)) {
    createInternalServer(config.MTLS_DIR).listen(config.MTLS_PORT, () =>
      console.log(`API interne mTLS sur https://localhost:${config.MTLS_PORT}`));
  } else {
    console.log("mTLS désactivé : certificats absents (voir scripts/gen-certs.sh)");
  }
}

module.exports = app;
