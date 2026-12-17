import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import Layout from './components/Layout';
import DataTable from './components/DataTable';
import Modal from './components/Modal';
import ProductImage from './components/ProductImage';
import { useGsapDropdown } from './hooks/useGsapDropdown';
import api from './services/api';
import { alert } from './utils/alerts';
import uploadImage from './utils/uploadImage';
import { getStockStatus, getStockStatusClass, STOCK_STATUSES } from './utils/stockStatus';
import { ArrowRight, Boxes, Eye, EyeOff, Filter, MoreHorizontal, Moon, PackageCheck, Plus, Search, ShieldCheck, Sun, Trash2, Truck, Warehouse } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const LowStockPage = lazy(() => import('./pages/AdvancedPages').then(module => ({ default: module.LowStockPage })));
const TransfersPage = lazy(() => import('./pages/AdvancedPages').then(module => ({ default: module.TransfersPage })));
const ReportsPage = lazy(() => import('./pages/AdvancedPages').then(module => ({ default: module.ReportsPage })));
const ActivityPage = lazy(() => import('./pages/AdvancedPages').then(module => ({ default: module.ActivityPage })));
const NotificationsPage = lazy(() => import('./pages/AdvancedPages').then(module => ({ default: module.NotificationsPage })));
const ExpiryPage = lazy(() => import('./pages/AdvancedPages').then(module => ({ default: module.ExpiryPage })));
const ProductLookupPage = lazy(() => import('./pages/AdvancedPages').then(module => ({ default: module.ProductLookupPage })));
const PurchaseOrdersPage = lazy(() => import('./pages/OperationsPages').then(module => ({ default: module.PurchaseOrdersPage })));
const StockAuditsPage = lazy(() => import('./pages/OperationsPages').then(module => ({ default: module.StockAuditsPage })));
const DemandForecastPage = lazy(() => import('./pages/OperationsPages').then(module => ({ default: module.DemandForecastPage })));
const ProfilePage = lazy(() => import('./pages/AccountPages').then(module => ({ default: module.ProfilePage })));
const AccountSettingsPage = lazy(() => import('./pages/AccountPages').then(module => ({ default: module.AccountSettingsPage })));
const ChangePasswordPage = lazy(() => import('./pages/AccountPages').then(module => ({ default: module.ChangePasswordPage })));
const SupplierRequestsPage = lazy(() => import('./pages/SupplierPages').then(module => ({ default: module.SupplierRequestsPage })));
const CreateSupplyRequestPage = lazy(() => import('./pages/SupplierPages').then(module => ({ default: module.CreateSupplyRequestPage })));
const SupplierDeliveriesPage = lazy(() => import('./pages/SupplierPages').then(module => ({ default: module.SupplierDeliveriesPage })));
const SupplierProductsPage = lazy(() => import('./pages/SupplierPages').then(module => ({ default: module.SupplierProductsPage })));
const SupplierHistoryPage = lazy(() => import('./pages/SupplierPages').then(module => ({ default: module.SupplierHistoryPage })));
const SupplierProfilePage = lazy(() => import('./pages/SupplierPages').then(module => ({ default: module.SupplierProfilePage })));
const WarehouseReceiptsPage = lazy(() => import('./pages/SupplierPages').then(module => ({ default: module.WarehouseReceiptsPage })));
const WarehouseManagersPage = lazy(() => import('./pages/WarehouseManagersPage'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const PRODUCT_PAGE_SIZE = 10;

function Protected({ children, roles }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    const home = { superAdmin:'/admin', warehouseManager:'/warehouse', supplier:'/supplier', salesRepresentative:'/sales' };
    return <Navigate to={home[user.role] || '/login'} replace />;
  }
  return <Layout><Suspense fallback={<div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading page…</div>}>{children}</Suspense></Layout>;
}

function AuthPage({ register = false }) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '', role: 'salesRepresentative', city: '', address: '', experience: '' });
  const [submitting, setSubmitting] = useState(false);
  const [showPassword,setShowPassword]=useState(false);
  const [showConfirmation,setShowConfirmation]=useState(false);
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const submit = async e => {
    e.preventDefault();
    if(register&&form.password!==form.confirmPassword){
      alert.error('Passwords do not match','Enter the same password in both fields.');
      return;
    }
    setSubmitting(true);
    try {
      const path = register ? '/auth/register' : '/auth/login';
      const { data } = await api.post(path, form);
      if (register && form.role === 'warehouseManager') {
        await alert.success('Application submitted', data.message || 'Your Warehouse Manager application has been submitted. Please wait for Super Admin approval.');
        navigate('/login');
        return;
      }
      if (register && !['supplier', 'salesRepresentative'].includes(data.user.role)) {
        alert.error('Registration rejected', 'Public registration does not allow Super Admin accounts.');
        return;
      }
      login(data.token, data.user);
      await alert.success(register ? 'Registration successful' : 'Welcome back');
      const home = { superAdmin:'/admin', warehouseManager:'/warehouse', supplier:'/supplier', salesRepresentative:'/sales' };
      navigate(home[data.user.role] || '/login');
    } catch (error) {
      const message = error.response?.data?.message
        || (error.code === 'ERR_NETWORK' ? 'The server is unreachable. Start the backend on port 5000.' : 'Authentication failed');
      alert.error('Authentication failed', message);
    } finally {
      setSubmitting(false);
    }
  };
  const passwordStrength=register
    ? Math.min(4,[form.password.length>=8,/[A-Z]/.test(form.password),/[0-9]/.test(form.password),/[^A-Za-z0-9]/.test(form.password)].filter(Boolean).length)
    : 0;
  const strengthLabels=['Enter a password','Weak','Fair','Good','Strong'];
  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[minmax(0,0.92fr)_minmax(480px,1.08fr)]">
      <aside className="relative flex min-h-[230px] flex-col justify-between overflow-hidden bg-slate-900 px-6 py-6 text-white sm:px-10 sm:py-8 lg:min-h-screen lg:px-12 xl:px-16">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-36 h-[460px] w-[460px] rounded-full border border-white/10"/>
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-16 h-[320px] w-[320px] rounded-full border border-teal-300/15"/>
        <div className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-600 text-white"><Boxes size={22}/></span>
          <span><span className="block text-lg font-bold tracking-tight">StockFlow</span><span className="mt-0.5 block text-[10px] font-semibold tracking-[0.18em] text-slate-300">INVENTORY OPERATIONS</span></span>
        </div>
        <div className="relative mx-auto mt-8 w-full max-w-xl lg:my-auto lg:py-10">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold tracking-wide text-slate-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/> WORKSPACE CONTROL CENTER</div>
          <h1 className="max-w-lg text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Manage Your Inventory<br className="hidden sm:block"/> <span className="text-emerald-300">Smarter.</span></h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-slate-300">Bring stock, warehouses and daily operations together in one clear, reliable workspace.</p>
          <div className="mt-7 hidden overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-xl sm:block">
            <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 text-sm font-semibold"><Warehouse size={17} className="text-emerald-300"/>Warehouse operations</div><span className="rounded-full bg-emerald-300/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">INVENTORY IN SYNC</span></div>
            <svg viewBox="0 0 520 150" role="img" aria-label="Warehouse inventory illustration" className="h-auto w-full text-emerald-200">
              <path d="M22 130h476M56 130V60l102-44 103 44v70M76 130V74h164v56M103 130V94h34v36m47 0V94h34v36M261 130V46l105-34 105 34v84M285 130V62h162v68M309 130V91h35v39m49 0V91h35v39" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3"/>
              <path d="M60 60h194M264 46h203M101 75h35m47 0h35m72-13h35m46 0h35" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" opacity=".55"/>
              <circle cx="158" cy="21" r="4" fill="currentColor"/><circle cx="366" cy="14" r="4" fill="currentColor"/>
            </svg>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[[PackageCheck,'Accurate stock'],[Warehouse,'Warehouse visibility'],[Truck,'Smooth fulfilment']].map(([Icon,label])=><div key={label} className="flex items-center gap-2 text-xs font-medium text-slate-200"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-emerald-200"><Icon size={16}/></span>{label}</div>)}
          </div>
        </div>
        <p className="relative mt-6 text-xs text-slate-400">Secure inventory management for modern teams.</p>
      </aside>
      <main className="grid min-h-[calc(100vh-230px)] place-items-center px-5 py-8 sm:px-8 lg:min-h-screen lg:px-12">
        <form onSubmit={submit} className="w-full max-w-[480px] space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
          <div className="flex items-center justify-between">
            <div><p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-indigo-600">{register?'YOUR STOCKFLOW ACCOUNT':'SECURE WORKSPACE ACCESS'}</p><h2 className="text-2xl font-bold tracking-tight text-slate-800">{register?'Create account':'Welcome back'}</h2><p className="mt-1 text-sm text-slate-500">{register?'Create your account to get started.':'Sign in to continue to your workspace.'}</p></div>
            <button type="button" aria-label={`Switch to ${theme==='dark'?'light':'dark'} mode`} onClick={toggleTheme} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-indigo-50 hover:text-indigo-600">{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
          </div>
          {register&&<Input label="Full name" value={form.name} onChange={v=>setForm({...form,name:v})} autoComplete="name" required maxLength={100}/>}
          <Input label="Email address" type="email" value={form.email} onChange={v=>setForm({...form,email:v})} autoComplete="email" required/>
          {register&&<Select label="Account type" value={form.role} onChange={v=>setForm({...form,role:v})} options={[['supplier','Supplier'],['salesRepresentative','Sales Representative'],['warehouseManager','Warehouse Manager']]}/>}
          {register&&form.role==='warehouseManager'&&<Input label="City" value={form.city} onChange={v=>setForm({...form,city:v})} autoComplete="address-level2" required maxLength={100}/>}
          {register&&form.role==='warehouseManager'&&<label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Complete address</span><textarea value={form.address} onChange={e=>setForm({...form,address:e.target.value})} autoComplete="street-address" rows="3" maxLength={500} required className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none transition focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100/70"/></label>}
          {register&&form.role==='warehouseManager'&&<Input label="Experience (optional)" value={form.experience} onChange={v=>setForm({...form,experience:v})} maxLength={1000}/>}
          {register&&<Input label="Phone number" type="tel" value={form.phone} onChange={v=>setForm({...form,phone:v})} autoComplete="tel" required maxLength={32}/>}
          <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Password</span><span className="relative block"><input type={showPassword?'text':'password'} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} autoComplete={register?'new-password':'current-password'} minLength={register?6:undefined} required className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 pr-12 text-sm outline-none transition focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100/70"/><button type="button" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword(value=>!value)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-500 hover:text-slate-800">{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>
          {register&&<div className="space-y-2"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-500">Password strength</span><span className="text-xs font-semibold text-slate-600">{strengthLabels[passwordStrength]}</span></div><div className="grid grid-cols-4 gap-1"><span className={`h-1 rounded-full ${passwordStrength>=1?'bg-emerald-500':'bg-slate-200'}`}/><span className={`h-1 rounded-full ${passwordStrength>=2?'bg-emerald-500':'bg-slate-200'}`}/><span className={`h-1 rounded-full ${passwordStrength>=3?'bg-emerald-500':'bg-slate-200'}`}/><span className={`h-1 rounded-full ${passwordStrength>=4?'bg-emerald-500':'bg-slate-200'}`}/></div></div>}
          {register&&<label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Confirm password</span><span className="relative block"><input type={showConfirmation?'text':'password'} value={form.confirmPassword} onChange={e=>setForm({...form,confirmPassword:e.target.value})} autoComplete="new-password" minLength={6} required className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 pr-12 text-sm outline-none transition focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100/70"/><button type="button" aria-label={showConfirmation?'Hide confirmation password':'Show confirmation password'} onClick={()=>setShowConfirmation(value=>!value)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-500 hover:text-slate-800">{showConfirmation?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>}
          <button disabled={submitting} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 hover:shadow-md disabled:cursor-wait disabled:opacity-60">{submitting?<><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"/>{register?'Creating account…':'Signing in…'}</>:<>{register?'Create account':'Sign in'}<ArrowRight size={17}/></>}</button>
          <p className="text-center text-sm text-slate-500">{register?'Already have an account?':'New to StockFlow?'} <button type="button" onClick={()=>navigate(register?'/login':'/register')} className="font-semibold text-indigo-600 hover:underline">{register?'Sign in':'Create account'}</button></p>
          <p className="flex items-center justify-center gap-1.5 border-t border-slate-100 pt-4 text-xs text-slate-500"><ShieldCheck size={14} className="text-emerald-600"/>Your account details are protected.</p>
        </form>
      </main>
    </div>
  );
}

function Input({ label, value, onChange, type='text', ...props }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span><input type={type} value={value} onChange={e => onChange(e.target.value)} className="h-11 w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none transition focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100/70" {...props}/></label>;
}
function Select({ label, value, onChange, options }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</span><select value={value} onChange={e => onChange(e.target.value)} className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm">{options.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}
function PageHeader({ title, subtitle, action }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-indigo-600">STOCKFLOW</p><h1 className="text-2xl font-bold tracking-tight text-slate-800 md:text-[28px]">{title}</h1>{subtitle && <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>}</div>{action}</div>;
}
function Table({ columns, rows, empty, page, pages, total, onPageChange, pageSize }) {
  return <DataTable columns={columns} rows={rows} empty={empty} page={page} pages={pages} total={total} onPageChange={onPageChange} pageSize={pageSize}/>;
}

function ProductActions({ productName, onDetails, onDelete, deleting, canDelete }) {
  const [open,setOpen]=useState(false);
  const menuRef=useGsapDropdown(open);
  useEffect(()=>{
    if(!open)return undefined;
    const closeOutside=event=>{if(!menuRef.current?.parentElement?.contains(event.target))setOpen(false)};
    const closeEscape=event=>{if(event.key==='Escape')setOpen(false)};
    document.addEventListener('mousedown',closeOutside);
    document.addEventListener('keydown',closeEscape);
    return ()=>{document.removeEventListener('mousedown',closeOutside);document.removeEventListener('keydown',closeEscape)};
  },[open,menuRef]);
  return <div className="relative flex justify-end">
    <button type="button" aria-label={`Actions for ${productName}`} aria-expanded={open} onClick={()=>setOpen(value=>!value)} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"><MoreHorizontal size={18}/></button>
    {open&&<div ref={menuRef} role="menu" className="absolute right-0 top-10 z-20 min-w-36 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
      <button type="button" role="menuitem" onClick={()=>{setOpen(false);onDetails()}} className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100">View details</button>
      {canDelete&&<button type="button" role="menuitem" disabled={deleting} onClick={()=>{setOpen(false);onDelete()}} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50"><Trash2 size={15}/>{deleting?'Deleting…':'Delete product'}</button>}
    </div>}
  </div>;
}

function AdminUsers() {
  const [users,setUsers]=useState([]);
  const [open,setOpen]=useState(false);
  const [editOpen,setEditOpen]=useState(false);
  const [editing,setEditing]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [deletingId,setDeletingId]=useState('');
  const [search,setSearch]=useState('');
  const [roleFilter,setRoleFilter]=useState('');
  const [form,setForm]=useState({name:'',email:'',password:'',phone:'',role:'salesRepresentative'});

  const load=async()=>{
    setLoading(true);
    setError('');
    try {
      const {data}=await api.get('/users');
      if (!Array.isArray(data)) throw new Error('Unexpected response from the users API.');
      setUsers(data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Could not load users.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(()=>{ load(); },[]);

  const submit=async e=>{
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/users',form);
      setOpen(false);
      setForm({name:'',email:'',password:'',phone:'',role:'salesRepresentative'});
      await load();
      alert.success('User created');
    } catch(requestError) {
      alert.error('Could not create user',requestError.response?.data?.message || requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const remove=async id=>{
    const result=await alert.remove();
    if(!result.isConfirmed) return;
    setDeletingId(id);
    try {
      await api.delete(`/users/${id}`);
      setUsers(current=>current.filter(user=>user._id!==id));
      alert.success('User deleted');
    } catch(requestError) {
      alert.error('Could not delete user',requestError.response?.data?.message || requestError.message);
    } finally {
      setDeletingId('');
    }
  };

  const startEdit = user => {
    setEditing({ _id:user._id, name:user.name, email:user.email, phone:user.phone || '', role:user.role, isActive:user.isActive !== false, password:'' });
    setEditOpen(true);
  };

  const updateUser = async event => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: editing.name.trim(),
        email: editing.email.trim(),
        phone: editing.phone.trim(),
        role: editing.role,
        isActive: editing.isActive
      };
      if (editing.password) payload.password = editing.password;
      await api.put(`/users/${editing._id}`, payload);
      setEditOpen(false);
      setEditing(null);
      await load();
      alert.success('User updated');
    } catch(requestError) {
      alert.error('Could not update user',requestError.response?.data?.message || requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async user => {
    const activate=user.isActive===false;
    const confirmation=await alert.confirm(activate?'Activate this account?':'Deactivate this account?',activate?'The user will be able to sign in again.':'The user will no longer be able to sign in.',{confirmText:activate?'Activate':'Deactivate',danger:!activate});
    if(!confirmation.isConfirmed)return;
    try {
      await api.put(`/users/${user._id}`, { isActive: !user.isActive });
      await load();
      alert.success(activate ? 'User activated' : 'User deactivated');
    } catch(requestError) {
      alert.error('Could not update account status',requestError.response?.data?.message || requestError.message);
    }
  };

  const visibleUsers = users.filter(user =>
    (!roleFilter || user.role === roleFilter)
    && (!search.trim() || `${user.name} ${user.email}`.toLowerCase().includes(search.trim().toLowerCase()))
  );

  return <>
    <PageHeader title="Users" subtitle="Create and manage system users" action={<button onClick={()=>setOpen(true)} className="h-10 px-4 rounded-lg bg-emerald-600 text-white flex items-center gap-2"><Plus size={17}/>Add user</button>}/>
    <div className="mb-4 flex flex-wrap gap-3">
      <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3"><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search name or email" className="w-52 bg-transparent text-sm outline-none"/></label>
      <select value={roleFilter} onChange={event=>setRoleFilter(event.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
        <option value="">All roles</option>
        <option value="superAdmin">Super Admin</option>
        <option value="warehouseManager">Warehouse Manager</option>
        <option value="supplier">Supplier</option>
        <option value="salesRepresentative">Sales Representative</option>
      </select>
    </div>
    {loading ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading users…</div>
      : error ? <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"><p>{error}</p><button onClick={load} className="mt-3 font-semibold underline">Try again</button></div>
      : <Table columns={['Name','Email','Role','Warehouses','Phone','Status','']} rows={visibleUsers.map(user=>({cells:[
        user.name,user.email,({superAdmin:'Super Admin',warehouseManager:'Warehouse Manager',supplier:'Supplier',salesRepresentative:'Sales Representative'})[user.role]||user.role,
        user.assignedWarehouses?.map(warehouse=>warehouse.name).join(', ')||'-',user.phone||'-',
        <span key={`${user._id}-status`} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${user.applicationStatus==='pending'?'bg-amber-100 text-amber-800':user.applicationStatus==='rejected'||user.isActive===false?'bg-red-100 text-red-700':user.role==='warehouseManager'&&!user.assignedWarehouses?.length?'bg-amber-100 text-amber-800':'bg-emerald-100 text-emerald-700'}`}>{user.applicationStatus==='pending'?'Pending approval':user.applicationStatus==='rejected'?'Rejected':user.isActive===false?'Inactive':user.role==='warehouseManager'&&!user.assignedWarehouses?.length?'Unassigned':'Active'}</span>,
        <div key={`${user._id}-actions`} className="flex justify-end gap-2">
          {user.role==='superAdmin'?<span className="text-xs text-slate-500">Protected</span>:<>
            {user.role==='warehouseManager'
              ? <Link to="/admin/warehouse-managers" className="text-sm font-semibold text-indigo-600">Manage</Link>
              : <><button onClick={()=>startEdit(user)} className="text-sm font-semibold text-indigo-600">Edit</button><button onClick={()=>toggleActive(user)} className="text-sm font-semibold text-amber-700">{user.isActive===false?'Activate':'Deactivate'}</button></>}
            <button onClick={()=>remove(user._id)} disabled={deletingId===user._id} title="Delete user" className="text-red-600 disabled:opacity-50"><Trash2 size={16}/></button>
          </>}
        </div>
      ]}))} empty="No matching users."/>}
    <Modal open={open} title="Create user" onClose={()=>setOpen(false)}><form onSubmit={submit} className="space-y-3"><Input label="Name" value={form.name} onChange={v=>setForm({...form,name:v})} required/><Input label="Email" type="email" value={form.email} onChange={v=>setForm({...form,email:v})} required/><Input label="Password" type="password" value={form.password} onChange={v=>setForm({...form,password:v})} minLength={6} required/><Input label="Phone" value={form.phone} onChange={v=>setForm({...form,phone:v})}/><Select label="Role" value={form.role} onChange={v=>setForm({...form,role:v})} options={ [['supplier','Supplier'],['salesRepresentative','Sales Representative']]}/><button disabled={saving} className="w-full h-10 rounded-lg bg-emerald-600 text-white disabled:opacity-60">{saving?'Creating…':'Create user'}</button></form></Modal>
    <Modal open={editOpen} title="Edit user" onClose={()=>setEditOpen(false)}>{editing&&<form onSubmit={updateUser} className="space-y-3"><Input label="Name" value={editing.name} onChange={v=>setEditing({...editing,name:v})} required/><Input label="Email" type="email" value={editing.email} onChange={v=>setEditing({...editing,email:v})} required/><Input label="Phone" value={editing.phone} onChange={v=>setEditing({...editing,phone:v})}/><Select label="Role" value={editing.role} onChange={v=>setEditing({...editing,role:v})} options={ [['supplier','Supplier'],['salesRepresentative','Sales Representative']]}/><Input label="Reset password (optional)" type="password" value={editing.password} onChange={v=>setEditing({...editing,password:v})} minLength={6}/><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.isActive} onChange={event=>setEditing({...editing,isActive:event.target.checked})}/>Account active</label><button disabled={saving} className="w-full h-10 rounded-lg bg-emerald-600 text-white disabled:opacity-60">{saving?'Saving…':'Save changes'}</button></form>}</Modal>
  </>;
}

function AdminProducts() {
  const {user}=useAuth();
  const [items,setItems]=useState([]); const [suppliers,setSuppliers]=useState([]); const [categories,setCategories]=useState([]); const [stock,setStock]=useState([]);
  const [pagination,setPagination]=useState({page:1,pages:1,total:0});
  const [search,setSearch]=useState(''); const [query,setQuery]=useState(''); const [category,setCategory]=useState('');
  const [stockError,setStockError]=useState(''); const [stockLoading,setStockLoading]=useState(true);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(true); const [error,setError]=useState('');
  const [selectedProduct,setSelectedProduct]=useState(null); const [detailsLoading,setDetailsLoading]=useState(false);
  const [deletingId,setDeletingId]=useState('');
  const [form,setForm]=useState({name:'',description:'',sku:'',category:'',price:'',lowStockLimit:'5',supplier:'',trackExpiry:false});
  const [file,setFile]=useState(null);
  const [filePreview,setFilePreview]=useState('');
  const searchTimer=useRef(null);
  useEffect(()=>{
    if(!file) { setFilePreview(''); return undefined; }
    const previewUrl=URL.createObjectURL(file);
    setFilePreview(previewUrl);
    return ()=>URL.revokeObjectURL(previewUrl);
  },[file]);
  useEffect(()=>()=>window.clearTimeout(searchTimer.current),[]);
  const load=useCallback(async(page=pagination.page,searchQuery=query,categoryFilter=category)=>{
    setLoading(true); setError('');
    try {
      const productResponse=await api.get('/products',{params:{page,limit:PRODUCT_PAGE_SIZE,search:searchQuery||undefined,category:categoryFilter||undefined}});
      if (!Array.isArray(productResponse.data?.items)) throw new Error('Unexpected response from the products API.');
      setItems(productResponse.data.items);
      setPagination({page:productResponse.data.page,pages:productResponse.data.pages,total:productResponse.data.total});
    } catch(requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Could not load products.');
    } finally {
      setLoading(false);
    }
  },[category,pagination.page,query]);
  useEffect(()=>{load(pagination.page,query,category)},[load,pagination.page,query,category]);
  useEffect(()=>{
    api.get('/products',{params:{limit:100}})
      .then(({data})=>{
        if(!Array.isArray(data?.items)) throw new Error('Unexpected response from the products API.');
        setCategories([...new Set(data.items.map(item=>item.category).filter(Boolean))].sort());
      })
      .catch(requestError=>alert.error('Could not load product categories',requestError.response?.data?.message||requestError.message));
    if(user.role==='superAdmin') {
      api.get('/users')
        .then(({data})=>{
          if(!Array.isArray(data)) throw new Error('Unexpected response from the users API.');
          setSuppliers(data.filter(item=>item.role==='supplier'));
        })
        .catch(requestError=>alert.error('Could not load suppliers',requestError.response?.data?.message||requestError.message));
    }
    api.get('/stock')
      .then(({data})=>{setStock(data);setStockError('')})
      .catch(requestError=>setStockError(requestError.response?.data?.message||requestError.message||'Inventory status is unavailable.'))
      .finally(()=>setStockLoading(false));
  },[user.role]);
  const submit=async e=>{
    e.preventDefault();
    try {
      const image=await uploadImage(file);
      const payload={...form,price:Number(form.price),minimumStock:Number(form.lowStockLimit),supplier:form.supplier||undefined,...(image||{})};
      const {data}=await api.post('/products',payload);
      setItems(current=>[data,...current]);
      setOpen(false);
      setForm({name:'',description:'',sku:'',category:'',price:'',lowStockLimit:'5',supplier:'',trackExpiry:false});
      setFile(null);
      setSearch(''); setQuery(''); setCategory('');
      setPagination(current=>({...current,page:1}));
      await load(1,'','');
      alert.success('Product created');
    } catch(requestError) {
      alert.error('Could not create product',requestError.response?.data?.message||requestError.message);
    }
  };
  const remove=async id=>{
    const result=await alert.remove();
    if(!result.isConfirmed) return;
    setDeletingId(id);
    try {
      await api.delete(`/products/${id}`);
      const nextPage=items.length===1&&pagination.page>1?pagination.page-1:pagination.page;
      if(nextPage!==pagination.page) setPagination(current=>({...current,page:nextPage}));
      else await load(nextPage,query,category);
      alert.success('Product deleted');
    } catch(requestError){alert.error('Could not delete product',requestError.response?.data?.message||requestError.message);}
    finally {setDeletingId('');}
  };
  const showDetails=async id=>{
    setDetailsLoading(true);setSelectedProduct({});
    try { const {data}=await api.get(`/products/${id}`);setSelectedProduct(data); }
    catch(requestError){setSelectedProduct(null);alert.error('Could not load product details',requestError.response?.data?.message||requestError.message);}
    finally {setDetailsLoading(false);}
  };
  const stockTotals=new Map();
  stock.forEach(item=>{
    const productId=item.product?._id||item.product;
    const total=stockTotals.get(String(productId))||{quantity:0,limitedStockThreshold:0};
    total.quantity+=Number(item.quantity||0);
    total.limitedStockThreshold=Math.max(total.limitedStockThreshold,Number(item.limitedStockThreshold??0));
    stockTotals.set(String(productId),total);
  });
  const rows=items.map(product=>{
    const totals=stockTotals.get(String(product._id))||{quantity:0,limitedStockThreshold:0};
    const quantity=totals.quantity;
    const minimumStock=Number(product.minimumStock??product.lowStockLimit??5);
    const status=stockError?'Unavailable':stockLoading?'Loading':getStockStatus(quantity,minimumStock,totals.limitedStockThreshold);
    const statusTone=stockError||stockLoading?'bg-slate-100 text-slate-600':getStockStatusClass(status);
    return {id:product._id,cells:[
      <ProductImage key={`${product._id}-image`} src={product} alt={product.name} className="h-11 w-11 rounded-xl"/>,
      <div key={`${product._id}-name`} className="min-w-40"><button onClick={()=>showDetails(product._id)} className="text-left font-semibold text-slate-800 hover:text-indigo-600">{product.name}</button><p className="mt-0.5 text-xs text-slate-500">{product.supplier?.name||'No supplier assigned'}</p></div>,
      <span key={`${product._id}-sku`} className="inline-flex rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold tracking-wide text-slate-700">{product.sku}</span>,
      product.category,
      <span key={`${product._id}-price`} className="whitespace-nowrap font-medium text-slate-800">Rs. {Number(product.price).toLocaleString()}</span>,
      <span key={`${product._id}-available`} className="whitespace-nowrap font-medium text-slate-800">{quantity.toLocaleString()}</span>,
      <span key={`${product._id}-minimum`} className="whitespace-nowrap text-slate-600">{minimumStock}</span>,
      <span key={`${product._id}-stock`} className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone}`}>{status}</span>,
      <ProductActions key={`${product._id}-actions`} productName={product.name} onDetails={()=>showDetails(product._id)} onDelete={()=>remove(product._id)} deleting={deletingId===product._id} canDelete={user.role==='superAdmin'}/>
    ]};
  });
  return <>
    <PageHeader title="Products" subtitle={`${pagination.total.toLocaleString()} products in your catalog`} action={<button onClick={()=>setOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 hover:shadow-md"><Plus size={17}/>Add product</button>}/>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-100 sm:max-w-md"><Search size={16} className="shrink-0 text-slate-400"/><input value={search} onChange={event=>{const value=event.target.value;setSearch(value);window.clearTimeout(searchTimer.current);searchTimer.current=window.setTimeout(()=>{setQuery(value.trim());setPagination(current=>({...current,page:1}))},250)}} aria-label="Search products" placeholder="Search name or SKU" className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none focus:ring-0"/></label>
      <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-500"><Filter size={15}/><select aria-label="Filter by category" value={category} onChange={event=>{setCategory(event.target.value);setPagination(current=>({...current,page:1}))}} className="max-w-40 border-0 bg-transparent pr-5 text-sm text-slate-700 outline-none"><option value="">All categories</option>{categories.map(value=><option key={value} value={value}>{value}</option>)}</select></label>
      <p className="w-full text-xs text-slate-500 sm:w-auto">{pagination.total.toLocaleString()} products</p>
    </div>
    {loading ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading products…</div>
      : error ? <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"><p>{error}</p><button onClick={()=>load()} className="mt-3 font-semibold underline">Try again</button></div>
      : <>{stockError&&<p role="status" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Inventory status could not be loaded: {stockError}</p>}<Table columns={['Image','Product','SKU','Category','Price','Available quantity','Minimum stock','Stock status','']} rows={rows} page={pagination.page} pages={pagination.pages} total={pagination.total} pageSize={PRODUCT_PAGE_SIZE} onPageChange={page=>setPagination(current=>({...current,page}))} empty="No products match these filters."/></>}
    <Modal open={open} title="Add product" onClose={()=>setOpen(false)}><form onSubmit={submit} className="grid sm:grid-cols-2 gap-3"><Input label="Name" value={form.name} onChange={v=>setForm({...form,name:v})} required/><Input label="SKU" value={form.sku} onChange={v=>setForm({...form,sku:v})} required/><Input label="Category" value={form.category} onChange={v=>setForm({...form,category:v})} required/><Input label="Price" type="number" min="0" value={form.price} onChange={v=>setForm({...form,price:v})} required/><Input label="Minimum stock" type="number" min="0" value={form.lowStockLimit} onChange={v=>setForm({...form,lowStockLimit:v})}/>{user.role==='superAdmin'&&<Select label="Supplier" value={form.supplier} onChange={v=>setForm({...form,supplier:v})} options={[['','No supplier'],...suppliers.map(s=>[s._id,s.name])]}/>}<label className="sm:col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.trackExpiry} onChange={e=>setForm({...form,trackExpiry:e.target.checked})}/>Track stock by expiry batch</label><label className="sm:col-span-2 block"><span className="block text-sm mb-1.5">Product image</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files[0]||null)} className="w-full text-sm"/>{file&&<ProductImage src={filePreview} alt="Selected product preview" className="mt-3 h-24 w-24 rounded-md"/>}</label><button className="sm:col-span-2 h-10 rounded-lg bg-emerald-600 text-white">Create product</button></form></Modal>
  </>;
}

function AdminWarehouses() {
  const [items,setItems]=useState([]); const [open,setOpen]=useState(false); const [form,setForm]=useState({name:'',city:'',address:'',capacity:''});
  const load=async()=>{const {data}=await api.get('/warehouses');setItems(data)};
  useEffect(()=>{load()},[]);
  const submit=async e=>{e.preventDefault();try{await api.post('/warehouses',{...form,location:form.address,capacity:Number(form.capacity)});setOpen(false);setForm({name:'',city:'',address:'',capacity:''});await load();alert.success('Warehouse created')}catch(e){alert.error('Could not create warehouse',e.response?.data?.message||e.message)}};
  return <><PageHeader title="Warehouses" subtitle="City, address, capacity and manager assignments" action={<button onClick={()=>setOpen(true)} className="h-10 px-4 rounded-lg bg-emerald-600 text-white flex items-center gap-2"><Plus size={17}/>Add warehouse</button>}/><Table columns={['Name','City','Address','Capacity','Manager']} rows={items.map(w=>({cells:[w.name,w.city||'—',w.address||w.location,w.capacity,w.manager?.name||'-']}))}/><Modal open={open} title="Add warehouse" onClose={()=>setOpen(false)}><form onSubmit={submit} className="space-y-3"><Input label="Name" value={form.name} onChange={v=>setForm({...form,name:v})} required/><Input label="City" value={form.city} onChange={v=>setForm({...form,city:v})} required maxLength={100}/><label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Complete address</span><textarea value={form.address} onChange={e=>setForm({...form,address:e.target.value})} rows="3" maxLength={500} required className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm outline-none focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100/70"/></label><Input label="Capacity" type="number" min="0" value={form.capacity} onChange={v=>setForm({...form,capacity:v})} required/><button className="w-full h-10 rounded-lg bg-emerald-600 text-white">Create warehouse</button></form></Modal></>;
}

function StockPages({ transactions=false }) {
  const [stock,setStock]=useState([]); const [tx,setTx]=useState([]); const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]); const [open,setOpen]=useState(''); const [form,setForm]=useState({product:'',warehouse:'',quantity:'',note:'',batchNumber:'',expiryDate:''});
  const [statusFilter,setStatusFilter]=useState('');
  const load=async()=>{const [s,p,w,t]=await Promise.all([api.get('/stock'),api.get('/products',{params:{limit:100}}),api.get('/warehouses'),api.get('/transactions')]);setStock(s.data);setProducts(p.data.items);setWarehouses(w.data);setTx(t.data)};
  useEffect(()=>{load()},[]);
  const submit=async e=>{e.preventDefault();const receiving=open==='in';const confirmation=await alert.confirm(receiving?'Confirm stock in':'Confirm stock out',`${receiving?'Add':'Remove'} ${form.quantity} units ${receiving?'to':'from'} the selected warehouse?`,{confirmText:receiving?'Add stock':'Remove stock',danger:!receiving});if(!confirmation.isConfirmed)return;try{await api.post(`/stock/${receiving?'in':'out'}`,{...form,quantity:Number(form.quantity)});setOpen('');load();alert.success(receiving?'Stock added successfully':'Stock removed successfully')}catch(e){alert.error('Stock operation failed',e.response?.data?.message||e.message)}};
  if(transactions) return <><PageHeader title="Stock transactions" subtitle="Complete stock movement history"/><Table columns={['Date','Product','Warehouse','Type','Quantity']} rows={tx.map(t=>({cells:[new Date(t.date).toLocaleString(),<div key={`${t._id}-product`} className="flex items-center gap-2"><ProductImage src={typeof t.product==='object'?t.product:null} alt={t.product?.name} className="h-10 w-10 shrink-0"/><span>{t.product?.name||'Product'}</span></div>,t.warehouse?.name,t.transactionType,t.quantity]}))}/></>;
  const selectedProduct=products.find(product=>product._id===form.product);
  const visibleStock=statusFilter?stock.filter(item=>item.stockStatus===statusFilter):stock;
  return <>
    <PageHeader title="Inventory" subtitle="Live stock by warehouse" action={<div className="flex gap-2"><button onClick={()=>setOpen('in')} className="h-10 px-4 rounded-lg bg-emerald-600 text-white">Stock in</button><button onClick={()=>setOpen('out')} className="h-10 px-4 rounded-lg border border-slate-300">Stock out</button></div>}/>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><label className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm"><Filter size={15} className="text-slate-500"/><span className="text-slate-500">Stock status</span><select aria-label="Filter inventory by stock status" value={statusFilter} onChange={event=>setStatusFilter(event.target.value)} className="bg-transparent pr-5 text-slate-700 outline-none"><option value="">All statuses</option>{STOCK_STATUSES.map(status=><option key={status} value={status}>{status}</option>)}</select></label><p className="text-xs text-slate-500">{visibleStock.length} inventory records</p></div>
    <Table columns={['Image','Product','SKU','Warehouse','Available quantity','Minimum stock','Limited stock threshold','Stock status']} rows={visibleStock.map(s=>({cells:[<ProductImage key={`${s._id}-image`} src={s.product} alt={s.product?.name} className="h-11 w-11"/>,s.product?.name,s.product?.sku,s.warehouse?.name,s.availableQuantity,s.minimumStock,s.limitedStockThreshold,<span key={`${s._id}-stock-status`} className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${getStockStatusClass(s.stockStatus)}`}>{s.stockStatus}</span>]}))}/>
    <Modal open={!!open} title={open==='in'?'Add received stock':'Remove stock'} onClose={()=>setOpen('')}>
      <form onSubmit={submit} className="space-y-3">
        <Select label="Product" value={form.product} onChange={v=>setForm({...form,product:v})} options={[[ '', 'Select product'],...products.map(p=>[p._id,p.name])]}/>
        {selectedProduct&&<div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><ProductImage src={selectedProduct} alt={selectedProduct.name} className="h-12 w-12 shrink-0"/><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{selectedProduct.name}</p><p className="mt-0.5 truncate text-xs text-slate-500">SKU {selectedProduct.sku||'—'} · {selectedProduct.category||'Uncategorized'}</p></div></div>}
        <Select label="Warehouse" value={form.warehouse} onChange={v=>setForm({...form,warehouse:v})} options={[['','Select warehouse'],...warehouses.map(w=>[w._id,w.name])]}/>
        <Input label="Quantity" type="number" min="1" value={form.quantity} onChange={v=>setForm({...form,quantity:v})} required/>
        {open==='in'&&selectedProduct?.trackExpiry&&<><Input label="Batch / lot number" value={form.batchNumber} onChange={v=>setForm({...form,batchNumber:v})} required/><Input label="Expiry date" type="date" value={form.expiryDate} onChange={v=>setForm({...form,expiryDate:v})} required/></>}
        <Input label="Note" value={form.note} onChange={v=>setForm({...form,note:v})}/>
        <button className="w-full h-10 rounded-lg bg-emerald-600 text-white">Submit</button>
      </form>
    </Modal>
  </>;
}

function OrdersPage({ processOrders=false }) {
  const [orders,setOrders]=useState([]);
  const load=()=>api.get('/orders').then(r=>setOrders(r.data));
  useEffect(()=>{load()},[]);
  const process=async id=>{const confirmation=await alert.confirm('Process this order?','The order will move from pending to processing.',{confirmText:'Process order'});if(!confirmation.isConfirmed)return;try{await api.put(`/orders/${id}/status`,{status:'Processing'});load();alert.success('Order moved to Processing')}catch(e){alert.error('Could not process order',e.response?.data?.message)}};
  const complete=async id=>{const confirmation=await alert.confirm('Complete this order?','Confirm that the order has been fulfilled.',{confirmText:'Complete order'});if(!confirmation.isConfirmed)return;try{await api.put(`/orders/${id}/status`,{status:'Completed'});load();alert.success('Order completed')}catch(e){alert.error('Could not complete order',e.response?.data?.message)}};
  const statusTone=status=>status==='Completed'?'bg-emerald-100 text-emerald-700':status==='Cancelled'?'bg-red-100 text-red-700':status==='Processing'?'bg-indigo-50 text-indigo-600':'bg-amber-100 text-amber-800';
  return <><PageHeader title={processOrders?'Sales orders':'My orders'} subtitle="Review order status and line items"/><Table columns={['Order','Customer','Status','Items','Total']} rows={orders.map(o=>({cells:[o.orderNumber,o.customerName,<span key={`${o._id}-status`} className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(o.status)}`}>{o.status}</span>,<div key={`${o._id}-items`} className="flex items-center gap-1"><div className="flex gap-1">{(o.products||[]).slice(0,3).map((line,index)=><ProductImage key={`${line.product?._id||line.product}-${index}`} src={line.product} alt={line.product?.name} className="h-8 w-8 shrink-0 rounded-md"/>)}</div><span className="ml-1">{o.products?.length||0}</span></div>,`Rs. ${(o.products||[]).reduce((n,p)=>n+p.totalAmount,0).toLocaleString()}`]}))}/>{processOrders && <div className="mt-4 space-y-2">{orders.map(o=><div key={o._id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4"><div><p className="font-semibold">{o.orderNumber}</p><p className="text-sm text-slate-500">{o.status}</p></div>{o.status==='Pending'&&<button onClick={()=>process(o._id)} className="h-9 rounded-lg bg-emerald-600 px-3 text-sm text-white">Process</button>}{o.status==='Processing'&&<button onClick={()=>complete(o._id)} className="h-9 rounded-lg border border-slate-300 px-3 text-sm">Complete</button>}</div>)}</div>} </>;
}

function SalesCatalog() {
  const [products,setProducts]=useState([]); const [search,setSearch]=useState(''); const [category,setCategory]=useState('');
  const [loading,setLoading]=useState(true); const [error,setError]=useState('');
  const [selectedProduct,setSelectedProduct]=useState(null); const [detailsLoading,setDetailsLoading]=useState(false);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError('');
    api.get('/products',{params:{search,category,limit:100}})
      .then(({data})=>{if(active){if(!Array.isArray(data?.items)) throw new Error('Unexpected response from the products API.');setProducts(data.items);}})
      .catch(requestError=>{if(active)setError(requestError.response?.data?.message||requestError.message||'Could not load products.');})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[search,category]);
  const categories=[...new Set(products.map(p=>p.category))];
  const showDetails=async id=>{
    setSelectedProduct({});
    setDetailsLoading(true);
    try {const {data}=await api.get(`/products/${id}`);setSelectedProduct(data);}
    catch(requestError){setSelectedProduct(null);alert.error('Could not load product details',requestError.response?.data?.message||requestError.message);}
    finally {setDetailsLoading(false);}
  };
  return <>
    <PageHeader title="Product catalog" subtitle="Browse available products"/>
    <div className="flex gap-3 mb-5"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products or SKU" className="h-10 max-w-sm flex-1 rounded-lg border border-slate-300 px-3 bg-white"/><select value={category} onChange={e=>setCategory(e.target.value)} className="h-10 rounded-lg border border-slate-300 px-3 bg-white"><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
    {loading?<div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading products…</div>
      :error?<div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error}</div>
      :products.length===0?<div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No products match your search.</div>
      :<div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">{products.map(product=><button type="button" key={product._id} onClick={()=>showDetails(product._id)} className="text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-emerald-300"><ProductImage src={product} alt={product.name} className="w-full"/><div className="p-4"><p className="font-semibold">{product.name}</p><p className="text-xs text-slate-500 mt-1">{product.sku} · {product.category}</p><p className="text-emerald-700 font-semibold mt-3">Rs. {Number(product.price).toLocaleString()}</p></div></button>)}</div>}
    <Modal open={selectedProduct!==null} title={detailsLoading?'Loading product…':selectedProduct?.name||'Product details'} onClose={()=>setSelectedProduct(null)}>{detailsLoading?<div className="h-40 animate-pulse rounded-lg bg-slate-100"/>:selectedProduct&&<div className="space-y-4"><ProductImage src={selectedProduct} alt={selectedProduct.name} className="mx-auto w-full max-w-[20rem] rounded-lg"/><p className="text-sm text-slate-600">{selectedProduct.description||'No description provided.'}</p><div className="grid grid-cols-2 gap-3 text-sm"><p><span className="text-slate-500">SKU</span><br/>{selectedProduct.sku}</p><p><span className="text-slate-500">Category</span><br/>{selectedProduct.category}</p><p><span className="text-slate-500">Price</span><br/>Rs. {Number(selectedProduct.price).toLocaleString()}</p></div><div><h3 className="font-medium mb-2">Warehouse availability</h3>{selectedProduct.stock?.length?selectedProduct.stock.map(item=><p key={item._id} className="border-t py-2 text-sm">{item.warehouse?.name||'Warehouse'}: {item.quantity}</p>):<p className="text-sm text-slate-500">No stock recorded.</p>}</div>{selectedProduct.trackExpiry&&<div><h3 className="mb-2 font-medium">Tracked batches</h3>{selectedProduct.batches?.length?selectedProduct.batches.map(batch=><p key={batch._id} className="border-t py-2 text-sm"><b>{batch.batchNumber}</b><span className="text-slate-500"> · {batch.warehouse?.name||'Warehouse'} · Available {batch.availableQuantity??batch.quantity} · Expires {new Date(batch.expiryDate).toLocaleDateString()}</span></p>):<p className="text-sm text-slate-500">No batches recorded.</p>}</div>}</div>}</Modal>
  </>;
}

function CreateSalesOrder() {
  const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]); const [stock,setStock]=useState([]);
  const [loading,setLoading]=useState(true); const [error,setError]=useState('');
  const [customer,setCustomer]=useState({customerName:'',customerPhone:''}); const [warehouse,setWarehouse]=useState(''); const [lines,setLines]=useState([]);
  useEffect(()=>{
    setLoading(true);setError('');
    Promise.all([api.get('/products',{params:{limit:100}}),api.get('/warehouses'),api.get('/stock')])
      .then(([p,w,s])=>{
        const loadedProducts=p.data.items||[];
        const loadedWarehouses=w.data||[];
        const loadedStock=Array.isArray(s.data)?s.data:[];
        setProducts(loadedProducts);
        setWarehouses(loadedWarehouses);
        setStock(loadedStock);
        const defaultStock=loadedStock.find(item=>Number(item.quantity||0)>0);
        if(defaultStock){
          setWarehouse(String(defaultStock.warehouse?._id||defaultStock.warehouse||''));
        }
      })
      .catch(requestError=>setError(requestError.response?.data?.message||requestError.message||'Could not load order options'))
      .finally(()=>setLoading(false));
  },[]);
  const availableFor = (productId, warehouseId=warehouse) => stock
    .filter(item => String(item.product?._id || item.product) === String(productId) && String(item.warehouse?._id || item.warehouse) === String(warehouseId))
    .reduce((sum,item)=>sum+Number(item.quantity||0),0);
  const addLine=()=>{
    setLines(v=>[...v,{product:'',quantity:1}]);
  };
  const setLine=(i,key,value)=>{
    setLines(v=>v.map((line,n)=>{
      if(n!==i)return line;
      if(key==='quantity'){
        const max=availableFor(line.product);
        const quantity=Number(value);
        return {...line,quantity:max>0?Math.min(Math.max(Number.isFinite(quantity)?quantity:1,1),max):1};
      }
      if(key==='product'){
        const max=availableFor(value);
        return {...line,product:value,quantity:max>0?1:0};
      }
      return {...line,[key]:value};
    }));
  };
  const submit=async e=>{
    e.preventDefault();
    if(!warehouse){alert.error('Warehouse required','Select a warehouse before creating the order.');return;}
    const invalid=lines.find(line=>!line.product||Number(line.quantity)<=0||availableFor(line.product)<Number(line.quantity));
    if(invalid){
      const product=products.find(item=>item._id===invalid.product);
      alert.error('Insufficient stock',`${product?.name||'A selected product'} has only ${availableFor(invalid.product)} units available in the selected warehouse.`);
      return;
    }
    try{const {data}=await api.post('/orders',{...customer,products:lines.map(l=>({...l,quantity:Number(l.quantity),warehouse}))});alert.success('Order created',`Order ${data.orderNumber} is Pending`)}catch(e){alert.error('Could not create order',e.response?.data?.message||e.message||'The order could not be created')}
  };
  const total=lines.reduce((sum,l)=>{const p=products.find(x=>x._id===l.product);return sum+(p?.price||0)*Number(l.quantity||0)},0);
  const changeWarehouse = value => {
    setWarehouse(value);
    setLines(current => current.map(line => {
      const max=availableFor(line.product,value);
      return {...line, quantity:max>0?Math.min(Number(line.quantity||1),max):0};
    }));
  };
  return <><PageHeader title="Create sales order" subtitle="Add customer and multiple products"/>
  {loading?<div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading products and warehouse stock…</div>:error?<div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error}</div>:
  <form onSubmit={submit} className="grid lg:grid-cols-3 gap-5">
    <div className="space-y-4 lg:col-span-2">
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
        <Input label="Customer name" value={customer.customerName} onChange={v=>setCustomer({...customer,customerName:v})} required/>
        <Input label="Customer phone" value={customer.customerPhone} onChange={v=>setCustomer({...customer,customerPhone:v})} required/>
        <div className="sm:col-span-2"><Select label="Warehouse" value={warehouse} onChange={changeWarehouse} options={[['','Select warehouse'],...warehouses.map(w=>[w._id,w.name])]}/></div>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex justify-between"><h2 className="font-semibold">Order items</h2><button type="button" onClick={addLine} disabled={!warehouse} className="text-sm font-semibold text-emerald-600 disabled:text-slate-400">+ Add product</button></div>
        {lines.map((line,i)=>{
          const max=availableFor(line.product);
          const selectedProduct=products.find(product=>product._id===line.product);
          return <div key={i} className="mb-3 grid grid-cols-[1fr_120px] items-start gap-3">
            <div>
              <select value={line.product} onChange={e=>setLine(i,'product',e.target.value)} disabled={!warehouse} className="h-10 w-full rounded-lg border px-3 disabled:bg-slate-100">
                <option value="">Select product</option>
                {products.map(p=>{
                  const quantity=availableFor(p._id);
                  return <option key={p._id} value={p._id} disabled={quantity<=0}>{p.name} - {quantity} available - Rs. {p.price}</option>;
                })}
              </select>
              {selectedProduct&&<div className="mt-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5"><ProductImage src={selectedProduct} alt={selectedProduct.name} className="h-11 w-11 shrink-0"/><div className="min-w-0"><p className="truncate text-sm font-medium text-slate-800">{selectedProduct.name}</p><p className="truncate text-xs text-slate-500">SKU {selectedProduct.sku||'—'}</p></div></div>}
              {warehouse&&line.product&&<p className={`mt-1 text-xs ${max>0?'text-slate-500':'text-red-600'}`}>{max>0?`${max} units available`:'No stock available in this warehouse'}</p>}
            </div>
            <input type="number" min={max>0?1:0} max={max||0} value={line.quantity} onChange={e=>setLine(i,'quantity',e.target.value)} disabled={!line.product||max<=0} className="h-10 rounded-lg border px-3 disabled:bg-slate-100"/>
          </div>;
        })}
        {!lines.length&&<p className="text-sm text-slate-400">No products added</p>}
      </div>
    </div>
    <div className="h-fit rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Grand total</p><p className="mt-2 text-3xl font-semibold">Rs. {total.toLocaleString()}</p><button disabled={!warehouse||!lines.length||lines.some(line=>!line.product||Number(line.quantity)<=0||availableFor(line.product)<Number(line.quantity))} className="mt-5 h-11 w-full rounded-lg bg-emerald-600 font-semibold text-white disabled:bg-slate-300">Create order</button></div>
  </form>}
  </>;
}

function SupplyRequests() {
  const [requests,setRequests]=useState([]); const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]); const [open,setOpen]=useState(false); const [form,setForm]=useState({product:'',warehouse:'',quantity:'',batchNumber:'',expiryDate:''});
  const [reviewRemarks,setReviewRemarks]=useState({});
  const {user}=useAuth();
  const load=async()=>{const [r,p,w]=await Promise.all([api.get('/supply-requests'),api.get('/products',{params:{limit:100}}),api.get('/warehouses')]);setRequests(r.data);setProducts(p.data.items);setWarehouses(w.data)};
  useEffect(()=>{load()},[]);
  const submit=async e=>{e.preventDefault();try{await api.post('/supply-requests',{...form,quantity:Number(form.quantity)});setOpen(false);setForm({product:'',warehouse:'',quantity:'',batchNumber:'',expiryDate:''});load();alert.success('Supply request submitted')}catch(e){alert.error('Could not submit request',e.response?.data?.message||e.message)}};
  const review=async(id,status)=>{const approved=status==='Approved';const confirmation=await alert.confirm(`${approved?'Approve':'Reject'} supply request?`,approved?'The supplier may dispatch after approval; stock is added only after warehouse verification.':'This request will be marked as rejected.',{confirmText:approved?'Approve request':'Reject request',danger:!approved});if(!confirmation.isConfirmed)return;try{await api.put(`/supply-requests/${id}/status`,{status,adminRemarks:reviewRemarks[id]||''});load();alert.success(`Request ${status.toLowerCase()}`)}catch(e){alert.error('Could not review request',e.response?.data?.message)}};
  const selectedProduct=products.find(product=>product._id===form.product);
  return <>
    <PageHeader title="Supply requests" subtitle="Submit and track stock supplies" action={user.role==='supplier'&&<button onClick={()=>setOpen(true)} className="h-10 px-4 rounded-lg bg-emerald-600 text-white flex items-center gap-2"><Plus size={17}/>New request</button>}/>
    <Table columns={['Image','Product','Warehouse','Quantity','Status']} rows={requests.map(r=>{const productName=r.product?.name||r.proposedProduct?.name||'Proposed product';return {cells:[<ProductImage key={`${r._id}-image`} src={r.product} alt={productName} className="h-11 w-11"/>,<span key={`${r._id}-product`}>{productName}{!r.product&&<span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">Proposed</span>}</span>,r.warehouse?.name,r.quantity,<span key={`${r._id}-status`} className={`px-2 py-1 rounded-full text-xs ${r.status==='Approved'||r.status==='Received'||r.status==='Completed'?'bg-emerald-100 text-emerald-700':r.status==='Rejected'||r.status==='Cancelled'?'bg-red-100 text-red-700':r.status==='In Transit'?'bg-sky-100 text-sky-700':'bg-amber-100 text-amber-700'}`}>{r.status}</span>]}})}/>
    {user.role==='superAdmin'&&<div className="mt-4 space-y-3">{requests.filter(r=>r.status==='Pending').map(r=><div key={r._id} className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><ProductImage src={r.product} alt={r.product?.name||r.proposedProduct?.name} className="h-11 w-11 shrink-0"/><div><b>{r.product?.name||r.proposedProduct?.name||'Proposed product'}</b> · {r.quantity} units{r.proposedProduct&&<p className="mt-1 text-xs text-slate-500">Proposed · {r.proposedProduct.category} · Rs. {Number(r.unitPrice||0).toLocaleString()} per unit</p>}<p className="mt-1 text-xs text-slate-500">{r.supplier?.name||'Supplier'} · {r.warehouse?.name||'Warehouse'}</p></div></div><div className="flex shrink-0 gap-2"><button onClick={()=>review(r._id,'Rejected')} className="px-3 h-9 rounded-lg border text-sm">Reject</button><button onClick={()=>review(r._id,'Approved')} className="px-3 h-9 rounded-lg bg-emerald-600 text-white text-sm">Approve</button></div></div><label className="mt-4 block"><span className="mb-1.5 block text-xs font-medium text-slate-600">Admin remarks (visible to supplier)</span><textarea rows="2" maxLength="2000" value={reviewRemarks[r._id]||''} onChange={event=>setReviewRemarks(current=>({...current,[r._id]:event.target.value}))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Add review feedback or delivery requirements"/></label></div>)}</div>}
    <Modal open={open} title="Supply request" onClose={()=>setOpen(false)}>
      <form onSubmit={submit} className="space-y-3">
        <Select label="Product" value={form.product} onChange={v=>setForm({...form,product:v,batchNumber:'',expiryDate:''})} options={[['','Select product'],...products.map(p=>[p._id,p.name])]}/>
        {selectedProduct&&<div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><ProductImage src={selectedProduct} alt={selectedProduct.name} className="h-12 w-12 shrink-0"/><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{selectedProduct.name}</p><p className="mt-0.5 truncate text-xs text-slate-500">SKU {selectedProduct.sku||'—'} · {selectedProduct.category||'Uncategorized'}</p></div></div>}
        <Select label="Warehouse" value={form.warehouse} onChange={v=>setForm({...form,warehouse:v})} options={[['','Select warehouse'],...warehouses.map(w=>[w._id,w.name])]}/>
        <Input label="Quantity" type="number" min="1" value={form.quantity} onChange={v=>setForm({...form,quantity:v})} required/>
        {selectedProduct?.trackExpiry&&<><Input label="Batch / lot number" value={form.batchNumber} onChange={v=>setForm({...form,batchNumber:v})} required/><Input label="Expiry date" type="date" value={form.expiryDate} onChange={v=>setForm({...form,expiryDate:v})} required/></>}
        <button className="w-full h-10 rounded-lg bg-emerald-600 text-white">Submit request</button>
      </form>
    </Modal>
  </>;
}

function AccessDenied(){return <div className="min-h-screen grid place-items-center text-center p-6"><div><p className="text-emerald-600 font-semibold">403</p><h1 className="text-3xl font-semibold mt-2">Access denied</h1><p className="text-slate-500 mt-2">You do not have permission to view this page.</p><a href="/login" className="inline-block mt-5 text-emerald-600">Return to login</a></div></div>}

export default function App() {
  return <ThemeProvider><AuthProvider><BrowserRouter><Routes>
    <Route path="/" element={<Suspense fallback={<div className="min-h-screen bg-slate-50"/>}><LandingPage/></Suspense>}/>
    <Route path="/login" element={<AuthPage/>}/>
    <Route path="/register" element={<AuthPage register/>}/>
    <Route path="/access-denied" element={<AccessDenied/>}/>
    <Route path="/profile" element={<Protected><ProfilePage/></Protected>}/>
    <Route path="/settings" element={<Protected><AccountSettingsPage/></Protected>}/>
    <Route path="/settings/password" element={<Protected><ChangePasswordPage/></Protected>}/>
    <Route path="/admin" element={<Protected roles={['superAdmin']}><Dashboard/></Protected>}/>
    <Route path="/admin/users" element={<Protected roles={['superAdmin']}><AdminUsers/></Protected>}/>
    <Route path="/admin/warehouse-managers" element={<Protected roles={['superAdmin']}><WarehouseManagersPage/></Protected>}/>
    <Route path="/admin/products" element={<Protected roles={['superAdmin','warehouseManager']}><AdminProducts/></Protected>}/>
    <Route path="/admin/warehouses" element={<Protected roles={['superAdmin']}><AdminWarehouses/></Protected>}/>
    <Route path="/admin/stock" element={<Protected roles={['superAdmin']}><StockPages/></Protected>}/>
    <Route path="/admin/orders" element={<Protected roles={['superAdmin']}><OrdersPage processOrders/></Protected>}/>
    <Route path="/admin/requests" element={<Protected roles={['superAdmin']}><SupplyRequests/></Protected>}/>
    <Route path="/warehouse" element={<Protected roles={['warehouseManager']}><Dashboard/></Protected>}/>
    <Route path="/warehouse/inventory" element={<Protected roles={['warehouseManager','superAdmin']}><StockPages/></Protected>}/>
    <Route path="/warehouse/stock" element={<Protected roles={['warehouseManager','superAdmin']}><StockPages/></Protected>}/>
    <Route path="/warehouse/transactions" element={<Protected roles={['warehouseManager','superAdmin']}><StockPages transactions/></Protected>}/>
    <Route path="/warehouse/receipts" element={<Protected roles={['warehouseManager']}><WarehouseReceiptsPage/></Protected>}/>
    <Route path="/supplier" element={<Protected roles={['supplier']}><Dashboard/></Protected>}/>
    <Route path="/supplier/products" element={<Protected roles={['supplier']}><SupplierProductsPage/></Protected>}/>
    <Route path="/supplier/requests/new" element={<Protected roles={['supplier']}><CreateSupplyRequestPage/></Protected>}/>
    <Route path="/supplier/requests" element={<Protected roles={['supplier']}><SupplierRequestsPage/></Protected>}/>
    <Route path="/supplier/deliveries" element={<Protected roles={['supplier']}><SupplierDeliveriesPage/></Protected>}/>
    <Route path="/supplier/history" element={<Protected roles={['supplier']}><SupplierHistoryPage/></Protected>}/>
    <Route path="/supplier/profile" element={<Protected roles={['supplier']}><SupplierProfilePage/></Protected>}/>
    <Route path="/sales" element={<Protected roles={['salesRepresentative']}><Dashboard/></Protected>}/>
    <Route path="/sales/catalog" element={<Protected roles={['salesRepresentative']}><SalesCatalog/></Protected>}/>
    <Route path="/sales/orders/new" element={<Protected roles={['salesRepresentative']}><CreateSalesOrder/></Protected>}/>
    <Route path="/sales/orders" element={<Protected roles={['salesRepresentative']}><OrdersPage/></Protected>}/>
    <Route path="/purchase-orders" element={<Protected roles={['superAdmin','warehouseManager','supplier']}><PurchaseOrdersPage/></Protected>}/>
    <Route path="/stock-audits" element={<Protected roles={['superAdmin','warehouseManager']}><StockAuditsPage/></Protected>}/>
    <Route path="/forecast" element={<Protected roles={['superAdmin','warehouseManager']}><DemandForecastPage/></Protected>}/>
    <Route path="/low-stock" element={<Protected roles={['superAdmin','warehouseManager']}><LowStockPage/></Protected>}/>
    <Route path="/transfers" element={<Protected roles={['superAdmin','warehouseManager']}><TransfersPage/></Protected>}/>
    <Route path="/reports" element={<Protected roles={['superAdmin','warehouseManager','salesRepresentative']}><ReportsPage/></Protected>}/>
    <Route path="/activity" element={<Protected roles={['superAdmin']}><ActivityPage/></Protected>}/>
    <Route path="/notifications" element={<Protected><NotificationsPage/></Protected>}/>
    <Route path="/expiry" element={<Protected roles={['superAdmin','warehouseManager']}><ExpiryPage/></Protected>}/>
    <Route path="/lookup" element={<Protected roles={['superAdmin','warehouseManager','salesRepresentative']}><ProductLookupPage/></Protected>}/>
    <Route path="*" element={<Navigate to="/login" replace/>}/>
  </Routes></BrowserRouter></AuthProvider></ThemeProvider>;
}
