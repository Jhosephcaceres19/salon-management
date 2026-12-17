# Panel administrativo

Frontend React + TypeScript organizado por capas y módulos.

## Estructura

- `src/app/`: composición de rutas y protección de acceso.
- `src/features/`: pantallas y flujos separados por módulo del negocio.
- `src/features/*/components/`: componentes propios de cada módulo, como formularios y tablas.
- `src/shared/`: elementos reutilizables, tipos, formato de moneda y diseño común.
- `src/services/`: comunicación HTTP y manejo de sesión.
- `src/styles/`: estilos globales.
- `src/main.tsx`: punto de entrada; registra proveedores globales y carga la aplicación.

Las páginas de trabajadores, servicios y servicios realizados reutilizan `ManagementPage`, que coordina carga de datos y envíos. El formulario y la tabla viven en componentes independientes. Para agregar un módulo, crea su carpeta en `features` y registra su ruta en `app/App.tsx`.

## Comandos

- `npm run dev -- --host 0.0.0.0`: inicia Vite accesible en la red local.
- `npm run build`: verifica TypeScript estricto y genera el panel para producción.
- `npm run lint`: ejecuta Oxlint.

Durante desarrollo, Vite envía `/api` y `/socket.io` al backend indicado por `VITE_API_ORIGIN` en `.env`.
