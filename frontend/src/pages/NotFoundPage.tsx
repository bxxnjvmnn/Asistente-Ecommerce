import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="card space-y-3 p-6">
      <h1 className="text-2xl font-bold text-petrol">No encontramos esta página</h1>
      <Link to="/" className="btn-primary">
        Volver al inicio
      </Link>
    </div>
  );
}
