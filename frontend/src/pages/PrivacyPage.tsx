import { Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { useAnnouncer } from '../store/announcer';
import { clearStoredData, usePreferences } from '../store/preferences';

const DATA = [
  { what: 'Lo que buscas (texto)', where: 'Servidor de PAUSA y Firecrawl, para buscar en tiendas', kept: 'Caché en memoria del servidor por 10 minutos, sin asociarlo a una persona. No hay cuentas.' },
  { what: 'Tu voz', where: 'Tu navegador (en Chrome, los servicios de Google convierten la voz en texto)', kept: 'PAUSA no recibe ni guarda audio: solo el texto. Necesita tu permiso la primera vez.' },
  { what: 'La conversación', where: 'Solo en esta pestaña', kept: 'Se borra al recargar o cerrar la página.' },
  { what: 'Preferencias y comparaciones', where: 'Tu navegador (LocalStorage)', kept: 'Hasta que las borres con el botón de abajo.' },
  { what: 'Enlaces de tiendas', where: 'Firecrawl, para leer la ficha pública y confirmar el precio', kept: 'Sin cookies ni datos de tu sesión en la tienda.' },
];

const PROVIDERS = [
  { name: 'Firecrawl', role: 'Busca y lee páginas públicas de tiendas.', note: 'Recibe el texto de búsqueda y direcciones de tiendas. No recibe datos personales. Su política de retención depende del plan contratado (ver documentación del proyecto).' },
  { name: 'Navegador (Web Speech API)', role: 'Dicta y lee en voz alta.', note: 'Lo provee tu navegador. En Chrome, el dictado usa servicios de Google. La lectura en voz alta usa las voces instaladas en tu equipo.' },
  { name: 'Tiendas', role: 'Donde compras.', note: 'Al abrir una tienda sales de PAUSA: se aplica la política de privacidad de esa tienda. PAUSA no ve ni controla esa página.' },
  { name: 'ElevenLabs (futuro)', role: 'Asistente de voz conversacional.', note: 'Todavía no está integrado. Cuando se integre, se pedirá un permiso aparte y se configurará sin guardar audio.' },
];

export function PrivacyPage() {
  const raise = useAnnouncer((s) => s.raise);
  const voiceConsent = usePreferences((s) => s.voiceConsent);
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-petrol sm:text-4xl">Privacidad y proveedores</h1>
        <p className="text-lg text-slate-700">PAUSA funciona sin cuentas y usa la menor cantidad de datos posible. Aquí explicamos qué datos se usan, para qué y quién los procesa.</p>
      </header>

      <section aria-labelledby="nunca" className="card border-l-8 border-l-teal-dark p-5">
        <h2 id="nunca" className="text-xl font-bold text-petrol">
          PAUSA nunca te pedirá
        </h2>
        <p className="mt-1 text-ink">Contraseñas, PIN, claves bancarias, códigos SMS, datos completos de tarjetas ni tus credenciales de tiendas. Si alguien te los pide en nombre de PAUSA, es un intento de fraude.</p>
      </section>

      <section aria-labelledby="datos" className="space-y-3">
        <h2 id="datos" className="text-2xl font-bold text-petrol">
          Qué datos se usan
        </h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left">
            <caption className="sr-only">Datos que usa PAUSA, dónde se procesan y cuánto tiempo se conservan</caption>
            <thead className="bg-cloud text-petrol">
              <tr>
                <th scope="col" className="p-3">Dato</th>
                <th scope="col" className="p-3">Dónde se procesa</th>
                <th scope="col" className="p-3">Cuánto se conserva</th>
              </tr>
            </thead>
            <tbody>
              {DATA.map((d) => (
                <tr key={d.what} className="border-t border-slate-100 align-top">
                  <th scope="row" className="p-3 font-semibold text-ink">{d.what}</th>
                  <td className="p-3">{d.where}</td>
                  <td className="p-3">{d.kept}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="proveedores" className="space-y-3">
        <h2 id="proveedores" className="text-2xl font-bold text-petrol">
          Proveedores externos
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {PROVIDERS.map((p) => (
            <li key={p.name} className="card p-4">
              <p className="font-bold text-ink">{p.name}</p>
              <p className="text-slate-700">{p.role}</p>
              <p className="mt-1 text-sm text-slate-700">{p.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="control" className="space-y-3">
        <h2 id="control" className="text-2xl font-bold text-petrol">
          Tú decides
        </h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Puedes usar todo PAUSA escribiendo, sin micrófono.</li>
          <li>
            Permiso de voz: <strong>{voiceConsent ? 'otorgado' : 'no otorgado'}</strong>. Puedes cambiarlo en <Link to="/accesibilidad" className="font-semibold text-teal-dark underline">Accesibilidad</Link>.
          </li>
          <li>Puedes borrar todo lo que PAUSA guardó en este navegador.</li>
        </ul>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            clearStoredData();
            raise('Se borraron tus preferencias y comparaciones guardadas en este navegador.', 'success');
          }}
        >
          <Trash2 aria-hidden className="h-5 w-5" /> Borrar todo lo guardado
        </button>
      </section>

      <section aria-labelledby="ley" className="rounded-3xl bg-cloud p-5 text-slate-700">
        <h2 id="ley" className="text-lg font-bold text-petrol">
          Sobre la Ley 21.719
        </h2>
        <p>
          La Ley 21.719 sobre protección de datos personales entrará en vigencia el <strong>15 de octubre de 2027</strong>: la Ley 21.855, publicada el 23 de noviembre de 2026, postergó su fecha original.{' '}
          <a className="font-semibold text-petrol underline" href="https://www.bcn.cl/leychile/navegar?idNorma=1230520" target="_blank" rel="noopener noreferrer">
            Ver la Ley 21.855 en la Biblioteca del Congreso Nacional<span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
          .
        </p>
        <p className="mt-2">
          PAUSA se diseñó anticipadamente considerando las exigencias de esa ley: datos mínimos, una finalidad clara, transparencia sobre los proveedores y permiso informado para la voz. Es un prototipo de hackathon y{' '}
          <strong>no ha tenido una revisión legal ni una certificación</strong>: no afirmamos que cumpla la Ley 21.719 ni otra normativa.
        </p>
      </section>
    </div>
  );
}
