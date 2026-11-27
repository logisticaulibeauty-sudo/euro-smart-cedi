# EURO-SMART CEDI 4.4 — Backend privado

Este paquete contiene la API Node.js, el esquema PostgreSQL y archivos de carga inicial, incluidos datos de Servicio al Cliente y fotografías. **Debe guardarse únicamente en un repositorio privado. No subirlo al repositorio público de GitHub Pages.**

## Despliegue en Render

- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Node: 20 o superior
- Variables de entorno requeridas: `DATABASE_URL`, `DATABASE_SSL`, `CORS_ORIGIN`, `ADMIN_USERNAME`, `ADMIN_FULL_NAME` y `ADMIN_PASSWORD`
- `CORS_ORIGIN` debe ser el origen del sitio público, sin la ruta final.

La carga de períodos usa `INSERT ... ON CONFLICT DO NOTHING`: octubre, noviembre y diciembre se agregan solo cuando el mes todavía no existe; los históricos o cambios ya guardados no se sobrescriben. El archivo `service-cases-seed.json` contiene datos personales y fotos; nunca debe publicarse ni copiarse al repositorio del frontend.

## Corte de diciembre verificado

El período `2026-12` incorpora 49 referencias identificadas del Excel: pronóstico 254.113; inventario actual 129.119; producción programada 376.130; capacidad de almacenamiento 380.018; stock proyectado 251.136 y ocupación global 66,09%. Con umbrales de 70% y 90%: 24 referencias verdes, 16 amarillas y 9 rojas. No hay ventas reales en el archivo, por lo que ese campo queda pendiente. La fila 51 no tiene nombre de referencia y se excluyó del corte.
