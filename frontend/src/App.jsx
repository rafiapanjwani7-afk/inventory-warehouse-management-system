import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import api from './services/api';
import { alert } from './utils/alerts';
import ImageKit from 'imagekit-javascript';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Plus, Package, Users, Warehouse, ShoppingCart, Boxes, AlertTriangle, Trash2 } from 'lucide-react';

function Protected({ children, roles }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/access-denied" replace />;
  return <Layout>{children}</Layout>;
}

function AuthPage({ register = false }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'salesRepresentative' });
  const { login } = useAuth();
  const navigate = useNavigate();
  const submit = async e => {
    e.preventDefault();
    try {
      const path = register ? '/auth/register' : '/auth/login';
      const { data } = await api.post(path, form);
      login(data.token, data.user);
      alert.success(register ? 'Registration successful' : 'Welcome back');
      const home = { admin: '/admin', warehouseManager: '/warehouse', supplier: '/supplier', salesRepresentative: '/sales' };
      navigate(home[data.user.role]);
    } catch (error) {
      const message = error.response?.data?.message
        || (error.code === 'ERR_NETWORK' ? 'The server is unreachable. Start the backend on port 5000.' : 'Authentication failed');
      alert.error('Authentication failed', message);
    }
  };
  return (
    <div className="min-h-screen bg-slate-950 grid md:grid-cols-2">
      <div className="hidden md:flex flex-col justify-between p-12 text-white bg-[linear-gradient(145deg,#0f172a,#064e3b)]">
        <div className="flex items-center gap-3"><div className="h-10 w-10 rounded-lg bg-emerald-500 grid place-items-center"><Boxes/></div><span className="font-bold text-xl">StockFlow</span></div>
        <div><p className="text-emerald-300 text-sm font-semibold mb-3">WAREHOUSE OPERATIONS</p><h1 className="text-5xl font-semibold leading-tight">Inventory clarity.<br/>Everywhere.</h1></div>
        <p className="text-slate-300 text-sm">Secure, real-time inventory management for modern teams.</p>
      </div>
      <div className="bg-white grid place-items-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div><p className="text-emerald-600 text-sm font-semibold mb-2">{register ? 'CREATE ACCOUNT' : 'WELCOME BACK'}</p><h2 className="text-3xl font-semibold">{register ? 'Join StockFlow' : 'Sign in'}</h2></div>
          {register && <Input label="Full name" value={form.name} onChange={v => setForm({...form,name:v})}/>}
          <Input label="Email" type="email" value={form.email} onChange={v => setForm({...form,email:v})}/>
          <Input label="Password" type="password" value={form.password} onChange={v => setForm({...form,password:v})}/>
          {register && <Select label="Role" value={form.role} onChange={v => setForm({...form,role:v})} options={[['salesRepresentative','Sales Representative'],['supplier','Supplier'],['warehouseManager','Warehouse Manager']]}/>}
          <button className="w-full h-11 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">{register ? 'Create account' : 'Sign in'}</button>
          <p className="text-sm text-center text-slate-500">{register ? 'Already have an account?' : 'New to StockFlow?'} <button type="button" onClick={() => navigate(register ? '/login' : '/register')} className="text-emerald-600 font-semibold">{register ? 'Sign in' : 'Create account'}</button></p>
        </form>
      </div>
    </div>
  );
}

