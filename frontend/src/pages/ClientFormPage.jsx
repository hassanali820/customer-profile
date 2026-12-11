import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, ExternalLink, Trash2 } from 'lucide-react';
import api from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog';
import { useToast } from '../context/ToastContext';
import {
  copyText,
  fileExtension,
  formatBytes,
  formatDuration,
  getErrorMessage,
  profileUrl,
} from '../utils/format';

const DEFAULT_LIMITS = { maxVideoSeconds: 60, maxVideoMb: 100, maxDocumentMb: 25, maxLogoMb: 5 };
const LOGO_EXT = ['png', 'jpg', 'jpeg', 'webp'];
const VIDEO_EXT = ['mp4', 'webm'];
const DOC_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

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
  const [limits, setLimits] = useState(DEFAULT_LIMITS);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [client, setClient] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [logoFile, setLogoFile] = useState(null);
  const [videoFile, setVideoFile] = useState(null);
  const [videoDuration, setVideoDuration] = useState(null);
  const [newDocuments, setNewDocuments] = useState([]);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [videoPreview, setVideoPreview] = useState('');

  useEffect(() => {
    document.title = `${isEdit ? 'Edit Client' : 'Add New Client'} · Client Portal`;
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
    if (!videoFile) {
      setVideoPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(videoFile);
    setVideoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  function withinSize(file, maxMb) {
    return file.size <= maxMb * 1024 * 1024;
  }

  async function onVideoChange(event) {
    const file = event.target.files?.[0];
    setErrors((current) => ({ ...current, video: '' }));
    if (!file) return;
    if (!VIDEO_EXT.includes(fileExtension(file.name))) {
      setErrors((current) => ({ ...current, video: 'Introduction video must be an MP4 or WebM file.' }));
      event.target.value = '';
      return;
    }
    if (!withinSize(file, limits.maxVideoMb)) {
      setErrors((current) => ({ ...current, video: `Introduction video must be ${limits.maxVideoMb} MB or smaller.` }));
      event.target.value = '';
      return;
    }
    try {
      const duration = await readVideoDuration(file);
      if (!Number.isFinite(duration) || duration <= 0 || duration > limits.maxVideoSeconds + 0.05) {
        setErrors((current) => ({
          ...current,
          video: `Introduction video must be ${limits.maxVideoSeconds} seconds or shorter.`,
        }));
        event.target.value = '';
        return;
      }
      setVideoDuration(duration);
      setVideoFile(file);
    } catch {
      setErrors((current) => ({ ...current, video: 'Could not read this video. Use an MP4 or WebM file.' }));
      event.target.value = '';
    }
  }

  function onLogoChange(event) {
    const file = event.target.files?.[0];
    setErrors((current) => ({ ...current, logo: '' }));
    if (!file) return;
    if (!LOGO_EXT.includes(fileExtension(file.name))) {
      setErrors((current) => ({ ...current, logo: 'Logo must be a PNG, JPG, or WebP image.' }));
      event.target.value = '';
      return;
    }
    if (!withinSize(file, limits.maxLogoMb)) {
      setErrors((current) => ({ ...current, logo: `Logo must be ${limits.maxLogoMb} MB or smaller.` }));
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
    if (!name.trim()) next.name = 'Client name is required.';
    else if (name.trim().length > 200) next.name = 'Client name must be 200 characters or fewer.';
    if (description.trim().length > 2000) next.description = 'Description must be 2000 characters or fewer.';
    if (!isEdit && !videoFile) next.video = 'Introduction video is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function buildFormData() {
    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('description', description.trim());
    if (isEdit) formData.append('isActive', isActive ? 'true' : 'false');
    if (logoFile) formData.append('logo', logoFile);
    if (videoFile) formData.append('video', videoFile);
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
        toast.success('Client profile created.');
        navigate('/admin/clients');
        return;
      }

      await api.put(`/clients/${id}`, buildFormData());
      if (newDocuments.length) {
        const docs = new FormData();
        newDocuments.forEach((file) => docs.append('documents', file));
        await api.post(`/clients/${id}/documents`, docs);
      }
      toast.success('Client profile updated. The public link is unchanged.');
      setLogoFile(null);
      setVideoFile(null);
      setVideoDuration(null);
      setNewDocuments([]);
      const data = await refreshClient();
      setName(data.name);
      setDescription(data.description || '');
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      toast.error(message);
      if (isEdit) {
        await refreshClient().catch(() => {});
        setNewDocuments([]);
        setLogoFile(null);
        setVideoFile(null);
        setVideoDuration(null);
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

  async function handleDeleteClient() {
    setSubmitting(true);
    try {
      await api.delete(`/clients/${id}`);
      toast.success('Client profile deleted.');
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

  if (loading) return <p className="text-sm text-slate-500">Loading client...</p>;

  const currentLogo = logoPreview || (client?.hasLogo ? `/api/clients/${client.id}/logo?v=${encodeURIComponent(client.updatedAt)}` : '');
  const currentVideo = videoPreview || (client ? `/api/clients/${client.id}/video?v=${encodeURIComponent(client.updatedAt)}` : '');

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-6">
      {formError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</div>
      )}

      {isEdit && client && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-700">Public profile link</p>
          <p className="mt-1 break-all text-sm text-slate-500">{profileUrl(client.slug)}</p>
          <p className="mt-2 text-sm text-slate-500">Renaming the client or replacing files does not change this link.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={handleCopy}><Copy className="h-4 w-4" /> Copy link</button>
            <a className="btn-secondary" href={profileUrl(client.slug)} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" /> Open profile
            </a>
          </div>
        </section>
      )}

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <label className="label" htmlFor="name">Client / company name <span className="text-red-600">*</span></label>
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
            placeholder="Optional. A short introduction to the company."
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
              <span className="mt-1 block text-slate-500">Inactive profiles stay in the dashboard. Visitors see a short unavailable message.</span>
            </span>
          </label>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="label" htmlFor="logo">Company logo</label>
        <p className="mb-3 text-sm text-slate-500">Optional. PNG, JPG, or WebP, up to {limits.maxLogoMb} MB.</p>
        {currentLogo && (
          <img src={currentLogo} alt="Company logo preview" className="mb-3 h-20 w-20 rounded-lg border border-slate-200 object-contain" />
        )}
        <input id="logo" type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" className="block text-sm text-slate-600" onChange={onLogoChange} />
        <FieldError>{errors.logo}</FieldError>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="label" htmlFor="video">
          Introduction video {!isEdit && <span className="text-red-600">*</span>}
        </label>
        <p className="mb-3 text-sm text-slate-500">
          MP4 or WebM, up to {limits.maxVideoSeconds} seconds and {limits.maxVideoMb} MB.
          {isEdit ? ' Uploading a new video replaces the current one after it is saved.' : ''}
        </p>
        {currentVideo && (
          <video key={currentVideo} className="mb-3 max-h-80 w-full rounded-lg bg-black" controls playsInline preload="metadata" src={currentVideo} />
        )}
        <input id="video" type="file" accept="video/mp4,video/webm,.mp4,.webm" className="block text-sm text-slate-600" onChange={onVideoChange} />
        {videoFile && (
          <p className="mt-2 text-sm text-slate-600">{videoFile.name} · {formatDuration(videoDuration)}</p>
        )}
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
                <div>
                  <p className="text-sm font-medium text-slate-800">{document.name}</p>
                  <p className="text-xs text-slate-500">{document.extension} · {formatBytes(document.fileSize)}</p>
                </div>
                <button type="button" className="btn-ghost text-red-600 hover:bg-red-50" onClick={() => setDocumentToDelete(document)}>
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
          className="block text-sm text-slate-600"
          onChange={onDocumentsChange}
        />
        {newDocuments.length > 0 && (
          <ul className="mt-3 space-y-2">
            {newDocuments.map((file, index) => (
              <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-slate-700">{file.name} · {formatBytes(file.size)} · ready to upload</span>
                <button
                  type="button"
                  className="text-sm font-medium text-slate-500 hover:text-slate-800"
                  onClick={() => setNewDocuments((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/admin/clients" className="btn-secondary">Cancel</Link>
        <div className="flex flex-wrap gap-2">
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
        open={confirmDelete}
        title="Delete client profile?"
        message={`Delete ${name || 'this client'}? This removes the profile, video, logo, and documents. This cannot be undone.`}
        confirmLabel="Delete profile"
        danger
        busy={submitting}
        onConfirm={handleDeleteClient}
        onClose={() => !submitting && setConfirmDelete(false)}
      />
    </form>
  );
}
