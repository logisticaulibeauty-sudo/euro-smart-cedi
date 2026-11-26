# EURO-SMART CEDI 4.3

Versión ampliada del sistema de control preventivo del CEDI, forecast y gestión de novedades de Servicio al Cliente de Eurocerámica.

## Entregables

- `public/index.html`: frontend claro para publicar en Tiiny Host u otro hosting estático.
- `server.js`: API Node.js para autenticación, sincronización multiusuario, permisos por área, auditoría, casos de servicio, almacenamiento PostgreSQL y alerta opcional por WhatsApp Cloud API.
- `schema.sql`: esquema y migración de usuarios, períodos, configuración, auditoría y novedades.
- `seed-data.json`: octubre y noviembre de 2026 con los 49 registros de forecast de ambos archivos de origen.
- `service-cases-seed.json`: 19 novedades de noviembre importadas del Excel, incluyendo las 7 fotografías que estaban incrustadas en la hoja. Este archivo vive en el backend y no se publica dentro del HTML.
- `manual/Manual_Usuario_EURO_SMART_CEDI_4_3.docx`: guía breve para el equipo.

## Novedades importadas

Fuente: `REPORTE DE NOVEDADES NOVIEMBRE.xlsx`, hoja `Hoja1`.

- 19 filas con nombre, celular, correo y descripción original de la novedad.
- 7 registros con fotografía incrustada, asociadas a su fila original.
- 11 registros con la nota explícita `SIN REFENCIA FOTOGRAFICA` (se conserva el texto de origen en `photoNoteOriginal`).
- 1 registro sin imagen adjunta y sin nota escrita en la celda de evidencia.
- Estado inicial `Pendiente` para los 19 casos, porque el archivo fuente no trae gestión ni solución.
- Prioridad inicial sin definir para los 19 casos; no se asignó una prioridad que no aparecía en el Excel.
- No se inventaron fechas de recepción, referencias de producto, números de pedido, causas ni soluciones.
- Las categorías se asignaron como clasificación orientativa a partir del texto de la novedad; el texto original queda preservado. Cuando no hay una categoría clara, se utiliza `Por clasificar`.

Los datos personales y fotografías están en el archivo privado `service-cases-seed.json` y se insertan en PostgreSQL al primer arranque. El HTML público no incluye el listado de clientes ni las fotografías. Solo usuarios autenticados pueden consultar `/api/service-cases`.

## Fórmulas y lógica del forecast

- Stock proyectado = inventario actual + producción programada - pronóstico de ventas.
- Ocupación por referencia = stock proyectado / capacidad de almacenamiento.
- Ocupación global = suma de stock proyectado / suma de capacidad de almacenamiento.
- Desviación = ventas reales - pronóstico.
- WAPE = suma del error absoluto / suma de ventas reales, sobre referencias con ventas reales capturadas.

La columna D del archivo de forecast se interpreta como `producción programada`, conforme a la confirmación del usuario. La capacidad máxima de planta es un campo distinto y opcional; no se suma al stock proyectado.

## Perfiles

- Administrador: todos los módulos, configuración, usuarios, períodos y gestión de casos.
- Ventas: pronóstico y ventas finiquitadas; consulta el módulo de servicio.
- Producción: producción programada y capacidad máxima de planta; consulta el módulo de servicio.
- Logística: inventario y capacidad de almacenamiento; consulta el módulo de servicio.
- Servicio al Cliente: registra y actualiza casos de novedad; consulta los módulos logísticos.

La API valida permisos en el servidor. Los casos usan control de versión para avisar si otra persona modificó el mismo registro antes del guardado.

## Despliegue

1. Crear una base de datos PostgreSQL.
2. Desplegar esta carpeta como un servicio Node.js.
3. Configurar `DATABASE_URL`, `CORS_ORIGIN`, `ADMIN_USERNAME`, `ADMIN_FULL_NAME` y `ADMIN_PASSWORD` desde el panel de variables de entorno. La contraseña debe tener al menos 12 caracteres.
4. Verificar `https://TU-API/health` y comprobar `ok:true` y `database:true`.
5. Publicar `public/index.html` en Tiiny Host.
6. Entrar por `Espacio compartido`, introducir URL del backend y credenciales.
7. Crear usuarios de cada área desde Configuración → Usuarios del equipo, asignando el perfil correspondiente.

El modo local solo guarda en ese navegador. No debe usarse para gestionar la información real compartida del equipo ni para mantener los datos de clientes; utilice el servidor autenticado.

## Uso de Servicio al Cliente

1. Iniciar sesión en el espacio compartido.
2. Abrir `Servicio al cliente`.
3. Buscar y filtrar casos por período, estado o categoría.
4. Pulsar `Gestionar` para revisar un caso o `Registrar novedad` para crear uno nuevo.
5. Completar cliente, contacto y descripción exacta; añadir referencia y factura/pedido solo cuando se conozcan.
6. Adjuntar máximo 4 fotografías. El navegador las reduce antes de guardarlas.
7. Asignar responsable y estado: Pendiente, En revisión, En gestión, Resuelto o Cerrado.
8. Antes de marcar Resuelto/Cerrado, documentar la solución. Registrar fecha de cierre únicamente cuando corresponda.
9. Pulsar Guardar novedad. Si otra persona modificó el caso, actualizar la lista y volver a aplicar los cambios.

## Privacidad y operación

El reporte incluye datos de contacto de clientes y fotografías de evidencias. No publique `service-cases-seed.json` en un sitio estático ni comparta el ZIP con personas no autorizadas. Mantenga acceso con usuario y contraseña en el backend. Las fotos iniciales solo son accesibles por la API autenticada.

## WhatsApp

Sin credenciales configuradas, el botón abre WhatsApp con el mensaje preparado y una persona debe pulsar Enviar. El envío automático necesita credenciales privadas de WhatsApp Cloud API en variables de entorno. Nunca coloque el token en el HTML.

## Antes de uso operativo

- Confirmar que el primer archivo de forecast corresponda a octubre de 2026 (asignación hecha por continuidad con la indicación de que el archivo nuevo era noviembre).
- Confirmar el año/mes del reporte de novedades; se registró como noviembre de 2026 por el nombre del archivo.
- Completar referencias, pedidos, fechas y responsables únicamente con datos confirmados.
- Las categorías son una clasificación sugerida, no un diagnóstico de causa ni una atribución de responsabilidad. Las prioridades iniciales quedan sin definir; el equipo debe asignarlas al realizar la triage.
- El frontend de Tiiny Host y el backend PostgreSQL deben estar desplegados para que varios usuarios compartan cambios.
