const express = require("express");
const service = require("../services/orderService");
const context = require("../context");
const { authenticate, requireAdmin, assertOwnerOrAdmin } = require("../security/auth");
const { HttpError } = require("../errors");

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

router.use(authenticate);
// Le token de l'utilisateur est relayé à Inventory et Shipping
router.use((req, res, next) => context.run({ authorization: req.get("authorization") }, next));

async function ownedOrder(req) {
  const order = await service.getOrder(req.params.id);
  assertOwnerOrAdmin(req.user, order.userId);
  return order;
}

router.get("/", wrap(async (req, res) => {
  const userId = req.query.userId;
  if (userId) assertOwnerOrAdmin(req.user, userId);
  res.json(await service.listOrders(userId));
}));
router.get("/:id", wrap(async (req, res) => res.json(await ownedOrder(req))));
router.post("/", wrap(async (req, res) => {
  // L'identité vient du token, pas du corps de la requête
  if (req.body.userId && req.body.userId !== req.user.id)
    throw new HttpError(403, "userId différent de l'utilisateur connecté");
  res.status(201).json(await service.createOrder({ ...req.body, userId: req.user.id }));
}));
router.patch("/:id/status", requireAdmin, wrap(async (req, res) =>
  res.json(await service.updateStatus(req.params.id, req.body.status))));
router.post("/:id/cancel", wrap(async (req, res) => {
  await ownedOrder(req);
  res.json(await service.cancelOrder(req.params.id));
}));

module.exports = router;