function Input({ label, value, onChange, type='text', ...props }) {
  return <label className="block"><span className="block text-sm font-medium text-slate-700 mb-1.5">{label}</span><input type={type} value={value} onChange={e => onChange(e.target.value)} className="w-full h-11 rounded-lg border border-slate-300 px-3 outline-none focus:ring-2 focus:ring-emerald-500" {...props}/></label>;
}
function Select({ label, value, onChange, options }) {
  return <label className="block"><span className="block text-sm font-medium text-slate-700 mb-1.5">{label}</span><select value={value} onChange={e => onChange(e.target.value)} className="w-full h-11 rounded-lg border border-slate-300 px-3 bg-white">{options.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}
function PageHeader({ title, subtitle, action }) {
  return <div className="flex flex-wrap justify-between items-end gap-3 mb-6"><div><p className="text-xs font-semibold text-emerald-600 mb-1">STOCKFLOW</p><h1 className="text-2xl font-semibold">{title}</h1>{subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}</div>{action}</div>;
}
function Card({ title, value, icon: Icon, tone='emerald' }) {
  const tones = { emerald:'bg-emerald-50 text-emerald-700', amber:'bg-amber-50 text-amber-700', blue:'bg-blue-50 text-blue-700', red:'bg-red-50 text-red-700' };
  return <div className="bg-white border border-slate-200 rounded-xl p-5"><div className="flex justify-between"><div><p className="text-sm text-slate-500">{title}</p><p className="text-3xl font-semibold mt-2">{value ?? 0}</p></div><div className={`h-11 w-11 rounded-lg grid place-items-center ${tones[tone]}`}><Icon size={21}/></div></div></div>;
}
function Table({ columns, rows, actions }) {
  if (!rows.length) return <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No records found.</div>;
  return <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl"><table className="w-full text-sm"><thead className="bg-slate-50 text-slate-500"><tr>{columns.map((c,i) => <th key={`${c}-${i}`} className="text-left px-4 py-3 font-medium">{c}</th>)}{actions && <th className="px-4 py-3"/>}</tr></thead><tbody>{rows.map((row,i)=><tr key={row._id || i} className="border-t border-slate-100">{row.cells.map((cell,j)=><td key={j} className="px-4 py-3">{cell}</td>)}</tr>)}</tbody></table></div>;
}
function ProductImage({ src, alt, className = '' }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <div className={`grid place-items-center bg-slate-100 text-slate-400 ${className}`} role="img" aria-label={alt || 'Product image unavailable'}><Package size={28}/></div>;
  return <img src={src} alt={alt || 'Product'} className={className} loading="lazy" onError={() => setFailed(true)}/>;
}
function Modal({ open, title, onClose, children }) {
  if (!open) return null;
  return <div className="fixed inset-0 z-50 bg-slate-950/50 grid place-items-center p-4"><div className="w-full max-w-lg bg-white rounded-xl shadow-xl"><div className="px-5 py-4 border-b flex justify-between"><h2 className="font-semibold">{title}</h2><button onClick={onClose}>✕</button></div><div className="p-5">{children}</div></div></div>;
}

function Dashboard() {
  const [data,setData] = useState(null);
  useEffect(() => { api.get('/dashboard').then(r=>setData(r.data)).catch(()=>{}); }, []);
  const chart = (data?.recentOrders || []).map(o => ({ name:o.orderNumber?.slice(-5), value:o.products?.reduce((n,p)=>n+p.totalAmount,0)||0 }));
  return <>
    <PageHeader title="Overview" subtitle="Real-time operations summary"/>
    {!data ? <div className="h-40 rounded-xl bg-white animate-pulse"/> : <>
      <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4 mb-6">
        <Card title="Users" value={data.users} icon={Users}/>
        <Card title="Products" value={data.products} icon={Package} tone="blue"/>
        <Card title="Warehouses" value={data.warehouses} icon={Warehouse}/>
        <Card title="Orders" value={data.orders} icon={ShoppingCart} tone="amber"/>
        <Card title="Low stock" value={data.lowStockCount} icon={AlertTriangle} tone="red"/>
      </div>
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5"><h2 className="font-semibold mb-4">Sales overview</h2><div className="h-64">{chart.length ? <ResponsiveContainer><BarChart data={chart}><XAxis dataKey="name"/><YAxis/><Tooltip/><Bar dataKey="value" fill="#10b981" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer> : <div className="h-full grid place-items-center text-slate-400">No sales data yet</div>}</div></div>
        <div className="bg-white border border-slate-200 rounded-xl p-5"><h2 className="font-semibold mb-4">Recent transactions</h2>{(data.recentTransactions||[]).length ? data.recentTransactions.map(t=> <div key={t._id} className="flex justify-between border-t py-3 text-sm"><span>{t.product?.name}</span><span className={t.transactionType==='stock-in'?'text-emerald-600':'text-red-600'}>{t.transactionType} · {t.quantity}</span></div>) : <div className="h-64 grid place-items-center text-slate-400">No transactions</div>}</div>
      </div>
    </>}
  </>;
}

function AdminUsers() {
  const [users,setUsers]=useState([]);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [deletingId,setDeletingId]=useState('');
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
    const result=await alert.confirm('Delete user?','This action cannot be undone.');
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

  return <>
    <PageHeader title="Users" subtitle="Create and manage system users" action={<button onClick={()=>setOpen(true)} className="h-10 px-4 rounded-lg bg-emerald-600 text-white flex items-center gap-2"><Plus size={17}/>Add user</button>}/>
    {loading ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading users…</div>
      : error ? <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"><p>{error}</p><button onClick={load} className="mt-3 font-semibold underline">Try again</button></div>
      : <Table columns={['Name','Email','Role','Phone','']} rows={users.map(user=>({cells:[user.name,user.email,user.role,user.phone||'-',<button key={user._id} onClick={()=>remove(user._id)} disabled={deletingId===user._id} title="Delete user" className="text-red-500 disabled:opacity-50"><Trash2 size={16}/></button>]}))}/>}
    <Modal open={open} title="Create user" onClose={()=>setOpen(false)}><form onSubmit={submit} className="space-y-3"><Input label="Name" value={form.name} onChange={v=>setForm({...form,name:v})} required/><Input label="Email" type="email" value={form.email} onChange={v=>setForm({...form,email:v})} required/><Input label="Password" type="password" value={form.password} onChange={v=>setForm({...form,password:v})} minLength={6} required/><Input label="Phone" value={form.phone} onChange={v=>setForm({...form,phone:v})}/><Select label="Role" value={form.role} onChange={v=>setForm({...form,role:v})} options={[['admin','Admin'],['warehouseManager','Warehouse Manager'],['supplier','Supplier'],['salesRepresentative','Sales Representative']]}/><button disabled={saving} className="w-full h-10 rounded-lg bg-emerald-600 text-white disabled:opacity-60">{saving?'Creating…':'Create user'}</button></form></Modal>
  </>;
}

async function uploadImage(file) {
  if (!file) return null;
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Only JPG, PNG, or WEBP images are allowed');
  if (file.size > 5 * 1024 * 1024) throw new Error('Maximum image size is 5 MB');
  const { data: auth } = await api.get('/upload/auth');
  const publicKey = import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY;
  const urlEndpoint = import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT;
  if (!publicKey || !urlEndpoint) throw new Error('Set VITE_IMAGEKIT_PUBLIC_KEY and VITE_IMAGEKIT_URL_ENDPOINT to enable image uploads.');
  const ik = new ImageKit({ publicKey, urlEndpoint });
  const result = await ik.upload({ file, fileName: file.name, token: auth.token, signature: auth.signature, expire: auth.expire });
  if (!result?.url || !result?.fileId) throw new Error('ImageKit upload did not return an image URL and file ID.');
  return { imageUrl: result.url, imageFileId: result.fileId };
}

function AdminProducts() {
  const {user}=useAuth();
  const [items,setItems]=useState([]); const [suppliers,setSuppliers]=useState([]); const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(true); const [error,setError]=useState('');
  const [selectedProduct,setSelectedProduct]=useState(null); const [detailsLoading,setDetailsLoading]=useState(false);
  const [form,setForm]=useState({name:'',description:'',sku:'',category:'',price:'',lowStockLimit:'5',supplier:''});
  const [file,setFile]=useState(null);
  const [filePreview,setFilePreview]=useState('');
  useEffect(()=>{
    if(!file) { setFilePreview(''); return undefined; }
    const previewUrl=URL.createObjectURL(file);
    setFilePreview(previewUrl);
    return ()=>URL.revokeObjectURL(previewUrl);
  },[file]);
  const load=async()=>{
    setLoading(true); setError('');
    try {
      const productResponse=await api.get('/products');
      if (!Array.isArray(productResponse.data?.items)) throw new Error('Unexpected response from the products API.');
      setItems(productResponse.data.items);
      if(user.role==='admin') {
        const usersResponse=await api.get('/users');
        if(!Array.isArray(usersResponse.data)) throw new Error('Unexpected response from the users API.');
        setSuppliers(usersResponse.data.filter(item=>item.role==='supplier'));
      } else {
        setSuppliers([]);
      }
    } catch(requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Could not load products.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(()=>{load()},[user.role]);
  const submit=async e=>{
    e.preventDefault();
    try {
      const image=await uploadImage(file);
      const payload={...form,price:Number(form.price),lowStockLimit:Number(form.lowStockLimit),supplier:form.supplier||undefined,...(image||{})};
      const {data}=await api.post('/products',payload);
      setItems(current=>[data,...current]);
      setOpen(false);
      setForm({name:'',description:'',sku:'',category:'',price:'',lowStockLimit:'5',supplier:''});
      setFile(null);
      alert.success('Product created');
    } catch(requestError) {
      alert.error('Could not create product',requestError.response?.data?.message||requestError.message);
    }
  };
  const remove=async id=>{
    const result=await alert.confirm('Delete product?','This action cannot be undone.');
    if(!result.isConfirmed) return;
    try { await api.delete(`/products/${id}`);setItems(current=>current.filter(product=>product._id!==id));alert.success('Product deleted'); }
    catch(requestError){alert.error('Could not delete product',requestError.response?.data?.message||requestError.message);}
  };
  const showDetails=async id=>{
    setDetailsLoading(true);setSelectedProduct({});
    try { const {data}=await api.get(`/products/${id}`);setSelectedProduct(data); }
    catch(requestError){setSelectedProduct(null);alert.error('Could not load product details',requestError.response?.data?.message||requestError.message);}
    finally {setDetailsLoading(false);}
  };
  return <>
    <PageHeader title="Products" subtitle="Manage catalog and product data" action={<button onClick={()=>setOpen(true)} className="h-10 px-4 rounded-lg bg-emerald-600 text-white flex items-center gap-2"><Plus size={17}/>Add product</button>}/>
    {loading ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading products…</div>
      : error ? <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"><p>{error}</p><button onClick={load} className="mt-3 font-semibold underline">Try again</button></div>
      : <Table columns={['Image','Name','SKU','Category','Price','Supplier','Actions']} rows={items.map(product=>({cells:[
        <ProductImage key={`${product._id}-image`} src={product.imageUrl} alt={product.name} className="h-12 w-12 rounded-md object-cover"/>,
        <button key={`${product._id}-name`} onClick={()=>showDetails(product._id)} className="text-left font-medium text-emerald-700 hover:underline">{product.name}</button>,
        product.sku,product.category,`Rs. ${Number(product.price).toLocaleString()}`,product.supplier?.name||'-',
        <div key={`${product._id}-actions`} className="flex items-center gap-3"><button onClick={()=>showDetails(product._id)} className="text-emerald-700">Details</button>{user.role==='admin'&&<button onClick={()=>remove(product._id)} title="Delete product" className="text-red-500"><Trash2 size={16}/></button>}</div>
      ]}))}/>}
    <Modal open={open} title="Add product" onClose={()=>setOpen(false)}><form onSubmit={submit} className="grid sm:grid-cols-2 gap-3"><Input label="Name" value={form.name} onChange={v=>setForm({...form,name:v})} required/><Input label="SKU" value={form.sku} onChange={v=>setForm({...form,sku:v})} required/><Input label="Category" value={form.category} onChange={v=>setForm({...form,category:v})} required/><Input label="Price" type="number" min="0" value={form.price} onChange={v=>setForm({...form,price:v})} required/><Input label="Low stock limit" type="number" min="0" value={form.lowStockLimit} onChange={v=>setForm({...form,lowStockLimit:v})}/>{user.role==='admin'&&<Select label="Supplier" value={form.supplier} onChange={v=>setForm({...form,supplier:v})} options={[['','No supplier'],...suppliers.map(s=>[s._id,s.name])]}/>}<label className="sm:col-span-2 block"><span className="block text-sm mb-1.5">Product image</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files[0]||null)} className="w-full text-sm"/>{file&&<ProductImage src={filePreview} alt="Selected product preview" className="mt-3 h-24 w-24 rounded-md object-cover"/>}</label><button className="sm:col-span-2 h-10 rounded-lg bg-emerald-600 text-white">Create product</button></form></Modal>
    <Modal open={selectedProduct!==null} title={detailsLoading?'Loading product…':selectedProduct?.name||'Product details'} onClose={()=>setSelectedProduct(null)}>{detailsLoading?<div className="h-40 animate-pulse rounded-lg bg-slate-100"/>:selectedProduct&&<div className="space-y-4"><ProductImage src={selectedProduct.imageUrl} alt={selectedProduct.name} className="h-56 w-full rounded-lg object-cover"/><p className="text-sm text-slate-600">{selectedProduct.description||'No description provided.'}</p><div className="grid grid-cols-2 gap-3 text-sm"><p><span className="text-slate-500">SKU</span><br/>{selectedProduct.sku}</p><p><span className="text-slate-500">Category</span><br/>{selectedProduct.category}</p><p><span className="text-slate-500">Price</span><br/>Rs. {Number(selectedProduct.price).toLocaleString()}</p><p><span className="text-slate-500">Low stock limit</span><br/>{selectedProduct.lowStockLimit}</p></div><div><h3 className="font-medium mb-2">Warehouse availability</h3>{selectedProduct.stock?.length?selectedProduct.stock.map(item=><p key={item._id} className="border-t py-2 text-sm">{item.warehouse?.name||'Warehouse'}: {item.quantity}</p>):<p className="text-sm text-slate-500">No stock recorded.</p>}</div></div>}</Modal>
  </>;
}

function AdminWarehouses() {
  const [items,setItems]=useState([]); const [managers,setManagers]=useState([]); const [open,setOpen]=useState(false); const [form,setForm]=useState({name:'',location:'',capacity:'',manager:''});
  const load=async()=>{const [w,u]=await Promise.all([api.get('/warehouses'),api.get('/users')]);setItems(w.data);setManagers(u.data.filter(x=>x.role==='warehouseManager'))};
  useEffect(()=>{load()},[]);
  const submit=async e=>{e.preventDefault();try{await api.post('/warehouses',{...form,capacity:Number(form.capacity),manager:form.manager||undefined});setOpen(false);load();alert.success('Warehouse created')}catch(e){alert.error('Could not create warehouse',e.response?.data?.message)}};
  return <><PageHeader title="Warehouses" subtitle="Locations and manager assignments" action={<button onClick={()=>setOpen(true)} className="h-10 px-4 rounded-lg bg-emerald-600 text-white flex items-center gap-2"><Plus size={17}/>Add warehouse</button>}/><Table columns={['Name','Location','Capacity','Manager']} rows={items.map(w=>({cells:[w.name,w.location,w.capacity,w.manager?.name||'-']}))}/><Modal open={open} title="Add warehouse" onClose={()=>setOpen(false)}><form onSubmit={submit} className="space-y-3"><Input label="Name" value={form.name} onChange={v=>setForm({...form,name:v})} required/><Input label="Location" value={form.location} onChange={v=>setForm({...form,location:v})} required/><Input label="Capacity" type="number" value={form.capacity} onChange={v=>setForm({...form,capacity:v})} required/><Select label="Manager" value={form.manager} onChange={v=>setForm({...form,manager:v})} options={[['','Unassigned'],...managers.map(m=>[m._id,m.name])]}/><button className="w-full h-10 rounded-lg bg-emerald-600 text-white">Create warehouse</button></form></Modal></>;
}

function StockPages({ transactions=false }) {
  const [stock,setStock]=useState([]); const [tx,setTx]=useState([]); const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]); const [open,setOpen]=useState(''); const [form,setForm]=useState({product:'',warehouse:'',quantity:'',note:''});
  const load=async()=>{const [s,p,w,t]=await Promise.all([api.get('/stock'),api.get('/products'),api.get('/warehouses'),api.get('/transactions')]);setStock(s.data);setProducts(p.data.items);setWarehouses(w.data);setTx(t.data)};
  useEffect(()=>{load()},[]);
  const submit=async e=>{e.preventDefault();try{await api.post(`/stock/${open==='in'?'in':'out'}`,{...form,quantity:Number(form.quantity)});setOpen('');load();alert.success(open==='in'?'Stock added successfully':'Stock removed successfully')}catch(e){alert.error('Stock operation failed',e.response?.data?.message)}};
  if(transactions) return <><PageHeader title="Stock transactions" subtitle="Complete stock movement history"/><Table columns={['Date','Product','Warehouse','Type','Quantity']} rows={tx.map(t=>({cells:[new Date(t.date).toLocaleString(),t.product?.name,t.warehouse?.name,t.transactionType,t.quantity]}))}/></>;
  return <><PageHeader title="Inventory" subtitle="Live stock by warehouse" action={<div className="flex gap-2"><button onClick={()=>setOpen('in')} className="h-10 px-4 rounded-lg bg-emerald-600 text-white">Stock in</button><button onClick={()=>setOpen('out')} className="h-10 px-4 rounded-lg border border-slate-300">Stock out</button></div>}/><Table columns={['Product','SKU','Warehouse','Quantity']} rows={stock.map(s=>({cells:[s.product?.name,s.product?.sku,s.warehouse?.name,s.quantity]}))}/><Modal open={!!open} title={open==='in'?'Add received stock':'Remove stock'} onClose={()=>setOpen('')}><form onSubmit={submit} className="space-y-3"><Select label="Product" value={form.product} onChange={v=>setForm({...form,product:v})} options={[[ '', 'Select product'],...products.map(p=>[p._id,p.name])]}/><Select label="Warehouse" value={form.warehouse} onChange={v=>setForm({...form,warehouse:v})} options={[['','Select warehouse'],...warehouses.map(w=>[w._id,w.name])]}/><Input label="Quantity" type="number" value={form.quantity} onChange={v=>setForm({...form,quantity:v})} required/><Input label="Note" value={form.note} onChange={v=>setForm({...form,note:v})}/><button className="w-full h-10 rounded-lg bg-emerald-600 text-white">Submit</button></form></Modal></>;
}

