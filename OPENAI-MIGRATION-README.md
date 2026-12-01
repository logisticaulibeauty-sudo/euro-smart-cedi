# EURO-SMART CEDI — Migración del copiloto a OpenAI

## Archivos
- `server.js`: backend con el endpoint `/api/ai-copilot` conectado a OpenAI Responses API.
- `index.html`: panel EURO-SMART Intelligence, usa sesión autenticada y memoria temporal en el navegador.
- `.env.example`: plantilla de variables requerida para Render.

## Configuración de Render
Añadir estas variables en el servicio backend:
- `OPENAI_API_KEY`: clave de proyecto de OpenAI API.
- `OPENAI_MODEL`: modelo habilitado en tu proyecto. La plantilla propone `gpt-6.2-sol`; verifica que esté habilitado y disponible en tu cuenta antes del despliegue.

No se necesita instalar una dependencia adicional: el backend utiliza `fetch` nativo de Node.js 20+. Conserva el Build Command actual (`npm install`) y Start Command (`npm start`).

## Orden recomendado
1. Crear una rama de pruebas y respaldar PostgreSQL.
2. Sustituir `server.js` en el repositorio privado del backend.
3. Configurar `OPENAI_API_KEY` y `OPENAI_MODEL` en Render (no pegarlas en GitHub).
4. Desplegar el backend y comprobar `/health`.
5. Sustituir `index.html` en el repositorio público del frontend.
6. Probar el copiloto con una cuenta de cada perfil.

## Comportamiento y límites de esta primera migración
- El endpoint sigue siendo `/api/ai-copilot`, por lo que el frontend y backend conservan el contrato actual de integración.
- Se envían al modelo hasta 10 mensajes previos de la conversación, guardados solo en memoria de la pestaña; se reinician al cerrar sesión o cambiar de período.
- Se aplica minimización por perfil: Admin ve datos operativos y casos; Ventas ve pronóstico/ventas; Producción ve producción/capacidad de planta; Logística ve inventario/producción/pronóstico/capacidad; Servicio ve casos PQRSF.
- No se envían nombres, teléfonos, correos ni fotografías de clientes al modelo. Los textos libres de novedad/solución pasan por una redacción básica de correo y teléfono; esta no sustituye una revisión de privacidad de datos.
- Las respuestas son de consulta: el modelo no modifica datos ni envía alertas.
- Las llamadas usan `store: false`; esto solicita no almacenar la respuesta como objeto reutilizable de la API, pero no equivale por sí solo a una garantía de retención cero para todos los usos de la plataforma. Revisa las políticas de datos de tu organización.
- No se ha ejecutado una prueba real contra OpenAI porque requiere tu clave API y un despliegue/backend accesible.

## Antes de publicar
Valida el modelo y la clave en tu proyecto OpenAI; revisa facturación/límites de API; verifica `CORS_ORIGIN`; prueba el login, consulta IA para cada rol y el modo local. No subas `.env`, claves ni datos reales del archivo `service-cases-seed.json` al frontend público.
