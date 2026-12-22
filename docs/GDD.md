# Vilai · GDD de una página

> Documento de diseño para el demo-day. Dice **qué es el juego y por qué es así**; el detalle de cada funcionalidad (y dónde vive en el código) está en [funcionalidades.md](funcionalidades.md). Los números exactos viven en el código y en las guías de cada fase; aquí solo se enlazan.

## En una frase

Una aldea medieval que crece sola mientras la miras —y mientras no—: tú decides qué construir e investigar, y los aldeanos deciden, con su propio carácter, en qué trabajar.

## Para quién y dónde

- **Jugador:** alguien que juega en ratos cortos (micro, una parada de bus) y vuelve varias veces al día para ver qué pasó.
- **Plataforma:** Android (Expo) y web ([vilai-six.vercel.app](https://vilai-six.vercel.app)), en vertical, con una sola mano.
- **Sesión típica:** 1 a 5 minutos. Volver después de horas tiene recompensa (informe «Mientras no estabas»).

## Pilares

1. **Simple pero adictivo.** Pocas decisiones, cada una con efecto visible en la escena en segundos.
2. **Una aldea que vive sola.** Los aldeanos eligen su oficio con una IA explicable («Por qué lo hizo»), envejecen, tienen hijos y dejan linaje.
3. **El tiempo importa.** Años, estaciones y edades cambian la producción, los eventos y lo que conviene hacer.
4. **Justo y determinista.** El servidor calcula el progreso offline con la misma lógica que la app; nada depende del azar real ni se puede trucar desde el cliente.

## Ciclo principal

```
producir (aldeanos + edificios) → acumular hasta la capacidad → construir / mejorar / investigar
        ↑                                                                   │
        └──── más producción, más capacidad, más población ←────────────────┘
   cada invierno: evento del año (defender pagando o aceptar el daño)
   cada edad completa: 1 reliquia → nodos especiales del árbol
```

- **Segundos:** tocar recursos, ver la escena, reclamar metas.
- **Minutos:** construir y mejorar; un año dura 3 minutos y pasa por las 4 estaciones.
- **Horas y días:** edades, investigaciones, generaciones de aldeanos, logros y ranking.

## Funcionalidades

| Funcionalidad | Estado | Dónde está el detalle |
|---|---|---|
| Economía: recursos, cadena del pan, 13 edificios | implementado | [funcionalidades §2](funcionalidades.md#2-economía-y-construcción) |
| IA de aldeanos por utilidad, especialidad y carácter | implementado | [funcionalidades §3](funcionalidades.md#3-aldeanos) · [03-ia-de-aldeanos](03-ia-de-aldeanos.md) |
| Ciclo de vida, linaje y biografía | implementado | [funcionalidades §3](funcionalidades.md#3-aldeanos) |
| Tiempo: años, estaciones, edades y eventos | implementado | [funcionalidades §4](funcionalidades.md#4-tiempo-edades-y-eventos) · [02-sistema-de-tiempo](02-sistema-de-tiempo.md) |
| Árbol de investigación (T1–T3) | implementado | [funcionalidades §5](funcionalidades.md#5-investigación) · [04-arbol-de-investigacion](04-arbol-de-investigacion.md) |
| Metas, logros y estadísticas | implementado | [funcionalidades §6](funcionalidades.md#6-progresión-y-objetivos) |
| Progreso offline e informe de ausencia | implementado | [funcionalidades §7](funcionalidades.md#7-jugar-sin-estar-progreso-offline) |
| Chat global y ranking | implementado | [funcionalidades §8](funcionalidades.md#8-social) |
| Sensación de juego (sacudida, rebotes, sonidos) | implementado | [funcionalidades §10](funcionalidades.md#10-ajustes-y-accesibilidad) |
| Escenarios y modo demostración | implementado | [funcionalidades §11](funcionalidades.md#11-herramientas-para-presentar-y-depurar) |
| Árbol T4–T8 (doctrinas, refundar colonia) | idea | [04-arbol-de-investigacion](04-arbol-de-investigacion.md) |
| Voz de los aldeanos con LLM (E2) | idea | [07-mejoras-extra](07-mejoras-extra.md) |
| APK de Android | en progreso | [06-despliegue-y-seguridad](06-despliegue-y-seguridad.md) |

## Decisiones de diseño

| Decisión | Por qué |
|---|---|
| Progreso offline con tope de 8 h y limitado por la capacidad del almacén | Volver tiene premio, pero ampliar el almacén sigue valiendo la pena; no hay que bajar la eficiencia offline porque la capacidad ya pone el límite |
| IA de utilidad (puntajes) en vez de reglas fijas | Cada decisión se puede explicar en pantalla con sus factores, y el carácter la modifica sin código especial |
| Azar determinista con semilla por aldea | El servidor y la app llegan al mismo resultado; permite el progreso offline y las pruebas de paridad |
| Costo de edificios ×1,15 por nivel | Se mejora muchas veces el mismo edificio; un crecimiento mayor frenaría el juego a los pocos niveles |
| Sacudida solo en eventos grandes y cambio de edad | En un juego idle, sacudir con cada acción cansa; y se respeta «reducir animaciones» |
| Sonidos sintetizados por script | Sin archivos de terceros ni licencias; se regeneran con `node scripts/generar-sonidos.mjs` |

## Lo que se mostrará en el demo-day

1. Abrir la aldea y ver el informe «Mientras no estabas».
2. Tocar un aldeano: «Por qué lo hizo», carácter y linaje.
3. Construir y mejorar (rebote, polvo y sonido).
4. Modo demostración: un invierno con evento y un cambio de edad (escenarios `invierno-helada` y `cambio-de-edad`), y luego «Volver a mi aldea».
