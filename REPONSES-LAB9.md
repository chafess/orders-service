# Lab 9 : service Orders

## Problème 1 : autoscaling
1a. **HPA.** La charge varie avec le nombre de requêtes et le service est sans état (données dans PostgreSQL) : on ajoute des Pods. Le VPA change la taille d'un Pod (souvent en le recréant) et, combiné au HPA sur le CPU, les deux se contrarient.
1b. Heures normales : 40/200 = **20 %**. Vente flash : 180/200 = **90 %**.
1c. désiré = ceil(répliques × utilisation / cible). Normal : ceil(3 × 20/70) = ceil(0,86) = **1**. Flash : ceil(3 × 90/70) = ceil(3,86) = **4** (entre min 1 et max 6).

2. `k8s/hpa.yaml`, requête CPU portée à 200m dans `k8s/deployment.yaml`. NGINX passe par le Service (les IP codées en dur du Lab 7 ne verraient pas les nouveaux Pods).
3. Observations (à remplir après exécution) :

| Scénario | CPU moyen observé | Répliques observées | Théorie |
|---|---|---|---|
| Normal (RATE=130) | environ 60 % (120m) | 1 | 1 |
| Flash (RATE=590) | environ 73 % (146m par Pod) | 4 | 4 |

La théorie suppose une charge constante répartie entre les Pods : à 1 Pod en période normale il porte environ 120m (60 %), à 4 Pods en vente flash environ 135m chacun (67,5 %). Comme la vente a des horaires fixes (20h-22h), on pourrait aussi augmenter minReplicas juste avant.

## Problème 2 : JWT
4a.
| Endpoint | Accès |
|---|---|
| GET /health | public |
| GET /api/orders?userId= | le propriétaire ou ADMIN |
| GET /api/orders/{id} | le propriétaire ou ADMIN |
| POST /api/orders | utilisateur connecté, pour lui-même |
| POST /api/orders/{id}/cancel | le propriétaire ou ADMIN |
| PATCH /api/orders/{id}/status | ADMIN (les services passent par l'API mTLS) |
| GET /api/dashboard | ADMIN |

4b. Claims : `sub`, `role`, `iss`, `exp`, `iat`, `jti`. Durée proposée : 30 minutes (Auth est à 60 par défaut, variable JWT_EXPIRE_MINUTES). Contrôles : signature, algorithme fixé, émetteur, expiration, présence des claims.
4c. Validation et autorisation **dans chaque service** : un appel qui contourne la Gateway est donc aussi contrôlé.

5-6. Auth émet déjà un JWT signé, le frontend l'envoie déjà (`apiClient.js`) et la Gateway transmet `Authorization`. Orders le vérifie dans `src/security/auth.js`.

Limites : HS256 = secret partagé, donc un service compromis peut fabriquer un token ADMIN. Orders accepte RS256 (`JWT_PUBLIC_KEY_FILE`) dès qu'Auth signe avec une clé privée. La déconnexion (révocation du `jti`) n'est connue que d'Auth : le token reste valable chez Orders jusqu'à expiration.

7. `npm test` :
| Cas | Résultat | Explication |
|---|---|---|
| Sans JWT | 401 | identité inconnue |
| JWT invalide, expiré ou mauvaise signature | 401 | identité non prouvée |
| Autre client, ou client sur PATCH status | 403 | identité connue, droit manquant |
| Propriétaire ou ADMIN | 200 | autorisé |

## Problème 3 : mTLS
8a. Payments → Orders (PAID), Shipping → Orders (SHIPPED, DELIVERED, lecture), Orders → Inventory (réservation), Orders → Catalog et Shipping.
8b. Une CA interne, un certificat serveur pour Orders, un certificat client par service appelant. Chacun fait confiance à la CA ; Orders lit le CN pour autoriser.
9. API interne sur le port 8444 (`src/internal.js`), certificats créés par `scripts/gen-certs.sh`. Communication choisie : Payments → Orders.
10. | Certificat | Résultat |
|---|---|
| Valide (payments-service) | 200 |
| Aucun | connexion TLS refusée |
| Autre CA | connexion TLS refusée |
| Valide mais shipping-service demandant PAID | 403 (authentifié, non autorisé) |

Reste à faire : Payments doit appeler cette API (le test utilise son certificat) ; le gRPC vers Inventory et les appels REST sortants ne sont pas encore chiffrés.

## Problème 4 : OAuth 2.0
11.
| Scénario | Client / propriétaire / ressources | Scopes et restrictions | Flux |
|---|---|---|---|
| Comptabilité | logiciel du comptable / l'entreprise / paiements et transactions | `payments:read`, lecture seule | Authorization Code + PKCE |
| Stock | système tiers / l'entreprise / quantités en stock | `inventory:read`, `inventory:write`, pas d'accès aux commandes | Client Credentials |
| Fournisseurs | application du fournisseur / le fournisseur et la plateforme / ses produits | `catalog:products:create`, `catalog:products:update`, limité à son supplierId | Authorization Code + PKCE |

12. Aucun des trois scénarios ne porte sur les données d'Orders : non implémenté dans ce service. **À confirmer avec le professeur.**
