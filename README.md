# Vilai

Juego incremental de construcción de aldea para móviles. La aldea crece de forma semi-autónoma: los aldeanos eligen su oficio según lo que la aldea necesita, el tiempo avanza por años, estaciones y edades, y el progreso se calcula también mientras la app está cerrada.

> Proyecto del curso **Tecnologías Web y Móviles** · Ingeniería Civil en Informática · Universidad de Los Lagos.
> Autor: Francisco José Kroff Inzunza.

**Juega en el navegador:** https://vilai-six.vercel.app (en el teléfono se puede añadir a la pantalla de inicio). La primera carga puede tardar hasta un minuto si el servidor gratuito estaba dormido.

## Documentación del proyecto

- **Bitácora de diseño y frontend móvil:** [`docs/bitacora.md`](docs/bitacora.md)
- **Diseño en Figma / Penpot:**  https://www.figma.com/design/X8yNy89cUgXimP0LtBgoNP/Vilai-%E2%80%93-Avance-N%C2%B01--UI-UX-?node-id=3-139&t=lFJr9fOqioXKBscK-1
- **Prompts usados con IA generativa:** [`docs/`](docs/) (archivos `01-` a `07-`)
- **Política de privacidad:** https://vilai-six.vercel.app/privacidad.html
- **Avance de Base de Datos NoSQL (Bases de Datos Avanzadas):** [`docs/bd-nosql.md`](docs/bd-nosql.md), con los scripts en [`database/`](database/) y las capturas en [`docs/img/bd/`](docs/img/bd/)


## Funciones principales

- Cuentas con correo y contraseña (con correo de verificación) o con **«Continuar con Google»**, y una aldea por cuenta.
- Producción pasiva de recursos, población máxima según las casas y llegada automática de aldeanos.
- Aldeanos autónomos: cada uno decide su oficio con una IA de utilidad y explica su decisión ("Por qué lo hizo").
- Tiempo por años, estaciones y edades, con eventos (helada, bestias, recaudador).
- Construcción y mejora de edificios, y árbol de investigación con efectos.
- Progreso fuera de línea calculado por el servidor (tope de 8 horas) y guardado automático en la nube.
- Informe **"Mientras no estabas"**: al volver, cuenta cuántos años pasaron, qué evento ocurrió, quién nació o murió y qué recursos llegaron.
- **Linaje:** árbol familiar con padres, hijos y fallecidos, a partir del ciclo de vida de los aldeanos.
- **Avisos mientras no estás** (Android): notificaciones locales cuando se llena el almacén, llega el evento del año o se cumplen las 8 horas.
- Efectos de sonido propios, generados por script (se pueden apagar en Ajustes).

## Tecnologías

| Parte | Stack |
|---|---|
| App móvil | Expo SDK 58, React Native 0.88, React 19, Expo Router, Skia, Reanimated |
| Servidor | Node.js, Express, Mongoose, JWT y bcrypt; `google-auth-library` para Google |
| Base de datos | MongoDB (Atlas) |
| Despliegue | Web en Vercel, API en Render, APK con EAS Build |
| Correo | Brevo (API HTTP) para el correo de verificación |

## Requisitos

