import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, ExternalLink, Play, Trash2 } from 'lucide-react';
import api from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog';
import { StarRating } from '../components/Stars';
import { useToast } from '../context/ToastContext';
import {
  copyText,
  fileExtension,
  formatBytes,
  formatDate,
  formatDuration,
  getErrorMessage,
  profileUrl,
} from '../utils/format';

const DEFAULT_LIMITS = { maxVideoSeconds: 60, maxVideoMb: 100, maxDocumentMb: 25, maxLogoMb: 5 };
const LOGO_EXT = ['png', 'jpg', 'jpeg', 'webp'];
const VIDEO_EXT = ['mp4', 'webm'];
const DOC_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];
const MAX_VIDEOS = 5;

function readVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const finish = (callback) => {
      URL.revokeObjectURL(url);
      callback();
    };
    video.onloadedmetadata = () => finish(() => resolve(video.duration));
    video.onerror = () => finish(() => reject(new Error('unreadable')));
    video.src = url;
  });
}

function FieldError({ children }) {
  if (!children) return null;
  return <p className="mt-1.5 text-sm text-red-600">{children}</p>;
}

export default function ClientFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const videoItemsRef = useRef([]);
  const [limits, setLimits] = useState(DEFAULT_LIMITS);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [client, setClient] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [logoFile, setLogoFile] = useState(null);
  const [videoItems, setVideoItems] = useState([]);
  const [activePreview, setActivePreview] = useState(null);
  const [newDocuments, setNewDocuments] = useState([]);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState(null);
  const [videoToDelete, setVideoToDelete] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');

  useEffect(() => {
    document.title = `${isEdit ? 'Edit candidate' : 'Add candidate'} · Client Portal`;
  }, [isEdit]);

  useEffect(() => {
    api.get('/config').then((response) => setLimits(response.data.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isEdit) return undefined;
    let active = true;
    api.get(`/clients/${id}`)
      .then((response) => {
        if (!active) return;
        const data = response.data.data;
        setClient(data);
        setName(data.name);
        setDescription(data.description || '');
        setIsActive(data.isActive);
        if (data.videos?.[0]) setActivePreview({ type: 'saved', id: data.videos[0].id });
      })
      .catch((error) => {
        if (!active) return;
        toast.error(getErrorMessage(error));
        navigate('/admin/clients');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isEdit, navigate, toast]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    videoItemsRef.current = videoItems;
  }, [videoItems]);

  useEffect(() => () => {
    videoItemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
  }, []);

  function withinSize(file, maxMb) {
    return file.size <= maxMb * 1024 * 1024;
  }

  function releaseVideoItems(items) {
    items.forEach((item) => URL.revokeObjectURL(item.url));
  }

  async function onVideosChange(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    setErrors((current) => ({ ...current, video: '' }));
    const savedCount = client?.videos?.length || 0;
    let room = MAX_VIDEOS - savedCount - videoItems.length;
    if (room <= 0) {
      setErrors((current) => ({ ...current, video: `You can add up to ${MAX_VIDEOS} videos.` }));
      return;
    }

    const accepted = [];
    for (const file of files) {
      if (room <= 0) {
        toast.error(`You can add up to ${MAX_VIDEOS} videos.`);
        break;
      }
      if (!VIDEO_EXT.includes(fileExtension(file.name))) {
        toast.error(`${file.name} must be an MP4 or WebM file.`);
        continue;
      }
      if (!withinSize(file, limits.maxVideoMb)) {
        toast.error(`${file.name} must be ${limits.maxVideoMb} MB or smaller.`);
        continue;
      }
      try {
        const duration = await readVideoDuration(file);
        if (!Number.isFinite(duration) || duration <= 0 || duration > limits.maxVideoSeconds + 0.05) {
          toast.error(`${file.name} must be ${limits.maxVideoSeconds} seconds or shorter.`);
          continue;
        }
        accepted.push({
          id: `${file.name}-${file.size}-${file.lastModified}-${Date.now()}-${accepted.length}`,
          file,
          duration,
          url: URL.createObjectURL(file),
        });
        room -= 1;
      } catch {
        toast.error(`Could not read ${file.name}. Use an MP4 or WebM file.`);
      }
    }
    if (!accepted.length) return;
    setVideoItems((current) => [...current, ...accepted]);
    setActivePreview({ type: 'new', id: accepted[0].id });
  }

  function removeNewVideo(itemId) {
    setVideoItems((current) => {
      const removed = current.find((item) => item.id === itemId);
      if (removed) URL.revokeObjectURL(removed.url);
      return current.filter((item) => item.id !== itemId);
    });
    setActivePreview((current) => (current?.type === 'new' && current.id === itemId ? null : current));
  }

  function onLogoChange(event) {
    const file = event.target.files?.[0];
    setErrors((current) => ({ ...current, logo: '' }));
    if (!file) return;
    if (!LOGO_EXT.includes(fileExtension(file.name))) {
      setErrors((current) => ({ ...current, logo: 'Profile picture must be a PNG, JPG, or WebP image.' }));
      event.target.value = '';
      return;
    }
    if (!withinSize(file, limits.maxLogoMb)) {
      setErrors((current) => ({ ...current, logo: `Profile picture must be ${limits.maxLogoMb} MB or smaller.` }));
      event.target.value = '';
      return;
    }
    setLogoFile(file);
  }

  function onDocumentsChange(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    const accepted = [];
    files.forEach((file) => {
      if (!DOC_EXT.includes(fileExtension(file.name))) {
        toast.error(`${file.name} is not a PDF, Word, Excel, or PowerPoint file.`);
        return;
      }
      if (!withinSize(file, limits.maxDocumentMb)) {
        toast.error(`${file.name} must be ${limits.maxDocumentMb} MB or smaller.`);
        return;
      }
      accepted.push(file);
    });
    if (accepted.length) setNewDocuments((current) => [...current, ...accepted].slice(0, 20));
  }

  function validate() {
    const next = {};
    if (!name.trim()) next.name = 'Candidate name is required.';
    else if (name.trim().length > 200) next.name = 'Candidate name must be 200 characters or fewer.';
    if (description.trim().length > 2000) next.description = 'Description must be 2000 characters or fewer.';
    const totalVideos = (client?.videos?.length || 0) + videoItems.length;
    if (totalVideos < 1) next.video = 'Add at least one video.';
    else if (totalVideos > MAX_VIDEOS) next.video = `You can add up to ${MAX_VIDEOS} videos.`;
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function buildFormData() {
    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('description', description.trim());
    if (isEdit) formData.append('isActive', isActive ? 'true' : 'false');
    if (logoFile) formData.append('logo', logoFile);
    videoItems.forEach((item) => formData.append('videos', item.file));
    if (!isEdit) newDocuments.forEach((file) => formData.append('documents', file));
    return formData;
  }

  async function refreshClient() {
    const response = await api.get(`/clients/${id}`);
    const data = response.data.data;
    setClient(data);
    setIsActive(data.isActive);
    return data;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      if (!isEdit) {
        await api.post('/clients', buildFormData());
        toast.success('Candidate profile created.');
        navigate('/admin/clients');
        return;
      }

      await api.put(`/clients/${id}`, buildFormData());
      if (newDocuments.length) {
        const docs = new FormData();
        newDocuments.forEach((file) => docs.append('documents', file));
        await api.post(`/clients/${id}/documents`, docs);
      }
      toast.success('Candidate profile updated. The public link is unchanged.');
      releaseVideoItems(videoItems);
      setVideoItems([]);
      setLogoFile(null);
      setNewDocuments([]);
      const data = await refreshClient();
      setName(data.name);
      setDescription(data.description || '');
      if (data.videos?.[0]) setActivePreview({ type: 'saved', id: data.videos[0].id });
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
      if (isEdit) {
        const data = await refreshClient().catch(() => null);
        setNewDocuments([]);
        releaseVideoItems(videoItems);
        setVideoItems([]);
        setLogoFile(null);
        if (data?.videos?.[0]) setActivePreview({ type: 'saved', id: data.videos[0].id });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDocument() {
    if (!documentToDelete) return;
    setSubmitting(true);
    try {
      await api.delete(`/documents/${documentToDelete.id}`);
      setClient((current) => ({
        ...current,
        documents: current.documents.filter((item) => item.id !== documentToDelete.id),
        documentCount: Math.max(0, current.documentCount - 1),
      }));
      toast.success('Document deleted.');
      setDocumentToDelete(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteVideo() {
    if (!videoToDelete || !client) return;
    setSubmitting(true);
    try {
      const response = await api.delete(`/clients/${client.id}/videos/${videoToDelete.id}`);
      const data = response.data.data;
      setClient(data);
      setActivePreview(data.videos?.[0] ? { type: 'saved', id: data.videos[0].id } : null);
      toast.success('Video deleted.');
      setVideoToDelete(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteClient() {
    setSubmitting(true);
    try {
      await api.delete(`/clients/${id}`);
      toast.success('Candidate profile deleted.');
      navigate('/admin/clients');
    } catch (error) {
      toast.error(getErrorMessage(error));
      setSubmitting(false);
      setConfirmDelete(false);
    }
  }

  async function handleCopy() {
    try {
      await copyText(profileUrl(client.slug));
      toast.success('Public link copied.');
    } catch {
      toast.error('Could not copy the link.');
    }
  }

  if (loading) return <p className="text-sm text-slate-500">Loading candidate...</p>;

  const currentLogo = logoPreview || (client?.hasLogo ? `/api/clients/${client.id}/logo?v=${encodeURIComponent(client.updatedAt)}` : '');
  const savedVideos = client?.videos || [];
  const activeNew = activePreview?.type === 'new'
    ? videoItems.find((item) => item.id === activePreview.id)
    : null;
  const activeSaved = activePreview?.type === 'saved'
    ? savedVideos.find((video) => video.id === activePreview.id)
    : null;
  const previewUrl = activeNew?.url
    || (activeSaved && client
      ? `/api/clients/${client.id}/videos/${activeSaved.id}?v=${encodeURIComponent(client.updatedAt)}`
      : '');

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-6">
      {formError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
      )}

      {isEdit && client && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-700">Public profile link</p>
          <p className="mt-1 break-all text-sm text-slate-500">{profileUrl(client.slug)}</p>
          <p className="mt-2 text-sm text-slate-500">Renaming the candidate or replacing files does not change this link.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={handleCopy}><Copy className="h-4 w-4" /> Copy link</button>
            <a className="btn-secondary" href={profileUrl(client.slug)} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> Open profile
            </a>
          </div>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-slate-700">Responses</p>
              {client.feedbackCount > 0 && (
                <span className="inline-flex items-center gap-2 text-sm text-slate-600">
                  <StarRating value={client.averageRating} />
                  {Number(client.averageRating).toFixed(1)} · {client.feedbackCount}
                </span>
              )}
            </div>
            {client.feedback?.length ? (
              <ul className="mt-3 space-y-3">
                {client.feedback.map((item) => (
                  <li key={item.id} className="rounded-lg border border-slate-200 px-3 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-800">{item.reviewerName} · {item.companyName}</p>
                      <StarRating value={item.rating} />
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.comment}</p>
                    <p className="mt-2 text-xs text-slate-400">{formatDate(item.createdAt)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No response yet. The candidate row stays on Awaiting until someone submits the public form.</p>
            )}
          </div>
        </section>
      )}

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <label className="label" htmlFor="name">Candidate name <span className="text-red-600">*</span></label>
          <input id="name" className="field" maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
          <FieldError>{errors.name}</FieldError>
        </div>
        <div>
          <label className="label" htmlFor="description">Short description</label>
          <textarea
            id="description"
            className="field min-h-28"
            maxLength={2000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Optional. A short note about the candidate."
          />
          <FieldError>{errors.description}</FieldError>
        </div>
        {isEdit && (
          <label className="flex items-start gap-3 text-sm text-slate-700">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-slate-300"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            <span>
              <span className="font-medium">Profile is active</span>
              <span className="mt-1 block text-slate-500">Inactive profiles stay in the list. Visitors see a short unavailable message.</span>
            </span>
          </label>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="label" htmlFor="logo">Candidate profile picture</label>
        <p className="mb-3 text-sm text-slate-500">Optional. PNG, JPG, or WebP, up to {limits.maxLogoMb} MB.</p>
        {currentLogo && (
          <img src={currentLogo} alt="" className="mb-3 h-20 w-20 rounded-full border border-slate-200 object-cover" />
        )}
        <input id="logo" type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" className="block w-full text-sm text-slate-600" onChange={onLogoChange} />
        <FieldError>{errors.logo}</FieldError>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="label" htmlFor="videos">
          Candidate videos <span className="text-red-600">*</span>
        </label>
        <p className="mb-3 text-sm text-slate-500">
          MP4 or WebM. Up to {MAX_VIDEOS} videos, each {limits.maxVideoSeconds} seconds and {limits.maxVideoMb} MB. Click a video to play it below.
        </p>
        {(savedVideos.length > 0 || videoItems.length > 0) && (
          <ul className="mb-4 space-y-2">
            {savedVideos.map((video) => {
              const selected = activePreview?.type === 'saved' && activePreview.id === video.id;
              return (
                <li key={video.id} className={`flex items-center gap-2 rounded-lg border px-2 py-2 ${selected ? 'border-blue-600 bg-blue-50' : 'border-slate-200'}`}>
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm" onClick={() => setActivePreview({ type: 'saved', id: video.id })}>
                    <Play className="h-4 w-4 shrink-0 text-slate-500" />
                    <span className="truncate font-medium text-slate-800">{video.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">{formatBytes(video.fileSize)}</span>
                  </button>
                  <button type="button" className="icon-btn text-red-600 hover:bg-red-50" onClick={() => setVideoToDelete(video)} aria-label={`Delete ${video.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
            {videoItems.map((item) => {
              const selected = activePreview?.type === 'new' && activePreview.id === item.id;
              return (
                <li key={item.id} className={`flex items-center gap-2 rounded-lg border px-2 py-2 ${selected ? 'border-blue-600 bg-blue-50' : 'border-slate-200'}`}>
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm" onClick={() => setActivePreview({ type: 'new', id: item.id })}>
                    <Play className="h-4 w-4 shrink-0 text-slate-500" />
                    <span className="truncate font-medium text-slate-800">{item.file.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">{formatDuration(item.duration)} · ready</span>
                  </button>
                  <button type="button" className="icon-btn" onClick={() => removeNewVideo(item.id)} aria-label={`Remove ${item.file.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {previewUrl && (
          <video key={previewUrl} className="mb-4 max-h-80 w-full rounded-lg bg-black" controls playsInline preload="metadata" src={previewUrl} />
        )}
        <input id="videos" type="file" multiple accept="video/mp4,video/webm,.mp4,.webm" className="block w-full text-sm text-slate-600" onChange={onVideosChange} />
        <FieldError>{errors.video}</FieldError>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="label" htmlFor="documents">Documents</label>
        <p className="mb-3 text-sm text-slate-500">
          Optional. PDF, Word, Excel, or PowerPoint. Up to {limits.maxDocumentMb} MB each.
        </p>
        {isEdit && client?.documents?.length > 0 && (
          <ul className="mb-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {client.documents.map((document) => (
              <li key={document.id} className="flex items-center justify-between gap-3 px-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{document.name}</p>
                  <p className="text-xs text-slate-500">{document.extension} · {formatBytes(document.fileSize)}</p>
                </div>
                <button type="button" className="btn-ghost shrink-0 text-red-600 hover:bg-red-50" onClick={() => setDocumentToDelete(document)}>
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          id="documents"
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
          className="block w-full text-sm text-slate-600"
          onChange={onDocumentsChange}
        />
        {newDocuments.length > 0 && (
          <ul className="mt-3 space-y-2">
            {newDocuments.map((file, index) => (
              <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-slate-700">{file.name} · {formatBytes(file.size)} · ready to upload</span>
                <button
                  type="button"
                  className="shrink-0 text-sm font-medium text-slate-500 hover:text-slate-800"
                  onClick={() => setNewDocuments((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link to="/admin/clients" className="btn-secondary">Cancel</Link>
        <div className="flex flex-col gap-2 sm:flex-row">
          {isEdit && (
            <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)} disabled={submitting}>
              Delete profile
            </button>
          )}
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : isEdit ? 'Save changes' : 'Create profile'}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(documentToDelete)}
        title="Delete document?"
        message={documentToDelete ? `Delete ${documentToDelete.name}? Visitors will no longer be able to download it.` : ''}
        confirmLabel="Delete document"
        danger
        busy={submitting}
        onConfirm={handleDeleteDocument}
        onClose={() => !submitting && setDocumentToDelete(null)}
      />
      <ConfirmDialog
        open={Boolean(videoToDelete)}
        title="Delete video?"
        message={videoToDelete ? `Delete ${videoToDelete.name}? Visitors will no longer be able to play it.` : ''}
        confirmLabel="Delete video"
        danger
        busy={submitting}
        onConfirm={handleDeleteVideo}
        onClose={() => !submitting && setVideoToDelete(null)}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete candidate profile?"
        message={`Delete ${name || 'this candidate'}? This removes the profile, videos, picture, documents, and responses. This cannot be undone.`}
        confirmLabel="Delete profile"
        danger
        busy={submitting}
        onConfirm={handleDeleteClient}
        onClose={() => !submitting && setConfirmDelete(false)}
      />
    </form>
  );
}