function OrdersPage({ processOrders=false }) {
  const [orders,setOrders]=useState([]);
  const load=()=>api.get('/orders').then(r=>setOrders(r.data));
  useEffect(()=>{load()},[]);
  const cancel=async id=>{const r=await alert.confirm('Cancel order?','The order will be cancelled.');if(r.isConfirmed){await api.put(`/orders/${id}/cancel`);load();alert.success('Order cancelled')}};
  const process=async id=>{try{await api.put(`/orders/${id}/status`,{status:'Processing'});load();alert.success('Order moved to Processing')}catch(e){alert.error('Could not process order',e.response?.data?.message)}};
  const complete=async id=>{try{await api.put(`/orders/${id}/status`,{status:'Completed'});load();alert.success('Order completed')}catch(e){alert.error('Could not complete order',e.response?.data?.message)}};
  return <><PageHeader title={processOrders?'Sales orders':'My orders'} subtitle="Review order status and line items"/><Table columns={['Order','Customer','Status','Items','Total']} rows={orders.map(o=>({cells:[o.orderNumber,o.customerName,<span className="px-2 py-1 rounded-full text-xs bg-slate-100">{o.status}</span>,o.products.length,`Rs. ${o.products.reduce((n,p)=>n+p.totalAmount,0).toLocaleString()}`]}))}/>{processOrders && <div className="mt-4 space-y-2">{orders.map(o=><div key={o._id} className="bg-white border rounded-lg p-4 flex justify-between items-center"><div><p className="font-semibold">{o.orderNumber}</p><p className="text-sm text-slate-500">{o.status}</p></div>{o.status==='Pending'&&<button onClick={()=>process(o._id)} className="h-9 px-3 rounded-lg bg-emerald-600 text-white text-sm">Process</button>}{o.status==='Processing'&&<button onClick={()=>complete(o._id)} className="h-9 px-3 rounded-lg border text-sm">Complete</button>}</div>)}</div>} </>;
}