- **Node.js 24** (la versión indicada en `backend/package.json`) y npm.
- **Git**.
- Un teléfono con **Expo Go compatible con el SDK 58**, conectado a la **misma red Wi-Fi** que el computador (o la versión web en el navegador).
- Una base de datos MongoDB: una cuenta gratuita en [MongoDB Atlas](https://www.mongodb.com/atlas) o una instalación local.

## Cómo ejecutarlo

### 1. Clonar e instalar

```bash
git clone https://github.com/FranciscoJoseKroff/VilaiAPP.git
cd VilaiAPP
npm install
cd backend
npm install
cd ..
```

### 2. Configurar y arrancar el servidor

```bash
cd backend
cp .env.example .env      # en Windows (cmd): copy .env.example .env
```

Edita `backend/.env` y completa (sin comillas):

| Variable | Qué poner |
|---|---|
| `MONGODB_URI` | Tu cadena de conexión de MongoDB, con el nombre de la base (por ejemplo `.../vilai_dev?...`) |
| `JWT_SECRET` | Un texto aleatorio de 32 caracteres o más |
| `PORT` | `4000` |
| `NODE_ENV` | `development` |
| `BREVO_API_KEY`, `CORREO_REMITENTE`, `URL_PUBLICA_API` | Opcionales: correo de verificación. Sin ellas, el registro funciona y el correo se omite |
| `GOOGLE_CLIENT_ID` | Opcional: ID de cliente OAuth Web de Google. Sin él, `/api/auth/google` responde 503 |

Para generar un `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

```bash
npm run dev
```

Comprueba que responde: `http://localhost:4000/api/salud`.

### 3. Arrancar la app

En otra terminal, en la raíz del repositorio. Para probar desde el teléfono, la app necesita la dirección del servidor en tu red local. Copia `.env.example` como `.env.local` y completa tu IP (en Linux: `ip -4 addr`; en Windows: `ipconfig`):

```
EXPO_PUBLIC_API_URL=http://TU_IP_LOCAL:4000/api
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=     # opcional: muestra «Continuar con Google»
```

```bash
npx expo start
```

Escanea el código QR con **Expo Go** (Android) o con la cámara (iPhone). Para la versión web: `npx expo start --web`.

En Expo Go no aparece «Continuar con Google» (necesita código nativo): se prueba en la web o en el APK.

### 4. (Opcional) Base de datos de ejemplo

La carpeta `database/` crea las colecciones con validación `$jsonSchema`, carga datos de ejemplo (12 usuarios, 12 aldeas y 227 entradas de crónica), crea los índices y ejecuta las 15 consultas del avance. Usa una base aparte (`vilai_bd`) y un usuario con permisos solo sobre ella (`readWrite` y `dbAdmin`).

```bash
cd database
cp .env.example .env      # en Windows (cmd): copy .env.example .env
npm install
npm run todo              # esquema → seed → índices → prueba de rechazo → consultas
```

En `database/.env` completa `MONGODB_URI` con tu cadena de conexión. El detalle de cada script está en [`docs/bd-nosql.md`](docs/bd-nosql.md).

## Despliegue

| Parte | Dónde | Cómo se actualiza |
|---|---|---|
| Web | Vercel, proyecto `vilai` (configuración en [`vercel.json`](vercel.json)) | Automático con cada push a `main` |
| API | Render, servicio `vilai-api` | Automático con cada push a `main` que cambie `backend/` |
| APK Android | EAS Build, perfil `preview` (en [`eas.json`](eas.json)) | `eas build -p android --profile preview` |

Los secretos (`MONGODB_URI`, `JWT_SECRET`, `BREVO_API_KEY`) se cargan solo en el panel de Render, nunca en el repositorio. Las variables `EXPO_PUBLIC_*` no son secretas: quedan dentro de la app.

## Estructura del proyecto

```
VilaiAPP/
├── src/
│   ├── app/            Rutas de Expo Router (pestañas, ajustes, créditos)
│   ├── components/     Componentes reutilizables (paneles, botones, escena)
│   ├── screens/        Pantallas fuera de las rutas (login)
│   ├── game/           Lógica compartida del juego (tiempo, IA, investigación)
│   ├── simulacion/     Simulación visual de los aldeanos
│   ├── hooks/          Estado y guardado de la aldea
│   ├── context/        Contexto global del juego
│   ├── data/           Datos estáticos (iconos, créditos)
│   ├── servicios/      Sonidos, notificaciones e inicio con Google (web y Android)
│   └── audio/          Efectos de sonido
├── theme.js            Colores y tipografía (tokens de diseño)
├── backend/            API REST (Express + Mongoose)
├── database/           Esquema, seed, índices y consultas de MongoDB (avance NoSQL)
├── fixtures/           Vectores de prueba compartidos entre app y servidor
├── scripts/            Verificación de paridad y generadores de sonidos, íconos y wireframes
├── public/             Archivos web tal cual (canvaskit.wasm, privacidad.html)
├── e2e/                Pruebas de extremo a extremo
├── assets/             Íconos, fuentes, imágenes y sonidos
├── docs/               Prompts, wireframes, logo, informe NoSQL y capturas
└── bitacora.md         Enlace a docs/bitacora.md
```

## Pruebas

```bash
npm test                  # app: simulación
cd backend && npm test    # servidor: lógica, seguridad, verificación de correo y Google
node scripts/verificar-paridad.mjs   # front y servidor deciden igual
```

## Créditos y licencias

- Iconos de [game-icons.net](https://game-icons.net), licencia CC BY 3.0 (autores en la pantalla **Créditos** de la app).
- Dibujos de la aldea hechos con [Tiny Town](https://kenney.nl/assets/tiny-town), [Tiny Farm](https://kenney.nl/assets/tiny-farm) y [Tiny Dungeon](https://kenney.nl/assets/tiny-dungeon), de Kenney (CC0).
- Avatares con [DiceBear](https://www.dicebear.com), estilo Pixel Art (CC0).
- Fuentes Press Start 2P e Inter, de Google Fonts.
- Sonidos propios, sintetizados por [`scripts/generar-sonidos.mjs`](scripts/generar-sonidos.mjs) (MIT, como el resto del proyecto).

## Licencia

MIT. Ver [`LICENSE`](LICENSE).
