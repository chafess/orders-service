// Vérification locale des JWT émis par Auth (aucun appel à Auth par requête)
const fs = require("fs");
const jwt = require("jsonwebtoken");
const { HttpError } = require("../errors");

const ISSUER = process.env.JWT_ISSUER || "msoa-auth-service";

// Clé publique (RS256, recommandé) sinon secret partagé (HS256, ce qu'Auth émet aujourd'hui).
// Un seul algorithme est accepté à la fois (évite la confusion d'algorithmes).
function loadKey() {
  if (process.env.JWT_PUBLIC_KEY_FILE)
    return { key: fs.readFileSync(process.env.JWT_PUBLIC_KEY_FILE), algorithm: "RS256" };
  if (process.env.JWT_SECRET) return { key: process.env.JWT_SECRET, algorithm: "HS256" };
  throw new Error("Définir JWT_SECRET (celui d'Auth) ou JWT_PUBLIC_KEY_FILE");
}
const { key, algorithm } = loadKey();

function authenticate(req, res, next) {
  const [, token] = /^Bearer\s+(\S+)$/i.exec(req.get("authorization") || "") || [];
  const reject = (message) => {
    res.set("WWW-Authenticate", "Bearer");
    next(new HttpError(401, message));
  };
  if (!token) return reject("Authentification requise");
  let claims;
  try {
    claims = jwt.verify(token, key, { algorithms: [algorithm], issuer: ISSUER });
  } catch (e) {
    return reject(e.name === "TokenExpiredError" ? "Token expiré" : "Token invalide");
  }
  if (!claims.sub || !claims.role || !claims.jti || !claims.exp) return reject("Token incomplet");
  req.user = { id: String(claims.sub), role: claims.role };
  next();
}

const isAdmin = (user) => user.role === "ADMIN";

function requireAdmin(req, res, next) {
  next(isAdmin(req.user) ? undefined : new HttpError(403, "Réservé aux administrateurs"));
}

function assertOwnerOrAdmin(user, ownerId) {
  if (user.id !== ownerId && !isAdmin(user)) throw new HttpError(403, "Accès refusé");
}

module.exports = { authenticate, requireAdmin, assertOwnerOrAdmin };
