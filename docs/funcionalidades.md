# Vilai · Funcionalidades

Inventario de todo lo que hace el juego, armado leyendo el código en el commit `639b06e` (2 de diciembre de 2026). Para cada funcionalidad se indica dónde vive, para poder mostrarla y explicarla en la defensa.

---

## 1. Cuentas y acceso

| Funcionalidad | Detalle | Dónde |
|---|---|---|
| Registro e inicio de sesión con correo | Contraseña con bcrypt, sesión con JWT guardado en `expo-secure-store` | `backend/src/controllers/authController.js`, `src/screens/LoginScreen.js`, `src/hooks/useAuth.js` |
| Correo de verificación | Enlace enviado con Brevo; se puede reenviar desde Ajustes. Sin las variables de Brevo el registro sigue funcionando | `backend/src/utils/correo.js`, rutas `/api/auth/verificar` y `/api/auth/reenviar-verificacion` |
| «Continuar con Google» | En web y APK (no en Expo Go). El servidor valida el token con `google-auth-library` | `src/servicios/google.js`, `google.web.js`, `backend/src/utils/google.js` |
| Perfil público | Apodo de 3 a 16 caracteres (cambio una vez al día, filtro de groserías) y opción de aparecer o no en el ranking | `PATCH /api/auth/perfil`, `backend/src/utils/apodos.js` |
| Una aldea por cuenta | Se crea al registrarse con valores por defecto | `backend/src/utils/villageDefaults.js` |

## 2. Economía y construcción

- **7 recursos:** madera, comida, oro, hierro, trigo, harina y pan, con producción pasiva y capacidad máxima (almacén y granero).
- **Cadena del pan:** trigo → harina (molino) → pan (horno).
- **13 edificios:** aserradero, granja, casa, Centro de Investigación, granero, almacén, molino, horno, mina de hierro, observatorio antiguo, **taberna** (+producción general), **biblioteca** (acelera investigaciones) y **torre de vigilancia** (anticipa eventos y mejora a los guardias).
- Construcción y mejora por niveles con costo creciente (`GET /api/catalogo/:tipo/mejora/:nivel`), tarjetas con chips de costo e insignia en la pestaña cuando algo se puede construir (`src/game/construccion.js`, `BuildingCard.js`, `CostChips.js`).
- **Población:** el máximo depende de las casas; llegan aldeanos automáticamente.
- Las recompensas nunca pasan la capacidad del almacén; se avisa lo que no cupo (`src/game/recompensas.js`).

## 3. Aldeanos

### IA de oficios (utilidad)
- Cada 10 s, un aldeano en modo **automático** puntúa leñador, agricultor, minero y guardia:
  `puntaje = necesidad / (1 + k·conteo) + rasgo + contexto + inercia + variedad`. Si el mejor es menor a 0,2, queda libre.
- También se puede fijar el oficio en modo **manual**.
- Panel **«Por qué lo hizo»** con los factores de la decisión y un pensamiento sacado de un banco de frases determinista (`cerebro.js`, `frases.js`).
- La estación y la edad cambian los pesos de la IA (por ejemplo, en invierno sube la guardia).

### Especialidad y carácter
- **Especialidad (`rasgo`):** maderero, hortelano, minero nato, guardián o polivalente; da bono a su oficio.
- **Carácter (`rasgos`):** 2 rasgos de personalidad de 6 (trabajador, perezoso, valiente, sociable, glotón, inquieto), con pares incompatibles. Modifican la IA con efectos de tipo cerrado (bono a todos, bono a un oficio, multiplicadores de saturación, inercia y variedad). Los hijos **heredan** el carácter (`caracter.js`, `CaracterAldeano.js`).

### Ciclo de vida, linaje y biografía
- Etapas niño (hasta los 6 años), adulto y anciano (desde los 50); esperanza de vida de 62 a 82 años.
- **Nacimientos** (25 % de probabilidad al año, deterministas) y **muertes**; los niños consumen comida. Se guardan los últimos 200 difuntos (`cicloVida.js`).
- **Linaje:** árbol familiar con padres, hijos y fallecidos (pantalla `src/app/linaje.js`).
- **Biografía:** texto generado sin azar ni LLM a partir de sus datos, su familia y la crónica (`src/game/biografia.js`).
- Avatares pixel art con DiceBear y simulación visual del movimiento (vagar, trabajar…) en la escena Skia (`src/simulacion/`, `PixelVillage.js`).

## 4. Tiempo, edades y eventos

- **1 año = 180 s**, con 4 estaciones: primavera (0–40 s, +comida), verano (40–80, +madera), otoño (80–120, +comida y trigo) e invierno (120–180, producción ×0,8).
- **6 edades** elegidas de forma determinista: Calma, Abundancia, Hielo, Ceniza, Sombras y Descubrimientos. Cada una cambia la producción, el daño de los eventos, la eficacia de los guardias y qué eventos son más probables. Completar una edad entrega **1 reliquia**.
- **Evento del año** al entrar al invierno: bestias, helada, recaudador o **incendio**. El jugador defiende (pagando recursos) o acepta el daño (`EventoModal.js`, `eventEffects.js`).
- La interfaz cambia de tono según la estación (`useTemaTiempo.js`).

## 5. Investigación

