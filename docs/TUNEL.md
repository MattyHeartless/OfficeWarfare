# Abrir el juego a internet con el túnel (officewarfare.foodiesmx.com)

El túnel de Cloudflare hace que `https://officewarfare.foodiesmx.com` llegue al juego que corre en **tu** computadora. Solo debe estar activo en **una** computadora a la vez.

> **El token es privado.** Nunca lo pegues en el repositorio, en un commit ni en un archivo del proyecto. Pásalo por mensaje privado. Aquí aparece como `<TOKEN>`.
> Si alguna vez se filtra: en Cloudflare, Zero Trust → Networks → Tunnels → el túnel → Configure, usa «Refresh token» y vuelve a instalar.

## Dónde guardar el token

El token **no va en este archivo** (el repositorio es público). Guárdalo en `data/tunel-token.txt`, que no se sube, y desde la carpeta del proyecto arranca el túnel así:

```bash
cloudflared tunnel run --token "$(cat data/tunel-token.txt)"
```

## Qué necesitas

- Windows o Mac con Node 24 o más nuevo, pnpm (los del proyecto) y el repositorio descargado.
- El `<TOKEN>` del túnel (te lo pasa quien administra la cuenta de Cloudflare).
- Que el túnel no esté corriendo en otra computadora.

Los pasos 1 a 4 siguientes son para **Windows**. En Mac, ve a [Pasos para Mac](#pasos-para-mac). El paso 5 (comprobar) es igual en las dos.

## 1. Instalar cloudflared (una sola vez) · Windows

En PowerShell:

```powershell
winget install --id Cloudflare.cloudflared
```

Cierra y vuelve a abrir PowerShell, y comprueba:

```powershell
cloudflared --version
```

## 2. Conectar el túnel con el token · Windows

Elige **una** de las dos formas.

**A) Como servicio de Windows (queda activo siempre, aunque reinicies).** Abre PowerShell **como administrador**:

```powershell
cloudflared service install <TOKEN>
```

**B) Solo mientras juegas (más sencillo para probar).** En una ventana de PowerShell que dejas abierta:

```powershell
cloudflared tunnel run --token <TOKEN>
```

Para cortarlo: `Ctrl + C` (forma B) o, en la forma A, en PowerShell como administrador:

```powershell
cloudflared service uninstall
```

## 3. Preparar el proyecto · Windows

Copia la plantilla de variables:

```powershell
Copy-Item .env.example .env
```

En `.env` revisa:

| Variable | Qué poner |
|---|---|
| `CLIENT_ORIGINS` | Debe incluir `https://officewarfare.foodiesmx.com` (ya viene en la plantilla). |
| `GOOGLE_CLIENT_ID` | El ID de cliente de Google (público; te lo pasa quien configuró el inicio de sesión). Sin él no funciona el botón de Google. |
| `VITE_GAME_SERVER_URL` | Déjalo vacío. |
| `PORT`, `HOST`, `API_PORT` | Los de la plantilla (2567, 127.0.0.1, 2575). |

El archivo `.env` no se sube a git. No lo compartas por el repositorio.

## 4. Correr el juego · Windows

```powershell
pnpm install
pnpm host
```

`pnpm host` compila y levanta todo en el puerto 5173. Espera a que diga que está listo.

## Pasos para Mac

Todo se escribe en la app **Terminal**. Los comandos del proyecto van dentro de la carpeta del repositorio.

### 1. Instalar cloudflared y pnpm (una sola vez)

Con [Homebrew](https://brew.sh):

```bash
brew install cloudflared
```

```bash
cloudflared --version
```

Si `pnpm --version` dice que no existe, instálalo con la versión del proyecto:

```bash
npm install -g pnpm@10.18.2
```

### 2. Conectar el túnel con el token

Elige **una** de las dos formas.

**A) Como servicio (queda activo siempre, aunque reinicies).** Pide la contraseña de la Mac:

```bash
sudo cloudflared service install <TOKEN>
```

**B) Solo mientras juegas (más sencillo para probar).** En una ventana de Terminal que dejas abierta:

```bash
cloudflared tunnel run --token <TOKEN>
```

Para cortarlo: `Control + C` (forma B) o, en la forma A:

```bash
sudo cloudflared service uninstall
```

### 3. Preparar el proyecto

Copia la plantilla de variables. Con `-n`, si ya tienes un `.env` no se reemplaza:

```bash
cp -n .env.example .env
```

Revisa las mismas variables de la tabla de arriba. Para abrir el archivo:

```bash
open -e .env
```

### 4. Correr el juego

Si el juego ya está corriendo en modo de desarrollo, ciérralo antes (`Control + C` en sus ventanas): usa los mismos puertos.

```bash
pnpm install
```

```bash
pnpm host
```

Para que la Mac no se duerma mientras juegan, deja abierta otra ventana con:

```bash
caffeinate -i
```

## 5. Comprobar

1. En tu computadora abre `http://localhost:5173`: debe cargar el menú.
2. Desde otro dispositivo (por ejemplo el celular con datos móviles) abre `https://officewarfare.foodiesmx.com`: debe cargar lo mismo.
3. Crea una sala en grupo: si entras a la sala de espera, el túnel y el juego funcionan juntos.

## Si algo falla

- **La página dice error 502 o 1033:** el túnel está conectado, pero el juego no corre. Ejecuta `pnpm host` y espera a que termine de compilar.
- **Carga, pero «No se pudo conectar» al crear sala:** revisa que `CLIENT_ORIGINS` incluya `https://officewarfare.foodiesmx.com` y reinicia `pnpm host`.
- **No abre ni la página:** el túnel no está activo. Comprueba la ventana de la forma B o el servicio (forma A): en Windows con `Get-Service cloudflared`; en Mac con `sudo launchctl list | grep cloudflared`.
- **Algunas visitas llegan y otras no:** el túnel está activo en dos computadoras a la vez. Apaga el de la otra.
- **Para jugar solo en la misma red (sin túnel):** `pnpm host --lan`. Ver el README, «Probar en la red local».
- **Ver cuándo está conectado el túnel:** en Cloudflare, Zero Trust → Networks → Tunnels debe salir «Healthy».
- **Puertos ocupados:** si 5173, 2567 o 2575 ya están en uso, cierra lo anterior antes de volver a correr. En Mac, para ver qué los usa: `lsof -nP -iTCP:5173 -sTCP:LISTEN`.
