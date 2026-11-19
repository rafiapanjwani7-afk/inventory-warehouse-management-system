import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, CalendarDays, Camera, Check, Eye, EyeOff, KeyRound,
  Mail, Moon, Phone, RefreshCw, Settings2, ShieldCheck, Sun, Trash2,
  UserRound
} from 'lucide-react';
import UserAvatar from '../components/UserAvatar';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { alert } from '../utils/alerts';
import uploadImage from '../utils/uploadImage';

const roleNames = {
  superAdmin: 'Super Admin',
  warehouseManager: 'Warehouse Manager',
  supplier: 'Supplier',
  salesRepresentative: 'Sales Representative'
};

function PageTitle({ eyebrow = 'ACCOUNT', title, description, action }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <p className="text-[11px] font-bold tracking-[0.16em] text-indigo-600">{eyebrow}</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-800 md:text-[28px]">{title}</h1>
      {description && <p className="mt-1.5 text-sm text-slate-500">{description}</p>}
    </div>
    {action}
  </div>;
}

function InfoItem({ icon: Icon, label, value }) {
  return <div className="flex min-w-0 items-start gap-3 py-3">
    <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon size={17}/></span>
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-800">{value || 'Not provided'}</p>
    </div>
  </div>;
}

function useAccountProfile() {
  const { updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/users/me');
      setProfile(data);
      updateUser(data);
      setError('');
    } catch (requestError) {
      if (requestError.response?.status === 401) {
        logout();
        navigate('/login', { replace: true });
        return;
      }
      setError(requestError.response?.data?.message || requestError.message || 'Could not load your account.');
    } finally {
      setLoading(false);
    }
  }, [logout, navigate, updateUser]);

  const retry = useCallback(() => {
    setLoading(true);
    setError('');
    load();
  }, [load]);

  useEffect(() => {
    load();
  }, [load]);

  return { profile, setProfile, loading, error, retry };
}

