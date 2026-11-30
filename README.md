# El Tramo To-Go · Calculadora de ganancias

Calculadora web estática en español para personal shoppers. Funciona en celular y computadora, sin cuentas ni servidor de datos.

## Reglas

1. Base USD = precio unitario × cantidad.
2. Impuesto USD = base × impuesto (7% de forma predeterminada), redondeado a dos decimales.
3. Costo USD = base + impuesto.
4. Recargo USD = costo × 15%, 25% o 30%, redondeado a dos decimales.
5. Precio sugerido USD = costo + recargo.
6. Venta CRC = precio sugerido × tipo de cambio ingresado; opcionalmente se redondea por renglón a miles hacia arriba o al millar más cercano. Predeterminado: sin redondeo a miles.
7. Un precio final acordado en CRC reemplaza el precio sugerido para toda la cantidad del renglón y se conserva exacto.
8. Ganancia neta estimada CRC = venta CRC − costo de compra CRC − gastos USD convertidos − gastos CRC.
9. Margen neto = ganancia neta / venta × 100. No se confunde con el recargo aplicado al costo.

No hay tipo de cambio predeterminado ni consulta automática de cotizaciones. Se utiliza una tasa por cálculo/operación. El 7% es un parámetro operativo del negocio, editable, no una validación de las tasas de cada tienda.

Los costos deben ingresarse; no se infieren del precio acordado. La estimación depende de que se incluyan los gastos correspondientes. Los abonos no son ingresos de este cálculo ni utilidad.

## Uso

Ingresar cambio, precio de tienda y cantidad; seleccionar recargo. Agregar artículos y gastos. Los importes aceptan punto o coma decimal, con hasta dos decimales y sin separadores de miles.

- Comparación de 15%, 25% y 30%, respetando precios finales acordados.
- Copiar resumen o descargar CSV para importarlo en Google Sheets.
- Guardado en localStorage del navegador, sin sincronización ni envío de montos a un servidor.
- Limpiar con confirmación y validar errores sin producir resultados engañosos.
- El sitio público solo contiene el código de la herramienta. No incluye registros, pagos ni datos reales de clientas.

## Desarrollo

Sin dependencias de compilación. Servir la carpeta con cualquier servidor HTTP, por ejemplo `python3 -m http.server 8787`. Abrir `http://localhost:8787`.

Pruebas de cálculo con Node.js 20 o posterior:

```sh
node --test tests/calculator.test.mjs
```

## Publicación

GitHub Pages: publicar la raíz de la rama `main`. No requiere GitHub Actions. Los archivos `.nojekyll` y `index.html` permiten servir directamente los módulos y recursos.

La calculadora anterior de los millares no pudo recuperarse como referencia verificable durante esta implementación. Las reglas de precios proceden de las instrucciones del proyecto El Tramo. El redondeo a millares se ofrece como opción explícita.