function SalesCatalog() {
  const [products,setProducts]=useState([]); const [search,setSearch]=useState(''); const [category,setCategory]=useState('');
  const [loading,setLoading]=useState(true); const [error,setError]=useState('');
  const [selectedProduct,setSelectedProduct]=useState(null); const [detailsLoading,setDetailsLoading]=useState(false);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError('');
    api.get('/products',{params:{search,category}})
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
      :<div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">{products.map(product=><button type="button" key={product._id} onClick={()=>showDetails(product._id)} className="text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-emerald-300"><ProductImage src={product.imageUrl} alt={product.name} className="h-36 w-full object-cover"/><div className="p-4"><p className="font-semibold">{product.name}</p><p className="text-xs text-slate-500 mt-1">{product.sku} · {product.category}</p><p className="text-emerald-700 font-semibold mt-3">Rs. {Number(product.price).toLocaleString()}</p></div></button>)}</div>}
    <Modal open={selectedProduct!==null} title={detailsLoading?'Loading product…':selectedProduct?.name||'Product details'} onClose={()=>setSelectedProduct(null)}>{detailsLoading?<div className="h-40 animate-pulse rounded-lg bg-slate-100"/>:selectedProduct&&<div className="space-y-4"><ProductImage src={selectedProduct.imageUrl} alt={selectedProduct.name} className="h-56 w-full rounded-lg object-cover"/><p className="text-sm text-slate-600">{selectedProduct.description||'No description provided.'}</p><div className="grid grid-cols-2 gap-3 text-sm"><p><span className="text-slate-500">SKU</span><br/>{selectedProduct.sku}</p><p><span className="text-slate-500">Category</span><br/>{selectedProduct.category}</p><p><span className="text-slate-500">Price</span><br/>Rs. {Number(selectedProduct.price).toLocaleString()}</p></div><div><h3 className="font-medium mb-2">Warehouse availability</h3>{selectedProduct.stock?.length?selectedProduct.stock.map(item=><p key={item._id} className="border-t py-2 text-sm">{item.warehouse?.name||'Warehouse'}: {item.quantity}</p>):<p className="text-sm text-slate-500">No stock recorded.</p>}</div></div>}</Modal>
  </>;
}

