import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, Pencil, Search, Share2, Trash2 } from 'lucide-react';
import api from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import { copyText, formatDate, getErrorMessage, initials, profileUrl, shareOrCopy } from '../utils/format';

export default function ClientsPage() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'All Clients · Client Portal';
  }, []);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get('/clients', { params: { search: debouncedSearch, page, limit: 8 } })
      .then((response) => {
        if (active) setData(response.data.data);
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
  }, [debouncedSearch, page, toast]);

  async function reload() {
    const response = await api.get('/clients', { params: { search: debouncedSearch, page, limit: 8 } });
    setData(response.data.data);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      await api.delete(`/clients/${pendingDelete.id}`);
      toast.success('Client profile deleted.');
      const remaining = (data?.clients.length || 1) - 1;
      if (remaining === 0 && page > 1) setPage(page - 1);
      else await reload();
      setPendingDelete(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function confirmStatus() {
    if (!pendingStatus) return;
    setBusy(true);
    try {
      await api.patch(`/clients/${pendingStatus.id}/status`, { isActive: !pendingStatus.isActive });
      toast.success(pendingStatus.isActive ? 'Profile deactivated.' : 'Profile activated.');
      await reload();
      setPendingStatus(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(client) {
    try {
      await copyText(profileUrl(client.slug));
      toast.success('Public link copied.');
    } catch {
      toast.error('Could not copy the link.');
    }
  }

  async function confirmActivate(client) {
    try {
      await api.patch(`/clients/${client.id}/status`, { isActive: true });
      toast.success('Profile activated.');
      await reload();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function handleShare(client) {
    try {
      const result = await shareOrCopy(client.name, client.slug);
      if (result === 'copied') toast.success('Sharing is not available here. The public link was copied.');
      if (result === 'shared') toast.success('Profile shared.');
    } catch {
      toast.error('Could not share the profile.');
    }
  }

  const clients = data?.clients || [];
  const pagination = data?.pagination;
  const hasSearch = Boolean(debouncedSearch);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="field pl-9"
            placeholder="Search by client name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search by client name"
          />
        </div>
        <Link to="/admin/clients/new" className="btn-primary">Add new client</Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="px-5 py-10 text-sm text-slate-500">Loading clients...</p>
        ) : clients.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-base font-medium text-slate-800">
              {hasSearch ? 'No clients match your search.' : 'No client profiles yet.'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              {hasSearch
                ? 'Try a different name, or clear the search to see every profile.'
                : 'Create a profile to upload an introduction video and documents, then share the public link.'}
            </p>
            {hasSearch ? (
              <button type="button" className="btn-secondary mt-5" onClick={() => setSearch('')}>Clear search</button>
            ) : (
              <Link to="/admin/clients/new" className="btn-primary mt-5">Add new client</Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[860px] w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Client</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 font-medium">Documents</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Public link</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((client) => (
                  <tr key={client.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {client.hasLogo ? (
                          <img
                            src={`/api/clients/${client.id}/logo?v=${encodeURIComponent(client.updatedAt)}`}
                            alt=""
                            className="h-10 w-10 rounded-lg border border-slate-200 object-contain"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-xs font-semibold text-white">
                            {initials(client.name)}
                          </div>
                        )}
                        <span className="font-medium text-slate-900">{client.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(client.createdAt)}</td>
                    <td className="px-4 py-3 text-slate-600">{client.documentCount}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${client.isActive ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}`}
                        onClick={() => (client.isActive ? setPendingStatus(client) : confirmActivate(client))}
                      >
                        {client.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="max-w-[220px] px-4 py-3">
                      <p className="truncate text-slate-500" title={profileUrl(client.slug)}>/profile/{client.slug}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <a className="btn-ghost" href={profileUrl(client.slug)} target="_blank" rel="noreferrer" title="View public profile">
                          <ExternalLink className="h-4 w-4" /> View
                        </a>
                        <Link className="btn-ghost" to={`/admin/clients/${client.id}/edit`} title="Edit">
                          <Pencil className="h-4 w-4" /> Edit
                        </Link>
                        <button type="button" className="btn-ghost" onClick={() => handleCopy(client)} title="Copy link">
                          <Copy className="h-4 w-4" /> Copy
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => handleShare(client)} title="Share link">
                          <Share2 className="h-4 w-4" /> Share
                        </button>
                        <button type="button" className="btn-ghost text-red-600 hover:bg-red-50" onClick={() => setPendingDelete(client)} title="Delete">
                          <Trash2 className="h-4 w-4" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
            <p>
              Showing {(pagination.page - 1) * pagination.limit + 1}
              –
              {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
            </p>
            {pagination.totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button type="button" className="btn-secondary" disabled={pagination.page <= 1} onClick={() => setPage(pagination.page - 1)}>Previous</button>
                <span>Page {pagination.page} of {pagination.totalPages}</span>
                <button type="button" className="btn-secondary" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage(pagination.page + 1)}>Next</button>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete client profile?"
        message={pendingDelete ? `Delete ${pendingDelete.name}? This removes the profile, video, logo, and documents. This cannot be undone.` : ''}
        confirmLabel="Delete profile"
        danger
        busy={busy}
        onConfirm={confirmDelete}
        onClose={() => !busy && setPendingDelete(null)}
      />
      <ConfirmDialog
        open={Boolean(pendingStatus)}
        title="Deactivate profile?"
        message={pendingStatus ? `${pendingStatus.name} will stay in the dashboard, but visitors with the public link will see that the profile is unavailable.` : ''}
        confirmLabel="Deactivate"
        busy={busy}
        onConfirm={confirmStatus}
        onClose={() => !busy && setPendingStatus(null)}
      />
    </div>
  );
}
