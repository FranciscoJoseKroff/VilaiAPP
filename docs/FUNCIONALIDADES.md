# Funcionalidades de Vilai

Vilai es un juego incremental de gestión de una aldea. La aplicación está hecha con Expo/React Native (Android, iOS y web) y se conecta a una API Node.js/Express con MongoDB.

---

## 1. Cuenta de usuario

- **Registro** con nombre (mín. 2 caracteres), correo electrónico, contraseña (mín. 6 caracteres) y un **apodo opcional** para el ranking (3–16 caracteres, sin groserías).
- **Inicio de sesión** con correo y contraseña. La sesión usa un token JWT guardado de forma segura en el dispositivo (`expo-secure-store`).
- **Cerrar sesión** desde Ajustes.
- **Perfil**: se puede cambiar el apodo (una vez por día) y elegir si la aldea aparece en el ranking. Para aparecer hay que tener apodo.
- **Protección contra abuso**: después de 20 intentos fallidos de acceso se bloquea por 15 minutos. También hay un límite de actualizaciones de perfil por minuto.

## 2. Aldea y recursos

- Cada usuario tiene **una aldea**, que se crea al registrarse con 20 de madera y un primer aldeano.
- **Siete recursos**: madera, comida, oro, trigo, harina, pan y hierro.
- **Capacidad de almacenamiento** por recurso: 250 de madera y comida, 100 del resto. Se amplía con edificios e investigación.
- **Producción en tiempo real** según los edificios, los trabajadores, la estación, la edad y los bonos activos.
- **Progreso sin conexión**: al volver a la app se suma lo producido mientras no se jugaba, con un máximo de 8 horas.
- **Guardado automático** en el servidor, con reintentos si falla la conexión.

## 3. Edificios

Cada edificio se construye en la escena de la aldea, tarda unos segundos en completarse y se puede **mejorar de nivel**. Cada nivel cuesta ×1,15 y tarda ×1,25 más que el anterior.

| Edificio | Costo base | Efecto |
|---|---|---|
| Aserradero | 20 madera | Produce madera |
| Granja | 15 madera, 5 comida | Produce comida y trigo |
| Casa | 25 madera, 10 comida | +1 población máxima |
| Centro de Investigación | 30 madera, 20 comida | Habilita el árbol de investigación |
| Granero | 40 madera, 25 comida | +500 de capacidad por nivel para comida, trigo, harina y pan |
| Almacén | 50 madera, 30 comida | +500 de capacidad por nivel para madera, oro y hierro |
| Molino | 70 madera, 40 comida | Convierte trigo en harina |
| Horno | 90 madera, 60 comida | Convierte harina en pan |
| Mina de hierro | 120 madera, 80 comida | Los mineros consumen pan y producen hierro |
| Observatorio antiguo | 250 madera, 30 hierro, 20 pan | Produce oro. Requiere la investigación *Planos antiguos* |
| Taberna (máx. nivel 5) | 110 madera, 80 comida | +2 % de producción general por nivel |
| Biblioteca (máx. nivel 5) | 160 madera, 20 hierro, 40 pan | Acelera la investigación. Requiere Centro de Investigación nivel 2 |
| Torre de Vigilancia (máx. nivel 5) | 130 madera, 25 hierro | Avisa de los eventos con 10 s de anticipación y mejora a los guardias |

- **Integridad y reparaciones**: los eventos dañan los edificios. Un edificio dañado rinde menos y se puede reparar desde la pestaña Construir.
- La pestaña Construir ordena los edificios en **Disponibles ahora**, **Casi disponibles** y **Bloqueados**, y muestra recomendaciones.
- Al tocar un edificio en la escena se abre una ficha con su efecto actual y un acceso a sus mejoras.

## 4. Aldeanos

- **Crecimiento de población**: llega un nuevo aldeano cuando se acumula suficiente comida. Cada uno exige 1,6 veces más comida que el anterior, empezando en 30. El límite lo pone la población máxima que dan las casas.
- **Oficios**: libre, leñador, agricultor, minero y guardia.
- **Rasgos**: Polivalente (+10 % en cualquier oficio), Maderero, Hortelano, Minero nato y Guardián (+25 % en su oficio).
- **Modo automático o manual**: en automático, el aldeano elige su oficio según las necesidades de la aldea. En manual, el jugador se lo asigna. Hay un botón para poner a todos en automático.
- **Inteligencia de decisión**: cada elección pondera necesidad, saturación, rasgo, contexto (estación y edad), inercia y variedad. La app muestra **"Por qué lo hizo"**, con el puntaje de cada opción.
- **Necesidades**: hambre, energía y ánimo.
- **Movimiento en la escena**: los aldeanos caminan por el mapa con búsqueda de caminos hacia árboles, campos, minas y obras.
- **Ciclo de vida**:
  - Los niños (menores de 6 años) no trabajan y consumen comida.
  - Los adultos producen al 100 %.
  - Los ancianos (50 años o más) producen al 80 %.
  - La esperanza de vida va de 62 a 82 años. Cuando muere un aldeano, la aldea entra en duelo (−5 % de producción durante 1 año).
  - Hay nacimientos con una probabilidad anual del 25 %.
