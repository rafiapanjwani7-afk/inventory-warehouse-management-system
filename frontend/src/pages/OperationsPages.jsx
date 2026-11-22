import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ClipboardCheck, PackagePlus, RefreshCw, Search, TrendingUp } from 'lucide-react';
import api from '../services/api';
import { alert } from '../utils/alerts';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';

const inputClass = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const buttonPrimary = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50';
const buttonLight = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const money = value => `Rs. ${Number(value || 0).toLocaleString()}`;
const dateText = value => value ? new Date(value).toLocaleDateString() : '—';
const statusPill = status => <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${['Completed','Approved'].includes(status) ? 'bg-emerald-100 text-emerald-700' : ['Rejected'].includes(status) ? 'bg-red-100 text-red-700' : ['PartiallyReceived','Submitted','Counting'].includes(status) ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>{status}</span>;
function Header({ title, subtitle, action }) { return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-1 text-[11px] font-bold tracking-[.16em] text-indigo-600">STOCKFLOW OPERATIONS</p><h1 className="text-2xl font-bold tracking-tight text-slate-800 md:text-[28px]">{title}</h1><p className="mt-1.5 text-sm text-slate-500">{subtitle}</p></div>{action}</div>; }
function LoadingError({ loading, error, retry }) { if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading records…</div>; if (error) return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error} <button onClick={retry} className="ml-2 font-semibold underline">Retry</button></div>; return null; }

export function PurchaseOrdersPage() {
  const { user } = useAuth();
  const [orders,setOrders]=useState([]); const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]); const [suppliers,setSuppliers]=useState([]);
  const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [open,setOpen]=useState(false); const [receiveOrder,setReceiveOrder]=useState(null); const [saving,setSaving]=useState(false); const [search,setSearch]=useState(''); const [status,setStatus]=useState('');
  const [form,setForm]=useState({supplier:'',destinationWarehouse:'',taxRate:'0',expectedDeliveryDate:'',notes:'',lines:[{product:'',quantity:'1',unitPrice:'0'}]});
  const [receiving,setReceiving]=useState({items:[],note:''});
  const load=useCallback(async()=>{setLoading(true);setError('');try{const [o,p,w]=await Promise.all([api.get('/purchase-orders'),api.get('/products',{params:{limit:100}}),api.get('/warehouses')]);setOrders(o.data);setProducts(p.data.items||[]);setWarehouses(w.data||[]);let supplierRows=[];if(user.role==='superAdmin'){const {data}=await api.get('/users',{params:{role:'supplier'}});supplierRows=data;}else{supplierRows=(p.data.items||[]).map(x=>x.supplier).filter(Boolean);}const unique=[...new Map(supplierRows.map(x=>[x._id,x])).values()];setSuppliers(unique);}catch(e){setError(e.response?.data?.message||e.message)}finally{setLoading(false)}},[user.role]);
  useEffect(()=>{load()},[load]);
  const filtered=orders.filter(o=>(!status||o.status===status)&&`${o.poNumber} ${o.supplier?.name||''} ${o.destinationWarehouse?.name||''}`.toLowerCase().includes(search.toLowerCase()));
  const changeLine=(index,key,value)=>setForm(prev=>({...prev,lines:prev.lines.map((line,i)=>i===index?{...line,[key]:value}:line)}));
  const addLine=()=>setForm(prev=>({...prev,lines:[...prev.lines,{product:'',quantity:'1',unitPrice:'0'}]}));
  const subtotal=form.lines.reduce((sum,line)=>sum+(Number(line.quantity)||0)*(Number(line.unitPrice)||0),0); const total=subtotal*(1+(Number(form.taxRate)||0));
  const create=async e=>{e.preventDefault();setSaving(true);try{await api.post('/purchase-orders',{...form,taxRate:Number(form.taxRate),lines:form.lines.map(x=>({product:x.product,quantity:Number(x.quantity),unitPrice:Number(x.unitPrice)}))});setOpen(false);setForm({supplier:'',destinationWarehouse:'',taxRate:'0',expectedDeliveryDate:'',notes:'',lines:[{product:'',quantity:'1',unitPrice:'0'}]});await load();await alert.success('Purchase order created','Submitted for Super Admin approval.')}catch(e){alert.error('Could not create purchase order',e.response?.data?.message||e.message)}finally{setSaving(false)}};
  const act=async(order,action)=>{let reason='';if(action==='reject'){const result=await alert.confirm('Reject purchase order?',`Reject ${order.poNumber}?`,{confirmText:'Reject',danger:true});if(!result.isConfirmed)return;reason='Rejected by Super Admin';}else{const result=await alert.confirm('Approve purchase order?',`Approve ${order.poNumber}?`,{confirmText:'Approve'});if(!result.isConfirmed)return;}try{await api.patch(`/purchase-orders/${order._id}/${action}`,action==='reject'?{reason}:{});await load();alert.success(`Purchase order ${action}d`)}catch(e){alert.error('Action failed',e.response?.data?.message||e.message)}};
  const startReceive=order=>{setReceiveOrder(order);setReceiving({note:'',items:order.lines.filter(l=>l.quantity>l.receivedQuantity).map(l=>({product:l.product?._id||l.product,quantity:'',batchNumber:'',expiryDate:''}))});};
  const submitReceive=async e=>{e.preventDefault();const items=receiving.items.filter(x=>Number(x.quantity)>0).map(x=>({...x,quantity:Number(x.quantity)}));if(!items.length){alert.error('Enter receiving quantity','At least one line needs a positive quantity.');return;}setSaving(true);try{await api.post(`/purchase-orders/${receiveOrder._id}/receive`,{items,note:receiving.note});setReceiveOrder(null);await load();await alert.success('Stock received','The purchase order and warehouse stock have been updated.')}catch(e){alert.error('Receiving failed',e.response?.data?.message||e.message)}finally{setSaving(false)}};
  const productById=id=>products.find(p=>p._id===id);
  return <><Header title="Purchase orders" subtitle="Create supplier orders, approve deliveries and receive stock into the destination warehouse." action={['superAdmin','warehouseManager'].includes(user.role)&&<button className={buttonPrimary} onClick={()=>setOpen(true)}><PackagePlus size={16}/> New purchase order</button>}/>
    <div className="mb-4 flex flex-wrap gap-3"><label className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3"><Search size={16} className="text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search PO, supplier, warehouse" className="w-56 bg-transparent text-sm outline-none"/></label><select value={status} onChange={e=>setStatus(e.target.value)} className={`${inputClass} w-auto`}><option value="">All statuses</option>{['Submitted','Approved','PartiallyReceived','Completed','Rejected'].map(x=><option key={x}>{x}</option>)}</select><button className={buttonLight} onClick={load}><RefreshCw size={15}/> Refresh</button></div>
    <LoadingError loading={loading} error={error} retry={load}/>{!loading&&!error&&<DataTable columns={['PO number','Supplier','Warehouse','Created','Expected delivery','Total','Status','Actions']} rows={filtered.map(o=>({id:o._id,cells:[<span className="font-semibold" key="po">{o.poNumber}</span>,o.supplier?.name||'—',o.destinationWarehouse?.name||'—',dateText(o.createdAt),dateText(o.expectedDeliveryDate),money(o.total),statusPill(o.status),<div className="flex flex-wrap gap-2" key={o._id}>{user.role==='superAdmin'&&o.status==='Submitted'&&<><button className="text-xs font-semibold text-emerald-700" onClick={()=>act(o,'approve')}>Approve</button><button className="text-xs font-semibold text-red-600" onClick={()=>act(o,'reject')}>Reject</button></>}{['superAdmin','warehouseManager'].includes(user.role)&&['Approved','PartiallyReceived'].includes(o.status)&&<button className="text-xs font-semibold text-indigo-600" onClick={()=>startReceive(o)}>Receive</button>}<button className="text-xs font-semibold text-slate-600" onClick={()=>alert.info(o.poNumber,`${o.lines.map(l=>`${l.product?.name||'Product'}: ${l.receivedQuantity}/${l.quantity}`).join('\n')}\n\n${o.notes||''}`)}>Details</button></div>]}))} empty="No purchase orders match this filter."/>}
    <Modal open={open} title="Create purchase order" onClose={()=>!saving&&setOpen(false)} className="max-w-4xl"><form onSubmit={create} className="space-y-4"><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium">Supplier<select required className={`${inputClass} mt-1`} value={form.supplier} onChange={e=>setForm({...form,supplier:e.target.value})}><option value="">Choose supplier</option>{suppliers.map(s=><option key={s._id} value={s._id}>{s.name}</option>)}</select></label><label className="text-sm font-medium">Destination warehouse<select required className={`${inputClass} mt-1`} value={form.destinationWarehouse} onChange={e=>setForm({...form,destinationWarehouse:e.target.value})}><option value="">Choose warehouse</option>{warehouses.map(w=><option key={w._id} value={w._id}>{w.name}</option>)}</select></label><label className="text-sm font-medium">Tax rate (%)<input className={`${inputClass} mt-1`} type="number" min="0" max="100" step="0.01" value={Number(form.taxRate)*100} onChange={e=>setForm({...form,taxRate:String(Number(e.target.value)/100)})}/></label><label className="text-sm font-medium">Expected delivery date<input className={`${inputClass} mt-1`} type="date" min={new Date().toISOString().slice(0,10)} value={form.expectedDeliveryDate} onChange={e=>setForm({...form,expectedDeliveryDate:e.target.value})}/></label></div><div className="flex items-center justify-between"><h3 className="font-semibold text-slate-800">Order items</h3><button type="button" className="text-sm font-semibold text-indigo-600" onClick={addLine}>+ Add product</button></div>{form.lines.map((line,i)=><div key={i} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]"><select required className={inputClass} value={line.product} onChange={e=>changeLine(i,'product',e.target.value)}><option value="">Select product</option>{products.filter(p=>(!p.supplier||p.supplier._id===form.supplier)&&!form.lines.some((x,j)=>j!==i&&x.product===p._id)).map(p=><option key={p._id} value={p._id}>{p.name} · {p.sku}</option>)}</select><input required className={inputClass} type="number" min="1" step="1" value={line.quantity} onChange={e=>changeLine(i,'quantity',e.target.value)} placeholder="Qty"/><input required className={inputClass} type="number" min="0" step="0.01" value={line.unitPrice} onChange={e=>changeLine(i,'unitPrice',e.target.value)} placeholder="Unit price"/><button type="button" disabled={form.lines.length===1} onClick={()=>setForm(prev=>({...prev,lines:prev.lines.filter((_,j)=>j!==i)}))} className="rounded-lg px-3 text-sm text-red-600 disabled:opacity-30">Remove</button></div>)}<textarea className="w-full rounded-lg border border-slate-300 p-3 text-sm" rows="2" placeholder="Notes (optional)" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/><div className="flex justify-end border-t border-slate-200 pt-3 text-sm"><div className="space-y-1 text-right"><p>Subtotal: <b>{money(subtotal)}</b></p><p>Total incl. tax: <b className="text-lg text-indigo-700">{money(total)}</b></p></div></div><div className="flex justify-end gap-2"><button type="button" className={buttonLight} onClick={()=>setOpen(false)}>Cancel</button><button disabled={saving||!suppliers.length||!warehouses.length} className={buttonPrimary}>{saving?'Creating…':'Create & submit'}</button></div>{!suppliers.length&&<p className="text-xs text-amber-700">No suppliers were found. Assign a supplier to at least one product or create a supplier account.</p>}</form></Modal>
    <Modal open={!!receiveOrder} title={`Receive ${receiveOrder?.poNumber||'purchase order'}`} onClose={()=>!saving&&setReceiveOrder(null)} className="max-w-3xl"><form onSubmit={submitReceive} className="space-y-4"><p className="text-sm text-slate-500">Only the quantities entered here will be added to warehouse stock. Partial receiving is supported.</p>{receiveOrder?.lines.filter(l=>l.quantity>l.receivedQuantity).map((line,i)=>{const productId=line.product?._id||line.product;const state=receiving.items.find(x=>x.product===productId);const index=receiving.items.findIndex(x=>x.product===productId);return <div key={productId} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-2"><div className="sm:col-span-2"><p className="text-sm font-semibold">{line.product?.name||productById(productId)?.name||'Product'}</p><p className="text-xs text-slate-500">Remaining: {line.quantity-line.receivedQuantity} · Already received: {line.receivedQuantity}</p></div><input className={inputClass} type="number" min="0" max={line.quantity-line.receivedQuantity} step="1" placeholder="Quantity received" value={state?.quantity||''} onChange={e=>setReceiving(prev=>({...prev,items:prev.items.map((x,j)=>j===index?{...x,quantity:e.target.value}:x)}))}/><input className={inputClass} placeholder="Batch number (optional)" value={state?.batchNumber||''} onChange={e=>setReceiving(prev=>({...prev,items:prev.items.map((x,j)=>j===index?{...x,batchNumber:e.target.value}:x)}))}/>{productById(productId)?.trackExpiry&&<input required className={inputClass} type="date" min={new Date().toISOString().slice(0,10)} value={state?.expiryDate||''} onChange={e=>setReceiving(prev=>({...prev,items:prev.items.map((x,j)=>j===index?{...x,expiryDate:e.target.value}:x)}))}/>}</div>})}<textarea className="w-full rounded-lg border border-slate-300 p-3 text-sm" rows="2" placeholder="Receiving note" value={receiving.note} onChange={e=>setReceiving({...receiving,note:e.target.value})}/><div className="flex justify-end gap-2"><button type="button" className={buttonLight} onClick={()=>setReceiveOrder(null)}>Cancel</button><button className={buttonPrimary} disabled={saving}>{saving?'Receiving…':'Confirm receipt'}</button></div></form></Modal>
  </>;
}

export function StockAuditsPage() {
  const {user}=useAuth(); const [audits,setAudits]=useState([]); const [warehouses,setWarehouses]=useState([]); const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [open,setOpen]=useState(false); const [saving,setSaving]=useState(false); const [selected,setSelected]=useState(null); const [form,setForm]=useState({warehouse:'',notes:''}); const [counts,setCounts]=useState({});
  const load=useCallback(async()=>{setLoading(true);setError('');try{const [a,w]=await Promise.all([api.get('/stock-audits'),api.get('/warehouses')]);setAudits(a.data);setWarehouses(w.data)}catch(e){setError(e.response?.data?.message||e.message)}finally{setLoading(false)}},[]);useEffect(()=>{load()},[load]);
  const create=async e=>{e.preventDefault();setSaving(true);try{await api.post('/stock-audits',form);setOpen(false);setForm({warehouse:'',notes:''});await load();alert.success('Audit created','Enter physical counts for every listed product.')}catch(e){alert.error('Could not create audit',e.response?.data?.message||e.message)}finally{setSaving(false)}};
  const openAudit=a=>{setSelected(a);setCounts(Object.fromEntries(a.lines.map(line=>[line.product?._id||line.product,{countedQuantity:line.countedQuantity??'',note:line.note||''}])))};
  const saveCounts=async()=>{setSaving(true);try{const lines=Object.entries(counts).filter(([,v])=>v.countedQuantity!=='').map(([product,v])=>({product,countedQuantity:Number(v.countedQuantity),note:v.note}));await api.patch(`/stock-audits/${selected._id}/counts`,{lines});await load();const fresh=(await api.get('/stock-audits')).data.find(a=>a._id===selected._id);setSelected(fresh);alert.success('Counts saved')}catch(e){alert.error('Could not save counts',e.response?.data?.message||e.message)}finally{setSaving(false)}};
  const submitAudit=async()=>{const result=await alert.confirm('Submit this audit?', 'Submitted counts become read-only and wait for Super Admin approval.',{confirmText:'Submit audit'});if(!result.isConfirmed)return;setSaving(true);try{const lines=Object.entries(counts).filter(([,v])=>v.countedQuantity!=='').map(([product,v])=>({product,countedQuantity:Number(v.countedQuantity),note:v.note}));await api.patch(`/stock-audits/${selected._id}/counts`,{lines});await api.patch(`/stock-audits/${selected._id}/submit`);setSelected(null);await load();alert.success('Audit submitted')}catch(e){alert.error('Submission failed',e.response?.data?.message||e.message)}finally{setSaving(false)}};
  const approve=async a=>{const result=await alert.confirm('Approve stock adjustments?',`This will update warehouse stock for the variances in ${a.auditNumber}.`,{confirmText:'Approve & post'});if(!result.isConfirmed)return;try{await api.patch(`/stock-audits/${a._id}/approve`);await load();alert.success('Audit approved','Stock adjustments and transaction history have been posted.')}catch(e){alert.error('Approval failed',e.response?.data?.message||e.message)}};
  return <><Header title="Stock audit & cycle counting" subtitle="Record physical counts, review variances and post adjustments only after approval." action={<button className={buttonPrimary} onClick={()=>setOpen(true)}><ClipboardCheck size={16}/> Start stock audit</button>}/><div className="mb-4 grid gap-3 sm:grid-cols-3">{[['Open audits',audits.filter(a=>a.status==='Counting').length],['Awaiting approval',audits.filter(a=>a.status==='Submitted').length],['Approved audits',audits.filter(a=>a.status==='Approved').length]].map(([label,value])=><div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-800">{value}</p></div>)}</div><LoadingError loading={loading} error={error} retry={load}/>{!loading&&!error&&<DataTable columns={['Audit','Warehouse','Products','Created','Created by','Status','Actions']} rows={audits.map(a=>({id:a._id,cells:[<b key="n">{a.auditNumber}</b>,a.warehouse?.name,a.lines.length,dateText(a.createdAt),a.createdBy?.name||'—',statusPill(a.status),<div className="flex gap-3" key={a._id}><button className="text-xs font-semibold text-indigo-600" onClick={()=>openAudit(a)}>{a.status==='Counting'?'Enter counts':'View counts'}</button>{user.role==='superAdmin'&&a.status==='Submitted'&&<button className="text-xs font-semibold text-emerald-700" onClick={()=>approve(a)}>Approve</button>}</div>]}))} empty="No stock audits created yet."/>}<Modal open={open} title="Start a cycle count" onClose={()=>!saving&&setOpen(false)}><form onSubmit={create} className="space-y-4"><label className="block text-sm font-medium">Warehouse<select required className={`${inputClass} mt-1`} value={form.warehouse} onChange={e=>setForm({...form,warehouse:e.target.value})}><option value="">Select warehouse</option>{warehouses.map(w=><option key={w._id} value={w._id}>{w.name}</option>)}</select></label><textarea className="w-full rounded-lg border border-slate-300 p-3 text-sm" rows="3" placeholder="Audit notes (optional)" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/><button className={buttonPrimary} disabled={saving}>{saving?'Creating…':'Create count sheet'}</button></form></Modal><Modal open={!!selected} title={selected?.auditNumber||'Audit count sheet'} onClose={()=>!saving&&setSelected(null)} className="max-w-4xl"><div className="space-y-3"><p className="text-sm text-slate-500">Warehouse: {selected?.warehouse?.name} · Status: {selected?.status}. System quantities are snapshots from when this audit was created.</p><div className="max-h-[55vh] space-y-2 overflow-auto">{selected?.lines.map(line=>{const id=line.product?._id||line.product;const value=counts[id]||{};const variance=value.countedQuantity===''||value.countedQuantity===undefined?null:Number(value.countedQuantity)-line.systemQuantity;return <div key={id} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[minmax(0,1.4fr)_90px_120px_100px]"><div><p className="text-sm font-semibold">{line.product?.name||'Product'}</p><p className="text-xs text-slate-500">{line.product?.sku||''}</p></div><div className="text-sm"><span className="block text-xs text-slate-500">System</span><b>{line.systemQuantity}</b></div><label className="text-xs text-slate-500">Physical count<input disabled={selected.status!=='Counting'} type="number" min="0" step="1" className={`${inputClass} mt-1`} value={value.countedQuantity??''} onChange={e=>setCounts(prev=>({...prev,[id]:{...prev[id],countedQuantity:e.target.value}}))}/></label><div className="text-sm"><span className="block text-xs text-slate-500">Variance</span><b className={variance===null?'text-slate-400':variance===0?'text-emerald-700':variance>0?'text-indigo-700':'text-red-600'}>{variance===null?'—':variance>0?`+${variance}`:variance}</b></div><input disabled={selected.status!=='Counting'} className={`${inputClass} sm:col-span-4`} placeholder="Count note (optional)" value={value.note||''} onChange={e=>setCounts(prev=>({...prev,[id]:{...prev[id],note:e.target.value}}))}/></div>})}</div>{selected?.status==='Counting'&&<div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3"><button className={buttonLight} disabled={saving} onClick={saveCounts}>Save counts</button><button className={buttonPrimary} disabled={saving||selected.lines.some(line=>{const id=line.product?._id||line.product;return counts[id]?.countedQuantity===''||counts[id]?.countedQuantity===undefined})} onClick={submitAudit}>Submit for approval</button></div>}</div></Modal></>;
}

export function DemandForecastPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [days, setDays] = useState('90');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/forecasts', { params: { historyDays: days } });
      setData(response.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { load(); }, [load]);

  const items = useMemo(
    () => data?.items?.filter(item =>
      `${item.product.name} ${item.product.sku} ${item.warehouse.name}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ) || [],
    [data, search]
  );

  const signalClasses = {
    Urgent: 'bg-red-100 text-red-700',
    Watch: 'bg-amber-100 text-amber-800',
    Stable: 'bg-emerald-100 text-emerald-700',
    'Low Demand': 'bg-indigo-50 text-indigo-700',
    'Insufficient Data': 'bg-slate-100 text-slate-600'
  };

  const rows = items.map(item => ({
    id: `${item.product._id}-${item.warehouse._id}`,
    cells: [
      <div key="product">
        <p className="font-semibold">{item.product.name}</p>
        <p className="text-xs text-slate-500">{item.product.sku}</p>
      </div>,
      item.warehouse.name,
      item.currentStock,
      item.soldInPeriod,
      item.averageDailyDemand,
      item.forecast7Days,
      item.forecast14Days,
      item.forecast30Days,
      item.estimatedDaysOfCover === null ? 'No sales' : `${item.estimatedDaysOfCover} d`,
      <b key="reorder" title={!item.hasEnoughHistory ? 'Insufficient sales history; reorder is not recommended.' : 'Based on 30-day demand plus minimum stock level.'}>
        {item.suggestedReorderQuantity}
      </b>,
      <span key="signal" className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${signalClasses[item.demandSignal] || signalClasses['Insufficient Data']}`}>
        {item.demandSignal}
      </span>
    ]
  }));

  return <>
    <Header
      title="Stock demand forecasting"
      subtitle="Baseline demand estimates from completed sales orders. Read-only insights; no automatic stock changes."
      action={<button className={buttonLight} onClick={load}><RefreshCw size={15}/> Refresh</button>}
    />
    <div className="mb-4 flex flex-wrap gap-3">
      <select className={`${inputClass} w-auto`} value={days} onChange={event => setDays(event.target.value)}>
        <option value="30">Last 30 days</option>
        <option value="60">Last 60 days</option>
        <option value="90">Last 90 days</option>
        <option value="180">Last 180 days</option>
        <option value="365">Last 365 days</option>
      </select>
      <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3">
        <Search size={15} className="text-slate-400"/>
        <input className="w-56 text-sm outline-none" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search product or warehouse"/>
      </label>
    </div>
    <LoadingError loading={loading} error={error} retry={load}/>
    {!loading && !error && <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Products / warehouses</p>
          <p className="mt-1 text-2xl font-bold">{data?.items?.length || 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Urgent coverage</p>
          <p className="mt-1 text-2xl font-bold text-red-600">{data?.items?.filter(item => item.demandSignal === 'Urgent').length || 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Insufficient sales history</p>
          <p className="mt-1 text-2xl font-bold">{data?.items?.filter(item => item.demandSignal === 'Insufficient Data').length || 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Data basis</p>
          <p className="mt-1 text-sm font-semibold">Completed sales · {data?.historyDays} days</p>
          <p className="mt-1 text-xs text-slate-500">Minimum {data?.minimumSalesThreshold || 3} units sold</p>
        </div>
      </div>
      <DataTable
        columns={['Product', 'Warehouse', 'Current stock', 'Sold in period', 'Avg. daily demand', '7-day forecast', '14-day forecast', '30-day forecast', 'Days of cover', 'Suggested reorder', 'Signal']}
        rows={rows}
        empty="No inventory rows found for this filter."
      />
      <p className="mt-3 text-xs leading-5 text-slate-500">
        Products with fewer than {data?.minimumSalesThreshold || 3} units sold are marked Insufficient Data and receive a zero reorder suggestion. For products with enough history, the reorder estimate uses a {data?.reorderPlanningDays || 30}-day demand target plus the product's minimum stock level. Supplier lead-time data is not configured, so no lead-time assumption is included. Forecasts are estimates only and do not create purchase orders or change stock.
      </p>
    </>}
  </>;
}
