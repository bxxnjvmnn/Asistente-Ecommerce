import { CircleCheck, CircleX } from 'lucide-react';
import { useId, useState } from 'react';
import { speak } from '../voice/speech';

interface Scenario {
  id: string;
  title: string;
  situation: string;
  question: string;
  options: { text: string; correct: boolean; feedback: string }[];
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'transfer',
    title: 'Escenario 1: el vendedor pide una transferencia',
    situation: 'Encontraste una lavadora en un marketplace. El vendedor te escribe: “Si me transfieres directo a mi cuenta, te la dejo 30 mil pesos más barata”.',
    question: '¿Qué haces?',
    options: [
      { text: 'Transfiero: es un buen descuento.', correct: false, feedback: 'Cuidado. Si pagas fuera de la tienda, pierdes la protección de tu compra y es muy difícil recuperar el dinero.' },
      { text: 'Pago solo dentro de la página de la tienda.', correct: true, feedback: '¡Bien! Pagar con el sistema oficial deja registro de tu compra y te permite reclamar si algo sale mal.' },
      { text: 'Le pido su RUT y luego transfiero.', correct: false, feedback: 'Tener un RUT no te protege. El problema es pagar fuera de la plataforma.' },
    ],
  },
  {
    id: 'code',
    title: 'Escenario 2: un mensaje pide tu código',
    situation: 'Te llega un SMS: “Hola, soy de tu banco. Detectamos un problema con tu compra. Para confirmarla, responde con el código que te acaba de llegar”.',
    question: '¿Qué haces?',
    options: [
      { text: 'Respondo con el código para no perder la compra.', correct: false, feedback: 'Ese código autoriza operaciones con tu dinero. Ningún banco ni tienda te lo pedirá por mensaje.' },
      { text: 'No respondo y llamo a mi banco al número oficial de mi tarjeta.', correct: true, feedback: '¡Correcto! Contacta a tu banco por su canal oficial, nunca por el número o enlace del mensaje.' },
      { text: 'Llamo al número que viene en el mensaje.', correct: false, feedback: 'Ese número puede ser de quien intenta engañarte. Usa el número que aparece en tu tarjeta o en la página oficial.' },
    ],
  },
  {
    id: 'link',
    title: 'Escenario 3: un enlace imita a una tienda',
    situation: 'Ves un anuncio: “Liquidación Falabella: televisores a 90% de descuento” con el enlace falabella-liquidacion.xyz.',
    question: '¿Qué te parece?',
    options: [
      { text: 'Es seguro: dice Falabella y el enlace tiene “https”.', correct: false, feedback: 'Que diga el nombre de una tienda o tenga “https” no garantiza nada. El dominio oficial de Falabella es falabella.com.' },
      { text: 'Desconfío: el dominio no es el oficial y el descuento es extremo.', correct: true, feedback: '¡Bien visto! Escribe tú mismo la dirección oficial de la tienda en el navegador para revisar si la oferta existe.' },
      { text: 'Entro solo para mirar, sin comprar.', correct: false, feedback: 'Mejor no entrar: estas páginas pueden pedir datos o instalar programas. Busca la tienda tú mismo.' },
    ],
  },
];

function ScenarioCard({ s }: { s: Scenario }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const groupId = useId();
  const choice = chosen !== null ? s.options[chosen] : null;
  return (
    <article className="card space-y-3 p-5" aria-labelledby={`${groupId}-t`}>
      <h3 id={`${groupId}-t`} className="text-lg font-bold text-petrol">
        {s.title}
      </h3>
      <p>{s.situation}</p>
      <fieldset>
        <legend className="font-semibold">{s.question}</legend>
        <div className="mt-2 space-y-2">
          {s.options.map((o, i) => (
            <button
              key={o.text}
              type="button"
              aria-pressed={chosen === i}
              className={`chip w-full !rounded-2xl ${chosen === i ? (o.correct ? '!border-ok bg-ok/5' : '!border-danger bg-danger/5') : ''}`}
              onClick={() => {
                setChosen(i);
                speak(o.feedback);
              }}
            >
              {o.text}
            </button>
          ))}
        </div>
      </fieldset>
      {choice && (
        <p role="status" className={`flex items-start gap-2 rounded-2xl p-3 ${choice.correct ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'}`}>
          {choice.correct ? <CircleCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0" /> : <CircleX aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />}
          <span className="text-ink">
            <strong>{choice.correct ? 'Correcto. ' : 'No es la mejor opción. '}</strong>
            {choice.feedback}
          </span>
        </p>
      )}
    </article>
  );
}

export function Scenarios() {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {SCENARIOS.map((s) => (
        <ScenarioCard key={s.id} s={s} />
      ))}
    </div>
  );
}
