// Contexte de la requête en cours (pour relayer l'en-tête Authorization)
const { AsyncLocalStorage } = require("async_hooks");
module.exports = new AsyncLocalStorage();
