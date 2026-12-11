import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Files, Users, Video } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatDate, getErrorMessage, profileUrl } from '../utils/format';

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
        <p className="text-sm text-slate-500">Overview of client profiles, videos, and documents.</p>
        <Link to="/admin/clients/new" className="btn-primary">Add new client</Link>
      </div>

      {loading || !stats ? (
        <p className="text-sm text-slate-500">Loading dashboard...</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard icon={Users} label="Total Clients" value={stats.totalClients} to="/admin/clients" />
            <StatCard icon={Video} label="Total Videos" value={stats.totalVideos} />
            <StatCard icon={Files} label="Total Documents" value={stats.totalDocuments} />
          </div>

          <section className="mt-8 rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Recently added clients</h2>
              <Link to="/admin/clients" className="text-sm font-medium text-blue-700 hover:text-blue-800">View all</Link>
            </div>
            {stats.recentClients.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-slate-600">No clients yet.</p>
                <Link to="/admin/clients/new" className="btn-primary mt-4">Create the first profile</Link>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {stats.recentClients.map((client) => (
                  <li key={client.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                    <div>
                      <p className="font-medium text-slate-900">{client.name}</p>
                      <p className="mt-1 text-sm text-slate-500">
                        {`${formatDate(client.createdAt)} · ${client.documentCount} ${client.documentCount === 1 ? 'document' : 'documents'}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${client.isActive ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
                        {client.isActive ? 'Active' : 'Inactive'}
                      </span>
                      <a className="btn-secondary" href={profileUrl(client.slug)} target="_blank" rel="noreferrer">View</a>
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
