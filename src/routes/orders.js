const express = require("express");
const service = require("../services/orderService");

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

router.get("/", wrap(async (req, res) => res.json(await service.listOrders(req.query.userId))));
router.get("/:id", wrap(async (req, res) => res.json(await service.getOrder(req.params.id))));
router.post("/", wrap(async (req, res) => res.status(201).json(await service.createOrder(req.body))));
router.patch("/:id/status", wrap(async (req, res) =>
  res.json(await service.updateStatus(req.params.id, req.body.status))));
router.post("/:id/cancel", wrap(async (req, res) => res.json(await service.cancelOrder(req.params.id))));

module.exports = router;
