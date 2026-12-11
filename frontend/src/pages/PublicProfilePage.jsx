import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, FileText } from 'lucide-react';
import api from '../services/api';
import { formatBytes, initials } from '../utils/format';

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-5xl items-center px-6 py-4">
          <span className="text-sm font-semibold tracking-wide text-navy-900">Client Profile</span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-10 sm:py-14">{children}</main>
    </div>
  );
}

function Message({ title, body }) {
  return (
    <Shell>
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 px-8 py-12 text-center shadow-sm">
        <h1 className="text-2xl font-semibold text-navy-900">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{body}</p>
      </div>
    </Shell>
  );
}

export default function PublicProfilePage() {
  const { slug } = useParams();
  const [profile, setProfile] = useState(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    let active = true;
    setState('loading');
    setProfile(null);
    api.get(`/public/profiles/${slug}`)
      .then((response) => {
        if (!active) return;
        setProfile(response.data.data);
        setState('ready');
        document.title = `${response.data.data.name} · Client Profile`;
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
        body="The organization that shared this link has turned the profile off. Please contact them if you need access."
      />
    );
  }

  if (state === 'missing') {
    return (
      <Message
        title="Profile not found"
        body="This link does not match a client profile. Check the address and try again."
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
  const videoUrl = `/api/public/profiles/${profile.slug}/video?v=${version}`;
  const posterUrl = `/api/public/profiles/${profile.slug}/poster?v=${version}`;

  return (
    <Shell>
      <section className="flex flex-col gap-6 sm:flex-row sm:items-start">
        {profile.hasLogo ? (
          <img src={logoUrl} alt={`${profile.name} logo`} className="h-20 w-20 rounded-xl border border-slate-200 bg-white object-contain p-2 shadow-sm" />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-navy-900 text-xl font-semibold text-white shadow-sm">
            {initials(profile.name)}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-navy-900 sm:text-4xl">{profile.name}</h1>
          {profile.description && (
            <p className="mt-4 max-w-2xl whitespace-pre-wrap text-base leading-7 text-slate-600">{profile.description}</p>
          )}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Introduction</h2>
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-black shadow-sm">
          <video
            key={videoUrl}
            className="max-h-[70vh] w-full"
            controls
            playsInline
            preload="metadata"
            poster={profile.hasPoster ? posterUrl : undefined}
          >
            <source src={videoUrl} type={profile.videoMimeType || 'video/mp4'} />
          </video>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Documents</h2>
        {profile.documents.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No documents have been shared.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 shadow-sm">
            {profile.documents.map((document) => (
              <li key={document.id} className="flex flex-col gap-4 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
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
    </Shell>
  );
}
