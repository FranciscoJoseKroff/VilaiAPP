# Código de la app (src/)

Las reglas de este código son las de `CLAUDE.md` en la raíz (secciones 2 y 4): paridad front/back,
determinismo sin `Math.random()`, esquema estricto de Mongoose, colores y tipografía desde `theme.js`,
y `docs/funcionalidades.md` al día con cada cambio.

Las normas genéricas de Claude Code Game Studios (comentarios de documentación en cada API pública,
valores de juego en archivos de configuración externos, número de historia en cada commit, pruebas en
`tests/`) **no se aplican a Vilai**. Las pruebas viven junto al código (`src/game/*.test.js`) y se
corren con `npm test`.
