# Vilai · contexto del proyecto para Claude Code

> Este archivo resume el proyecto para que cualquier asistente (Claude Code, Copilot) trabaje con el mismo contexto. Se armó a partir de las conversaciones de desarrollo y se actualizó el 2 de diciembre de 2026 leyendo el código (commit `639b06e`). El inventario completo de funcionalidades está en `docs/funcionalidades.md`. **Verifica con `git log` y leyendo el código antes de afirmar que algo existe o no existe.**

## 1. Qué es

**Vilai** es un juego incremental de construcción de aldea para móviles, hecho por **Francisco José Kroff Inzunza** (Ingeniería Civil en Informática, Universidad de Los Lagos, Chiloé) que nació en el curso **Tecnologías Web y Móviles** y sigue como proyecto personal. La aldea crece de forma semi-autónoma: los aldeanos eligen su oficio con una IA de utilidad, el tiempo avanza por años, estaciones y edades, y el servidor calcula el progreso mientras la app está cerrada (tope de 8 horas).

- Repositorio (monorepo, público, licencia MIT): https://github.com/FranciscoJoseKroff/VilaiAPP
- Informe del proyecto: "VILAI: Diseño y arquitectura de una aldea incremental con aldeanos autónomos" (26 de septiembre de 2026).
- **Proyecto personal** (22 de diciembre de 2026): Francisco ya aprobó el curso y lo sigue porque le gusta. La rúbrica no guía ninguna decisión. Objetivo que sigue anotado: presentarlo en un **demo-day** de la carrera, donde el ganador recibe un premio.
- El juego debe sentirse **simple pero adictivo**.
- **Rumbo (22 de diciembre de 2026):** Vilai sigue solo como juego idle **web**, para computador y para el navegador del celular. No se hará el APK por ahora; el código de Android no se borra.

## 2. Cómo trabajar con Francisco

- **Responde en español.** Es estudiante de 6.º semestre; es la **primera vez que despliega una app móvil**.
- **Explica el plan antes de implementar y espera su "ok".** Prefiere guía paso a paso, con ejemplos concretos y entregables claros (archivos, código que funcione).
- Los prompts usan la convención **"ALTO Y REPORTA"**: cuando aparezca, detente, muestra el diagnóstico o la tabla y espera confirmación.
- Trabaja en **Windows (PowerShell)** y en una laptop con **CachyOS (Arch)**; da comandos para ambos cuando difieran.
- Quiere **entender su código**: prefiere soluciones que pueda explicar, y no te saltes la explicación de por qué.
- **Los commits los hace Francisco:** no ejecutes `git commit` ni `git push`. Cuando un cambio esté listo y verificado, avisa "Momento de commit" con los archivos y un mensaje sugerido. Trabaja desde dos equipos (PC con Windows y laptop con CachyOS), así que recuérdale hacer `git pull` antes de empezar.
- Commits pequeños y descriptivos. Sin librerías nuevas sin avisar (nombre, peso y licencia); las de Expo se instalan con `npx expo install`.

## 3. Stack y estructura

| Parte | Tecnología |
|---|---|
| App | Expo **SDK 58**, React Native 0.88, React 19, **Expo Router**, JavaScript (sin TypeScript) |
| Escena | `@shopify/react-native-skia` (necesita `public/canvaskit.wasm` en web) |
| Animación y UI | Reanimated + worklets, `expo-audio`, `react-native-svg`, `@gorhom/bottom-sheet`, DiceBear (avatares), `expo-secure-store`, `expo-haptics`, `expo-notifications`, `expo-clipboard` |
| Tiempo real e inicio con Google (app) | `socket.io-client`, `@react-native-google-signin/google-signin` |
| Servidor | Node.js (`engines` 24.x), Express, Mongoose, JWT + bcrypt, `helmet`, `express-rate-limit`, `socket.io`, `google-auth-library`, Brevo (correo) |
| Base de datos | MongoDB Atlas (plan gratuito) |

