# Arquitectura del backend

El backend está organizado por módulos de negocio. Cada módulo contiene sus rutas y controladores; la aplicación raíz solo conecta los routers versionados.

```text
src/
├── app/                         # Construcción Express y arranque HTTP
├── config/                      # Configuración de red/CORS
├── infrastructure/
│   ├── database/                # Pool PostgreSQL
│   └── realtime/                # Socket.IO y salas por rol/negocio
├── modules/
│   ├── auth/                    # Login, refresh y logout
│   ├── admin/
│   │   ├── dashboard/
│   │   ├── employees/
│   │   ├── services/
│   │   ├── service-records/
│   │   └── settlements/
│   └── worker/                  # Consultas limitadas al trabajador autenticado
└── shared/
    └── security/                # JWT y middleware de roles
```

Cada módulo define `*.routes.ts` para método/ruta y `*.controller.ts` para validar la petición, coordinar la operación y producir la respuesta HTTP. `admin.routes.ts` protege el grupo administrativo una sola vez; `worker.routes.ts` aplica el rol WORKER. La infraestructura de datos, red y eventos vive fuera de los módulos para evitar dependencias circulares.

## Agregar un endpoint

1. Añade su esquema de entrada junto al módulo.
2. Implementa el controlador en el módulo que posee el caso de uso.
3. Registra método y path en `*.routes.ts`.
4. Monta el router del módulo en `app/create-app.ts` o en el agregador administrativo.
5. Actualiza `openapi.yaml`.

El punto de arranque es `src/app/start.ts`; `bun run dev`, `bun run start` y `bun run typecheck` usan esa ruta.