function CreateSalesOrder() {
  const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]); const [customer,setCustomer]=useState({customerName:'',customerPhone:''}); const [warehouse,setWarehouse]=useState(''); const [lines,setLines]=useState([]);
  useEffect(()=>{Promise.all([api.get('/products'),api.get('/warehouses')]).then(([p,w])=>{setProducts(p.data.items);setWarehouses(w.data)})},[]);
  const addLine=()=>setLines(v=>[...v,{product:'',quantity:1}]);
  const setLine=(i,key,value)=>setLines(v=>v.map((line,n)=>n===i?{...line,[key]:value}:line));
  const submit=async e=>{
    e.preventDefault();
    try{const {data}=await api.post('/orders',{...customer,products:lines.map(l=>({...l,warehouse}))});alert.success('Order created',`Order ${data.orderNumber} is Pending`)}catch(e){alert.error('Could not create order',e.response?.data?.message)}
  };
  const total=lines.reduce((sum,l)=>{const p=products.find(x=>x._id===l.product);return sum+(p?.price||0)*Number(l.quantity||0)},0);
  return <><PageHeader title="Create sales order" subtitle="Add customer and multiple products"/>
  <form onSubmit={submit} className="grid lg:grid-cols-3 gap-5"><div className="lg:col-span-2 space-y-4"><div className="bg-white border border-slate-200 rounded-xl p-5 grid sm:grid-cols-2 gap-4"><Input label="Customer name" value={customer.customerName} onChange={v=>setCustomer({...customer,customerName:v})} required/><Input label="Customer phone" value={customer.customerPhone} onChange={v=>setCustomer({...customer,customerPhone:v})} required/><div className="sm:col-span-2"><Select label="Warehouse" value={warehouse} onChange={setWarehouse} options={[['','Select warehouse'],...warehouses.map(w=>[w._id,w.name])]}/></div></div><div className="bg-white border border-slate-200 rounded-xl p-5"><div className="flex justify-between mb-4"><h2 className="font-semibold">Order items</h2><button type="button" onClick={addLine} className="text-sm text-emerald-600 font-semibold">+ Add product</button></div>{lines.map((line,i)=><div key={i} className="grid grid-cols-[1fr_120px] gap-3 mb-3"><select value={line.product} onChange={e=>setLine(i,'product',e.target.value)} className="h-10 rounded-lg border px-3"><option value="">Select product</option>{products.map(p=><option key={p._id} value={p._id}>{p.name} — Rs. {p.price}</option>)}</select><input type="number" min="1" value={line.quantity} onChange={e=>setLine(i,'quantity',e.target.value)} className="h-10 rounded-lg border px-3"/></div>)}{!lines.length&&<p className="text-sm text-slate-400">No products added</p>}</div></div><div className="bg-white border border-slate-200 rounded-xl p-5 h-fit"><p className="text-sm text-slate-500">Grand total</p><p className="text-3xl font-semibold mt-2">Rs. {total.toLocaleString()}</p><button disabled={!warehouse||!lines.length} className="mt-5 w-full h-11 rounded-lg bg-emerald-600 disabled:bg-slate-300 text-white font-semibold">Create order</button></div></form></>;
}