```
VilaiAPP/
├── src/app/            Expo Router: _layout, (tabs)/{index,aldeanos,construir,investigacion,ajustes},
│                       chat, ranking, logros, estadisticas, linaje, creditos
├── src/components/     pixel/ (PixelPanel, PixelButton, PixelBar…), scene/, BuildingCard, PixelVillage (Skia),
│                       VillagerBottomSheet, CaracterAldeano, BiografiaAldeano, FamiliaAldeano, PanelMetas, DiagnosticoPanel…
├── src/screens/        LoginScreen, InvestigacionScreen
├── src/game/           Lógica compartida: tiempo, cerebro (IA), caracter, cicloVida, investigacion, simulation,
│                       linaje, biografia, logros, estadisticas, pronostico, informeAusencia, copiaPartida…
├── src/simulacion/     Simulación visual de aldeanos (decidir, mundo, pathfinding, villagerStore, aldeanoEnums)
├── src/metas/          Metas (principales, secundarias y periódicas)
├── src/hooks/          useAldea (estado, tick de 1 s y guardado), useAuth, useMetas, useReducedMotion…
├── src/context/        GameContext, CalidadGrafica, Haptics, Toast
├── src/servicios/      sonidos, notificaciones, háptica, Google (nativo y web)
├── src/api/            client.js, reintentos.js
├── src/diagnostico/    Registro de errores para el panel de diagnóstico
├── src/data/           gameIcons.js, creditos.js
├── src/theme/ theme.js Tokens de color, tipografía, espaciado, radios y sombras
├── backend/            API REST (src/{server.js,config,controllers,middleware,models,routes,utils})
├── database/           Avance NoSQL: esquema $jsonSchema, seed, índices y 15 consultas
├── fixtures/ scripts/  Vectores de paridad y scripts de verificación y generación
├── e2e/                Pruebas Playwright
└── docs/               prompts por fases (01- a 07-), funcionalidades.md, wireframes, logo, bd-nosql.md, img/bd/
                        (bitacora.md, con el Avance N°2 en la sección 8)
```

Los nombres exactos pueden haber cambiado: confirma leyendo el repositorio.

## 4. Reglas que no se pueden romper

1. **Paridad front/back.** La lógica de tiempo (`tiempo.js`), IA (`cerebro.js`, `frases.js`) e investigación (`investigacion.js`) existe en el front y en el back (el servidor la usa para el progreso offline) y debe ser **idéntica**, salvo la sintaxis de módulos. Se verifica con vectores en `fixtures/` y `scripts/verificar-paridad.mjs`.
2. **Determinismo.** Prohibido `Math.random()` en la simulación. Se usa el generador determinista de `tiempo.js` (semilla = `_id` de la aldea + clave).
3. **Esquema estricto de Mongoose.** Todo campo nuevo se declara en el esquema (lo no declarado se descarta en silencio), con migración idempotente y una prueba de guardar y leer. Los valores nuevos de un enum se agregan en el esquema, en `aldeanoEnums.js` del front y en los vectores.
4. **Dos conceptos de "estado" del aldeano:** `aldeano.estado` (enum que acepta el servidor: `buscando_arbol`, `talando`, `cultivando`, `minando`, `vigilando`, `descansando`, `yendo_a_construir`, `construyendo`) y `estadoVida` (acción de la simulación visual: `vagar`, `trabajar`, etc., que **no se persiste**). Nunca escribas valores de `estadoVida` en `estado`. `trabajo` solo acepta `libre`, `lenador`, `agricultor`, `minero`, `guardia`. `guardar()` pasa los aldeanos por `prepararParaGuardar` como red de seguridad.
5. **`ciclo.dia` significa AÑO** (no se renombra el campo, para no dejar huérfanas las aldeas guardadas).
6. **API aditiva:** no quites campos del catálogo ni de las respuestas, y no cambies el formato de `progresoInactivo`.
7. **Secretos solo en variables de entorno del servidor.** Nada secreto en `EXPO_PUBLIC_*`. El repositorio es público: nunca escribas cadenas de conexión, contraseñas ni claves en archivos, logs ni commits.
8. **Skia en web:** la prop `style` del `Canvas` debe ser un objeto plano (`StyleSheet.flatten`), no una lista; si no, la web falla con `Failed to set an indexed property`.
9. **Efectos de investigación** solo se calculan en `investigacion.js`, nunca bonos escritos a mano en la simulación, la IA o la interfaz.
10. **Una sola ventana guarda:** `aldea.ventanaActiva` es el id de la ventana dueña. Toda escritura de la aldea lo exige; si no coincide, el servidor responde 409 `otra-ventana` y la app se pausa (`OtraVentana.js`).
11. **Escena:** los dibujos salen de un solo atlas (`assets/escena/aldea.png`, datos en `src/data/escena.js`), que genera `node scripts/generar-escena.mjs` con hojas de Kenney (CC0) y dibujos propios. No edites el atlas a mano. En reposo, cada píxel de arte ocupa un número entero de píxeles de pantalla (`src/game/camara.js`).
12. **Interfaz:** diseño de computador desde 1024 px (`useEscritorio.js`), de celular por debajo; colores y tipografía desde `theme.js`; cuerpo de texto de 16 sp; áreas táctiles de al menos 44 pt; respetar zonas seguras; respetar "reducir animaciones"; animaciones sin re-renderizar pantallas completas en cada tick de 1 s; contraste AA.

