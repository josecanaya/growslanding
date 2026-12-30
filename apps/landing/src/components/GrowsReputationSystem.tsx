const facts = [
  {
    title: 'Trabajos certificados',
    description: 'Cuentan los trabajos que un estudio revisó y certificó en GROWS.',
  },
  {
    title: 'Cumplimiento de plazo',
    description: 'Se compara la fecha prevista con la real, cuando las dos están cargadas.',
  },
  {
    title: 'Obras',
    description: 'Se ve en cuántas obras trabajaste. Solo se nombran las que su estudio publicó.',
  },
];

export default function GrowsReputationSystem() {
  return (
    <section className="bg-neutral-50 py-20 border-t border-gray-100">
      <div className="max-w-5xl mx-auto px-6 space-y-12">
        <div className="text-center space-y-4">
          <h2 className="text-3xl font-bold text-gray-900">Tu trabajo certificado, en tu perfil</h2>
          <p className="text-gray-700 max-w-2xl mx-auto leading-relaxed">
            Tu perfil muestra hechos de las obras. No hay puntajes, niveles ni estrellas.
          </p>
        </div>
        <ul className="grid gap-6 md:grid-cols-3">
          {facts.map((fact) => (
            <li key={fact.title} className="rounded-xl border border-gray-200 bg-white p-6">
              <h3 className="text-lg font-semibold text-gray-900">{fact.title}</h3>
              <p className="mt-2 text-sm text-gray-700 leading-relaxed">{fact.description}</p>
            </li>
          ))}
        </ul>
        <p className="text-center text-sm text-gray-600">
          Si todavía no tenés trabajos certificados, el perfil lo dice.
        </p>
      </div>
    </section>
  );
}
