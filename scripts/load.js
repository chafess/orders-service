// Générateur de charge : RATE requêtes/s pendant DURATION secondes
const { makeToken } = require("./make-token");

const url = `${process.env.URL || "http://orders-service:8084"}/api/orders?userId=user-1`;
const rate = Number(process.env.RATE || 100);
const end = Date.now() + 1000 * Number(process.env.DURATION || 600);
const headers = { Authorization: `Bearer ${makeToken("user-1", "CUSTOMER", "2h")}`, Connection: "close" };
let ok = 0, failed = 0;

const timer = setInterval(() => {
  if (Date.now() > end) return clearInterval(timer);
  for (let i = 0; i < rate / 10; i++) fetch(url, { headers, signal: AbortSignal.timeout(5000) })
    .then(async (r) => { await r.arrayBuffer(); r.ok ? ok++ : failed++; }, () => failed++);
}, 100);
setInterval(() => console.log(`RATE=${rate} ok=${ok} échecs=${failed}`), 10000).unref();
