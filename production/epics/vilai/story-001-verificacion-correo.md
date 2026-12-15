# Story 001: Diagnosticar y arreglar el enlace de verificación de correo

> **Epic**: vilai
> **Status**: Complete
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-12-15

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 4` (Arreglos de cuenta: enlace de verificación de correo)

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web (Expo SDK 58 + Node/Express, versión sin fijar) | **Risk**: NOT ASSESSED (no VERSION.md risk rating)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Features y Goal & fail state), scoped to this story:*

- [ ] El correo de registro trae un enlace `https://…/api/auth/verificar?token=…` que abre la página «¡Correo confirmado!» tanto en el navegador del teléfono como en el de escritorio.
- [ ] Tras abrirlo, la cuenta queda con `emailVerificado: true` y el chat deja de pedir confirmar el correo.
- [ ] Un enlace ya usado, vencido o mal formado muestra la página de error con su mensaje, no un 404 ni una pantalla en blanco.
- [ ] «Reenviar verificación» en Ajustes manda un correo nuevo cuyo enlace también funciona.
- [ ] La causa real del fallo queda escrita en esta historia, en «Implementation Notes».
- [ ] `docs/funcionalidades.md` y `mejoras.txt` quedan al día (se quita el pendiente).

---

## Implementation Notes

La causa **no está diagnosticada** (`CLAUDE.md` §7). Sospechas, a comprobar en este orden:
- `URL_PUBLICA_API` en Render con otro host, con `http://` o con `/api` repetido: el enlace se arma como `URL_PUBLICA_API + /api/auth/verificar?token=…` (`backend/src/utils/correo.js`).
- El servicio de Render dormido al abrir el enlace: la primera carga tarda hasta un minuto.
- Faltan `BREVO_API_KEY` o `CORREO_REMITENTE`: el envío se omite en silencio y solo deja un `console.warn`.

Los secretos van solo en las variables de entorno del servidor; nada en el repositorio ni en los logs.

**Diagnóstico (2026-12-15), sin causa todavía:**
- Descartado en el código: `backend/test-verificacion.js` (ya existe, pasa completo) cubre registro, armado del enlace, uso único, vencimiento, reenvío y Brevo caído.
- Descartado en producción: `GET /api/auth/verificar?token=<64 hex falso>` en `vilai-api.onrender.com` responde 400 con la página de error de Vilai, así que la ruta existe y el host es el correcto. Los logs de Render (30 días) no muestran el aviso «Correo de verificación omitido» ni «Brevo rechazó».
- Síntoma reportado por Francisco: al abrir el enlace de un correo nuevo sale «El enlace no es válido o ya se usó» y la cuenta sigue sin verificar. Es decir, la petición llega a nuestro servidor, pero el token del enlace no coincide con ningún hash guardado.
- Sospechas que quedan: el enlace que llega al correo no trae el token original (reescritura de enlaces o seguimiento de clics de Brevo, o recorte del cliente de correo), o el enlace abierto es de un correo anterior a un reenvío. Para decidir hace falta el enlace real de un correo nuevo, con el token tapado, y comparar con el que arma el código.

---

## Out of Scope

- Cerrar sesión, tutorial con volver atrás e importar JSON: ya están en el código y se marcaron `[x]` en el brief.
- APK de Android: se hará más adelante.

---

## Files

- `production/epics/vilai/story-001-verificacion-correo.md` (solo notas de diagnóstico; no se cambió código)

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

---

## Test Evidence

*Governed by `qa.level`: at `qa.level: minimal` tests are waived (advisory).*

**Story Type**: Integration
**Required evidence**:
- Integration: `backend/test-e2e.js` (un caso de verificar y otro de enlace inválido) o una prueba manual descrita aquí

**Status**: [ ] Not yet created

---

## Dependencies

- Depends on: None
- Unlocks: None

---

## Completion Notes
**Completed**: 2026-12-15
**Criteria**: 5/6 passing (criterio 5 aceptado sin cumplir)
**Deviations**: La causa real del fallo no se identificó: el arreglo ya estaba hecho cuando se comprobó. Francisco aceptó cerrar sin la causa. Fuera de alcance, solo informativo: se actualizaron `CLAUDE.md`, `design/game-brief.md`, `mejoras.txt` y `docs/funcionalidades.md`.
**Test Evidence**: waived at qa.level minimal (`backend/test-verificacion.js` ya existía y pasa; el enlace se comprobó a mano con un correo real)
**Reviewed by**: self, no independent review

## Calls beyond the design
- none beyond the design