## 5. Dominio del juego

- **Tiempo:** 1 año = 180 s. Estaciones: primavera (0–40 s), verano (40–80), otoño (80–120), invierno (120–180), cada una con multiplicadores de producción (el invierno equivale a la antigua "noche": ×0,8). El **evento del año** se genera al entrar al invierno (segundo 120).
- **Edades:** Calma, Abundancia, Hielo, Ceniza, Sombras y Descubrimientos (6 a 14 años cada una), con modificadores de producción, pesos de eventos y daño. Al completarse una edad se entrega **1 reliquia**.
- **Eventos:** bestias, helada, recaudador e incendio. Se resuelven solo en el front (`resolverEventoNocturno`): defender pagando recursos o aceptar el daño.
- **Recursos:** madera, comida, oro, hierro, trigo, harina, pan (cadena trigo → harina → pan). **Edificios (13):** aserradero, granja, casa, Centro de Investigación, granero, almacén, molino, horno, mina de hierro, observatorio antiguo, taberna (+producción general), biblioteca (acelera la investigación) y torre de vigilancia (anticipa eventos y mejora a los guardias).
- **IA de aldeanos (utilidad):** cada 10 s un aldeano en modo automático puntúa leñador, agricultor, minero y guardia: `puntaje = necesidad / (1 + k·conteo) + rasgo + contexto + inercia + variedad`; si el mejor es menor a 0,2 queda libre. Guarda `aldeano.decision` con los factores (se muestra en el panel "Por qué lo hizo"). El pensamiento sale de un banco de frases determinista (`frases.js`).
- **Especialidad (`aldeano.rasgo`):** maderero, hortelano, minero nato, guardián, polivalente.
- **Carácter (`aldeano.rasgos`, distinto de `rasgo`):** 2 rasgos de 6 (trabajador, perezoso, valiente, sociable, glotón, inquieto), con pares incompatibles. Modifican la IA con efectos cerrados (`bonoTodos`, `bonoTrabajo`, `multSaturacion`, `multInercia`, `multVariedad`) y se heredan. Vive en `caracter.js` (front y back, con paridad).
- **Vínculo con los aldeanos:** parejas deducidas del último hijo (`parejaDe`, sin campo), `aldea.favorito` (la persona cuya familia sigue el jugador, con relevo automático) y «Hoy en la aldea» (`personaDelAnio.js`, se calcula).
- **Ciclo de vida:** niño hasta los 6 años, anciano desde los 50, esperanza de 62 a 82; 25 % de probabilidad de nacimiento al año (determinista); los niños consumen comida; `aldea.difuntos` guarda los últimos 200. De ahí salen el **linaje** (árbol familiar) y la **biografía** (frases deterministas, sin LLM).
- **Árbol de investigación:** catálogo de datos (`ARBOL_INVESTIGACION`) servido por `/api/catalogo`, con tipos de efecto cerrados (producción, capacidad, daño de eventos, etc.). Nodos actuales: herramientas, logística, defensa, metalurgia y planos antiguos.
- **Progresión:** 12 metas (7 principales, 4 secundarias, 1 periódica; las reclamadas se guardan en `aldea.metasReclamadas`), pregón (`aldea.pregon`, sesga la IA sin dar órdenes), 12 logros (algunos dan reliquias) y estadísticas (contadores y series por año con gráficos SVG).
- **Crónica** y **progreso offline** (máximo 8 h, calculado por el servidor al abrir la app), con el informe "Mientras no estabas" y avisos locales en Android (`pronostico.js`, `notificaciones.js`).
- **Social:** chat global (Socket.IO solo avisa; enviar, reportar y moderar van por la API REST; moderadores pueden ocultar, restaurar y silenciar) y ranking por años, reliquias o población (solo con apodo y ranking visible; excluye aldeas demo y sospechosas).
- **Antitrampas:** `antiTrampas.js` compara cada guardado con el anterior; rechaza lo imposible o marca la aldea como `sospechosa`.
- **Herramientas de presentación:** escenarios `aldea-viva`, `invierno-helada` y `cambio-de-edad` (marcan la aldea como demo), modo demostración (5 toques en la versión, en Ajustes), copia de partida (exportar e importar, máximo 1 MB), panel de diagnóstico y calidad gráfica con medición de FPS.

