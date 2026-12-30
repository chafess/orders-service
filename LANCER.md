# Lancer le Lab 8 (PowerShell, dans orders-service)

    docker run -d --name orders-db -e POSTGRES_USER=orders -e POSTGRES_PASSWORD=orders -e POSTGRES_DB=orders -v orders_pg:/var/lib/postgresql/data -p 5433:5432 postgres:17
    docker exec orders-db createdb -U orders dashboard
    docker run -d --name kafka -p 9092:9092 apache/kafka:3.9.0
    npm install pg kafkajs
    node scripts/migrate.js
    npm run dev                 # terminal 1 (avec vos services ou stubs habituels)
    node dashboard/server.js    # terminal 2

Tableau de bord : http://localhost:8091/api/dashboard

Si vous avez déjà l'image Kafka des labs précédents, utilisez-la.

# Lancer le Lab 9 (PowerShell, dans orders-service)

PostgreSQL doit tourner (voir ci-dessus).

    npm install
    docker run --rm -v "${PWD}:/w" -w /w --entrypoint sh alpine/openssl scripts/gen-certs.sh
    npm test                      # Q7 et Q10 (ajoute une commande de test dans la base)

Lancer le service : JWT_SECRET doit être identique à celui d'Auth (32 caractères minimum).

    $env:JWT_SECRET = "le-meme-secret-que-auth-32-caracteres"
    npm run dev
    node scripts/make-token.js user-1 CUSTOMER        # token de test
    node scripts/make-token.js admin-1 ADMIN          # administrateur de test

L'annulation exige que Shipping réponde (sinon 503).

## Autoscaling (minikube)

    minikube addons enable metrics-server
    docker build -t ffddoo/orders-service:2.0 .
    docker push ffddoo/orders-service:2.0
    kubectl create secret generic jwt --from-literal=secret=$env:JWT_SECRET
    kubectl apply -f k8s/postgres.yaml -f k8s/deployment.yaml -f k8s/service.yaml -f k8s/hpa.yaml
    kubectl get hpa orders-hpa --watch      # terminal 2
    kubectl top pods -l app=orders          # terminal 3

Heures normales (la charge part de l'intérieur du cluster pour être répartie entre les Pods) :

    kubectl run load --image=ffddoo/orders-service:2.0 --env="JWT_SECRET=$env:JWT_SECRET" --env="RATE=100" -- node scripts/load.js

Vente flash : `kubectl delete pod load`, puis la même commande avec `RATE=450`.

Ces débits sont un point de départ : ajuster RATE jusqu'à environ 120m de CPU au total (normal) puis 540m (flash). La diminution des répliques prend quelques minutes.

NGINX (Lab 7) : recréer la ConfigMap puis redémarrer.

    kubectl create configmap nginx-config --from-file=k8s/nginx.conf --dry-run=client -o yaml | kubectl apply -f -
    kubectl apply -f k8s/nginx.yaml
    kubectl rollout restart deployment/nginx-lb