- **Ficha del aldeano**: profesión, qué está haciendo ahora, sus últimas acciones, cambio de oficio y la acción **Bendecir** (cuesta 10 de oro, suma +20 de ánimo y se puede repetir cada 5 minutos).
- **Resumen de oficios** y conteo hasta el **próximo aldeano**.

## 5. Tiempo, estaciones y edades

- **Ciclo día/noche**: cada año dura 180 s de juego (120 s de día y 60 s de noche). El aspecto visual de la escena cambia según el momento del día.
- **Estaciones** con efectos propios:
  - Primavera: +10 % de comida.
  - Verano: +5 % de producción general y +10 % de madera.
  - Otoño: +15 % de comida y trigo.
  - Invierno: −20 % de producción general y −10 % de comida.
- **Edades**: períodos de 6 a 14 años elegidos al azar, que cambian la economía y los eventos:
  - **Calma**: sin modificadores.
  - **Abundancia**: más comida y trigo, más recaudadores.
  - **Hielo**: menos comida y madera, heladas frecuentes.
  - **Ceniza**: menos madera, más hierro, incendios y más daño.
  - **Sombras**: más bestias, guardias al doble de eficacia.
  - **Descubrimientos**: más hierro y oro, algo menos de comida.
- **Reliquias y legado**: cada edad superada otorga 1 reliquia. Cada reliquia da +3 % de producción, hasta un máximo de +30 %. También se gastan en investigaciones especiales.

## 6. Eventos nocturnos

De noche puede ocurrir un evento. El jugador elige entre **Defender la aldea** (paga recursos y evita el daño) o **Aceptar las consecuencias**.

| Evento | Costo de defensa | Consecuencia |
|---|---|---|
| Bestias en el lindero | 20 madera, 10 comida | Daño a edificios |
| Helada nocturna | 25 madera | Daño a edificios |
| Recaudador del camino | 15 comida, 10 madera | Pérdida de madera |
| Incendio | 30 madera | Daño al aserradero, las casas y el granero |

La probabilidad de cada evento depende de la edad actual. La Torre de Vigilancia permite anticiparlos y los guardias y la investigación *Guardia comunal* reducen su impacto.

## 7. Investigación

Se habilita al construir el Centro de Investigación. Es un **árbol de investigación** con ramas y requisitos. Cada investigación tarda un tiempo, que la Biblioteca acelera, y algunos nodos se pueden subir de nivel varias veces.

| Nodo | Rama | Efecto | Requisitos |
|---|---|---|---|
| Herramientas calibradas | Economía | +10 % de producción general por nivel | — |
| Rutas de abastecimiento | Economía | +100 de capacidad en todos los almacenes por nivel | — |
| Metalurgia | Industria | +50 % de hierro (único nivel) | Centro de Investigación y Mina |
| Guardia comunal | Defensa | −10 % de daño de eventos por nivel | Metalurgia |
| Planos antiguos | Saber | Desbloquea el Observatorio | 2 reliquias |

La pantalla muestra los **bonos activos** y el progreso de la investigación en curso.

## 8. Metas

Un panel de **metas de la aldea** guía al jugador. Hay metas principales, secundarias y periódicas, y al cumplirlas se **reclaman recompensas** en recursos y puntos de investigación. Algunos ejemplos:

- Mejorar la casa a nivel 3.
- Llegar a 8 aldeanos.
- Completar la cadena del pan (granja, molino y horno).
- Acumular 200 de madera, 300 de comida o 30 de hierro.
- Mejorar la granja o el molino a nivel 2.
- Construir el Centro de Investigación.
- Investigar Metalurgia.

El panel también muestra **sugerencias para ahora**.

## 9. Logros

Doce logros, algunos de los cuales dan reliquias de premio:

