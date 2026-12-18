import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, FileText, Play } from 'lucide-react';
import api from '../services/api';
import ResponseList from '../components/ResponseList';
import { StarPicker } from '../components/Stars';
import { useAuth } from '../context/AuthContext';
import { formatBytes, getErrorMessage, initials } from '../utils/format';

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center px-4 py-4 sm:px-6">
          <span className="text-sm font-semibold tracking-wide text-navy-900">Candidate profile</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">{children}</main>
    </div>
  );
}

function Message({ title, body }) {
  return (
    <Shell>
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm sm:px-8">
        <h1 className="text-2xl font-semibold text-navy-900">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{body}</p>
      </div>
    </Shell>
  );
}

function visitorKeyFor(slug) {
  const storageKey = `candidate-response:${slug}`;
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && /^[a-f0-9]{32}$/.test(existing)) return existing;
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(storageKey, key);
    return key;
  } catch {
    return '';
  }
}

function ResponseCard({ slug, feedback, averageRating }) {
  const { admin, loading: authLoading } = useAuth();
  const visitorKey = useMemo(() => visitorKeyFor(slug), [slug]);
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(null);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [comment, setComment] = useState('');
  const [rating, setRating] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authLoading) return undefined;
    if (admin || !visitorKey) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    api.get(`/public/profiles/${slug}/response`, { params: { visitorKey } })
      .then((response) => {
        if (!active) return;
        if (response.data.data.submitted) setSubmitted(response.data.data.feedback);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [admin, authLoading, slug, visitorKey]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Enter your name.');
      return;
    }
    if (company.trim().length < 2) {
      setError('Enter your company name.');
      return;
    }
    if (comment.trim().length < 2) {
      setError('Write a short comment.');
      return;
    }
    if (rating < 1) {
      setError('Choose a star rating.');
      return;
    }
    setBusy(true);
    try {
      const response = await api.post(`/public/profiles/${slug}/response`, {
        reviewerName: name.trim(),
        companyName: company.trim(),
        comment: comment.trim(),
        rating,
        visitorKey,
      });
      setSubmitted(response.data.data.feedback);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const responses = submitted && !(feedback || []).some((item) => item.comment === submitted.comment && item.rating === submitted.rating && item.reviewerName === submitted.reviewerName)
    ? [submitted, ...(feedback || [])]
    : (feedback || []);
  const showForm = !authLoading && !admin && !submitted && !loading;

  return (
    <section id="responses" className="mt-10 scroll-mt-24 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-navy-900">Responses</h2>
      <div className="mt-4">
        <ResponseList feedback={responses} averageRating={responses.length ? averageRating : null} />
      </div>
      {authLoading || (!admin && loading) ? (
        <p className="mt-4 text-sm text-slate-500">Loading...</p>
      ) : submitted && !admin ? (
        <p className="mt-4 text-sm font-medium text-emerald-700">Your response is saved. This link accepts one response from you.</p>
      ) : showForm ? (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4 border-t border-slate-100 pt-5">
          <p className="text-sm text-slate-500">Leave your name, company, a comment, and a rating. You can submit this once.</p>
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="reviewer-name">Your name</label>
              <input id="reviewer-name" className="field" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="company-name">Company name</label>
              <input id="company-name" className="field" maxLength={120} value={company} onChange={(event) => setCompany(event.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="comment">Comment</label>
            <textarea id="comment" className="field min-h-28" maxLength={1000} value={comment} onChange={(event) => setComment(event.target.value)} />
          </div>
          <div>
            <p className="label">Rating</p>
            <StarPicker value={rating} onChange={setRating} disabled={busy} />
          </div>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Submitting...' : 'Submit response'}</button>
        </form>
      ) : null}
    </section>
  );
}

export default function PublicProfilePage() {
  const { slug } = useParams();
  const [profile, setProfile] = useState(null);
  const [state, setState] = useState('loading');
  const [activeVideoId, setActiveVideoId] = useState(null);

  useEffect(() => {
    let active = true;
    setState('loading');
    setProfile(null);
    setActiveVideoId(null);
    api.get(`/public/profiles/${slug}`)
      .then((response) => {
        if (!active) return;
        const data = response.data.data;
        setProfile(data);
        setActiveVideoId(data.videos?.[0]?.id || null);
        setState('ready');
        document.title = `${data.name} · Candidate profile`;
      })
      .catch((error) => {
        if (!active) return;
        const code = error.response?.data?.code;
        const status = error.response?.status;
        if (status === 403 || code === 'PROFILE_UNAVAILABLE') {
          document.title = 'Profile unavailable';
          setState('inactive');
          return;
        }
        if (status === 404) {
          document.title = 'Profile not found';
          setState('missing');
          return;
        }
        document.title = 'Profile unavailable';
        setState('error');
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (state === 'loading') {
    return <Shell><p className="text-sm text-slate-500">Loading profile...</p></Shell>;
  }

  if (state === 'inactive') {
    return (
      <Message
        title="This profile is currently unavailable"
        body="The person who shared this link has turned the profile off. Please contact them if you need access."
      />
    );
  }

  if (state === 'missing') {
    return (
      <Message
        title="Profile not found"
        body="This link does not match a candidate profile. Check the address and try again."
      />
    );
  }

  if (state === 'error' || !profile) {
    return (
      <Message
        title="This profile could not be loaded"
        body="Please try again in a moment. If the problem continues, contact the person who shared the link."
      />
    );
  }

  const version = encodeURIComponent(profile.updatedAt || '');
  const logoUrl = `/api/public/profiles/${profile.slug}/logo?v=${version}`;
  const videos = profile.videos || [];
  const activeVideo = videos.find((video) => video.id === activeVideoId) || videos[0];
  const videoUrl = activeVideo
    ? `/api/public/profiles/${profile.slug}/videos/${activeVideo.id}?v=${version}`
    : '';
  const posterUrl = activeVideo?.hasPoster
    ? `/api/public/profiles/${profile.slug}/videos/${activeVideo.id}/poster?v=${version}`
    : '';

  return (
    <Shell>
      <section className="flex items-center gap-4 sm:gap-5">
        {profile.hasLogo ? (
          <img src={logoUrl} alt="" className="h-16 w-16 shrink-0 rounded-full border border-slate-200 bg-white object-cover shadow-sm sm:h-20 sm:w-20" />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-navy-900 text-lg font-semibold text-white shadow-sm sm:h-20 sm:w-20">
            {initials(profile.name)}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold tracking-tight text-navy-900 sm:text-3xl">{profile.name}</h1>
          {profile.description && (
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600 sm:text-base">{profile.description}</p>
          )}
        </div>
      </section>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Videos</h2>
        {videos.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No videos have been shared.</p>
        ) : (
          <>
            <ul className="mt-3 space-y-2">
              {videos.map((video, index) => {
                const selected = video.id === activeVideo?.id;
                return (
                  <li key={video.id}>
                    <button
                      type="button"
                      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition ${selected ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 hover:bg-slate-50'}`}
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
              <div className="mt-4 overflow-hidden rounded-lg bg-black">
                <video
                  key={videoUrl}
                  className="max-h-[70vh] w-full"
                  controls
                  playsInline
                  preload="metadata"
                  poster={posterUrl || undefined}
                >
                  <source src={videoUrl} type={activeVideo.mimeType || 'video/mp4'} />
                </video>
              </div>
            )}
          </>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Documents</h2>
        {profile.documents.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No documents have been shared.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {profile.documents.map((document) => (
              <li key={document.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="rounded-lg bg-slate-100 p-2 text-navy-900">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{document.name}</p>
                    <p className="mt-1 text-sm text-slate-500">{document.extension || 'File'} · {formatBytes(document.fileSize)}</p>
                  </div>
                </div>
                <a className="btn-primary shrink-0" href={`/api/public/profiles/${profile.slug}/documents/${document.id}/download`}>
                  <Download className="h-4 w-4" />
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ResponseCard slug={profile.slug} feedback={profile.feedback} averageRating={profile.averageRating} />
    </Shell>
  );
}