function SupplierProducts() {
  const [products,setProducts]=useState([]); const {user}=useAuth();
  useEffect(()=>{api.get('/products',{params:{supplier:user._id}}).then(r=>setProducts(r.data.items))},[user]);
  return <><PageHeader title="Associated products" subtitle="Products linked to your supplier account"/><Table columns={['Name','SKU','Category','Price']} rows={products.map(p=>({cells:[p.name,p.sku,p.category,`Rs. ${Number(p.price).toLocaleString()}`]}))}/></>;
}

function SupplyRequests() {
  const [requests,setRequests]=useState([]); const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]); const [open,setOpen]=useState(false); const [form,setForm]=useState({product:'',warehouse:'',quantity:''});
  const {user}=useAuth();
  const load=async()=>{const [r,p,w]=await Promise.all([api.get('/supply-requests'),api.get('/products'),api.get('/warehouses')]);setRequests(r.data);setProducts(p.data.items);setWarehouses(w.data)};
  useEffect(()=>{load()},[]);
  const submit=async e=>{e.preventDefault();try{await api.post('/supply-requests',{...form,quantity:Number(form.quantity)});setOpen(false);load();alert.success('Supply request submitted')}catch(e){alert.error('Could not submit request',e.response?.data?.message)}};
  const review=async(id,status)=>{try{await api.put(`/supply-requests/${id}/status`,{status});load();alert.success(`Request ${status.toLowerCase()}`)}catch(e){alert.error('Could not review request',e.response?.data?.message)}};
  return <><PageHeader title="Supply requests" subtitle="Submit and track stock supplies" action={user.role==='supplier'&&<button onClick={()=>setOpen(true)} className="h-10 px-4 rounded-lg bg-emerald-600 text-white flex items-center gap-2"><Plus size={17}/>New request</button>}/>
  <Table columns={['Product','Warehouse','Quantity','Status']} rows={requests.map(r=>({cells:[r.product?.name,r.warehouse?.name,r.quantity,<span className={`px-2 py-1 rounded-full text-xs ${r.status==='Approved'?'bg-emerald-100 text-emerald-700':r.status==='Rejected'?'bg-red-100 text-red-700':'bg-amber-100 text-amber-700'}`}>{r.status}</span>]}))}/>
  {user.role==='admin'&&<div className="mt-4 space-y-2">{requests.filter(r=>r.status==='Pending').map(r=><div key={r._id} className="bg-white border rounded-lg p-4 flex justify-between"><div><b>{r.product?.name}</b> · {r.quantity} units</div><div className="flex gap-2"><button onClick={()=>review(r._id,'Rejected')} className="px-3 h-9 rounded-lg border text-sm">Reject</button><button onClick={()=>review(r._id,'Approved')} className="px-3 h-9 rounded-lg bg-emerald-600 text-white text-sm">Approve</button></div></div>)}</div>}
  <Modal open={open} title="Supply request" onClose={()=>setOpen(false)}><form onSubmit={submit} className="space-y-3"><Select label="Product" value={form.product} onChange={v=>setForm({...form,product:v})} options={[['','Select product'],...products.map(p=>[p._id,p.name])]}/><Select label="Warehouse" value={form.warehouse} onChange={v=>setForm({...form,warehouse:v})} options={[['','Select warehouse'],...warehouses.map(w=>[w._id,w.name])]}/><Input label="Quantity" type="number" value={form.quantity} onChange={v=>setForm({...form,quantity:v})} required/><button className="w-full h-10 rounded-lg bg-emerald-600 text-white">Submit request</button></form></Modal></>;
}

