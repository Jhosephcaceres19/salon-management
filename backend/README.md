# Backend local del sistema de salón

El backend corre en la computadora del negocio y escucha en `0.0.0.0:3000` para aceptar conexiones por la red Wi-Fi local. Los celulares llaman a la API HTTP; nunca se conectan a PostgreSQL. Docker publica PostgreSQL únicamente en `127.0.0.1:5432`.

## Inicio de desarrollo

1. Copia `.env.example` a `.env` y cambia `POSTGRES_PASSWORD` y `JWT_SECRET` por valores aleatorios seguros. `LOCAL_SERVER_URL` sirve como referencia de la IP fija/reserva DHCP del equipo.
2. Ejecuta `docker compose up -d postgres` desde esta carpeta.
3. Instala dependencias con `bun install`.
4. Ejecuta `bun run migrate` y luego `bun run dev`.
5. Crea la primera cuenta con `ADMIN_USERNAME=admin ADMIN_PASSWORD=una-clave-larga bun run admin:setup` (en Windows PowerShell define esas variables con `$env:ADMIN_USERNAME` y `$env:ADMIN_PASSWORD` antes del comando). Usa una clave propia y luego retira la variable del entorno.
6. En el router, reserva una IP para la computadora. Permite TCP 3000 en el firewall solo para la red privada del local. No abras los puertos 3000/5432 hacia Internet.

Configura `CORS_ORIGINS` con los orígenes exactos del panel web; el origen del panel en la IP local también se deriva de LOCAL_SERVER_URL. El puerto 5432 permanece enlazado a loopback. Al perder Internet, la API y PostgreSQL siguen operando mientras el router y la LAN permanezcan activos.

Las credenciales de administrador se crearán mediante un flujo inicial seguro antes de producción; no se incluye una contraseña predeterminada en la migración.

## Respaldo y firewall

`bun run backup` crea un volcado PostgreSQL en `backups/`. Programa ese comando una vez al día con cron en Linux (`0 2 * * * cd /ruta/salon-management/backend && bun run backup`) o el Programador de tareas de Windows (acción: `bun run backup`, iniciar en la carpeta `backend`). Copia la carpeta de respaldos a un medio externo cifrado. Para restaurar: `bun run restore -- backups/archivo.dump`; esto reemplaza datos en la base restaurada.

En Linux, permite TCP 3000 solo desde la subred privada del local (por ejemplo `ufw allow from 192.168.1.0/24 to any port 3000 proto tcp`; ajusta la subred real). En Windows, crea una regla entrante TCP 3000 limitada al perfil Privado y a la subred local. No abras TCP 5432: Docker lo mantiene en loopback. El puerto 5173 solo se usa durante desarrollo.

La guía OpenAPI está en `openapi.yaml`. Los endpoints `/api/v1/worker/*` filtran por el trabajador autenticado en el backend.

## Organización del código

Consulta [ARCHITECTURE.md](ARCHITECTURE.md) para el mapa de módulos y las reglas para agregar rutas y funcionalidades.