## 6. Estado del trabajo

**Aplicado:** mejora UX/UI (fases 0–9), sistema de tiempo (años, estaciones, edades), IA de aldeanos (IA-1 a IA-4), árbol de investigación **T1 a T3**, interfaz fresca (UI-1 a UI-6) con sonidos sintetizados, seguridad del servidor (D1), bitácora, README, logo e íconos propios, y de las ideas extra de `docs/07-`: **E1** (escenarios y modo demostración), **E3** (estadísticas), **E4** (logros), **E5** (ranking), **E6** (contenido nuevo: taberna, biblioteca, torre de vigilancia, incendio), **E7** (ciclo de vida y generaciones) y **E8** (pruebas e2e, calidad gráfica, diagnóstico y partida portátil). Además, fuera del plan original: verificación de correo, inicio con Google, política de privacidad, chat en tiempo real con moderación, carácter de los aldeanos, linaje, biografía, informe "Mientras no estabas" y avisos locales, y el avance de base de datos NoSQL (`database/`, `docs/bd-nosql.md`).

**No aplicado:** árbol **T4 a T8** (tiempo de investigación, doctrinas, refundar colonia; las atalayas como nodo se descartaron) y **E2** (voz de los aldeanos con LLM; la biografía usa frases deterministas). Las mejoras de `mejoras.txt` están aplicadas (el tutorial se reemplazó por las dos primeras metas).

