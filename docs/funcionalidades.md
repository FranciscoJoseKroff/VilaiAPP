# Vilai · Funcionalidades

Inventario de todo lo que hace el juego, armado leyendo el código (actualizado el 22 de diciembre de 2026, rama `equipo-revision`). Para cada funcionalidad se indica dónde vive. **Se actualiza cada vez que se agrega o cambia una funcionalidad.**

---

## 1. Cuentas y acceso

| Funcionalidad | Detalle | Dónde |
|---|---|---|
| Registro e inicio de sesión con correo | Pide correo, apodo y contraseña (bcrypt); sesión con JWT guardado en `expo-secure-store`. Si la clave no es correcta y Google está disponible, se sugiere entrar con Google | `backend/src/controllers/authController.js`, `src/screens/LoginScreen.js`, `src/hooks/useAuth.js` |
| Correo de verificación | Enlace de un solo uso (24 h) enviado con Brevo; se puede reenviar desde Ajustes y los enlaces de correos anteriores siguen sirviendo hasta vencer (máximo 3). Sin las variables de Brevo el registro sigue funcionando | `backend/src/utils/correo.js`, rutas `/api/auth/verificar` y `/api/auth/reenviar-verificacion` |
| «Continuar con Google» | En web y APK (no en Expo Go). El servidor valida el token con `google-auth-library` | `src/servicios/google.js`, `google.web.js`, `backend/src/utils/google.js` |
| Perfil público | Apodo de 3 a 16 caracteres (cambio una vez al día, filtro de groserías) y opción de aparecer o no en el ranking | `PATCH /api/auth/perfil`, `backend/src/utils/apodos.js` |
| Una aldea por cuenta | Se crea al registrarse con valores por defecto | `backend/src/utils/villageDefaults.js` |
| Cerrar sesión | Desde Ajustes, con confirmación. Al salir se suelta la aldea de la memoria, para que no se guarde en otra cuenta (en la web, el diálogo del navegador). Si la sesión vence, se vuelve al ingreso con el motivo y el formulario queda vacío. Chat, ranking, logros, estadísticas, linaje y libro exigen sesión (`src/app/_layout.js`). Si la cuenta deja de existir, el chat cierra la sesión y vuelve al login | `src/app/(tabs)/ajustes.js`, `src/app/chat.js` |

## 2. Economía y construcción

- **7 recursos:** madera, comida, oro, hierro, trigo, harina y pan, con producción pasiva y capacidad máxima. Almacén y granero en nivel n suman 500·n·1,08^(n−1); el factor viene del catálogo (`factorCapacidad`).
- **Cadena del pan:** trigo → harina (molino) → pan (horno).
- **13 edificios:** aserradero, granja, casa, Centro de Investigación, granero, almacén, molino, horno, mina de hierro, observatorio antiguo, **taberna** (+producción general), **biblioteca** (acelera investigaciones) y **torre de vigilancia** (anticipa eventos y mejora a los guardias).
- Construcción y mejora por niveles con costo creciente (`GET /api/catalogo/:tipo/mejora/:nivel`), tarjetas con chips de costo e insignia en la pestaña cuando algo se puede construir (`src/game/construccion.js`, `BuildingCard.js`, `CostChips.js`).
- **Cuánto falta para pagar algo:** las tarjetas, las reparaciones y la meta destacada dicen «Falta ~2 min (madera)», o por qué no sirve esperar: no cabe en el almacén (y qué ampliar), se gasta más de lo que llega o no se produce. Usa el ritmo de ahora, por eso lleva «~» (`src/game/estimacion.js`).
- **Los 13 edificios siempre están en Construir**, en una sola sección cada uno; hay secciones para «Sin precio» y «Nivel máximo» (`seccionesConstruccion`).
- **Antes y después:** la tarjeta de un edificio y la hoja de una investigación dicen qué cambia con la mejora («Madera: +0,4 → +0,8 por segundo»). Sin nada que ganar, no hay botón (`src/game/antesYDespues.js`).
- **Topes con sentido:** el Centro de Investigación llega al nivel 2 (`nivelUtil`), Herramientas al 10 y Guardia comunal al 8, porque más niveles cobraban sin dar nada. Lo que alguien ya tenga por encima se conserva.
- **Población:** el máximo es 3 más los cupos de las casas; llegan aldeanos automáticamente.
- Las recompensas nunca pasan la capacidad del almacén; se avisa lo que no cupo (`src/game/recompensas.js`).
- Si un evento daña el granero o el almacén, lo que ya no cabe se pierde antes de guardar (`recortarACapacidad` en `simulation.js`).
- **Detalle de un recurso:** al tocar un recurso de la barra superior se abre una franja con su cantidad, capacidad, tasa y el efecto de la estación (`FilaRecursos.js`, `ResourceChip.js`). Lleno, se marca en rojo **y dice «MÁX»** en vez de la cifra, para que se entienda sin depender del color.
- **Mejorar desde la escena:** al tocar un edificio se abre su ficha, con la misma tarjeta de Construir, y se mejora ahí (`scene/EdificioBottomSheet.js`, `BuildingCard.js`).
- **Un toque, una mejora:** entre compras pasan 600 ms y, al comprar en Construir, las tarjetas no cambian de lugar hasta 1,5 s después del último toque, para que los toques repetidos no paguen otro edificio (`GameContext.js`, `construir.js`).
- **Precio de las mejoras:** la app lo calcula con `factorCostoMejora` del catálogo (`costoMejora` en `src/game/construccion.js`), así que no espera a la red y se puede mejorar sin conexión. Una prueba compara todos los precios con los del servidor. Si el servidor no envía el factor, los pide como antes.

