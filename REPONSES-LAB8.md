# Lab 8 : service Orders

## Partie I
1. **Réplication single-leader.** Un seul nœud accepte les écritures : pas de conflit sur le statut d'une commande. Le multi-leader et le leaderless permettraient des écritures concurrentes (ex. PAID et CANCELLED en même temps).
2. **Synchrone vers une réplique, asynchrone vers les autres.** Une commande confirmée n'est pas perdue si le leader tombe, au prix d'un peu de latence. Si la réplique synchrone tombe, les écritures attendent (sauf bascule vers une autre).
3. a. Cohérence forte : création, changement de statut, annulation. b. Cohérence éventuelle : historique des commandes, tableau de bord.
4. **Cohérence (CP).** Pendant une partition, un nœud isolé ne doit pas annuler une commande qu'un autre vient de passer à SHIPPED : mieux vaut refuser l'écriture.
5. a. **PostgreSQL** : modèle relationnel (commandes et lignes), SQL, transactions ACID, déploiement simple, migration facile depuis SQLite. b. Limites : pas de sharding natif, écritures limitées au leader, bascule automatique avec un outil externe (ex. Patroni).

Ce TP lance un seul conteneur : la réplication ci-dessus est un choix de conception, elle n'est pas configurée.

## Saga
9. a. Orders, Catalog (lecture), Inventory, Payments, puis Shipping.
b. Inventory réserve le stock ; Orders crée la commande (PENDING_PAYMENT) ; Payments enregistre le paiement ; Orders passe à PAID ; Shipping crée l'expédition.
c. Sans compensation, le stock reste bloqué ou la commande reste dans un état faux.
d. Libérer le stock ; annuler la commande ; rembourser le paiement ; annuler l'expédition.

10. **Orchestration** : Orders détient l'état de la commande, le flux est visible dans un seul endroit (table saga_log) et plus facile à déboguer que la chorégraphie. Contrepartie : Orders est un composant critique.
11. Implémenté : `src/services/saga.js`. États : RESERVING, RESERVED, COMPLETED, REJECTED, COMPENSATION_PENDING, COMPENSATING, COMPENSATED, NEEDS_REVIEW.

Limites : le paiement reste déclenché par le frontend (un échec se compense avec /cancel) ; le remboursement relève de Payments et n'est pas implémenté ; si Inventory ne répond pas pendant la réservation, la saga est marquée NEEDS_REVIEW ; une saga restée en COMPENSATING après un crash est à vérifier à la main ; release n'est pas idempotent chez Inventory (il faudrait lui envoyer l'id de commande).

## CQRS
12. a. Lire la base d'un autre service crée un couplage au schéma et casse le data ownership. b. Chaque service publie des événements ; un consommateur construit une base de lecture dédiée. c. Nombre de commandes, chiffre d'affaires (commandes payées), répartition par statut, produits les plus commandés.
13. Opérations publiées : création (OrderCreated), changement de statut (OrderStatusChanged), annulation (OrderCancelled). Orders ne supprime jamais de commande. Pattern Transactional Outbox : l'événement est écrit dans la même transaction que la donnée.
14. `dashboard/server.js` : Read Model, consommateur Kafka, GET /api/dashboard. Il ne contient que les données d'Orders ; les autres services peuvent ajouter leurs événements.
