# Gestión local para peluquerías

El equipo del negocio aloja PostgreSQL y el backend. Los teléfonos y el panel web se conectan a la API del equipo a través del router Wi-Fi local. Ningún celular se conecta a PostgreSQL. Cuando Internet de Entel/COMTECO se interrumpe, el sistema sigue funcionando dentro del salón mientras el router y la red local estén activos.

## Desarrollo en una computadora

1. Instala Docker Desktop (Windows) o Docker Engine con Compose (Linux), Bun y Node.js.
2. En backend/, copia .env.example como .env; configura una contraseña de PostgreSQL y un secreto JWT aleatorio de 32 caracteres o más.
3. Ejecuta docker compose up -d postgres, bun install, bun run migrate y crea el administrador inicial según el README de backend/.
4. Inicia la API con bun run dev dentro de backend/.
5. En frontend/admin-web/, copia .env.example a .env, cambia la IP de ejemplo por la IP local fija o reservada de la computadora y ejecuta npm install y npm run dev -- --host 0.0.0.0.
6. En la computadora abre http://localhost:5173; desde otro dispositivo de la misma Wi-Fi abre http://IP-LOCAL-DE-LA-COMPUTADORA:5173 durante desarrollo.

Para instalar en el router, reserva una IP local para la computadora. Permite TCP 3000 en el firewall solo desde la subred privada del salón. PostgreSQL está enlazado a 127.0.0.1:5432 y no debe exponerse. En producción ejecuta npm run build en frontend/admin-web/, configura NODE_ENV=production y bun run start en backend/; el backend sirve la página desde frontend/admin-web/dist.

Lee backend/README.md para migraciones, cuenta inicial, respaldos, restauración y ejemplos de firewall. El contrato disponible está en backend/openapi.yaml.