- Primer hogar
- Pequeña comunidad
- El tiempo pasa
- Eras de la aldea
- Defensor del hogar (+1 reliquia)
- Forjador
- Sabiduría compartida (+1 reliquia)
- Manos constructoras
- Hogar duradero
- Cinco inviernos
- Coleccionista de reliquias (+1 reliquia)
- Cronista

Se consultan en la pantalla **Logros**.

## 10. Crónica y estadísticas

- **Crónica de la aldea**: registro por año de construcciones, investigaciones, llegadas, nacimientos, muertes, bendiciones y eventos.
- **Estadísticas**: gráficos por año de recursos, población y edad, más contadores históricos: años vividos, aldeanos, edades superadas, eventos defendidos y reliquias.

## 11. Ranking

- **Top 20 de aldeas** en tres categorías: **Años**, **Población** y **Reliquias**, con la posición propia destacada.
- Solo aparecen los usuarios que lo activan y tienen apodo.
- Se excluyen las aldeas de demostración y las marcadas como sospechosas.

## 12. Antitrampas

El servidor valida cada guardado: comprueba que los recursos no superen la capacidad y que las reliquias y los logros sean coherentes con el tiempo jugado. Si un guardado es inválido lo rechaza, y si es sospechoso marca la aldea, que deja de aparecer en el ranking.

## 13. Copia de partida

- **Exportar la partida** como JSON, copiándola al portapapeles.
- **Importar una partida** desde un archivo JSON (máx. 1 MB). Se valida antes de reemplazar la aldea actual.

## 14. Modo de demostración (para presentaciones)

- **Escenarios precargados**:
  - *Aldea viva*: una aldea desarrollada.
  - *Invierno con helada*.
  - *Cambio de edad*: una aldea a punto de cambiar de edad.
- **Herramientas**: acelerar el tiempo, disparar el evento del año, pasar a la siguiente estación y forzar la siguiente edad.
- Las aldeas que usan estas herramientas quedan marcadas como demo y se excluyen del ranking.

## 15. Ajustes y accesibilidad

- **Sonido**: activar o desactivar efectos y elegir el volumen (bajo, medio o alto).
- **Vibración**: respuesta háptica al realizar acciones.
- **Reducir animaciones**: desactiva movimientos decorativos y transiciones. También respeta la preferencia del sistema operativo.
- **Calidad gráfica**: alta, media, baja o automática. En modo automático mide los FPS durante 5 segundos y recomienda una calidad.
- **Etiquetas de accesibilidad** en los controles principales.
- **Créditos** de los recursos gráficos y sonoros usados.

## 16. Diagnóstico y estabilidad

- **Panel de diagnóstico**: estado de la conexión, versión de la app y de la API, último guardado correcto y errores registrados, con un botón para copiarlo todo.
- **Captura global de errores** con una pantalla de recuperación si algo falla.
- **Endpoint de salud** de la API (`/api/salud`) que informa el estado del servidor y de MongoDB.

## 17. Interfaz y experiencia

- **Escena de la aldea en pixel art**, dibujada con Skia: edificios, árboles, aldeanos animados y partículas ambientales.
- **Tutorial inicial** (onboarding) con los conceptos básicos.
- **Retroalimentación visual**: números flotantes, animación de recursos ganados, partículas de celebración, contadores animados y mensajes emergentes (toasts).
- **Navegación por pestañas**: Mi aldea, Aldeanos, Construir, Investigación y Ajustes. Pantallas adicionales: Estadísticas, Logros, Ranking y Créditos.
- **Multiplataforma**: Android, iOS y web.

---

## Anexo: API del backend

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/salud` | Estado del servidor y de la base de datos |
| POST | `/api/auth/registro` | Crear cuenta |
| POST | `/api/auth/login` | Iniciar sesión |
| GET | `/api/auth/perfil` | Obtener el perfil |
| PATCH | `/api/auth/perfil` | Cambiar el apodo o la visibilidad en el ranking |
| GET | `/api/aldea` | Obtener la aldea (aplica el progreso sin conexión) |
| PUT | `/api/aldea` | Guardar la aldea (con validación antitrampas) |
| POST | `/api/aldea/importar` | Importar una partida |
| POST | `/api/aldea/escenario` | Cargar un escenario de demostración |
| POST | `/api/aldea/marca-demo` | Marcar la aldea como demo |
| GET | `/api/catalogo` | Catálogo de edificios, investigación, eventos, edades y logros |
| GET | `/api/catalogo/:tipoId/mejora/:nivelActual` | Costo de la siguiente mejora |
| GET | `/api/ranking?tipo=anios\|reliquias\|poblacion` | Ranking |

Colecciones de MongoDB: `usuarios` y `aldeas`.