function SupplierProfile() {
  const {user}=useAuth(); const [file,setFile]=useState(null); const [preview,setPreview]=useState(user.image);
  const save=async()=>{try{const image=await uploadImage(file);await api.put(`/users/${user._id}`,image?{image:image.imageUrl,imageFileId:image.imageFileId}:{ });setPreview(image?.imageUrl||preview);alert.success('Profile updated')}catch(e){alert.error('Upload failed',e.message)}};
  return <><PageHeader title="Supplier profile" subtitle="Profile and logo settings"/><div className="max-w-xl bg-white border rounded-xl p-6"><div className="h-24 w-24 rounded-full bg-slate-100 overflow-hidden mb-4">{preview?<img src={preview} className="h-full w-full object-cover"/>:<div className="h-full grid place-items-center text-slate-400">Logo</div>}</div><p className="font-semibold text-lg">{user.name}</p><p className="text-slate-500">{user.email}</p><label className="block mt-5"><span className="block text-sm mb-1.5">Upload profile image/logo</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{setFile(e.target.files[0]);setPreview(URL.createObjectURL(e.target.files[0]))}}/></label><button onClick={save} disabled={!file} className="mt-5 h-10 px-4 rounded-lg bg-emerald-600 disabled:bg-slate-300 text-white">Save profile</button></div></>;
}

