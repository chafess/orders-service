# Points d'intégration à régler en équipe

1. **Inventory (bloquant).** Le contrat et le frontend envoient `{items:[{productId,quantity}]}` et attendent `success`. Le service de l'équipe lit `productId` et `quantity` à la racine : `reserve` répond 404, aucune commande ne peut être créée avec lui. `check`, `release` et `GET /:productId` (champ `stock`) sont aussi à aligner.
2. **Payments** n'appelle jamais Orders : la commande reste PENDING_PAYMENT et Shipping la refuse (409). Appeler `PATCH https://<orders>:8444/internal/orders/{id}/status` avec `{"status":"PAID"}` et le certificat payments-service.
3. **Shipping** : son consommateur RabbitMQ lit la commande sans token, ce qui donnera 401. Utiliser `GET /internal/orders/{id}` en mTLS. Le bouton « Simulate » (client) ne pourra plus passer la commande à SHIPPED : le réserver à un ADMIN.
4. **Auth** : aucun compte ADMIN n'est créé. Passer si possible à RS256.
5. **Frontend** : `ORDERS`, `INVENTORY`, `PAYMENTS`, `SHIPPING` sont encore en `mock`.
6. **Gateway** : pas de route `/api/dashboard`.
7. **Kubernetes** : vérifier les noms des Services utilisés dans `k8s/deployment.yaml` (inventory-service, shipping-service).
8. **Dépôt d'équipe** : il contient encore la version SQLite d'Orders.