**Despliegue:** MongoDB Atlas configurado (clúster `Cluster0`, AWS São Paulo, base `vilai_dev` para desarrollo y `vilai_beta` para el servidor; usuarios `vilai_dev_user` y `vilai_app` con `readWrite` solo sobre su base; el administrador antiguo se borró el 8 de diciembre de 2026). **Desplegado el 1 de diciembre de 2026:** API en Render (`vilai-api`, https://vilai-api.onrender.com, plan gratis, se duerme a los 15 min; secretos solo en el panel; `CORS_ORIGINS` con los dominios de Vercel) y web en Vercel (proyecto `vilai`, https://vilai-six.vercel.app, `EXPO_PUBLIC_API_URL` en el panel). Vercel y Render redespliegan solos con cada push a `main` (Render solo si cambia `backend/**`, por su filtro de build). Correo de verificación con Brevo (`BREVO_API_KEY` y `CORREO_REMITENTE` en Render). Hay una guía en `docs/06-despliegue-y-seguridad.md`.

## 7. Deuda y problemas conocidos

- Los sonidos son 8 WAV sintetizados por `scripts/generar-sonidos.mjs` (los MP3 originales pesaban 0 bytes y nunca sonaron). Para cambiarlos, edita el script y vuelve a ejecutarlo.
- Íconos y splash se generan desde `docs/logo.svg` con `node scripts/generar-iconos.mjs`; los wireframes, con `node scripts/generar-wireframes.mjs`.
- Confirma que `npm test`, `cd backend && npm test` y `node scripts/verificar-paridad.mjs` pasan (la paridad compara front y servidor caso por caso).
- Pocos commits en el historial (los primeros fueron masivos).
- Faltan `src/constants/` (los tokens están en `theme.js`), `FlatList` en las listas largas (la usan `aldeanos.js`, el chat y la crónica). (Los campos de texto usan `bordeCampo`, 4,1:1; corregido el 1 de diciembre de 2026.)
- El aviso `useNativeDriver` en la consola web es inofensivo (en web cae a JavaScript).
- **Enlace de verificación de correo:** la causa probable (un antivirus de correo lo gastaba antes que la persona) está corregida desde el 22 de diciembre de 2026; falta comprobarlo con un correo real.
- La app necesita el servidor para iniciar sesión. El servidor de Render se duerme a los 15 min y la primera carga puede tardar hasta un minuto: despiértalo antes de mostrarlo (o usa el servidor local en la misma red que el teléfono).

## 8. Comandos y configuración

```bash
npm install && cd backend && npm install && cd ..    # instalar
cd backend && cp .env.example .env                   # luego completar (Windows: copy)
cd backend && npm run dev                            # servidor en :4000 (health: /api/salud)
npx expo start                                       # app (Expo Go); --web para el navegador
npm test                                             # app: simulación
cd backend && npm test                               # servidor: lógica y seguridad
node scripts/verificar-paridad.mjs                   # paridad front/back
npx expo export -p web && npx serve -s dist          # probar el build de producción web
npx expo-doctor && npx expo lint
```

- **Servidor (`backend/.env`):** `MONGODB_URI` (con el nombre de la base), `JWT_SECRET` (32 caracteres o más en producción), `PORT`, `CORS_ORIGINS`, `NODE_ENV`; opcionales `BREVO_API_KEY`, `CORREO_REMITENTE`, `URL_PUBLICA_API` (correo de verificación) y `GOOGLE_CLIENT_ID` (sin él, `/api/auth/google` responde 503). El servidor se niega a arrancar sin los secretos.
- **App (`.env.local` en la raíz):** `EXPO_PUBLIC_API_URL`, por ejemplo `http://IP_LOCAL:4000/api` para probar desde el teléfono, y opcional `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (muestra «Continuar con Google»; no funciona en Expo Go).
- **Seguridad del servidor:** `helmet`, `trust proxy`, intentos fallidos en `/api/auth` limitados a 20 cada 15 min por correo e IP y a 100 por IP (los compañeros comparten IP en la universidad), límite de 240 por minuto **por usuario** en `/api/aldea` (después de verificar el token), límite de 300 por minuto por IP en las rutas públicas, cuerpo JSON de hasta 1 MB, CORS por lista. `PUT /api/aldea` responde 400 con el detalle ante errores de validación o de tipo (`CastError`) y 500 ante el resto.
- **Límites extra:** chat (1 mensaje cada 3 s, 120 consultas y 20 reportes por minuto por usuario), ranking, perfil (el apodo se cambia una vez al día) y escenarios, todos por usuario.
- **Rutas:**
  - Auth: `POST /api/auth/registro`, `POST /api/auth/login`, `POST /api/auth/google`, `GET` y `PATCH /api/auth/perfil`, `GET /api/auth/verificar`, `POST /api/auth/reenviar-verificacion`.
  - Aldea: `GET` y `PUT /api/aldea`, `POST /api/aldea/escenario` (guarda antes la aldea real), `POST /api/aldea/restaurar` (vuelve a ella), `POST /api/aldea/marca-demo`, `POST /api/aldea/importar`.
  - Catálogo: `GET /api/catalogo`, `GET /api/catalogo/:tipoId/mejora/:nivelActual`.
  - Chat: `GET` y `POST /api/chat`, `POST /api/chat/:id/reportar`; solo moderadores: `DELETE /api/chat/:id`, `POST /api/chat/:id/restaurar`, `POST /api/chat/silenciar/:usuarioId`.
  - Otras: `GET /api/ranking`, `GET /api/salud`.

## 9. Referencias en el repositorio

- `docs/bitacora.md`: identidad, flujo, evidencia, justificación, bitácora de IA y Avance N°2 (sección 8). En la raíz queda un `bitacora.md` que solo enlaza ahí.
- `docs/funcionalidades.md`: inventario de todas las funcionalidades con el archivo donde vive cada una.
- `mejoras.txt` (en la raíz): pendientes anotados por Francisco.
- `docs/01-` a `docs/07-`: guías de prompts por fases (UX/UI, tiempo, IA, árbol, interfaz, despliegue, mejoras extra).
- `.github/copilot-instructions.md`: reglas para Copilot (mismas que la sección 4).
