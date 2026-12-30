// Token de TEST (Auth ne crée pas encore d'administrateur).
// Usage : node scripts/make-token.js user-1 CUSTOMER [durée, ex. 30m ou -1m pour expiré]
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

function makeToken(sub = "user-1", role = "CUSTOMER", expiresIn = "30m", secret = process.env.JWT_SECRET) {
  return jwt.sign({ sub, role, jti: crypto.randomUUID() }, secret,
    { algorithm: "HS256", issuer: "msoa-auth-service", expiresIn });
}
module.exports = { makeToken };
if (require.main === module) console.log(makeToken(...process.argv.slice(2)));
