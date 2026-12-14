---
name: crm-test
description: Batería de smoke tests del CRM Magenta (carga sin errores, datos de ejemplo, 7 modales, ventas con lector de código y varios productos, ticket, stock PEPS, punto de repedido, carga rápida de clientes, numeración, vencimientos). Correr antes de cada deploy o cuando el usuario pida probar el CRM.
---

# Smoke tests del CRM Magenta

Correr desde la raíz del repo:

```bash
node .claude/skills/crm-test/smoke.js                                   # local (levanta server en :8731)
node .claude/skills/crm-test/smoke.js https://crm.estudiomagenta.com.ar/ # contra producción, después del deploy
```

Usa el Playwright preinstalado (headless, viewport de celular 390×844). Sale con código 1 si algo falla.

Qué cubre:
1. Carga sin errores de consola (si falla todo junto, revisar primero que el bloque `// INIT` sea lo último del script).
2. `cargarDatosEjemplo()` llena clientes, ventas, leads y cobranzas.
3. Abren los 7 modales (`cli, ven, lead, cob, pre, gas, prod`).
4. Flujos de `flows.js` (se evalúan dentro de la página, sirven para Playwright o jsdom):
   - Venta con lector de código de barras (código + Enter), varios productos, búsqueda por nombre, consumidor final cobrado sin cuenta corriente.
   - Ticket y PDF con cada producto, cantidad y precio; ventas viejas de un solo producto siguen andando.
   - Flujo estrella: cliente nuevo (con WhatsApp) + producto nuevo + 2 × $1000 con 10% → $1800 y cobranza con la fecha pactada.
   - Editar y borrar ventas devuelve stock; ingreso de mercadería por lotes; consumo PEPS y su reversión; ajuste manual de stock.
   - Punto de repedido sugerido (ventas por día × días del proveedor) y filtro "Para reponer".
   - "Guardar y cargar otro", nombres repetidos y carga rápida de clientes pegando una lista.
   - Ventas que se repiten copian todos los productos.
5. Numeración fija (`nro` no cambia al re-renderizar).
6. Una cobranza con vencimiento pasado se marca vencida.
7. Los botones de editar no usan el índice de la lista filtrada.
8. Sin errores durante todo el recorrido.

Cuando se agregue una función nueva importante, sumar su test acá en `smoke.js`.
Si hace falta ver la pantalla, sacar un screenshot con Playwright (`page.screenshot`) y mirarlo antes de reportar.
