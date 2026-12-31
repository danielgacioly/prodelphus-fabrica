#!/usr/bin/env bash
set -euo pipefail
umask 077

repo="danielgacioly/prodelphus-fabrica"
folder="$HOME/prodelphus-fabrica-chave"
key="$folder/fabrica.p12"
password_file="$folder/senha.txt"

if [ -e "$folder" ]; then
  echo "A pasta $folder já existe. Não vou criar outra chave por cima."
  exit 1
fi

mkdir "$folder"
openssl rand -hex 24 | tr -d '\n' > "$password_file"
openssl req -x509 -newkey rsa:4096 -sha256 -days 36500 -subj "/CN=Pro Delphus Fabrica" \
  -keyout "$folder/temporaria.pem" -out "$folder/certificado.pem" -passout "file:$password_file"
openssl pkcs12 -export -name fabrica -inkey "$folder/temporaria.pem" -in "$folder/certificado.pem" \
  -out "$key" -passin "file:$password_file" -passout "file:$password_file"
rm "$folder/temporaria.pem"

base64 < "$key" | gh secret set KEYSTORE_BASE64 --repo "$repo"
gh secret set KEYSTORE_PASSWORD --repo "$repo" < "$password_file"

echo
echo "Chave criada em $folder"
echo "Guarde uma cópia dessa pasta fora deste computador. Sem ela, não dá para atualizar o app instalado."
