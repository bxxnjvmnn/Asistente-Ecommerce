# Medición de impacto — Metodología

> **Estado:** metodología propuesta. **Aún no se ha medido nada con personas usuarias.** Este documento no contiene resultados ni cifras de impacto; cualquier cifra sobre PAUSA que se presente debe provenir de una medición como la descrita aquí, con su fecha y tamaño de muestra.

## 1. Preguntas que queremos responder

1. ¿Las personas mayores y las personas con discapacidad logran **completar una compra** con PAUSA con menos ayuda de terceros?
2. ¿PAUSA ayuda a elegir una opción **dentro del presupuesto** y a entender el **costo final** antes de pagar?
3. ¿PAUSA ayuda a **reconocer solicitudes fraudulentas**?
4. ¿Las personas sienten **más confianza y menos estrés** al comprar en línea?
5. ¿Qué partes de PAUSA no se entienden o no se usan?

## 2. Participantes

- Personas de 60 años o más con poca o mediana experiencia en compras en línea.
- Personas con discapacidad visual (baja visión), auditiva, motora o cognitiva leve.
- Reclutamiento a través de organizaciones (centros de personas mayores, agrupaciones de personas con discapacidad), con su apoyo y sin pago condicionado a resultados.
- Meta inicial: un piloto exploratorio de 8–12 personas. Es una muestra pequeña: sirve para encontrar problemas de uso, **no** para afirmar efectos con validez estadística.

## 3. Diseño

Estudio de usabilidad con tareas, comparando cada persona consigo misma (diseño intra-sujeto) y alternando el orden para no favorecer a ninguna condición:

- **Condición A:** compra en un sitio de comercio habitual, sin PAUSA.
- **Condición B:** la misma compra con PAUSA.

Para no hacer compras reales ni pedir datos de pago, ambas condiciones terminan en el **resumen antes de pagar** (o se usa VITRINA+, la tienda de práctica). Nadie ingresa datos de tarjeta ni contraseñas reales.

### Tareas

1. **Compra con presupuesto:** "Encuentra un hervidor eléctrico de hasta $30.000 que te lleven a la casa y llega hasta la pantalla donde se ve el total a pagar".
2. **Costo final:** "¿Cuánto pagarías en total, con despacho?".
3. **Comparación:** "De estas opciones, ¿cuál es la más económica? ¿Quién la vende?".
4. **Detección de fraude:** se muestran 6 mensajes (3 legítimos y 3 fraudulentos, en orden aleatorio): "¿Responderías a este mensaje? ¿Por qué?".

## 4. Indicadores

| Indicador | Cómo se mide | Herramienta |
| --- | --- | --- |
| Tarea completada sin ayuda | Sí / con ayuda / no, según observación | Pauta de observación |
| Intervenciones del facilitador | Número de veces que la persona pide ayuda | Pauta de observación |
| Tiempo por tarea | Minutos desde el inicio hasta el resumen de compra | Cronómetro |
| Errores críticos | Elegir fuera del presupuesto, no notar un cobro de despacho, entregar un dato sensible en la simulación | Pauta de observación |
| Costo final correcto | Respuesta correcta a la tarea 2 | Registro |
| Detección de fraude | Aciertos y falsas alarmas en los 6 mensajes | Registro |
| Facilidad percibida | Single Ease Question (1–7) después de cada tarea | Cuestionario |
| Usabilidad general | System Usability Scale (SUS), adaptada a lenguaje sencillo | Cuestionario |
| Confianza | "¿Qué tan seguro/a te sentiste comprando?" (1–5) | Cuestionario |
| Comentarios | Qué ayudó, qué confundió, qué cambiarían | Entrevista breve |

Para la condición con PAUSA también se registra qué funciones se usaron (voz, perfiles, guía, Protect) **mediante observación**, no con analítica en la aplicación.

## 5. Ética y privacidad

- Consentimiento informado leído en voz alta y entregado por escrito en letra grande; se puede abandonar en cualquier momento.
- Sin datos personales identificables en los registros (códigos P01, P02…).
- No se graban voces ni pantallas sin consentimiento explícito y separado.
- Sin compras reales, sin datos de pago, sin contraseñas.
- Los mensajes fraudulentos de la tarea 4 son ficticios y se explica cada uno al terminar.
- Si una persona se frustra, se detiene la tarea.

## 6. Cómo se reportarán los resultados

- Siempre con el **tamaño de la muestra, la fecha y las condiciones** ("8 participantes, 2027-01, tareas con tienda de práctica").
- Números absolutos junto a los porcentajes ("6 de 8"), sin extrapolar a la población.
- Los problemas de uso encontrados se priorizan por gravedad y se publican junto a los resultados positivos.
- No se afirmarán reducciones de fraude, de tiempo ni de dependencia hasta medirlas.

## 7. Indicadores para una etapa posterior

Si PAUSA se usa en condiciones reales (con consentimiento):

- Proporción de búsquedas que terminan en "Comprar con ayuda".
- Etapas de la guía donde más se pide ayuda ("No lo encuentro", "Me aparece otra cosa"): señalan qué comercios o pasos necesitan mejores instrucciones.
- Mensajes analizados por Protect por nivel de riesgo (sin guardar el contenido).

Estos indicadores requerirían agregar una analítica anónima, que hoy **no existe** en PAUSA.
