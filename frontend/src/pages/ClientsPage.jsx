import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Pencil, Search, Share2, Trash2 } from 'lucide-react';
import api from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog';
import { StarRating } from '../components/Stars';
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
    document.title = 'Candidates · Client Portal';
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
      toast.success('Candidate profile deleted.');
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
    <div className="mx-auto min-w-0 max-w-6xl">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="field pl-9"
            placeholder="Search by candidate name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search by candidate name"
          />
        </div>
        <Link to="/admin/clients/new" className="btn-primary shrink-0">Add candidate</Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="px-5 py-10 text-sm text-slate-500">Loading clients...</p>
        ) : clients.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-base font-medium text-slate-800">
              {hasSearch ? 'No candidates match your search.' : 'No candidate profiles yet.'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              {hasSearch
                ? 'Try a different name, or clear the search to see every profile.'
                : 'Create a profile, upload videos and documents, then share the public link.'}
            </p>
            {hasSearch ? (
              <button type="button" className="btn-secondary mt-5" onClick={() => setSearch('')}>Clear search</button>
            ) : (
              <Link to="/admin/clients/new" className="btn-primary mt-5">Add candidate</Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Candidate</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Created</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Videos</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Documents</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Profile</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Response</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((client) => (
                  <tr key={client.id} className="align-middle">
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        {client.hasLogo ? (
                          <img
                            src={`/api/clients/${client.id}/logo?v=${encodeURIComponent(client.updatedAt)}`}
                            alt=""
                            className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">
                            {initials(client.name)}
                          </div>
                        )}
                        <span className="max-w-[16rem] truncate font-medium text-slate-900">{client.name}</span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{formatDate(client.createdAt)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-600">{client.videoCount || 0}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-600">{client.documentCount || 0}</td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <button
                        type="button"
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${client.isActive ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}`}
                        onClick={() => (client.isActive ? setPendingStatus(client) : confirmActivate(client))}
                      >
                        {client.isActive ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {client.feedbackCount > 0 ? (
                        <span className="inline-flex items-center gap-2">
                          <StarRating value={client.averageRating} />
                          <span className="text-xs font-medium text-amber-800">
                            Reviewed · {Number(client.averageRating).toFixed(1)}
                          </span>
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                          Awaiting
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <div className="flex items-center gap-1">
                        <Link className="btn-secondary px-2.5 py-1.5 text-xs" to={`/admin/clients/${client.id}`}>View profile</Link>
                        <Link className="btn-secondary px-2.5 py-1.5 text-xs" to={`/admin/clients/${client.id}#responses`}>View response</Link>
                        <Link className="icon-btn" to={`/admin/clients/${client.id}/edit`} title="Edit" aria-label="Edit candidate">
                          <Pencil className="h-4 w-4" />
                        </Link>
                        <button type="button" className="icon-btn" onClick={() => handleCopy(client)} title="Copy link" aria-label="Copy public link">
                          <Copy className="h-4 w-4" />
                        </button>
                        <button type="button" className="icon-btn" onClick={() => handleShare(client)} title="Share" aria-label="Share public link">
                          <Share2 className="h-4 w-4" />
                        </button>
                        <button type="button" className="icon-btn text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setPendingDelete(client)} title="Delete" aria-label="Delete candidate">
                          <Trash2 className="h-4 w-4" />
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
        title="Delete candidate profile?"
        message={pendingDelete ? `Delete ${pendingDelete.name}? This removes the profile, videos, picture, documents, and responses. This cannot be undone.` : ''}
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
