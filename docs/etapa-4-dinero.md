# Etapa 4: dinero y rondas

Solo análisis. No hay nada programado. Revisado en el código el 30/12/2026. Las rutas son relativas a `apps/web/`, salvo `deploy/`. Los números de línea pueden correrse.

**Hoy GROWS no mueve dinero.** Los saldos son anotaciones internas y las rondas son ensayos.

## Qué existe

| Tema | Hoy | Dónde |
|---|---|---|
| Ronda | Una por obra, siempre de ensayo. Guarda objetivo, cierre, condiciones y una copia fija del plan | `deploy/project-studio.sql:4-10` |
| Participar en una ronda | No existe | - |
| Saldos y movimientos | Tablas internas de contratistas y estudios | `lib/types/supabase.gen.ts:697,2888,2955` |
| Pago al certificar | Anota el saldo. Con efectivo o tarjeta no se descuenta ni se comprueba un cobro | `lib/services/cliente-wallet.service.ts:356-358` |
| Retiro | Se puede guardar un pedido pendiente. No hay transferencia | `lib/services/socio-retiro.service.ts:132-137` |
| Comisión | Porcentajes por plan escritos en el código. Sin factura | `lib/services/plan.service.ts:21-41` |
| Mercado Pago | Hay código para suscripciones y pagos de tareas. No se comprobó que esté activo | `lib/payments/mercadopago.ts`, `lib/services/escrow.service.ts:59` |

## Qué falta

1. **Antes de participar:** verificar identidad, aceptar riesgos, contrato, firma y comprobante.
2. **Ronda:** cupo, reserva con vencimiento, cierre y devolución si no se completa.
3. **Dinero:** cobro, transferencia, retiro, comisión, comprobantes y conciliación con el proveedor.
4. **Registro:** quién hizo qué, cuándo y con qué versión de las condiciones.
5. **Datos:** cada movimiento con su identificador del proveedor, sin repetirse y sin poder editarse.

## Qué tenés que decidir

### Para consultar con un abogado y un contador

- Qué figura corresponde a una participación en una obra.
- Si ofrecerla al público necesita autorización o registro, y ante quién.
- Quién puede recibir y guardar el dinero hasta el cierre.
- Qué controles de identidad y origen de fondos hacen falta.
- Qué contrato, firma y aviso de riesgos se usan.
- Qué impuestos y comprobantes corresponden a cada parte.

### Proveedor de pagos

- Quién cobra: GROWS, el estudio o una cuenta separada por obra.
- Si el proveedor permite retener, devolver y pagar a terceros en este caso.
- Quién paga el costo de cada operación y de cada devolución.

### Moneda

- Pesos, dólares o ambas.
- Qué cotización se usa, de qué fuente y en qué momento queda fija.
- En qué moneda se devuelve.

### Cupo y devolución

- Mínimo y máximo por persona y por ronda.
- Cuánto dura una reserva.
- Si la ronda cierra solo al 100% o desde un mínimo.
- Plazo de devolución y si se descuenta algún costo.
- Qué pasa si la obra se atrasa, cambia o se cancela.

### Comisión

- Quién la paga, sobre qué monto y cuándo.
- Si se devuelve cuando la ronda no se completa.

## Orden sugerido

1. Definiciones legales y de impuestos.
2. Elegir proveedor y probar en su entorno de prueba.
3. Identidad, condiciones y comprobantes.
4. Reserva y devolución, con montos de prueba.
5. Cobro real con un grupo chico, si las consultas anteriores lo permiten.

Hasta entonces, las rondas y los saldos se muestran como ensayo.
