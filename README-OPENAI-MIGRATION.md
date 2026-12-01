# EURO-SMART — actualización OpenAI (corrección de rutas)

Este paquete contiene el `server.js` actualizado y el `index.html` actualizado en dos ubicaciones: raíz y `public/`. La duplicación del HTML es intencional: la captura compartida muestra que la página se consulta desde `/euro-smart-cedi/public/`, por lo que GitHub Pages debe recibir también `public/index.html`.

## Archivos

- `server.js`: reemplaza el archivo del backend que realmente utiliza Render.
- `public/index.html`: reemplaza el archivo servido en la URL `/euro-smart-cedi/public/`.
- `index.html`: copia equivalente para la raíz, si también publicas esa ruta.
- `public/logo-euroceramica.png` y `logo-euroceramica.png`: logo para ambas rutas relativas.
- `.env.example`: plantilla de variables; no contiene credenciales reales.

## Despliegue

1. **Respalda** los archivos actuales y confirma que puedes volver a la versión 4.4.
2. En el repositorio conectado al sitio, reemplaza `public/index.html` por el de este paquete. Si usas también la raíz, reemplaza `index.html`. Conserva el logo en `public/`.
3. En el repositorio/directorio conectado al servicio backend de Render, reemplaza el `server.js` que Render ejecuta. No asumas que el `server.js` del repositorio web es el que usa Render: verifica el repositorio y Root Directory del servicio.
4. En Render agrega `OPENAI_API_KEY` (tu clave API privada) y `OPENAI_MODEL=gpt-6.2-sol`.
5. Elimina `GEMINI_API_KEY` y `GEMINI_MODEL` de las variables del servicio cuando el nuevo backend esté listo para desplegar.
6. Despliega primero el backend y prueba `/health`. Después publica GitHub Pages.
7. Abre la ruta que utilizas (`/euro-smart-cedi/public/`) y fuerza recarga con Ctrl+F5. La interfaz debería mostrar “EURO-SMART INTELLIGENCE” y “Impulsado por OpenAI”.
8. Inicia sesión en modo compartido y prueba el copiloto. El modo local de demostración no consulta el backend.

## Dependencias

El endpoint OpenAI usa `fetch` nativo de Node.js 20+, por lo que no necesita añadir el paquete `openai` al `package.json` actual. La llamada utiliza la Responses API.

## Seguridad — importante

- Nunca pongas `OPENAI_API_KEY` en `index.html`, GitHub Pages ni en el navegador.
- No publiques `.env`, credenciales, `service-cases-seed.json`, respaldos, fotos ni datos identificables de clientes.
- El README original del proyecto indica que el backend y los datos de Servicio al Cliente deben estar en un repositorio privado. Si esos archivos llegaron a un repositorio público, retirarlos del último commit no elimina copias del historial; revisa la exposición y rota credenciales potencialmente comprometidas.
- La versión nueva no ha sido probada contra tu instancia real de Render/PostgreSQL. No la despliegues sin backup y una prueba controlada.
