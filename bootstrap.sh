#!/usr/bin/env bash
# Instalación en un solo comando (Ubuntu 24.04, como root):
#   curl -fsSL https://raw.githubusercontent.com/ernestomoralesmora/fabrica-shorts/main/bootstrap.sh | bash
# Descarga (o actualiza) el código en /root/fabrica-shorts y ejecuta install.sh.
# Opcional: DOMINIO=fabrica.midominio.com antes de "bash" para usar tu propio dominio.
set -euo pipefail
REPO="${REPO:-https://github.com/ernestomoralesmora/fabrica-shorts.git}"
DIR="${DIR:-/root/fabrica-shorts}"
[ "$(id -u)" = 0 ] || { echo "Ejecuta como root (por ejemplo: sudo -i y vuelve a pegar el comando)"; exit 1; }

echo -e "\n\033[1;33m▶ Descargando la Fábrica de Shorts\033[0m"
export DEBIAN_FRONTEND=noninteractive
command -v git >/dev/null || { apt-get update -y && apt-get install -y git; }
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  git clone --depth 1 "$REPO" "$DIR"
fi

DOMINIO="${DOMINIO:-}" bash "$DIR/install.sh"
