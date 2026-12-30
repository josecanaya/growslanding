# Etapa 5: unidades y participaciones

Solo análisis. No hay nada programado. Revisado en el código el 30/12/2026. Las rutas son relativas a `apps/web/`, salvo `deploy/`. Los números de línea pueden correrse.

## Qué existe

| Tema | Hoy | Dónde |
|---|---|---|
| Unidades | Inventadas, solo para la simulación | `lib/obras/unit-packages.ts:3-13` |
| Etapas de pago de una unidad | Porcentajes de ejemplo | `lib/obras/unit-packages.ts:16-23` |
| Valor de referencia | Historial generado por fórmula | `lib/obras/investment-demo.ts:12-20` |
| Rondas | Por obra, no por unidad. Solo ensayo | `deploy/project-studio.sql:4-10` |
| Participaciones, venta, alquiler y reparto | No existen | - |

## Qué falta

1. Unidades reales: piso, letra, m² y estado.
2. Rondas vinculadas a una unidad.
3. Registro de quién tiene qué participación.
4. Oferta de venta, sujeta a las condiciones del proyecto y a que haya comprador.
5. Ingresos y gastos por alquiler o venta, y la parte de cada persona.
6. Historial del valor de referencia con fecha y fuente.

El valor de referencia es una estimación: puede subir o bajar. No es un precio de venta asegurado ni anticipa un resultado.

## Propuesta de datos

Los montos van con su moneda. Los registros de dinero y de tenencia no se editan: se corrigen con otro registro.

| Tabla | Guarda |
|---|---|
| `unidades` | obra, piso, letra, m², estado (`en_proyecto`, `en_obra`, `terminada`, `alquilada`, `vendida`) |
| `rondas` | obra, unidad opcional, versión, cupo, precio, moneda, apertura, cierre, condiciones, estado |
| `participaciones` | ronda, persona, cantidad, estado, versión de condiciones aceptada |
| `participacion_movimientos` | participación, tipo (`alta`, `transferencia`, `baja`), cantidad, fecha, comprobante |
| `ofertas_venta` | participación, cantidad, precio pedido, vencimiento, estado |
| `unidad_movimientos` | unidad, tipo (`ingreso`, `gasto`), concepto, monto, moneda, fecha, comprobante |
| `repartos` y `reparto_detalle` | período, total, y la parte de cada participación |
| `valores_referencia` | obra o unidad, valor, moneda, fecha, fuente, quién lo cargó |

Reglas básicas:

- La suma de participaciones no puede superar el cupo de la ronda.
- Una cantidad en oferta no se puede ofrecer dos veces.
- Cada reparto se calcula con las tenencias a una fecha fija.
- Un valor de referencia sin fecha o sin fuente no se publica.
- Cada persona ve su parte. No ve los datos personales de las demás.

`project_rounds` hoy admite una sola modalidad: ensayo. Conviene dejarla así y crear las rondas reales aparte, para no mezclar pruebas con operaciones.

## Qué tenés que decidir

### Para consultar con un abogado y un contador

- Qué derecho da una participación: sobre la obra, la unidad, un ingreso u otra cosa.
- Si se puede transferir, con qué límites y quién lo aprueba.
- Si facilitar compras y ventas entre personas necesita autorización.
- Quién figura como titular de la unidad y quién firma alquileres y ventas.
- Qué impuestos corresponden a transferencias, alquileres y repartos.

### Reglas del proyecto

- Si las participaciones son por obra, por unidad o ambas.
- Si una persona puede juntar participaciones para quedarse con una unidad.
- Quién decide alquilar, vender o esperar, y con qué mayoría.
- Qué gastos se descuentan antes de repartir y cada cuánto se reparte.
- Moneda, cotización y redondeo.
- Quién define el valor de referencia, con qué fuente y cada cuánto.
- Qué pasa si nadie compra una participación ofrecida.

## Orden sugerido

1. Resolver la etapa 4 y las consultas legales.
2. Cargar unidades reales, sin dinero.
3. Publicar valores de referencia con fecha y fuente.
4. Registrar participaciones e ingresos.
5. Habilitar ofertas de venta al final.
