#!/usr/bin/env bash
# Instalador de la Fábrica de Shorts para un VPS con Ubuntu 24.04.
# Uso (como root, desde la carpeta descomprimida):   bash install.sh
# Opcional: DOMINIO=fabrica.midominio.com bash install.sh   (si no, se usa <tu-ip>.sslip.io con HTTPS automático)
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Ejecuta como root (sudo bash install.sh)"; exit 1; }
SRC="$(cd "$(dirname "$0")" && pwd)"; APP=/opt/fabrica; USR=fabrica
say(){ echo -e "\n\033[1;33m▶ $*\033[0m"; }

say "Instalando paquetes del sistema"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg unzip ffmpeg python3 python3-pip python3-numpy fonts-montserrat fonts-dejavu ufw debian-keyring debian-archive-keyring apt-transport-https

say "Instalando Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -; apt-get install -y nodejs
fi

say "Instalando Google Chrome (para renderizar las escenas 3D)"
if ! command -v google-chrome >/dev/null; then
  curl -fsSL -o /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  apt-get install -y /tmp/chrome.deb && rm /tmp/chrome.deb
fi

say "Instalando Claude Code"
command -v claude >/dev/null || npm install -g @anthropic-ai/claude-code

say "Instalando voz local de reserva (Piper)"
pip3 install --break-system-packages -q piper-tts || echo "Aviso: no se pudo instalar Piper; necesitarás Cartesia para la voz."

say "Copiando la aplicación a $APP"
id -u $USR >/dev/null 2>&1 || useradd -r -m -d /home/$USR -s /bin/bash $USR
mkdir -p $APP
# Copia el código sin tocar tus vídeos ni ajustes (carpeta data) en las actualizaciones
(cd "$SRC" && tar --exclude=./.git --exclude=./data --exclude=./node_modules --exclude=./voces -cf - .) | (cd $APP && tar xf -)
mkdir -p $APP/voces $APP/data
if [ ! -f $APP/voces/es-carlfm-x-low.onnx ]; then
  curl -fsSL https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-es-carlfm-x-low.tar.gz | tar xz -C $APP/voces || true
fi
cd $APP && npm install --omit=dev --no-audit --no-fund
chown -R $USR:$USR $APP

say "Creando el servicio"
cat > /etc/systemd/system/fabrica.service <<EOF
[Unit]
Description=Fábrica de Shorts
After=network.target
[Service]
User=$USR
WorkingDirectory=$APP
Environment=PORT=3000
Environment=HOST=127.0.0.1
Environment=NODE_ENV=production
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable --now fabrica

say "Configurando HTTPS con Caddy"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi
IP=$(curl -fsS4 https://api.ipify.org || hostname -I | awk '{print $1}')
DOM=${DOMINIO:-$(echo "$IP" | tr . -).sslip.io}
cat > /etc/caddy/Caddyfile <<EOF
$DOM {
  encode gzip
  reverse_proxy 127.0.0.1:3000
}
EOF
systemctl restart caddy
ufw allow OpenSSH >/dev/null; ufw allow 80 >/dev/null; ufw allow 443 >/dev/null; ufw --force enable >/dev/null

echo -e "\n\033[1;32m✔ ¡Fábrica instalada!\033[0m"
echo "  Tu fábrica:  https://$DOM   (guarda este enlace)"
echo "  1) Ábrela y crea tu contraseña."
echo "  2) Conecta Claude: ejecuta   sudo -u $USR claude setup-token   , inicia sesión con tu cuenta y pega el token en Ajustes."
echo "  3) Pega tu API key de Cartesia y elige una voz en Ajustes."
echo "  Registros: journalctl -u fabrica -f"