function AccessDenied(){return <div className="min-h-screen grid place-items-center text-center p-6"><div><p className="text-emerald-600 font-semibold">403</p><h1 className="text-3xl font-semibold mt-2">Access denied</h1><p className="text-slate-500 mt-2">You do not have permission to view this page.</p><a href="/login" className="inline-block mt-5 text-emerald-600">Return to login</a></div></div>}

export default function App() {
  return <AuthProvider><BrowserRouter><Routes>
    <Route path="/login" element={<AuthPage/>}/>
    <Route path="/register" element={<AuthPage register/>}/>
    <Route path="/access-denied" element={<AccessDenied/>}/>
    <Route path="/admin" element={<Protected roles={['admin']}><Dashboard/></Protected>}/>
    <Route path="/admin/users" element={<Protected roles={['admin']}><AdminUsers/></Protected>}/>
    <Route path="/admin/products" element={<Protected roles={['admin','warehouseManager']}><AdminProducts/></Protected>}/>
    <Route path="/admin/warehouses" element={<Protected roles={['admin']}><AdminWarehouses/></Protected>}/>
    <Route path="/admin/stock" element={<Protected roles={['admin']}><StockPages/></Protected>}/>
    <Route path="/admin/orders" element={<Protected roles={['admin']}><OrdersPage processOrders/></Protected>}/>
    <Route path="/admin/requests" element={<Protected roles={['admin']}><SupplyRequests/></Protected>}/>
    <Route path="/warehouse" element={<Protected roles={['warehouseManager']}><Dashboard/></Protected>}/>
    <Route path="/warehouse/inventory" element={<Protected roles={['warehouseManager','admin']}><StockPages/></Protected>}/>
    <Route path="/warehouse/stock" element={<Protected roles={['warehouseManager','admin']}><StockPages/></Protected>}/>
    <Route path="/warehouse/transactions" element={<Protected roles={['warehouseManager','admin']}><StockPages transactions/></Protected>}/>
    <Route path="/supplier" element={<Protected roles={['supplier']}><Dashboard/></Protected>}/>
    <Route path="/supplier/products" element={<Protected roles={['supplier']}><SupplierProducts/></Protected>}/>
    <Route path="/supplier/requests" element={<Protected roles={['supplier']}><SupplyRequests/></Protected>}/>
    <Route path="/supplier/profile" element={<Protected roles={['supplier']}><SupplierProfile/></Protected>}/>
    <Route path="/sales" element={<Protected roles={['salesRepresentative']}><Dashboard/></Protected>}/>
    <Route path="/sales/catalog" element={<Protected roles={['salesRepresentative']}><SalesCatalog/></Protected>}/>
    <Route path="/sales/orders/new" element={<Protected roles={['salesRepresentative']}><CreateSalesOrder/></Protected>}/>
    <Route path="/sales/orders" element={<Protected roles={['salesRepresentative']}><OrdersPage/></Protected>}/>
    <Route path="*" element={<Navigate to="/login" replace/>}/>
  </Routes></BrowserRouter></AuthProvider>;
}
