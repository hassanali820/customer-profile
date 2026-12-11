import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-6">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold tracking-wide text-blue-700">404</p>
        <h1 className="mt-2 text-3xl font-semibold text-navy-900">Page not found</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">The page you requested does not exist.</p>
        <Link to="/login" className="btn-primary mt-6">Administrator sign in</Link>
      </div>
    </div>
  );
}
