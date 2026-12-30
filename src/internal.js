// API interne en mTLS : seuls les services munis d'un certificat signé par notre CA
const fs = require("fs");
const path = require("path");
const https = require("https");
const express = require("express");
const service = require("./services/orderService");
const errorHandler = require("./errorHandler");
const { HttpError } = require("./errors");

// Identité (CN du certificat) -> statuts que ce service a le droit d'appliquer
const ALLOWED = {
  "payments-service": ["PAID"],
  "shipping-service": ["SHIPPED", "DELIVERED"],
};

function createInternalServer(dir) {
  const read = (file) => fs.readFileSync(path.join(dir, file));
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.body ??= {};
    req.caller = req.socket.getPeerCertificate().subject?.CN;
    next(ALLOWED[req.caller] ? undefined : new HttpError(403, "Service non autorisé"));
  });
  app.get("/internal/orders/:id", (req, res, next) =>
    service.getOrder(req.params.id).then((o) => res.json(o), next));
  app.patch("/internal/orders/:id/status", (req, res, next) => {
    if (!ALLOWED[req.caller].includes(req.body.status))
      return next(new HttpError(403, `${req.caller} ne peut pas appliquer ce statut`));
    service.updateStatus(req.params.id, req.body.status).then((o) => res.json(o), next);
  });
  app.use(errorHandler);

  return https.createServer({
    key: read("orders-service.key"),
    cert: read("orders-service.crt"),
    ca: read("ca.crt"),
    requestCert: true,
    rejectUnauthorized: true,
    minVersion: "TLSv1.2",
  }, app);
}

module.exports = { createInternalServer };
