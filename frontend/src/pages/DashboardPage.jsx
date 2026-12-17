import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Files, Users, Video } from 'lucide-react';
import api from '../services/api';
import { StarRating } from '../components/Stars';
import { useToast } from '../context/ToastContext';
import { formatDate, getErrorMessage } from '../utils/format';

function StatCard({ icon: Icon, label, value, to }) {
  const content = (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-navy-900">{value}</p>
    </div>
  );
  if (!to) return content;
  return <Link to={to} className="block hover:opacity-95">{content}</Link>;
}

export default function DashboardPage() {
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Dashboard · Client Portal';
    let active = true;
    api.get('/clients/stats')
      .then((response) => {
        if (active) setStats(response.data.data);
      })
      .catch((error) => {
        if (active) toast.error(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Candidate profiles, videos, and responses.</p>
        <Link to="/admin/clients/new" className="btn-primary">Add candidate</Link>
      </div>

      {loading || !stats ? (
        <p className="text-sm text-slate-500">Loading dashboard...</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard icon={Users} label="Candidates" value={stats.totalClients} to="/admin/clients" />
            <StatCard icon={Video} label="Total Videos" value={stats.totalVideos} />
            <StatCard icon={Files} label="Total Documents" value={stats.totalDocuments} />
          </div>

          <section className="mt-8 rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Recently added</h2>
              <Link to="/admin/clients" className="text-sm font-medium text-blue-700 hover:text-blue-800">View all</Link>
            </div>
            {stats.recentClients.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-slate-600">No candidates yet.</p>
                <Link to="/admin/clients/new" className="btn-primary mt-4">Create the first profile</Link>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 overflow-x-auto">
                {stats.recentClients.map((client) => (
                  <li key={client.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{client.name}</p>
                      <p className="mt-1 truncate text-sm text-slate-500">
                        {`${formatDate(client.createdAt)} · ${client.videoCount || 0} videos · ${client.documentCount || 0} documents`}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {client.feedbackCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                          <StarRating value={client.averageRating} />
                          {Number(client.averageRating).toFixed(1)}
                        </span>
                      ) : (
                        <span className="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                          Awaiting
                        </span>
                      )}
                      <Link className="btn-secondary" to={`/admin/clients/${client.id}`}>View profile</Link>
                      <Link className="btn-secondary" to={`/admin/clients/${client.id}#responses`}>View response</Link>
                      <Link className="btn-secondary" to={`/admin/clients/${client.id}/edit`}>Edit</Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
