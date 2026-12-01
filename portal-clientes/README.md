# El Tramo To-Go · Portal de listas compartidas

Portal independiente de la calculadora, con una página de clientes y un panel privado de compras. Los datos se guardan en una base D1; localStorage solo conserva accesos recientes del navegador.

## Estado de entrega

La implementación compila y tiene pruebas de rutas, persistencia SQL, aislamiento entre clientes y permisos. **No está publicada ni lista para compartir con clientes.** La sincronización con el repositorio del alojamiento falló porque el entorno no pudo resolver el servidor Git de Sites. No se debe presentar la URL esperada como un portal funcionando.

Se reservó un proyecto de Sites y se configuraron los secretos en el servicio. El ID persistido está en .openai/hosting.json. No crear otro proyecto para continuar.

## Flujo

- Cliente: abre la página inicial, crea su lista con nombre y recibe un enlace individual. Agrega producto, cantidad, talla/color, enlace y notas.
- El mismo enlace permite retomar la lista en otro dispositivo y consultar qué está comprado.
- El Tramo: entra a /admin mediante Sign in with ChatGPT. Solo la cuenta propietaria configurada en ADMIN_EMAIL puede acceder a las APIs administrativas.
- El panel muestra todas las listas, búsqueda por cliente, totales y filtros por pendiente, comprado y retirado.
- El check se confirma en el servidor. Una revisión evita que una edición antigua pise una compra reciente.
- Los clientes pueden editar o retirar artículos pendientes. Los retirados se conservan como historial para El Tramo.
- La página consulta novedades cada 20 segundos mientras está visible. Un error no se presenta como un guardado exitoso.
- El enlace individual concede acceso a esa lista. Debe guardarse y compartirse solo con las personas autorizadas.

## Seguridad y datos

Los enlaces usan firmas HMAC SHA-256 por lista. El secreto está exclusivamente en el servicio; no se incluye en el código. El token viaja en el fragmento del enlace y en Authorization al llamar a la API, y no se envía a tiendas externas. No existe un directorio público de clientes. El estado comprado solo se modifica por la ruta administrativa.

Las escrituras requieren el origen propio. Los campos tienen límites, las URLs admiten http/https sin credenciales y se aplican límites a las solicitudes. Los nombres y notas se insertan como texto en la interfaz. El código no contiene datos reales de clientes.

## Ejecutar comprobaciones

Requiere Node.js 24 o posterior por el adaptador SQLite de pruebas. El Worker de producción usa únicamente APIs Web y D1, sin dependencias de ejecución.

    node scripts/build.mjs
    node --test tests/*.test.mjs

Las pruebas usan SQLite en memoria y peticiones HTTP al Worker, sin servidor de prueba ni navegador.

## Continuar la publicación

1. Reutilizar el proyecto en .openai/hosting.json y recuperar su credencial nativa de escritura si venció.
2. Abrir y sincronizar con el helper oficial de Sites cuando esté disponible la conexión a su repositorio Git.
3. Conservar los secretos existentes ADMIN_EMAIL y CUSTOMER_LINK_SECRET. No rotar el secreto: cambiarlo invalida los enlaces de clientes.
4. Construir con node scripts/build.mjs. El artefacto es dist/server/index.js; el helper incluye las migraciones drizzle en el paquete.
5. Confirmar que se aplicó drizzle/0000_portal.sql antes de aceptar listas reales.
6. Publicar el nuevo portal para visitantes públicos; las APIs administrativas mantienen su control por identidad verificada de ChatGPT. El proyecto está todavía privado y sin publicación.
7. Probar /api/health, la creación desde un dispositivo y la consulta/check administrativo desde otro. Solo entonces compartir la URL.

No hay migración automática de listas locales de la calculadora ni de Google Sheets. Los estados de este portal son solicitudes y seguimiento de compra; no calculan saldos, pagos ni utilidades.
