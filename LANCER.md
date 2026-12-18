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
