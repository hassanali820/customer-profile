import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, FileText, Play } from 'lucide-react';
import api from '../services/api';
import ResponseList from '../components/ResponseList';
import { useToast } from '../context/ToastContext';
import { formatBytes, getErrorMessage, initials } from '../utils/format';

export default function CandidateProfilePage() {
  const { id } = useParams();
  const toast = useToast();
  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeVideoId, setActiveVideoId] = useState(null);

  useEffect(() => {
    document.title = 'Candidate profile · Client Portal';
    let active = true;
    api.get(`/clients/${id}`)
      .then((response) => {
        if (!active) return;
        const data = response.data.data;
        setClient(data);
        setActiveVideoId(data.videos?.[0]?.id || null);
        document.title = `${data.name} · Candidate profile`;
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
  }, [id, toast]);

  useEffect(() => {
    if (loading || window.location.hash !== '#responses') return;
    document.getElementById('responses')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [loading]);

  if (loading) return <p className="text-sm text-slate-500">Loading profile...</p>;
  if (!client) return <p className="text-sm text-slate-500">This candidate could not be loaded.</p>;

  const version = encodeURIComponent(client.updatedAt || '');
  const videos = client.videos || [];
  const activeVideo = videos.find((video) => video.id === activeVideoId) || videos[0];
  const videoUrl = activeVideo ? `/api/clients/${client.id}/videos/${activeVideo.id}?v=${version}` : '';

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin/clients" className="text-sm font-medium text-blue-700 hover:text-blue-800">Back to candidates</Link>
        <Link to={`/admin/clients/${client.id}/edit`} className="btn-secondary">Edit</Link>
      </div>

      <section className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        {client.hasLogo ? (
          <img src={`/api/clients/${client.id}/logo?v=${version}`} alt="" className="h-16 w-16 shrink-0 rounded-full border border-slate-200 object-cover" />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-navy-900 text-lg font-semibold text-white">
            {initials(client.name)}
          </div>
        )}
        <div className="min-w-0">
          <h2 className="break-words text-2xl font-semibold text-navy-900">{client.name}</h2>
          {client.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{client.description}</p>}
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Videos</h3>
        {videos.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No videos.</p>
        ) : (
          <>
            <ul className="mt-3 space-y-2">
              {videos.map((video, index) => {
                const selected = video.id === activeVideo?.id;
                return (
                  <li key={video.id}>
                    <button
                      type="button"
                      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm ${selected ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 hover:bg-slate-50'}`}
                      onClick={() => setActiveVideoId(video.id)}
                    >
                      <Play className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 truncate">{video.name || `Video ${index + 1}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {activeVideo && (
              <video key={videoUrl} className="mt-4 max-h-[70vh] w-full rounded-lg bg-black" controls playsInline preload="metadata" src={videoUrl} />
            )}
          </>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Documents</h3>
        {client.documents?.length ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {client.documents.map((document) => (
              <li key={document.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="h-4 w-4 shrink-0 text-slate-500" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">{document.name}</p>
                    <p className="text-xs text-slate-500">{formatBytes(document.fileSize)}</p>
                  </div>
                </div>
                <a className="btn-secondary shrink-0" href={`/api/documents/${document.id}/download`}>
                  <Download className="h-4 w-4" /> Download
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">No documents.</p>
        )}
      </section>

      <section id="responses" className="mt-6 scroll-mt-24 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Responses</h3>
        <div className="mt-4">
          <ResponseList feedback={client.feedback} averageRating={client.averageRating} />
        </div>
      </section>
    </div>
  );
}
