const config = require("../config");
const context = require("../context");
const { HttpError } = require("../errors");

async function call(url, options = {}) {
  const authorization = context.getStore()?.authorization;
  try {
    return await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(authorization && { Authorization: authorization }),
      },
      signal: AbortSignal.timeout(config.TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(503, `Service indisponible : ${url}`);
  }
}
module.exports = { call };
