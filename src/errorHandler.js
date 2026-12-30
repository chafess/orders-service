// Gestion centralisée des erreurs
module.exports = (err, req, res, next) => {
  const status = err.status || 500;
  const message = err.status ? err.message : "Erreur interne du serveur";
  if (!err.status) console.error(err);
  res.status(status).json({ error: message, message });
};
