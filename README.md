# Flenoq Dashboard

Consola React + TypeScript, Bun, Vite, React Router, componentes estilo
shadcn/ui (Radix, Tailwind y variantes), e internacionalización con
i18next/react-i18next. Español e inglés incluidos. La UI inicial ofrece
bootstrap, login local/OIDC, vinculación, cambio de contraseña, tenants y
workspaces. Las pantallas de tenant y workspace usan rutas
`/tenants/{tenant}` y `/tenants/{tenant}/workspaces/{workspace}/{view}`.

```sh
bun install --frozen-lockfile
bun test
bun run build
FLENOQ_INTERNAL_URL=http://127.0.0.1:8080 bun run start
```

### Smoke de navegador (UX-01)

Con Node 22+ y Chrome/Chromium instalado:

```sh
bun run test:browser
# Si Chrome está en otra ruta:
CHROME_BIN=/ruta/a/chrome bun run test:browser
```

El script inicia Vite y una API simulada en loopback con puertos efímeros y
un perfil temporal de Chrome. Comprueba escritorio y móvil, navegación y
selección de idioma mediante teclado, nombre accesible del selector de idioma,
etiquetas del formulario y navegación localizada a contactos. No requiere
servidor real ni credenciales. Cierra los procesos y elimina el perfil al salir.
No sustituye una auditoría WCAG, pruebas con lectores de pantalla, pruebas
multinavegador ni pruebas E2E contra el backend real.

En Kubernetes, el proceso Bun sirve los assets y proxifica /auth, /v1 y
/health al Service interno del servidor mediante `FLENOQ_INTERNAL_URL`.
El navegador usa siempre el mismo origen público; nunca recibe el DNS interno.
En desarrollo integrado usa `repos/flenoq-server/ops/dev/up.sh` para HTTPS y
cookies seguras. Vite permite desarrollo aislado con la misma configuración
de proxy, pero la autenticación requiere un origen HTTPS configurado.

### Dashboard con la instancia CLI local

Desde `repos/flenoq-server`, para añadir la UI a la instancia de desarrollo
existente sin borrar sus datos:

```sh
./ops/dev/cli.sh -f compose.local.yaml --profile ui up -d --no-deps --build dashboard
./ops/dev/cli.sh -f compose.local.yaml --profile ui up -d --no-deps proxy
```

Abre https://flenoq.localhost:8443 y confía en la CA de desarrollo. Este
origen coincide con `FLENOQ_PUBLIC_URL` y sirve UI y API juntos. La URL HTTP
de Vite en el puerto 5173 no es un origen de autenticación integrado: su proxy
predeterminado apunta a 8080, no al stack CLI. No desactives TLS ni CSRF para
solucionarlo. Tras cambios de UI, reconstruye el servicio dashboard. Al recrear
el proxy, conserva los mismos archivos Compose y el perfil `ui`.

## Paridad funcional con la CLI

| CLI | Consola |
|---|---|
| `status`, `diagnostics`, `audit`, `retention` | Operaciones |
| `messages`, `test-mode` | Mensajes y Proveedores (modo de pruebas) |
| `templates`, `blocks`, `notifications` | Plantillas (editor visual de bloques y MJML) |
| `config email-providers`, `senders` | Proveedores |
| `contacts`, `events`, `segments` | Contactos, Eventos y Segmentos |
| `campaigns`, `config campaign-data-sources` | Campañas |
| `delivery` | Entregabilidad |
| `assets`, `integrations turnstile` | Recursos |
| `webhooks` | Webhooks |
| `automations` | Automatizaciones |
| `web-analytics` | Analítica web |

Los perfiles, el keyring y las opciones de salida de la CLI son propios del
cliente de terminal. La consola usa sesiones de navegador y selección de
tenant/workspace. Los permisos efectivos los verifica siempre el servidor.
Las vistas previas de HTML se aíslan y no cargan recursos remotos.