## 3. Aldeanos

### IA de oficios (utilidad)
- Cada 10 s, un aldeano en modo **automático** puntúa leñador, agricultor, minero y guardia:
  `puntaje = necesidad / (1 + k·conteo) + especialidad + carácter + experiencia + memoria + recuerdo + pregón + contexto + inercia + variedad`. Si el mejor es menor a 0,2, queda libre.
- La especialidad solo empuja a trabajar si hace falta el recurso o si todavía cabe en el almacén (un hortelano no cultiva con el granero lleno), y la investigación puede subir su peso (`iaBonoRasgo`).
- También se puede fijar el oficio en modo **manual**.
- **Pregón (`aldea.pregon`):** en el panel de metas se pide leña, comida o mina, y rige hasta cambiarlo, también en la ausencia. No da órdenes: suma 0,25 al puntaje, más o menos según el carácter (el sociable y el trabajador hacen más caso; el perezoso, ninguno). Los adultos en automático deciden en el acto y se informa cuántos cambiaron por el pregón. A la mina nadie baja sin pan (`src/game/pregon.js`, `Pregon.js`, `cerebro.js`).
- Panel **«Por qué lo hizo»**: la razón en palabras («Eligió Leñador. Falta madera.») y, por oficio, los factores de 0,05 o más. Los menores se calculan, pero no se muestran. Los factores son once (necesidad, saturación, especialidad, experiencia, memoria, recuerdo, pregón, carácter, contexto, inercia y variedad). El pensamiento sale de un banco de frases determinista dentro de `cerebro.js`.
- La estación y la edad cambian los pesos de la IA (por ejemplo, en invierno sube la guardia).

### Especialidad y carácter
- **Especialidad (`rasgo`):** maderero, hortelano, minero nato, guardián o polivalente; da bono a su oficio. La del minero, igual que su experiencia, solo pesa mientras falte hierro; el pregón pesa siempre que quepa.
- **Carácter (`rasgos`):** 2 rasgos de personalidad de 6 (trabajador, perezoso, valiente, sociable, glotón, inquieto), con pares incompatibles. Modifican la IA con efectos de tipo cerrado (bono a todos, bono a un oficio, multiplicadores de saturación, inercia y variedad). Los hijos **heredan** el carácter (`caracter.js`, `CaracterAldeano.js`).
- **Experiencia por oficio (`experiencia`):** años trabajados en cada oficio, guardados por separado (cambiar de oficio no la borra). Suma 1 al año al último oficio que tuvo (nunca a niños ni libres); la guardia de invierno solo cuenta para guardianes de nacimiento, guardias puestos a mano o quien no tuvo otro. La memoria aprende del mismo oficio. Se suma en `avanzarAnioVida`, así que también crece en el progreso offline. Niveles Aprendiz (0 años), Oficial (2), Diestro (5), Experto (10) y Maestro (18); cada nivel da +5 % de producción en ese oficio (en el guardia, +5 % de eficacia), hasta +20 %. En la IA suma 0,03 por nivel. Se ve en la ficha del aldeano con una barra hasta el siguiente nivel (`OficioAldeano.js`); llegar a Maestro queda en la crónica. El antitrampas marca la aldea si un oficio sube más que los años transcurridos o si la suma supera la edad (`cicloVida.js`, `antiTrampas.js`).
- **Memoria por oficio (`memoria`):** cada aldeano guarda una lección por oficio entre −0,12 y +0,12, inspirada en cómo la mosca de la fruta aprende qué le sirvió (FlyWire, Nature 2024). Al cerrar cada año en `avanzarAnioVida` olvida un 30 % y aprende de su oficio: si el almacén de su recurso terminó lleno (95 % o más) baja 0,04 («trabajé de más»); si terminó escaso (menos del 25 %) sube 0,04 («hice falta»). Si al cierre está libre (por ejemplo, porque el granero se llenó y la IA lo dejó libre), aprende del último oficio que tuvo ese año (`ultimoOficio`, lo anota la IA antes de cada decisión y se reinicia cada año). El guardia y quien pasó el año entero libre solo olvidan. Bajo 0,001 se da por olvidado. En la IA se suma tal cual como factor «Memoria» (puede ser negativo) y, si es el factor más fuerte, el resumen dice «Aprendió que aquí hace falta». Corre igual en el progreso offline; el esquema acota los valores y las partidas antiguas leen 0 (`cicloVida.js`, `cerebro.js`, `Village.js`, `memoriaOficio.test.js`).
- **Memoria compartida (`aldea.recuerdos`):** cuando aceptas el daño de un evento de invierno porque no alcanzaban los recursos para defenderlo, la aldea recuerda qué faltó: un recuerdo de +0,08 por recurso (madera → leñador, comida → agricultor) que empuja a **todos** los aldeanos, también a los que llegan después. Si alcanzaba y elegiste no pagar, no hay lección. Queda en la crónica («Incendio: la aldea recordará que faltó madera.»). Los recuerdos se olvidan un 30 % al año (también offline), se borran bajo 0,001, la aldea guarda como máximo 5 y la suma por oficio no pasa de 0,12. En la IA es el factor «Recuerdo», que solo cuenta si el oficio sirve (misma condición que la especialidad); si es el más fuerte, el resumen dice «Recuerda: Incendio (año 12)». Los crea solo la app (`recuerdoDeEvento` en `eventEffects.js`, llamado desde `resolverEventoNocturno`); el servidor los guarda y los olvida igual que la app (`cicloVida.js`, `cerebro.js`, `Village.js`, `memoriaColectiva.test.js`).

