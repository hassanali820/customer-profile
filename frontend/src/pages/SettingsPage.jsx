import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/format';

export default function SettingsPage() {
  const { admin, setAdmin } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(admin?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nameError, setNameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    document.title = 'Settings · Client Portal';
  }, []);

  useEffect(() => {
    setName(admin?.name || '');
  }, [admin]);

  async function saveName(event) {
    event.preventDefault();
    setNameError('');
    if (name.trim().length < 2) {
      setNameError('Name must be at least 2 characters.');
      return;
    }
    setSavingName(true);
    try {
      const response = await api.put('/auth/profile', { name: name.trim() });
      setAdmin(response.data.data);
      toast.success('Name updated.');
    } catch (error) {
      setNameError(getErrorMessage(error));
    } finally {
      setSavingName(false);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setPasswordError('');
    if (!currentPassword) {
      setPasswordError('Current password is required.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await api.put('/auth/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated.');
    } catch (error) {
      setPasswordError(getErrorMessage(error));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Administrator</h2>
        <p className="mt-1 text-sm text-slate-500">There is no public registration. This account is created from the server environment.</p>
        <form onSubmit={saveName} className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="admin-name">Name</label>
            <input id="admin-name" className="field" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
            {nameError && <p className="mt-1.5 text-sm text-red-600">{nameError}</p>}
          </div>
          <div>
            <label className="label" htmlFor="admin-email">Email</label>
            <input id="admin-email" className="field bg-slate-50" value={admin?.email || ''} disabled />
          </div>
          <button type="submit" className="btn-primary" disabled={savingName}>{savingName ? 'Saving...' : 'Save name'}</button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Password</h2>
        <form onSubmit={savePassword} className="mt-5 space-y-4">
          {passwordError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{passwordError}</div>}
          <div>
            <label className="label" htmlFor="current-password">Current password</label>
            <input id="current-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="field" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="new-password">New password</label>
            <div className="relative">
              <input id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" className="field pr-11" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
              <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}>
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" className="field" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          </div>
          <button type="submit" className="btn-primary" disabled={savingPassword}>{savingPassword ? 'Updating...' : 'Update password'}</button>
        </form>
      </section>
    </div>
  );
}
