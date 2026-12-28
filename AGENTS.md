# Flenoq Dashboard

Lee `../../AGENTS.md` y `../../internal-docs/SRS.md`.

## Responsabilidad
Consola React + TypeScript para tenants, workspaces, miembros, proveedores, plantillas y mensajes.

## Reglas
- Consumir el contrato OpenAPI de flenoq-server; no duplicar manualmente tipos si se pueden generar.
- La autorización real se aplica en el servidor; ocultar botones no es una barrera de seguridad.
- No persistir tokens o secretos en localStorage. Mostrar API keys nuevas una sola vez.
- Incluir estados de carga, error y vacío, accesibilidad y navegación por teclado.
- Añadir pruebas de componentes y flujos relevantes. Ejecutar los scripts de test, lint y build definidos en package.json cuando existan.