### Ciclo de vida, linaje y biografía
- Etapas niño (hasta los 6 años), adulto y anciano (desde los 50); esperanza de vida de 62 a 82 años.
- **Nacimientos** (25 % de probabilidad al año, deterministas, con comida sobre la mitad de la capacidad o sobre 1000) y **muertes**; los niños consumen comida. Se guardan los últimos 200 difuntos (`cicloVida.js`).
- **Parejas (`parejaDe`, `PAREJA` en `cicloVida.js`):** los hijos son de dos personas de 18 a 49 años, con 15 años de diferencia como máximo y que no sean padre o madre e hijo, ni hermanos. La pareja es estable y no se guarda: es con quien se tuvo el último hijo; quien enviuda guarda luto un año, aunque sea de otra familia, y queda libre. Si tocaba un nacimiento y nadie es compatible, llega un forastero. Se ve en la ficha («Pareja») y en la crónica («Nació Tarsén en la familia de Belmira y Odalio»). Tíos con sobrinos y primos sí se permiten.
- **Quien llega con la app abierta** recibe un id con su año (`llegada-12-4`) y un nombre que no repite el de nadie vivo ni de quien murió en los últimos 5 años (`src/game/llegada.js`).
- **Nombres generados por sílabas** (skill *procedural-gen*; `src/game/nombres.js`, igual en `backend/src/utils/nombres.js`): suenan a aldea medieval («Belmira», «Tarsén»), con reglas para que se puedan pronunciar y un filtro de groserías. Un aldeano nuevo no repite el nombre de alguien vivo ni de quien murió en los últimos 5 años (`nombreLibre`). Los aldeanos que ya existían conservan su nombre. La paridad front/servidor se prueba en `cicloVida.test.js`.
- **Nombre de la aldea y de sus lugares** (la laguna y el bosque), calculados desde la semilla de la aldea al mostrarlos, sin guardarse: aparecen en el título de la crónica y en sus relatos.
- **Relatos con gramática** (`src/game/relatos.js`): al mostrar la crónica, cada entrada se adorna con plantillas que se combinan («Una mañana de niebla, llegó Belmira. Le ofrecieron pan y un techo.»). Es determinista y sin LLM; el texto guardado no cambia (la biografía y el servidor dependen de él).
- **Linaje:** árbol familiar con padres, hijos y fallecidos (pantalla `src/app/linaje.js`). Cada persona conserva la misma cara en la aldea, en el árbol y después de morir (`semillaDeCara` en `src/game/avatar.js`).
- **Biografía:** texto generado sin azar ni LLM a partir de sus datos y de la crónica. Solo cuenta lo que la ficha no muestra en otro bloque: origen, etapas vividas, de qué padre heredó su carácter y si está de luto (`src/game/biografia.js`). Cierra con un retrato hecho con la gramática, según su oficio y su carácter («Cuentan en Valdomar que vigila el camino desde antes del alba…»).

### Hoy en la aldea y tu familia
- **«Hoy en la aldea»**, arriba de la pestaña Aldeanos: cada año presenta a una persona y su motivo, entre 12 posibles (el veterano necesita 10 años de práctica; alcanzó el grado de Maestro, nació su primer bebé, está de luto, nadie más sabe ese oficio, es la persona de más edad…). Se calcula, no se guarda; al tocarla se abre su ficha. Aparece desde 3 personas (`src/game/personaDelAnio.js`, `HoyEnLaAldea.js`).
- **Seguir a una familia (`aldea.favorito`):** el botón «Seguir a su familia» de las dos fichas marca a una persona, una a la vez. Lleva una estrella en la lista y en la escena, y el panel la muestra como «Tu familia». Al morir, el relevo es automático: descendientes y, si no hay, hermanos o sobrinos; en la misma generación, la persona mayor. Lo cuenta un aviso o «Mientras no estabas». Si no queda nadie, el panel lo dice hasta tocar «Entendido». En el recorrido de visitante no aparece (`relevoDe` en `herederos.js`, `SeguirFamilia.js`, `seguirFamilia` en `GameContext.js`).
- Inspirado en cómo la gente se encariña con sus personajes en WorldBox; solo la mecánica, sin sus nombres, textos ni arte.

