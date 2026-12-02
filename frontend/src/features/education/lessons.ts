/** Microlecciones breves: se muestran donde se necesitan, sin cursos obligatorios. */
export interface MicroLessonData {
  id: string;
  title: string;
  body: string;
  example?: string;
}

export const LESSONS: Record<string, MicroLessonData> = {
  cart: {
    id: 'cart',
    title: '¿Qué es un carrito?',
    body: 'Es como el carro del supermercado: guarda los productos que quieres comprar. Agregar algo al carrito todavía no es comprar; puedes quitarlo cuando quieras.',
    example: 'Si agregas una lavadora al carrito, recién pagas al final, después de revisar el total.',
  },
  shipping: {
    id: 'shipping',
    title: '¿Cómo funcionan los despachos?',
    body: 'El despacho es el envío a tu casa. Su costo y la fecha dependen de tu dirección y se ven antes de pagar. El retiro en tienda suele no tener costo, pero debes ir a buscarlo.',
  },
  externalSeller: {
    id: 'externalSeller',
    title: '¿Qué es un vendedor externo?',
    body: 'Algunas tiendas grandes también publican productos de otras empresas o personas (marketplace). La tienda muestra el producto, pero quien lo vende y despacha puede ser otro. Revisa quién es y sus opiniones.',
    example: 'Si dice “Vendido por Electro Sur”, el vendedor es Electro Sur, no la tienda principal.',
  },
  finalPrice: {
    id: 'finalPrice',
    title: '¿Cómo revisar el precio final?',
    body: 'Antes de pagar, la tienda muestra un resumen: precio del producto, descuentos, despacho y total. El total es lo que realmente pagarás. Revísalo con calma.',
  },
  cardPrice: {
    id: 'cardPrice',
    title: '¿Qué es una oferta exclusiva con tarjeta?',
    body: 'Es un precio más bajo que solo aplica si pagas con una tarjeta específica (por ejemplo, la tarjeta de la tienda). Si pagas con otro medio, pagarás el precio normal.',
  },
  suspicious: {
    id: 'suspicious',
    title: '¿Cómo identificar una solicitud sospechosa?',
    body: 'Desconfía si te apuran, te ofrecen algo demasiado bueno, te piden pagar fuera de la tienda o te piden claves o códigos. Detente y consulta por el canal oficial.',
  },
  codes: {
    id: 'codes',
    title: '¿Por qué no compartir códigos?',
    body: 'Los códigos que llegan por SMS o en la app del banco sirven para autorizar pagos. Quien los tiene puede usar tu dinero. Ninguna tienda ni banco te los pedirá por mensaje o llamada.',
  },
  officialPayment: {
    id: 'officialPayment',
    title: '¿Por qué usar medios de pago oficiales?',
    body: 'Si pagas dentro de la página de la tienda, tu compra queda registrada y puedes reclamar si algo sale mal. Una transferencia a una persona es difícil de recuperar.',
  },
};
