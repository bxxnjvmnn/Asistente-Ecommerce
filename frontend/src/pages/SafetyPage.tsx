import { Scenarios } from '../features/education/Scenarios';
import { LESSONS } from '../features/education/lessons';
import { MessageAnalyzer } from '../features/fraud-protection/MessageAnalyzer';

export function SafetyPage() {
  return (
    <div className="space-y-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold text-petrol">Comprar seguro</h1>
        <p className="max-w-3xl text-lg text-slate-700">
          PAUSA Protect revisa señales de riesgo en mensajes y enlaces. Es una ayuda preventiva: no certifica tiendas ni vendedores, y puede equivocarse. Ante la duda, contacta a la tienda por su canal oficial.
        </p>
      </header>

      <section aria-labelledby="sospechoso" className="card p-5 sm:p-8">
        <h2 id="sospechoso" className="mb-4 text-2xl font-bold text-petrol">
          ¿Te parece sospechoso?
        </h2>
        <MessageAnalyzer />
      </section>

      <section aria-labelledby="practica" className="space-y-4">
        <h2 id="practica" className="text-2xl font-bold text-petrol">
          Practica con situaciones reales
        </h2>
        <Scenarios />
      </section>

      <section aria-labelledby="lecciones" className="space-y-3">
        <h2 id="lecciones" className="text-2xl font-bold text-petrol">
          Aprende en un minuto
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {Object.values(LESSONS).map((l) => (
            <details key={l.id} className="card group p-4">
              <summary className="tap cursor-pointer list-none rounded-xl font-bold text-petrol marker:hidden">
                <span aria-hidden className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>
                {l.title}
              </summary>
              <p className="mt-2">{l.body}</p>
              {l.example && <p className="mt-1 text-slate-600">Ejemplo: {l.example}</p>}
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="reglas" className="card bg-petrol p-6 text-white">
        <h2 id="reglas" className="text-2xl font-bold">
          Tres reglas de oro
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-6 text-lg">
          <li>Paga siempre dentro de la página oficial de la tienda.</li>
          <li>Nunca compartas claves, PIN ni códigos que te lleguen por SMS.</li>
          <li>Si te apuran o la oferta es demasiado buena, detente y consulta.</li>
        </ol>
      </section>
    </div>
  );
}