### Lista y ficha del aldeano
- **Lista:** los filtros por oficio llevan su conteo («Leñador 9») y «Todos en Auto» está en la misma fila. La crónica completa se abre desde Aldea.
- Dos fichas: la de la **escena** (al tocar un aldeano en el mapa: «Ahora mismo», hambre, energía y ánimo, asignar oficio, bendecir por 10 de oro, biografía, familia y últimas acciones) y la de la **pestaña Aldeanos** («Por qué lo hizo», carácter, historia, familia y asignar oficio). Las dos asignan el oficio de la misma forma, con «Auto» incluido; un niño no tiene botones. El aporte que se muestra cuenta la edad (un anciano rinde ×0,8). Las dos tienen botón ✕ y se cierran con Escape en la web. En computador salen a la derecha (420 px), sin tapar la aldea, y también se cierran con un clic fuera (`PanelLateral.js`, `VillagerBottomSheet.js`, `src/app/(tabs)/aldeanos.js`).

### Escena de la aldea
- **Escena con sprites** en Skia (`PixelVillage.js`, `scene/Sprite.js`): suelo, senda, estanque, árboles, edificios, viviendas y personas salen de un solo atlas, `assets/escena/aldea.png` (512×950, unos 52 KB). Lo arma `node scripts/generar-escena.mjs` a partir de tres paquetes de Kenney (Tiny Town, Tiny Farm y Tiny Dungeon, CC0; las hojas originales están en `scripts/fuentes/`), que también escribe dónde está cada dibujo y su punto de apoyo en `src/data/escena.js`. El mismo guion hace el dibujo del inicio de sesión (`portada.png`).
  - Edificios, viviendas y personas se dibujan de atrás hacia delante según dónde se apoyan: quien pasa por detrás de una casa queda tapado.
  - Las fichas y listas siguen usando los avatares de DiceBear.
- **Clima visual** (`src/game/clima.js`): cada estación de cada año tiene su clima, elegido con la semilla de la aldea y pesos por estación (lluvia en primavera, niebla en otoño, nevada en invierno; el verano casi siempre despejado). Lluvia y nevada son partículas (respetan «reducir animaciones», el ahorro de batería y la calidad gráfica); la niebla es un velo parejo y quieto. El encabezado lo anuncia («Otoño · niebla»). Si la aldea tiene ubicación, la latitud ajusta los pesos (sin nieve en el trópico, más nieve hacia los polos). Es solo visual: no cambia la producción.
- **Aldea procedural** (skill *procedural-gen*; `src/simulacion/trazado.js`, con un barrido de 200 semillas en `trazado.test.js`): cada aldea tiene su propio pueblo, generado de forma determinista con la semilla de su `_id`.
  - El mapa se divide en lotes que no tocan el camino. La semilla elige el lote del estanque y el orden en que se ocupan los demás: primero los cercanos al camino, así la aldea crece desde el cruce hacia afuera. En los lotes que sobran crecen árboles sueltos.
  - La posición de cada edificio sale de su lote (no de los `x`/`y` guardados, que dejaban fuera del mapa a los edificios desde el 7.º). Se apoya siempre dentro de su lote (`cajaEdificio` da el recuadro real del dibujo, que también es la zona táctil).
  - El paisaje también usa la semilla: estanque, arboledas, flores y borde del bosque cambian por aldea y por estación (`scene/paisajeSprites.js`, con pruebas).
  - **El mapa crece con la población:** a los 12 y a los 20 aldeanos se abre una zona de 250 px al este. El bosque de esa zona se tala (quedan tocones), el camino se alarga y en los lotes nuevos aparecen **viviendas** decorativas (1 cada 4 aldeanos sobre 8; primero las junto al camino). Crecer no mueve las viviendas que ya estaban. La cámara y el paseo de los aldeanos usan el mapa ampliado, y un aviso anuncia «La aldea crece hacia el este». Es solo visual: no cambia la capacidad ni la producción.
- **Edificios por nivel:** cada tipo tiene tres dibujos, para los niveles 1-2, 3-5 y 6 o más (`nombreEdificio` en `trazado.js`), con nieve en invierno. En obra se ve un andamio y, con daño, grietas y tablas encima. Las viviendas usan tres modelos.
- **Personas** (`src/game/spritePersona.js`, con pruebas): el `linajeId` elige el dibujo, así cada quien se ve igual toda su vida adulta; hay dibujos aparte para la niñez y la vejez (con las edades de `cicloVida.js`). Quien trabaja lleva la herramienta de su oficio y el sombrero de campo es solo de agricultores. Al caminar miran hacia donde van y se balancean 1 px.
- **Cámara de la escena** (skill *camera-systems*; matemática en `src/game/camara.js`, con pruebas):
  - arrastrar con un dedo (con inercia al soltar), **pellizcar** con dos dedos y, en la web, la **rueda del mouse** o el touchpad; los botones + y − también la mueven;
  - el zoom (×1 a cerca de ×2,5) queda anclado: lo que está entre los dedos, bajo el puntero o en el centro (con los botones) no se corre;
  - **píxeles parejos:** en reposo, cada píxel del dibujo mide un número entero de píxeles de la pantalla. Durante el gesto el zoom es continuo y al soltar se asienta en el paso siguiente; los botones van de paso en paso (`escalaBase` y `zoomAsentado`);
  - **vista inicial en computador:** se abre al doble del dibujo como mínimo, y se puede alejar (botón − o rueda) hasta ver el mapa entero o, si no cabe, hasta el dibujo a tamaño real. En celular la vista inicial ya es la más lejana (`escalaBase` y `zoomMinimo`);
  - la vista nunca muestra lo que hay fuera del mapa;
  - la cámara sigue el centro de los edificios (antes seguía el promedio de los aldeanos y temblaba sola); al tocar un aldeano va hacia él con una transición de 0,35 s que no depende de los FPS; **doble toque** vuelve a la vista inicial;
  - corre en el hilo de UI (Reanimated y Gesture Handler): mover la vista no vuelve a dibujar la pantalla; con «Reducir animaciones» los cambios son cortes directos, sin transición ni inercia.