- Árbol de datos servido por `/api/catalogo`: herramientas calibradas, rutas de abastecimiento, guardia comunal (requiere metalurgia), metalurgia y planos antiguos.
- Los efectos se calculan **solo** en `investigacion.js` (producción, capacidad, daño de eventos…).
- Pantalla con nodos, resumen de bonos en chips y hoja inferior de detalle (`InvestigacionScreen.js`, `NodoInvestigacion.js`, `InvestigacionBottomSheet.js`).

## 6. Progresión y objetivos

| Funcionalidad | Detalle | Dónde |
|---|---|---|
| Metas | 10 metas (5 principales, 4 secundarias, 1 periódica) con recompensas; cinta de la meta actual sobre la escena | `src/metas/metas.js`, `useMetas.js`, `PanelMetas.js`, `CintaMeta.js` |
| Logros | 12 logros (primer hogar, defensor, forjador, cronista…); algunos dan reliquias | `backend/src/utils/logros.js`, `src/app/logros.js` |
| Estadísticas | Contadores (eventos defendidos y aceptados, edificios, llegadas, investigaciones) y series por año con gráficos SVG | `src/game/estadisticas.js`, `src/app/estadisticas.js` |
| Crónica | Registro de lo que pasa en la aldea, en una hoja plegable | `CronicaSheet.js` |
| Onboarding | Tutorial inicial en un modal | `OnboardingModal.js` |

## 7. Jugar sin estar: progreso offline

- **Progreso fuera de línea** calculado por el servidor al abrir la app, con tope de 8 horas (`offlineProgress.js`, `gameSimulation.js`).
- Informe **«Mientras no estabas»:** años y edades que pasaron, evento pendiente, nacimientos, muertes, recursos y logros (`informeAusencia.js`).
- **Avisos locales (Android):** al salir se programan notificaciones para cuando se llene el almacén, llegue el evento del año o se cumplan las 8 h; se cancelan al volver (`pronostico.js`, `notificaciones.js`).
- **Guardado automático** en la nube con política de guardado y reintentos ante fallos de red (`politicaGuardado.js`, `src/api/reintentos.js`).

## 8. Social

- **Chat global en tiempo real:** Socket.IO solo avisa; enviar, reportar y moderar pasan por la API. Límite de 1 mensaje cada 3 s, filtro de groserías, reportes, y moderadores que pueden ocultar, restaurar y silenciar. Nunca se muestra el correo (`chatController.js`, `tiempoReal.js`, `src/app/chat.js`).
- **Ranking** por años, reliquias o población. Solo aparecen quienes lo activaron; excluye aldeas de demostración y sospechosas; caché de 30 s (`rankingController.js`, `src/app/ranking.js`).

## 9. Ajustes y accesibilidad

- Sonido (8 efectos sintetizados) con volumen, vibración (háptica), avisos, **reducir animaciones** y **calidad gráfica** (alta, media, baja o automática, con medición de FPS durante 5 s).
- Áreas táctiles de 44 pt, texto de 16 sp, contraste AA y zonas seguras (`src/utils/accessibility.js`, `theme.js`).
- Pantalla de **Créditos** con las licencias de íconos, avatares y fuentes.
- Política de privacidad pública (`public/privacidad.html`).

## 10. Herramientas para presentar y depurar

- **Escenarios de demostración** (Ajustes → «Para presentaciones»): *aldea viva*, *invierno con helada* y *cambio de edad*. Reemplazan la aldea y la marcan como demo para que no entre al ranking (`backend/src/utils/escenarios.js`).
- **Modo de demostración** oculto: se activa tocando 5 veces la versión en Ajustes.
- **Copia de partida:** exportar e importar la aldea como texto (máximo 1 MB, validada y sin campos privados) (`copiaPartida.js`, `POST /api/aldea/importar`).
- **Panel de diagnóstico:** últimos errores, respuestas de la API, fallos de red y último guardado, copiable como texto (`src/diagnostico/`, `DiagnosticoPanel.js`).
- Captura global de errores para que la app no quede en blanco (`ErrorBoundaryGlobal.js`).

## 11. Servidor y seguridad

- API REST con Express y Mongoose; esquema estricto y migraciones idempotentes para aldeas antiguas (`backend/src/utils/migracion*.js`).
- **Antitrampas:** el servidor compara el guardado nuevo con el anterior (recursos, capacidad, años, logros y reliquias posibles); rechaza lo imposible o marca la aldea como sospechosa (`antiTrampas.js`).
- `helmet`, CORS por lista, límites de peticiones (login, aldea por usuario, rutas públicas, chat, perfil y escenarios) y cuerpo JSON de hasta 1 MB.
- Secretos solo en variables de entorno; el servidor no arranca sin ellos.

## 12. Calidad y despliegue

- Pruebas: `npm test` (app), `cd backend && npm test` (servidor), paridad front/back con `node scripts/verificar-paridad.mjs` y pruebas de extremo a extremo con Playwright (`e2e/`).
- Simulación **determinista** (sin `Math.random()`), con la misma lógica en front y servidor.
- Web en Vercel, API en Render y APK con EAS Build (perfil `preview`).
- Avance de base de datos NoSQL en `database/` (esquema `$jsonSchema`, seed, índices y 15 consultas).

## Pendiente o anotado como mejora

Según `mejoras.txt`: poder volver atrás en el tutorial, que los ataques no empiecen hasta construir el primer edificio, una heurística del estado del sistema y revisar el enlace de verificación de correo, que no funciona.
