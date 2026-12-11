# UNFAITHFUL BOT 🥀

Bot modular de WhatsApp en JavaScript y Baileys. Compatible con Node.js 20+ (incluido Node LTS), Termux y Linux. Las funciones de descarga solo procesan contenido público al que tengas derecho de acceso; no omiten inicios de sesión ni restricciones.

## Requisitos

- Node.js 20 o posterior y npm.
- Una cuenta/número de WhatsApp para vincular.
- `ffmpeg` para convertir audio/video y `yt-dlp` para descargas compatibles.
- Chromium/Chromium headless, opcional, para `.ssweb`.
- Variables opcionales para proveedores externos: OpenAI, SerpApi y remove.bg.

### Termux

```sh
pkg update
pkg install nodejs-lts ffmpeg python fontconfig
python -m pip install -U yt-dlp
```

### Linux (Debian/Ubuntu)

```sh
sudo apt update
sudo apt install -y nodejs npm ffmpeg python3 python3-pip
python3 -m pip install -U yt-dlp
```

Comprueba `node --version` (>=20) y `yt-dlp --version`. La disponibilidad de Chromium y su nombre ejecutable dependen de la distribución; si no es `chromium`, define `CHROMIUM_PATH`.

Las conversiones multimedia y las tarjetas de imagen usan FFmpeg (con `drawtext` para las tarjetas). Si tu compilación de FFmpeg no encuentra una fuente, instala una fuente del sistema y configura `FONT_PATH` con la ruta al archivo TTF.

## Instalación y vinculación

```sh
npm install
cp .env.example .env
```

Edita `.env`. `PAIRING_NUMBER` es el número de WhatsApp que se vinculará, con código de país y solo dígitos. El valor inicial es el número indicado para el código de vinculación. `OWNER_NUMBER` identifica al owner. Inicia el bot:

```sh
npm start
```

El código de vinculación se muestra solo en la consola local. Escríbelo en WhatsApp → Dispositivos vinculados → Vincular con número de teléfono. La sesión queda guardada en `sessions/` y no se elimina automáticamente. No publiques `.env`, `sessions/` ni sus archivos.

Para desarrollo: `npm run dev`. Para ejecutar en segundo plano, usa un administrador de procesos como `systemd` o `pm2` y limita el acceso a la máquina.

## Comandos

Los comandos usan `.` o `/` por defecto. `.menu` abre el listado interactivo de categorías cuando la versión de WhatsApp lo permite; también está `.menu information`, `.menu downloads`, `.menu search`, `.menu group`, `.menu admin`, `.menu stickers`, `.menu fun`, `.menu ia`, `.menu tools`, `.menu owner`, `.menu economy` y `.menu games`. Si las listas interactivas no están disponibles, el bot ofrece una alternativa de texto.

Se incluyen las categorías INFORMATION, DOWNLOADS, SEARCH, GROUP, ADMIN, STICKERS, FUN, IA, TOOLS, OWNER, ECONOMY y GAMES. Los comandos de grupo respetan permisos de administrador; los comandos OWNER comparan el número con `OWNER_NUMBER`. `.eval` solo acepta expresiones aritméticas y nunca ejecuta JavaScript.

Los comandos de descarga requieren `yt-dlp`; las conversiones de imagen/video/audio requieren `ffmpeg`. Se limita el tamaño mediante `MAX_DOWNLOAD_MB`. Las descargas de redes dependen de los extractores que admita la versión instalada de yt-dlp; un extractor o proveedor no disponible devuelve un error explícito.

## Proveedores externos

- Clima: geocodificación y pronóstico de Open-Meteo.
- Wikipedia: API REST de Wikipedia en español.
- Traducción: MyMemory, sujeta a cuotas/límites del proveedor.
- Búsquedas Google, imágenes y Pinterest: requieren `SERPAPI_API_KEY`.
- IA, ChatGPT e imágenes: requieren `OPENAI_API_KEY`; modelo configurable con `OPENAI_MODEL`.
- Quitar fondo: requiere `REMOVEBG_API_KEY`.
- Acortador: is.gd.

No se incluyen claves de ejemplo que aparenten ser válidas. Las llamadas tienen timeout y los errores HTTP se informan. Revisa las condiciones y cuotas de cada proveedor antes de habilitarlo en producción.

## Seguridad y datos

- No hay ejecución de código arbitrario; `.eval` usa un parser aritmético restringido.
- Límites de comandos por usuario, límite/tamaño de descargas y validación de URLs.
- Las funciones de administración se limitan a administradores; owner se define por variable de entorno.
- El almacenamiento local `database/` contiene ajustes de grupos, chats conocidos y economía. Restringe permisos del sistema operativo y realiza copias de seguridad privadas.
- `broadcast` envía a los chats que el proceso haya observado; úsalo solo con autorización y de forma responsable.
- El código de vinculación aparece únicamente en la consola donde se ejecuta el proceso, nunca en chats.

## Pruebas

```sh
npm test
```

El entorno donde se preparó el proyecto no tuvo resolución DNS. Por ello, las respuestas de los proveedores y la instalación de dependencias deben verificarse desde una red con acceso a npm y a las APIs antes del despliegue. Este repositorio no declara esas comprobaciones como realizadas.