- **Efectos pixel art de pixelfx** (librería MIT de Patch y Hugo Duprez, https://github.com/patch-gg/pixelfx): tres sprite sheets recoloreados con la paleta de `theme.js`, generados por `scripts/generar-efectos.mjs` (necesita el repositorio clonado en `~/pixelfx` o en `PIXELFX_DIR`) en `assets/efectos/` (unos 200 KB en total), con sus medidas en `src/data/efectos.js`. Se dibujan en Skia con `scene/SpriteEfecto.js`: la hoja se recorta al cuadro que toca, que sale de un valor de Reanimated (no re-renderiza la pantalla), y se escala sin suavizar. La matemática de los cuadros está en `src/game/efectosSprite.js`, con pruebas.
  - **Polvo** al construir o mejorar un edificio (antes, seis motas): una nube de tierra con estrellitas en la base del edificio.
  - **Destello dorado** al reclamar una meta (sale al cerrar el panel, para que se vea sobre la aldea) o al desbloquear un logro, en el centro de lo que se ve.
  - **Mariposas** en primavera y verano: una junto a la granja y otra junto al estanque.
  - No aparecen con «Reducir animaciones»; las mariposas tampoco con el ahorro de batería ni sin partículas.
- **Simulación visual** (no se guarda ni afecta la producción): los trabajadores caminan a su edificio y se paran en puestos distintos frente a la puerta; los que no tienen trabajo pasean; descansan en la «noche» corta (los últimos 15 s del año) y se ven trabajando al llegar a su puesto. Nadie se para en el estanque: quien pisaría el agua queda en la orilla (`fueraDelAgua`). Al abrir, la gente aparece repartida, siempre en el mismo punto, y al tocar un grupo se elige a quien se ve delante (`src/simulacion/`, `PixelVillage.js`).
- **Sensación de juego** (skill *game-feel*), por niveles y con «Reducir animaciones» respetado (`src/game/sensacion.js`):
  - pequeño: los botones se encogen al presionarlos y vuelven con rebote; el anillo del aldeano seleccionado «salta»;
  - medio: un edificio nuevo o mejorado aparece con *squash and stretch* y polvo; un aldeano que llega entra con un «pop»; la ficha de un recurso late cuando sube de golpe;
  - grande: aceptar un evento que hace daño sacude la escena (pico ~4–6 px, 0,5 s, solo visual) y el edificio dañado da un destello rojo tenue; el cambio de edad suma una sacudida suave.
- **Rendimiento:** suelo, senda, estanque y árboles se pintan una vez por estación en una sola imagen (`scene/PaisajeAldea.js`), y cada edificio o persona solo se redibuja si cambió algo suyo.

## 4. Tiempo, edades y eventos

- **1 año = 180 s**, con 4 estaciones: primavera (0–40 s, +comida), verano (40–80, +madera), otoño (80–120, +comida y trigo) e invierno (120–180, producción ×0,8).
- **6 edades** elegidas de forma determinista: Calma, Abundancia, Hielo, Ceniza, Sombras y Descubrimientos. Cada una cambia la producción, el daño de los eventos, la eficacia de los guardias y qué eventos son más probables. Completar una edad entrega **1 reliquia**.
- **Evento del año** al entrar al invierno (solo si la aldea ya tiene un edificio): bestias, helada invernal, recaudador o **incendio**. El jugador defiende (pagando recursos) o acepta el daño, que solo cae en los edificios que el evento anuncia (`EventoModal.js`, `eventEffects.js`). Ninguno daña la casa. Sin guardias conviene defender; con mucha defensa conviene aceptar, salvo con el recaudador.
- La interfaz cambia de tono según la estación (`useTemaTiempo.js`).

## 5. Investigación

- Árbol de datos servido por `/api/catalogo`: herramientas calibradas, rutas de abastecimiento, guardia comunal (requiere metalurgia), metalurgia y planos antiguos.
- Los efectos se calculan **solo** en `investigacion.js` (producción, capacidad, daño de eventos, peso de la especialidad en la IA…).
- Pantalla con nodos, resumen de bonos en chips y hoja inferior de detalle (`src/app/(tabs)/investigacion.js`, `NodoInvestigacion.js`, `InvestigacionBottomSheet.js`). Al llegar al 30 % por reliquias dice «Bono máximo alcanzado».
- **Puntos de investigación:** los dan las metas y un encargo; al iniciar una investigación la adelantan 1 segundo cada uno y se gastan solos (`src/game/puntosInvestigacion.js`).

## 6. Progresión y objetivos

| Funcionalidad | Detalle | Dónde |
|---|---|---|
| Metas | 12 metas (7 principales, 5 secundarias) con recompensas; la cinta sobre la escena muestra primero la que se puede reclamar. Las ya reclamadas se guardan en el servidor, dentro de la aldea (`metasReclamadas`) y en el mismo guardado que el premio: ni se cobran dos veces en otro equipo ni se pierde el premio | `src/metas/metas.js`, `useMetas.js`, `src/game/metasLogica.js`, `PanelMetas.js`, `CintaMeta.js` |
| Encargos del año | Desde el año 2, dos trueques por año elegidos con la semilla (por ejemplo, comida por madera), escalados por el nivel del Aserradero. Sin castigo si se ignoran; no se ofrece uno que pida más de lo que cabe | `src/game/encargos.js`, `EncargosAnio.js`, `ENCARGOS` en `villageDefaults.js` |
| Libro de la aldea | 22 páginas permanentes en 5 capítulos (edades, inviernos, oficios, gente y obras). Se abre desde la crónica, con un punto cuando hay páginas nuevas. No da recursos. Las edades se recalculan con la semilla | `src/game/libro.js`, `src/app/libro.js`, `LIBRO` en `villageDefaults.js` |
| Título de la aldea | De «Caserío» a «Aldea de leyenda» según las páginas del libro; se ve en la crónica y en el libro. Se calcula, no se guarda | `tituloAldea` en `src/game/libro.js` |
| Logros | 12 logros (primer hogar, defensor, forjador, cronista…); algunos dan reliquias | `backend/src/utils/logros.js`, `src/app/logros.js` |
| Estadísticas | Contadores (eventos defendidos y aceptados, edificios, llegadas, investigaciones) y series por año con gráficos SVG | `src/game/estadisticas.js`, `src/app/estadisticas.js` |
| Crónica | Registro de lo que pasa en la aldea, en una hoja plegable, con el nombre de la aldea y relatos con gramática | `CronicaSheet.js`, `relatos.js` |
| Primeros pasos | Sin tutorial: las dos primeras metas (primer aserradero y primera casa) enseñan jugando, y la meta destacada lleva a Construir con un botón | `src/metas/metas.js`, `PanelMetas.js` |
| Celebraciones | Partículas al desbloquear logros o cambiar de edad (respetan «reducir animaciones») | `CelebracionParticulas.js`, `GameFeedback.js` |

## 7. Jugar sin estar: progreso offline

- **Progreso fuera de línea** calculado por el servidor al abrir la app, con tope de 8 horas (`offlineProgress.js`, `gameSimulation.js`).
- **También al volver de segundo plano:** si la app estuvo oculta más de 60 s, el servidor acredita ese tiempo y sale el informe. Cada guardado declara los segundos sin acreditar, así ninguno los borra ni se cobran dos veces (`src/game/ausencia.js`, `reconocerAusencia` en `offlineProgress.js`).
- Un computador suspendido con la pestaña a la vista también acredita la ausencia (`ausencia.js`).
- Sin red se pide no cerrar la pestaña y el navegador pregunta antes de cerrarla. Un 429 al guardar se reintenta.
- Informe **«Mientras no estabas»:** años y edades que pasaron, evento pendiente, nacimientos, muertes, recursos y logros (`informeAusencia.js`). Dice qué fue de los aldeanos que conocías y quiénes son sus herederos, porque en 8 h pasan 160 años (`src/game/herederos.js`).
- **Avisos locales (Android):** al salir se programan notificaciones para cuando se llene el almacén, llegue el evento del año o se cumplan las 8 h; se cancelan al volver (`pronostico.js`, `notificaciones.js`).
- **Guardado automático** en la nube con política de guardado y reintentos ante fallos de red (`politicaGuardado.js`, `src/api/reintentos.js`).
- **Estado del guardado visible:** la nube del encabezado aparece solo cuando no hay conexión; la hora del último guardado está en Ajustes, en Diagnóstico, solo en modo demo (`HudAldea.js`, `DiagnosticoPanel.js`).
- Los modales se muestran en orden: «Mientras no estabas» → evento del año (`GameFeedback.js`). Si la ausencia fue de menos de 10 minutos, un aviso breve reemplaza al informe. El evento ignora los toques de los primeros 600 ms y espera si se está en el chat (`EventoModal.js`).
- **Una sola ventana manda (`aldea.ventanaActiva`):** cada carga de la página crea un id al azar y `GET /aldea?ventana=id` la anota como dueña. Todo guardado lleva ese id y la escritura exige que siga siendo la dueña; si no, responde 409 `otra-ventana` y la app se pausa con «Tu aldea está abierta en otra ventana» y «Jugar aquí». Antes, dos ventanas se pisaban y se perdían mejoras. Un cliente anterior, sin id, puede seguir guardando (`villageController.js`, `useAldea.js`, `OtraVentana.js`).
- **Título de la pestaña del navegador:** «(!) Evento · Vilai» si hay un evento por decidir o «(3) Vilai» según las metas por cobrar (`GameFeedback.js`).

## 8. Social

- **Chat global en tiempo real:** al entrar pide los mensajes por la API, aunque la red bloquee el tiempo real. Socket.IO solo avisa; enviar, reportar y moderar pasan por la API. En la web, Enter envía y Shift+Enter hace un salto de línea. Límite de 1 mensaje cada 3 s, filtro de groserías, reportes, y moderadores que pueden ocultar, restaurar y silenciar. Nunca se muestra el correo (`chatController.js`, `tiempoReal.js`, `src/app/chat.js`).
- **Ranking** por años, reliquias o población. Solo aparecen quienes lo activaron; excluye aldeas de demostración y sospechosas; caché de 30 s. Si falla, solo muestra el error, sin «Tu posición» (`rankingController.js`, `src/app/ranking.js`).

## 9. Pantallas: computador y celular

- **Vilai es un juego web** para computador y para el navegador del celular. Desde 1024 px de ancho rige el diseño de computador (`useEscritorio.js`): pestañas a la izquierda, encabezado de una fila, fichas a la derecha y una escena que crece con la pantalla.
- **Celular:** los 7 recursos se ven a la vez desde 360 px. Acostado, todo el encabezado va en una fila (`useAcostado.js`).
- **Metas:** su botón está en el encabezado, para que no tape otros; en Aldea se usa la cinta.
- **Listas en rejilla** desde 700 px en Construir, Aldeanos y Créditos (`useColumnas.js`, `Rejilla.js`).
- **Teclado:** 1 a 4 cambian de pestaña (nunca al escribir ni con una ventana abierta) y Escape cierra lo que esté encima. El botón Atrás recorre las pestañas visitadas. Tras recargar o entrar por un enlace directo, «Volver» lleva a la aldea, y una dirección que no existe también (`src/utils/volver.js`, `+not-found.js`) (`src/game/teclas.js`, `useEscapeWeb.js`).
- **Carga:** solo la escena espera al motor gráfico (Skia); el ingreso y las demás pestañas se usan antes (`cargarSkiaWeb.web.js`, `public/index.html`).

## 10. Ajustes y accesibilidad

- Sonido (8 efectos sintetizados, igualados por volumen promedio; el clic, la construcción y la mejora cambian un poco de tono cada vez) con **barra de volumen** de 0 a 100 % con curva cuadrática, que reparte el cambio por todo el recorrido (tocar, arrastrar o botones − y +; ajustable con lector de pantalla), vibración (solo con pantalla táctil), avisos, **reducir animaciones** y **calidad gráfica** (alta, media, baja o automática, con medición de FPS durante 5 s) (`BarraVolumen.js`, `src/servicios/sonidos.js`).
- Áreas táctiles de 44 pt, texto de 16 sp, contraste AA y zonas seguras (`theme.js`). El lector de pantalla oye los avisos breves y sabe qué opción está elegida o abierta (`aria-*`). Con «Reducir animaciones» las hojas y el evento aparecen sin transición.
- En la web, **Escape cierra** las fichas, la crónica, las metas y el informe de ausencia (`useEscapeWeb.js`); el evento del año no, porque exige decidir. En pantalla táctil, donde el navegador tiene `CloseWatcher` (Chrome), el botón **Atrás** de Android también cierra solo la ventana de encima.
- Diseño probado a **320 px**: el HUD, los encabezados, la cinta de metas y la barra de pestañas no cortan su texto.
- Pantalla de **Créditos** con las licencias de íconos, avatares y fuentes.
- Política de privacidad pública (`public/privacidad.html`), con enlace en Ajustes y en el registro.
- **Ubicación de la aldea (GPS, funcionalidad nativa):** en Ajustes, «Fundar aquí» pide permiso de ubicación *solo mientras se usa* (`expo-location`), lee la posición una vez y la guarda en `aldea.ubicacion` con **latitud y longitud redondeadas a 2 decimales** (~1 km), el nombre del lugar (geocodificación inversa, no existe en web) y la fecha. Se puede actualizar u **olvidar** (borra el campo). Si el permiso se negó para siempre, ofrece abrir los ajustes del teléfono. La crónica muestra «Aldea fundada en …» y la **latitud cambia el clima visual**: cerca del ecuador no nieva y hacia los polos hay más nevadas y niebla (`pesosPorLatitud` en `clima.js`). Nunca aparece en el ranking ni en el chat (`UbicacionAldea.js`, `src/servicios/ubicacion.js`).
- Servidor: `PUT /api/aldea/ubicacion` valida tipos y rangos (latitud −90..90, longitud −180..180, lugar ≤ 80 caracteres; 400 si no) y redondea; `DELETE /api/aldea/ubicacion` la borra. El guardado completo (`PUT /api/aldea`) y la importación de partidas **no la tocan** (`villageController.js`, `Village.js`).

## 11. Herramientas para presentar y depurar

- **Recorrido de visitante** (Ajustes → «Para presentaciones» → «Iniciar recorrido»): cada persona juega un año, desde la misma aldea, en unos 3 minutos: bienvenida, tres pasos guiados, el evento de invierno y un cierre con lo que hizo. «Siguiente visitante» reinicia todo. Bloquea Ajustes, el chat y el ranking; el autor sale con el engranaje, 5 toques en la versión y «Terminar», y vuelve su aldea real. Con el evento de invierno abierto hay que resolverlo antes de usar el engranaje. Los 5 toques son una barrera, no seguridad (`src/game/recorrido.js`, `Recorrido.js`, escenario `recorrido`).
- **Escenarios de demostración** (Ajustes → «Para presentaciones», visible solo con el modo demo o mientras hay un escenario cargado): *aldea viva*, *invierno con helada* y *cambio de edad*. Antes de cargar el primero, el servidor guarda la aldea real (colección `respaldos`); **«Volver a mi aldea»** la restaura tal como estaba (`POST /api/aldea/restaurar`). Las aldeas de escenario se marcan como demo y no entran al ranking (`backend/src/utils/escenarios.js`, `models/RespaldoAldea.js`).
- **Modo de demostración** oculto: se activa tocando 5 veces la versión en Ajustes. Solo muestra el panel. Acelerar el tiempo y forzar estación, edad o evento pide tener cargado un escenario, así la aldea real nunca queda marcada como demo.
- **Copia de partida** (solo en modo demo): exportar la aldea como JSON (descarga en la web, portapapeles en el teléfono), sin campos privados ni la ubicación. La opción de importar se quitó de la app; la ruta `POST /api/aldea/importar` sigue en el servidor por la regla de API aditiva (`HerramientasPartida.js`, `copiaPartida.js`).
- **Panel de diagnóstico** (solo en modo demo): últimos errores, respuestas de la API, fallos de red y último guardado, copiable como texto (`src/diagnostico/`, `DiagnosticoPanel.js`).
- **Errores por pantalla:** si una pantalla falla, solo esa muestra «Algo no salió como esperábamos» con «Reintentar»; las pestañas siguen funcionando. Queda una captura global como última red, que en la web recarga la página (`ErrorBoundaryGlobal.js`, `export { ErrorPantalla as ErrorBoundary }` en cada ruta).

## 12. Servidor y seguridad

- API REST con Express y Mongoose; esquema estricto y migraciones idempotentes para aldeas antiguas (`backend/src/utils/migracion*.js`).
- **Antitrampas:** el servidor compara el guardado nuevo con el anterior (recursos, capacidad, años, logros y reliquias posibles); rechaza lo imposible o marca la aldea como sospechosa (`antiTrampas.js`).
- **Dos dispositivos con la misma cuenta:** si uno tiene abierto un escenario y el otro la aldea real, el servidor responde 409 y la app vuelve a pedir la aldea, sin mezclar una con otra. Compara la marca demo y la fecha de creación, que cambia al cargar un escenario y al volver (`villageController.js`).
- **Validación del guardado:** claves con punto o `$` → 400; un guardado sin `aldeanos` conserva la población; topes de 300 personas, 60 letras por nombre y 300 por pensamiento. Con `breve: true` en el cuerpo responde solo `{ ok: true }`.
- **Cuentas:** 100 altas por hora e IP; entrar con Google a una cuenta sin confirmar borra la contraseña que tenía y cierra las sesiones abiertas antes (`sesionesDesde`); reportar en el chat exige correo confirmado.
- `helmet`, CORS por lista, límites de peticiones (aldea por usuario, rutas públicas, chat, perfil y escenarios) y cuerpo JSON de hasta 1 MB. Los intentos fallidos de acceso se limitan por correo e IP (20 cada 15 min) y por IP (100), para que compañeros en la misma red no se bloqueen entre sí.
- Secretos solo en variables de entorno; el servidor no arranca sin ellos.

## 13. Calidad y despliegue

- Pruebas: `npm test` (app), `cd backend && npm test` (servidor), paridad front/back con `node scripts/verificar-paridad.mjs` y pruebas de extremo a extremo con Playwright (`e2e/`).
- Simulación **determinista** (sin `Math.random()`), con la misma lógica en front y servidor.
- Web en Vercel y API en Render.
- Avance de base de datos NoSQL en `database/` (esquema `$jsonSchema`, seed, índices y 15 consultas).

## Pendiente

- Las 8 mejoras de `mejoras.txt` están aplicadas; el enlace de verificación de correo falta probarlo con un correo real.
- Árbol de investigación **T4 a T8** (tiempo de investigación, doctrinas, refundar colonia) y la idea **E2** (voz de los aldeanos con LLM).
- Una partida antigua que se abra primero en un teléfono nuevo puede cobrar sus metas una última vez.
- Con las casas llenas no nacen niños, así que muchas familias seguidas en los primeros años se terminan.
- Probar en un teléfono real la vuelta de segundo plano, el recorrido de visitante y el botón Atrás cerrando ventanas.
- Si al volver el servidor tarda más de 15 s en responder, el tiempo se acredita igual, pero puede no salir el informe «Mientras no estabas».
- El APK quedó fuera: Vilai sigue solo como juego web. El código de Android no se borró.
- Al cambiar de ventana se pueden perder hasta unos 5 s de avance sin guardar; una pestaña con una versión anterior a la ventana única puede pisar datos hasta recargarla.
- Cerrar el navegador justo después de una mejora, con red muy lenta, puede perderla.
- Seguimiento del QA: `docs/QA_VERCEL_2026-12-02.md` (versión publicada) y `docs/QA_LOCAL_2026-12-02.md` (pulido).
