---
name: crm-test
description: Batería de smoke tests del CRM Magenta (carga sin errores, datos de ejemplo, 7 modales, flujo venta→cobranza, numeración, vencimientos). Correr antes de cada deploy o cuando el usuario pida probar el CRM.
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
4. Flujo estrella: venta con cliente nuevo + producto nuevo + 2 × $1000 con 10% de descuento → total $1800 y cobranza con la fecha pactada.
5. Numeración fija (`nro` no cambia al re-renderizar).
6. Una cobranza con vencimiento pasado se marca vencida.
7. Los botones de editar no usan el índice de la lista filtrada.
8. Sin errores durante todo el recorrido.

Cuando se agregue una función nueva importante, sumar su test acá en `smoke.js`.
Si hace falta ver la pantalla, sacar un screenshot con Playwright (`page.screenshot`) y mirarlo antes de reportar.