function ProfileLoading() {
  return <div className="space-y-5" aria-label="Loading profile">
    <div className="h-52 animate-pulse rounded-2xl bg-white"/>
    <div className="h-56 animate-pulse rounded-2xl bg-white"/>
  </div>;
}

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { profile, setProfile, loading, error, retry } = useAccountProfile();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '' });
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInput = useRef(null);
  const previewObjectUrl = useRef('');

  useEffect(() => () => {
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
  }, []);

  const clearPreview = () => {
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
    previewObjectUrl.current = '';
    setPreviewUrl('');
  };

  const startEditing = () => {
    setForm({
      name: profile?.name || user?.name || '',
      email: profile?.email || user?.email || '',
      phone: profile?.phone || user?.phone || ''
    });
    setEditing(true);
  };

  const chooseImage = event => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) {
      alert.error('Unsupported image', 'Choose a JPG, PNG, or WEBP image.');
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      alert.error('Image is too large', 'Profile pictures must be 5 MB or smaller.');
      return;
    }
    clearPreview();
    const objectUrl = URL.createObjectURL(selected);
    previewObjectUrl.current = objectUrl;
    setPreviewUrl(objectUrl);
    setFile(selected);
    setRemoveImage(false);
    startEditing();
  };

  const cancelEditing = () => {
    clearPreview();
    setFile(null);
    setRemoveImage(false);
    setProgress(0);
    setEditing(false);
  };

  const saveProfile = async event => {
    event.preventDefault();
    setSaving(true);
    setProgress(0);
    try {
      const updates = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim()
      };
      if (file) {
        const image = await uploadImage(file, {
          folder: `users/${profile._id}`,
          onProgress: setProgress
        });
        setProgress(100);
        updates.image = image.imageUrl;
        updates.imageFileId = image.imageFileId;
      } else if (removeImage) {
        updates.image = null;
        updates.imageFileId = null;
      }

      const { data } = await api.put('/users/me', updates);
      setProfile(data);
      updateUser(data);
      clearPreview();
      setFile(null);
      setRemoveImage(false);
      setEditing(false);
      await alert.success('Profile updated', 'Your account information has been saved.');
    } catch (requestError) {
      alert.error('Could not update profile', requestError.response?.data?.message || requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const currentProfile = profile || user;
  const displayedImage = previewUrl || (removeImage ? '' : currentProfile?.image);

  return <div>
    <PageTitle title="My Profile" description="Manage your personal information and profile photo."/>
    {loading && !profile ? <ProfileLoading/> : error && !profile
      ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        <p>{error}</p>
        <button type="button" onClick={retry} className="mt-3 inline-flex items-center gap-2 font-semibold underline"><RefreshCw size={15}/>Try again</button>
      </div>
      : <div className="space-y-5">
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="relative w-fit">
              <UserAvatar key={displayedImage || 'default'} user={{ ...currentProfile, image: displayedImage }} size="h-24 w-24 sm:h-28 sm:w-28" iconSize={38}/>
              <span className="absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-white bg-emerald-500" aria-label="Account active"/>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-bold tracking-tight text-slate-800 sm:text-2xl">{currentProfile?.name}</h2>
                <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{roleNames[currentProfile?.role] || currentProfile?.role}</span>
              </div>
              <p className="mt-1 break-all text-sm text-slate-500">{currentProfile?.email}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} className="sr-only"/>
                <button type="button" onClick={() => fileInput.current?.click()} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60">
                  <Camera size={16}/>{currentProfile?.image || file ? 'Change photo' : 'Upload photo'}
                </button>
                <button type="button" onClick={startEditing} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50">
                  <UserRound size={16}/>Edit profile
                </button>
                {(currentProfile?.image || file) && !removeImage && <button type="button" onClick={() => { clearPreview(); setFile(null); setRemoveImage(true); setEditing(true); }} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60">
                  <Trash2 size={15}/>Remove photo
                </button>}
              </div>
              {file && <p className="mt-2 text-xs text-slate-500">Preview selected. Save changes to upload it.</p>}
              {saving && file && <div className="mt-3 max-w-xs">
                <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Uploading photo</span><span>{progress}%</span></div>
                <div role="progressbar" aria-label="Photo upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-indigo-600 transition-[width]" style={{ width: `${progress}%` }}/>
                </div>
              </div>}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-semibold text-slate-800">Personal information</h2><p className="mt-1 text-sm text-slate-500">Your account details and contact information.</p></div>
            {!editing && <button type="button" onClick={startEditing} className="text-sm font-semibold text-indigo-600 hover:underline">Edit details</button>}
          </div>
          {editing ? <form onSubmit={saveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Full name</span><input autoComplete="name" value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} maxLength={100} required className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm"/></label>
              <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Email address</span><input type="email" autoComplete="email" value={form.email} onChange={event => setForm(current => ({ ...current, email: event.target.value }))} maxLength={254} required className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm"/></label>
              <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Phone number</span><input type="tel" autoComplete="tel" value={form.phone} onChange={event => setForm(current => ({ ...current, phone: event.target.value }))} maxLength={32} className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm"/></label>
              <div><span className="mb-1.5 block text-sm font-medium text-slate-700">Role</span><div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-600">{roleNames[currentProfile?.role] || currentProfile?.role}</div><p className="mt-1 text-xs text-slate-500">Only an administrator can change account roles.</p></div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
              <button type="button" onClick={cancelEditing} disabled={saving} className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">Cancel</button>
              <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">
                {saving ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"/>Saving…</> : <><Check size={16}/>Save changes</>}
              </button>
            </div>
          </form> : <div className="grid gap-x-8 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-y-0">
            <div className="divide-y divide-slate-200">
              <InfoItem icon={UserRound} label="Full name" value={currentProfile?.name}/>
              <InfoItem icon={Mail} label="Email address" value={currentProfile?.email}/>
            </div>
            <div className="divide-y divide-slate-200">
              <InfoItem icon={Phone} label="Phone number" value={currentProfile?.phone}/>
              <InfoItem icon={ShieldCheck} label="Role" value={roleNames[currentProfile?.role] || currentProfile?.role}/>
              <InfoItem icon={CalendarDays} label="Account created" value={currentProfile?.createdAt ? new Date(currentProfile.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}/>
            </div>
          </div>}
        </section>
      </div>}
  </div>;
}

export function AccountSettingsPage() {
  const { profile, loading, error, retry } = useAccountProfile();
  const { theme, toggleTheme } = useTheme();
  const { logout } = useAuth();
  const navigate = useNavigate();

  const signOut = async () => {
    const result = await alert.logout();
    if (result.isConfirmed) {
      logout();
      navigate('/login', { replace: true });
    }
  };

  return <div>
    <PageTitle title="Account settings" description="Manage your preferences and account security."/>
    {loading && !profile ? <ProfileLoading/> : error && !profile
      ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"><p>{error}</p><button type="button" onClick={retry} className="mt-3 font-semibold underline">Try again</button></div>
      : <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">{theme === 'dark' ? <Moon size={19}/> : <Sun size={19}/>}</span>
              <div className="min-w-0 flex-1"><h2 className="font-semibold text-slate-800">Appearance</h2><p className="mt-1 text-sm text-slate-500">Choose the theme used across your StockFlow workspace.</p></div>
              <button type="button" role="switch" aria-checked={theme === 'dark'} aria-label="Dark theme" onClick={toggleTheme} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${theme === 'dark' ? 'bg-indigo-600' : 'bg-slate-300'}`}>
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${theme === 'dark' ? 'translate-x-6' : 'translate-x-1'}`}/>
              </button>
            </div>
            <p className="mt-4 text-xs font-medium text-slate-500">Currently using {theme === 'dark' ? 'dark' : 'light'} mode. Your preference is saved automatically.</p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><UserRound size={19}/></span>
              <div className="min-w-0 flex-1"><h2 className="font-semibold text-slate-800">Profile information</h2><p className="mt-1 text-sm text-slate-500">Update your name, email, phone number, and profile photo.</p></div>
              <Link to="/profile" aria-label="Edit profile information" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-indigo-600 hover:bg-indigo-50"><ArrowRight size={18}/></Link>
            </div>
            {profile && <div className="mt-4 flex items-center gap-3 border-t border-slate-200 pt-4">
              <UserAvatar key={profile.image || 'default'} user={profile}/>
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{profile.name}</p><p className="truncate text-xs text-slate-500">{profile.email}</p></div>
              <span className="ml-auto rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">{roleNames[profile.role] || profile.role}</span>
            </div>}
            {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><KeyRound size={19}/></span>
              <div className="min-w-0 flex-1"><h2 className="font-semibold text-slate-800">Password and security</h2><p className="mt-1 text-sm text-slate-500">Change your password using your current credentials.</p></div>
              <Link to="/settings/password" aria-label="Change password" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-indigo-600 hover:bg-indigo-50"><ArrowRight size={18}/></Link>
            </div>
            <Link to="/settings/password" className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Change password<ArrowRight size={15}/></Link>
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Settings2 size={19}/></span><div><h2 className="font-semibold text-slate-800">Account information</h2><p className="mt-1 text-sm text-slate-500">Your access and account details.</p></div></div>
            <dl className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
              <div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-slate-500">Role</dt><dd className="text-right font-semibold text-slate-800">{profile ? roleNames[profile.role] || profile.role : '—'}</dd></div>
              <div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-slate-500">Account created</dt><dd className="text-right font-semibold text-slate-800">{profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString() : '—'}</dd></div>
              <div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-slate-500">Account status</dt><dd className="inline-flex items-center gap-1.5 text-right font-semibold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500"/>Active</dd></div>
            </dl>
          </section>
          <section className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-semibold text-slate-800">Sign out</h2>
            <p className="mt-1 text-sm text-slate-500">End this session on the current device.</p>
            <button type="button" onClick={signOut} className="mt-4 h-10 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50">Sign out of StockFlow</button>
          </section>
        </div>
      </div>}
  </div>;
}

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [visible, setVisible] = useState({});
  const [saving, setSaving] = useState(false);

  const setField = (field, value) => setForm(current => ({ ...current, [field]: value }));
  const submit = async event => {
    event.preventDefault();
    if (form.newPassword !== form.confirmPassword) {
      alert.error('Passwords do not match', 'Enter the same new password in both fields.');
      return;
    }
    if (form.newPassword === form.currentPassword) {
      alert.error('Choose a new password', 'Your new password must be different from the current password.');
      return;
    }

    setSaving(true);
    try {
      await api.put('/users/me/password', form);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await alert.success('Password changed', 'Your new password is now active.');
      navigate('/settings');
    } catch (requestError) {
      alert.error('Could not change password', requestError.response?.data?.message || requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const passwordFields = [
    ['currentPassword', 'Current password', 'current-password'],
    ['newPassword', 'New password', 'new-password'],
    ['confirmPassword', 'Confirm new password', 'new-password']
  ];

  return <div className="max-w-3xl">
    <PageTitle eyebrow="ACCOUNT SECURITY" title="Change password" description="Verify your current password before choosing a new one." action={<Link to="/settings" className="text-sm font-semibold text-indigo-600 hover:underline">Account settings</Link>}/>
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-5 flex items-start gap-3 rounded-xl bg-indigo-50 p-4 text-sm text-indigo-800">
        <ShieldCheck size={19} className="mt-0.5 shrink-0"/>
        <p>Passwords are securely hashed on the server. Your current password is required to authorize this change.</p>
      </div>
      <div className="space-y-4">
        {passwordFields.map(([field, label, autoComplete]) => <label key={field} className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
          <span className="relative block">
            <input type={visible[field] ? 'text' : 'password'} autoComplete={autoComplete} value={form[field]} onChange={event => setField(field, event.target.value)} minLength={field === 'currentPassword' ? undefined : 6} maxLength={128} required className="h-11 w-full rounded-xl border border-slate-200 px-3.5 pr-12 text-sm"/>
            <button type="button" aria-label={`${visible[field] ? 'Hide' : 'Show'} ${label.toLowerCase()}`} onClick={() => setVisible(current => ({ ...current, [field]: !current[field] }))} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-500 hover:text-slate-800">{visible[field] ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
          </span>
        </label>)}
      </div>
      <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4">
        <Link to="/settings" className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</Link>
        <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">
          {saving ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"/>Updating…</> : <><KeyRound size={16}/>Update password</>}
        </button>
      </div>
    </form>
  </div>;
}
