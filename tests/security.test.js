// Lab 9, Q7 (JWT) et Q10 (mTLS). Nécessite PostgreSQL et les certificats.
process.env.JWT_SECRET ||= "secret-de-test-au-moins-32-caracteres";
process.env.KAFKA_BROKERS = "off";

const { test, before, after } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const https = require("https");
const app = require("../src/app");
const db = require("../src/db/database");
const { createInternalServer } = require("../src/internal");
const { makeToken } = require("../scripts/make-token");

let server, internal, base, orderId;

before(async () => {
  orderId = db.newOrderId();
  await db.createOrder({
    id: orderId, userId: "user-1", total: 100,
    customer: { name: "Test", address: "Rue 1", city: "Casablanca" },
    lines: [{ productId: 1, name: "Produit test", unitPrice: 100, quantity: 1 }],
  });
  server = app.listen(0);
  internal = createInternalServer("certs").listen(0);
  base = `http://localhost:${server.address().port}/api/orders`;
});
after(async () => {
  server.close();
  internal.close();
  await db.pool.end();
});

async function http(token, path = `/${orderId}`, method = "GET", body) {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return res.status;
}

test("Q7a sans JWT : 401", async () => assert.equal(await http(), 401));
test("Q7b JWT invalide ou expiré : 401", async () => {
  assert.equal(await http("abc.def.ghi"), 401);
  assert.equal(await http(makeToken("user-1", "CUSTOMER", "-1m")), 401);
  assert.equal(await http(makeToken("user-1", "ADMIN", "5m", "un-autre-secret-de-32-caracteres!!")), 401);
});
test("Q7c permissions insuffisantes : 403", async () => {
  const other = makeToken("user-2");
  assert.equal(await http(other), 403);
  assert.equal(await http(other, "?userId=user-1"), 403);
  assert.equal(await http(other, `/${orderId}/cancel`, "POST"), 403);
  assert.equal(await http(other, "", "POST", { userId: "user-1" }), 403);
  assert.equal(await http(makeToken("user-1"), `/${orderId}/status`, "PATCH", { status: "PAID" }), 403);
});
test("Q7d permissions requises : 200", async () => {
  assert.equal(await http(makeToken("user-1")), 200);
  assert.equal(await http(makeToken("user-1"), "?userId=user-1"), 200);
  assert.equal(await http(makeToken("admin-1", "ADMIN")), 200);
});

// cert = nom du certificat client, ou null pour aucun
function mtls(cert, status) {
  const read = (f) => fs.readFileSync(`certs/${f}`);
  return new Promise((resolve, reject) => {
    const req = https.request({
      host: "localhost", port: internal.address().port, agent: false,
      path: `/internal/orders/${orderId}/status`, method: "PATCH",
      ca: read("ca.crt"), ...(cert && { cert: read(`${cert}.crt`), key: read(`${cert}.key`) }),
      headers: { "Content-Type": "application/json" },
    }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on("error", reject);
    req.end(JSON.stringify({ status }));
  });
}

test("Q10b sans certificat : connexion refusée", () => assert.rejects(mtls(null, "PAID")));
test("Q10c certificat d'une autre CA : connexion refusée", () => assert.rejects(mtls("intruder", "PAID")));
test("Shipping ne peut pas marquer PAID : 403", async () =>
  assert.equal(await mtls("shipping-service", "PAID"), 403));
test("Q10a certificat de confiance : 200", async () =>
  assert.equal(await mtls("payments-service", "PAID"), 200));
