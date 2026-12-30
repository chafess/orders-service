#!/bin/sh
# Crée la CA interne, un certificat par service, et un intrus signé par une AUTRE CA
set -e
mkdir -p certs && cd certs
ca() {
  openssl req -x509 -newkey rsa:2048 -nodes -days 365 -keyout $1.key -out $1.crt -subj "/CN=$2" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign"
}
leaf() { # nom, CA, usage, SAN
  printf 'basicConstraints=CA:FALSE\nextendedKeyUsage=%s\nsubjectAltName=%s\n' "$3" "$4" > ext.cnf
  openssl req -newkey rsa:2048 -nodes -keyout $1.key -out $1.csr -subj "/CN=$5"
  openssl x509 -req -in $1.csr -CA $2.crt -CAkey $2.key -CAcreateserial -days 90 -out $1.crt -extfile ext.cnf
}
ca ca msoa-internal-ca
ca rogue-ca rogue-ca
leaf orders-service ca serverAuth "DNS:orders-service,DNS:localhost,IP:127.0.0.1" orders-service
leaf payments-service ca clientAuth "DNS:payments-service" payments-service
leaf shipping-service ca clientAuth "DNS:shipping-service" shipping-service
leaf intruder rogue-ca clientAuth "DNS:payments-service" payments-service
rm -f *.csr *.srl ext.cnf
chmod 600 *.key
echo "Certificats créés dans certs/"
