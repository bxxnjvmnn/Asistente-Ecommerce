import type { GuideStage } from '@pausa/shared';

/** "Me aparece otra cosa": situaciones comunes con instrucciones adaptadas. */
export interface Situation {
  id: string;
  label: string;
  instruction: string;
  /** Etapa a la que conviene saltar, si corresponde. */
  goTo?: GuideStage;
  sensitive?: boolean;
}

export const SITUATIONS: Situation[] = [
  { id: 'login', label: 'Me pide iniciar sesión', instruction: 'Es normal. Si tienes cuenta, ingresa tus datos tú mismo; si no, busca “Comprar como invitado” o “Crear cuenta”. No compartas tu contraseña con nadie, tampoco con PAUSA. Apagué el micrófono por seguridad.', goTo: 'login', sensitive: true },
  { id: 'address', label: 'Me pide una dirección', instruction: 'La tienda necesita tu dirección para calcular el despacho. Escríbela con calle, número y comuna. Si prefieres no darla, busca la opción de retiro en tienda.', goTo: 'delivery' },
  { id: 'price', label: 'Me aparece un precio diferente', instruction: 'Los precios pueden cambiar o depender del medio de pago. Confía en el precio que muestra la tienda ahora. Revisa si el precio más bajo exige una tarjeta de la tienda y si se sumó el despacho. Si no te convence, vuelve a PAUSA y compara otra opción.' },
  { id: 'stock', label: 'No hay disponibilidad', instruction: 'Si dice “Agotado” o “Sin stock”, no podrás comprarlo ahora. Vuelve a PAUSA y elige otra alternativa, o revisa si hay retiro en otra tienda.' },
  { id: 'seller', label: 'Me pide elegir un vendedor', instruction: 'Algunas tiendas muestran el mismo producto con distintos vendedores. Compara precio, despacho y opiniones del vendedor. Si dudas, elige el que dice que lo vende la misma tienda.' },
  { id: 'payment', label: 'Me pide seleccionar un medio de pago', instruction: 'Elige el medio de pago que usas habitualmente. El pago lo haces tú en la página oficial. Apagué el micrófono. Nunca entregues códigos que te lleguen por SMS a otra persona.', goTo: 'payment', sensitive: true },
  { id: 'unknown', label: 'No reconozco esta pantalla', instruction: 'No te preocupes. Lee el título más grande de la pantalla y busca botones como “Continuar” o “Volver”. Si la pantalla te pide pagar fuera de la tienda o dar claves, detente. Si no logras avanzar, contacta el canal oficial de la tienda (su chat o teléfono de la página oficial).' },
];
