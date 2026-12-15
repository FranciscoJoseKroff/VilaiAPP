# Story 001: Diagnosticar y arreglar el enlace de verificación de correo

> **Epic**: vilai
> **Status**: Ready
> **Layer**: Feature
> **Type**: Integration
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: —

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

---

## Out of Scope

- Cerrar sesión, tutorial con volver atrás e importar JSON: ya están en el código y se marcaron `[x]` en el brief.
- APK de Android: se hará más adelante.

---

## Files

- `backend/src/utils/correo.js`
- `backend/src/controllers/authController.js`
- `backend/test-e2e.js`

---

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
