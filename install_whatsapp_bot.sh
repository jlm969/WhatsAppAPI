##!/bin/bash

# --- Nombre del script Node.js ---
NODE_SCRIPT="api_server.js"

# --- Directorio de instalación ---
INSTALL_DIR="$HOME/ARCHIVOS/api-server"

echo "--- Iniciando instalador automático del bot de WhatsAp pAPI ---"
echo "Este script instalará las dependencias, Node.js y configurará el entorno para tu bot."
echo "Se necesita acceso sudo para la instalación de paquetes."

# --- Paso 1: Actualizar el sistema ---
echo -e "\n--- Paso 1: Actualizando el sistema ---"
sudo zypper refresh || { echo "Error: Fallo al refrescar repositorios."; exit 1; }
sudo zypper update -y || { echo "Error: Fallo al actualizar el sistema."; exit 1; }
echo "Sistema actualizado."

# --- Paso 2: Instalar Node.js y npm ---
echo -e "\n--- Paso 2: Instalando Node.js y npm ---"
sudo zypper install -y nodejs npm || { echo "Error: Fallo al instalar Node.js y npm."; exit 1; }
echo "Node.js y npm instalados."

# --- Paso 3: Instalar Chromium Browser ---
echo -e "\n--- Paso 3: Instalando Chromium Browser ---"
sudo zypper install -y chromium || { echo "Error: Fallo al instalar Chromium."; exit 1; }
echo "Chromium instalado."

# --- Paso 4: Instalar sshpass ---
echo -e "\n--- Paso 4: Instalando sshpas ---"
sudo zypper install -y sshpass || { echo "Error: Fallo al instalar sshpass."; exit 1; }
echo "sshpass instalado." 

#--- Paso 5: Instalar dependencias de Chromium para entornos headless ---
#echo -e "\n--- Paso 5: Instalando dependencias de Chromium ---"
#DEPENDENCIES="libXss1 libatk-bridge2_0-0 libgbm1 libasound2 MozillaFirefox-branding-NSS libcups2 libgconf-2-4 libfontconfig1 libfreetype6 libxkbcommon0 libXrandr2 libXi6 libGLU1 libdrm_intel1 libgl1 fontconfig xdg-utils Mesa-libGL1"
#sudo zypper install -y $DEPENDENCIES || { echo "Error: Fallo al instalar dependencias de Chromium."; exit 1; }
#echo "Dependencias de Chromium instaladas."

# --- Paso 6: Crear directorio del proyecto y copiar el script ---
echo -e "\n--- Paso 6: Creando directorio del proyecto y copiando el script ---"
mkdir -p "$INSTALL_DIR" || { echo "Error: Fallo al crear el directorio de instalación: $INSTALL_DIR"; exit 1; }
cp "./$NODE_SCRIPT" "$INSTALL_DIR/" || { echo "Error: Fallo al copiar $NODE_SCRIPT a $INSTALL_DIR."; exit 1; }
echo "Directorio '$INSTALL_DIR' creado y '$NODE_SCRIPT' copiado."

# --- Paso 7: Inicializar el proyecto Node.js e instalar dependencias ---
echo -e "\n--- Paso 7: Inicializando proyecto Node.js e instalando dependencias ---"
cd "$INSTALL_DIR" || { echo "Error: Fallo al cambiar al directorio $INSTALL_DIR."; exit 1; }
npm init -y || { echo "Error: Fallo al inicializar el proyecto npm."; exit 1; }
npm install whatsapp-web.js qrcode || { echo "Error: Fallo al instalar dependencias npm."; exit 1; }
echo "Dependencias de Node.js instaladas."

echo -e "\n--- Instalación completada exitosamente ---"
echo "Ahora puedes autenticar tu sesión de WhatsApp y enviar mensajes."

echo -e "\n--- Siguientes pasos ---"
echo "1. Navega al directorio del bot:"
echo "   cd $INSTALL_DIR"
echo ""
echo "2. Autentica tu sesión de WhatsApp (haz esto solo la primera vez o si la sesión caduca):"
echo "   node $NODE_SCRIPT 3464442752 \"Este es un mensaje de prueba para autenticación.\""
echo "   (Escanea el código QR que aparecerá en la terminal o en 'qr.txt' con tu teléfono)."
echo ""
echo "3. Envía un mensaje (sin adjunto):"
echo "   node $NODE_SCRIPT 3464442752 \"Hola desde el bot Api SERVER!\""
echo ""
echo "4. Envía un mensaje con adjunto (reemplaza la ruta del archivo):"
echo "   node $NODE_SCRIPT 3464442752 \"Aquí tienes el reporte.\" \"/ruta/absoluta/a/tu/archivo.pdf\""
echo ""
echo "Recuerda que la sesión de WhatsApp Web se mantendrá activa entre envíos,"
echo "pero si el bot deja de funcionar, lo primero es reautenticar (Paso 2)."

