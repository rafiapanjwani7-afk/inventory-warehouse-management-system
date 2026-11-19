import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Building2, Camera, Check, CheckCircle2, Eye, FileText,
  Package, Pencil, Search, Send, Truck, XCircle
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ProductImage from '../components/ProductImage';
import UserAvatar from '../components/UserAvatar';
import { alert } from '../utils/alerts';
import uploadImage from '../utils/uploadImage';

const requestStatuses = ['Pending', 'Approved', 'In Transit', 'Received', 'Completed', 'Rejected', 'Cancelled'];
const today = () => new Date().toISOString().slice(0, 10);
const requestProductName = request => request?.product?.name || request?.proposedProduct?.name || 'Proposed product';
const formatDate = value => value ? new Date(value).toLocaleDateString() : '—';
const money = value => `Rs. ${Number(value || 0).toLocaleString()}`;

async function loadSupplierProducts() {
  const firstPage = await api.get('/products', { params: { page: 1, limit: 100 } });
  const pages = Number(firstPage.data.pages) || 1;
  const remaining = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
    api.get('/products', { params: { page: index + 2, limit: 100 } })
  ));
  return [
    ...(firstPage.data.items || []),
    ...remaining.flatMap(response => response.data.items || [])
  ];
}

function PageTitle({ title, description, action }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <p className="text-[11px] font-bold tracking-[0.16em] text-indigo-600">STOCKFLOW · SUPPLIER PORTAL</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-800 md:text-[28px]">{title}</h1>
      {description && <p className="mt-1.5 text-sm text-slate-500">{description}</p>}
    </div>
    {action}
  </div>;
}

function StatusBadge({ status }) {
  const styles = {
    Pending: 'bg-amber-50 text-amber-700 ring-amber-200',
    Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    'In Transit': 'bg-sky-50 text-sky-700 ring-sky-200',
    Received: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    Completed: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    Rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
    Cancelled: 'bg-slate-100 text-slate-600 ring-slate-200'
  };
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[status] || styles.Pending}`}>{status}</span>;
}

function Field({ label, className = '', textarea = false, ...props }) {
  const Component = textarea ? 'textarea' : 'input';
  return <label className={`block ${className}`}>
    <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
    <Component {...props} className={`w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 ${textarea ? 'min-h-24 resize-y' : 'h-11'} ${props.className || ''}`}/>
  </label>;
}

function SelectField({ label, value, onChange, options, className = '', ariaLabel }) {
  return <label className={`block ${className}`}>
    <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
    <select aria-label={ariaLabel || label} value={value} onChange={event => onChange(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100">
      {options.map(([optionValue, optionLabel]) => <option key={optionValue || 'all'} value={optionValue}>{optionLabel}</option>)}
    </select>
  </label>;
}

function SearchableSelect({ label, value, options, onChange, placeholder, renderOption }) {
  const selected = options.find(option => option.id === value);
  const [query, setQuery] = useState(selected?.label || '');
  const [open, setOpen] = useState(false);
  const matches = options.filter(option => option.label.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 30);
  return <div className="relative">
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <input
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        value={open || query ? query : selected?.label || ''}
        placeholder={placeholder}
        onFocus={() => { setQuery(selected?.label || ''); setOpen(true); }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onChange={event => {
          setQuery(event.target.value);
          onChange('');
          setOpen(true);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'Enter' && matches.length === 1) {
            event.preventDefault();
            onChange(matches[0].id);
            setQuery(matches[0].label);
            setOpen(false);
          }
        }}
        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
      />
    </label>
    {open && <div role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
      {matches.length ? matches.map(option => <button
        key={option.id}
        type="button"
        role="option"
        aria-selected={value === option.id}
        onMouseDown={event => event.preventDefault()}
        onClick={() => { onChange(option.id); setQuery(option.label); setOpen(false); }}
        className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-slate-50"
      >
        {renderOption ? renderOption(option) : <span className="text-sm font-medium text-slate-800">{option.label}</span>}
      </button>) : <p className="px-3 py-4 text-center text-sm text-slate-500">No matching options.</p>}
    </div>}
  </div>;
}

function useSupplyRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const fetchRequests = useCallback(async () => {
    const { data } = await api.get('/supply-requests');
    return Array.isArray(data) ? data : [];
  }, []);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRequests(await fetchRequests());
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Could not load supply requests.');
    } finally { setLoading(false); }
  }, [fetchRequests]);
  useEffect(() => {
    let active = true;
    fetchRequests().then(data => {
      if (active) { setRequests(data); setError(''); }
    }).catch(requestError => {
      if (active) setError(requestError.response?.data?.message || requestError.message || 'Could not load supply requests.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [fetchRequests]);
  return { requests, loading, error, load };
}

function RequestDetails({ request }) {
  const productName = requestProductName(request);
  return <div className="space-y-5">
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <ProductImage src={request.product} alt={productName} className="h-14 w-14 shrink-0"/>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-slate-800">{productName}</p>
        <p className="mt-1 text-xs text-slate-500">{request.product?.sku ? `SKU ${request.product.sku}` : 'New product proposal'} · {request.product?.category || request.proposedProduct?.category || 'Uncategorized'}</p>
      </div>
      <StatusBadge status={request.status}/>
    </div>
    <dl className="grid gap-3 sm:grid-cols-2">
      <Detail label="Requested warehouse" value={request.warehouse?.name}/>
      <Detail label="Requested quantity" value={request.quantity}/>
      <Detail label="Proposed unit price" value={money(request.unitPrice || request.product?.price)}/>
      <Detail label="Expected delivery" value={formatDate(request.expectedDeliveryDate)}/>
      <Detail label="Submitted" value={formatDate(request.createdAt)}/>
      <Detail label="Requested batch / expiry" value={request.batchNumber ? `${request.batchNumber} · ${formatDate(request.expiryDate)}` : 'Not expiry-tracked'}/>
    </dl>
    {request.proposedProduct?.description && <Detail label="Proposed product description" value={request.proposedProduct.description}/>}
    {request.notes && <Detail label="Supplier notes" value={request.notes}/>}
    {request.adminRemarks && <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Admin remarks</p><p className="mt-2 whitespace-pre-wrap text-sm text-indigo-950">{request.adminRemarks}</p></div>}
    {request.legacyReceipt && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-semibold">Previously received</p><p className="mt-1">This request was completed under the earlier approval workflow. It is retained for history and cannot be dispatched or received again.</p></div>}
    {request.dispatch && <div className="rounded-xl border border-slate-200 p-4"><h3 className="font-semibold text-slate-800">Delivery tracking</h3><dl className="mt-3 grid gap-3 sm:grid-cols-2"><Detail label="Dispatch date" value={formatDate(request.dispatch.date)}/><Detail label="Dispatch quantity" value={request.dispatch.quantity}/><Detail label="Courier / transport" value={request.dispatch.carrier}/><Detail label="Tracking number" value={request.dispatch.trackingNumber}/>{(request.dispatch.batchNumber || request.dispatch.expiryDate) && <Detail label="Dispatch batch / expiry" value={`${request.dispatch.batchNumber || '—'} · ${formatDate(request.dispatch.expiryDate)}`} />}{request.dispatch.notes && <Detail label="Delivery notes" value={request.dispatch.notes}/>}</dl></div>}
    {request.receipt && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><h3 className="font-semibold text-emerald-900">Warehouse receipt verified</h3><dl className="mt-3 grid gap-3 sm:grid-cols-2"><Detail label="Received quantity" value={request.receipt.quantity}/><Detail label="Received at" value={formatDate(request.receipt.receivedAt)}/><Detail label="Verified by" value={request.receipt.receivedBy?.name}/>{request.receipt.notes && <Detail label="Receipt notes" value={request.receipt.notes}/>}</dl></div>}
  </div>;
}

function Detail({ label, value }) {
  return <div className="min-w-0"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value || '—'}</dd></div>;
}

function SupplierDispatchModal({ request, onClose, onDispatched }) {
  const [form, setForm] = useState(() => ({
    dispatchDate: today(),
    dispatchQuantity: String(request.quantity),
    carrier: request.dispatch?.carrier || '',
    trackingNumber: request.dispatch?.trackingNumber || '',
    batchNumber: request.dispatch?.batchNumber || request.batchNumber || '',
    expiryDate: request.dispatch?.expiryDate
      ? new Date(request.dispatch.expiryDate).toISOString().slice(0, 10)
      : request.expiryDate ? new Date(request.expiryDate).toISOString().slice(0, 10) : '',
    deliveryNotes: request.dispatch?.notes || ''
  }));
  const [saving, setSaving] = useState(false);
  const trackedProduct = Boolean(request.product?.trackExpiry);

  const submitDispatch = async event => {
    event.preventDefault();
    const hasBatchNumber = Boolean(form.batchNumber.trim());
    const hasExpiryDate = Boolean(form.expiryDate);
    if (hasBatchNumber !== hasExpiryDate) {
      alert.error('Incomplete batch details', 'Provide both a batch number and expiry date, or leave both blank.');
      return;
    }
    setSaving(true);
    try {
      await api.patch(`/supply-requests/${request._id}/dispatch`, {
        ...form, dispatchQuantity: Number(form.dispatchQuantity)
      });
      await onDispatched();
      onClose();
      alert.success('Dispatch details submitted', 'The assigned warehouse has been notified of the shipment.');
    } catch (requestError) {
      setSaving(false);
      alert.error('Could not submit dispatch', requestError.response?.data?.message || requestError.message);
    }
  };

  return <Modal open title="Dispatch product" onClose={() => !saving && onClose()} className="max-w-2xl">
    <form onSubmit={submitDispatch} className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="font-semibold text-slate-800">{requestProductName(request)}</p><p className="mt-1 text-xs text-slate-500">{request.warehouse?.name} · {request.quantity} units approved</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Dispatch date" type="date" max={today()} value={form.dispatchDate} onChange={event => setForm(current => ({ ...current, dispatchDate: event.target.value }))} required/>
        <Field label="Dispatched quantity" type="number" min="1" max={request.quantity} step="1" value={form.dispatchQuantity} onChange={event => setForm(current => ({ ...current, dispatchQuantity: event.target.value }))} required/>
        <Field label="Courier name / transport company" value={form.carrier} onChange={event => setForm(current => ({ ...current, carrier: event.target.value }))} maxLength="120" required/>
        <Field label="Tracking number" value={form.trackingNumber} onChange={event => setForm(current => ({ ...current, trackingNumber: event.target.value }))} maxLength="120" required/>
        <Field label="Batch / lot number" value={form.batchNumber} onChange={event => setForm(current => ({ ...current, batchNumber: event.target.value }))} maxLength="100" required={trackedProduct}/>
        <Field label="Expiry date" type="date" min={today()} value={form.expiryDate} onChange={event => setForm(current => ({ ...current, expiryDate: event.target.value }))} required={trackedProduct}/>
        <Field label="Delivery notes" textarea className="sm:col-span-2" value={form.deliveryNotes} onChange={event => setForm(current => ({ ...current, deliveryNotes: event.target.value }))} maxLength="1000"/>
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><button type="button" onClick={onClose} disabled={saving} className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 disabled:opacity-60">Cancel</button><button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-60"><Truck size={15}/>{saving ? 'Submitting…' : 'Dispatch Product'}</button></div>
    </form>
  </Modal>;
}

export function SupplierRequestsPage() {
  const { requests, loading, error, load } = useSupplyRequests();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState(null);
  const [dispatching, setDispatching] = useState(null);
  const filtered = useMemo(() => requests.filter(request => {
    const text = `${requestProductName(request)} ${request.product?.sku || ''} ${request.warehouse?.name || ''} ${request.dispatch?.trackingNumber || ''}`.toLowerCase();
    return (status === 'all' || request.status === status) && text.includes(search.trim().toLowerCase());
  }), [requests, search, status]);

  const cancel = async request => {
    const result = await alert.confirm('Cancel supply request?', 'Only pending requests can be cancelled.', { confirmText: 'Cancel request', danger: true });
    if (!result.isConfirmed) return;
    try {
      await api.delete(`/supply-requests/${request._id}`);
      await load();
      alert.success('Request cancelled', 'The pending request was cancelled and remains in your history.');
    } catch (requestError) {
      alert.error('Could not cancel request', requestError.response?.data?.message || requestError.message);
    }
  };

  return <div>
    <PageTitle title="My supply requests" description="Review decisions, update pending requests, and follow each request through delivery." action={<Link to="/supplier/requests/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"><Package size={16}/>Create request</Link>}/>
    <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
      <label className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input aria-label="Search supply requests" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search product, warehouse or tracking number" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"/></label>
      <SelectField label="" ariaLabel="Filter supply requests by status" value={status} onChange={setStatus} options={[['all', 'All statuses'], ...requestStatuses.map(value => [value, value])]}/>
    </div>
    {loading ? <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white"/> : error
      ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{error}<button onClick={load} className="ml-3 font-semibold underline">Try again</button></div>
      : <DataTable columns={['Product', 'Warehouse', 'Quantity', 'Expected delivery', 'Submitted', 'Status', 'Actions']} empty="No supply requests match this search." rows={filtered.map(request => ({
        id: request._id,
        cells: [
          <div className="flex min-w-44 items-center gap-2" key={`${request._id}-product`}><ProductImage src={request.product} alt={requestProductName(request)} className="h-10 w-10 shrink-0"/><div className="min-w-0"><p className="truncate font-semibold text-slate-800">{requestProductName(request)}</p><p className="truncate text-xs text-slate-500">{request.product?.sku || (request.proposedProduct ? 'Proposed product' : '—')}</p></div></div>,
          request.warehouse?.name || '—',
          request.quantity,
          formatDate(request.expectedDeliveryDate),
          formatDate(request.createdAt),
          <StatusBadge key={`${request._id}-status`} status={request.status}/>,
          <div key={`${request._id}-actions`} className="flex items-center gap-1">
            <button type="button" aria-label="View request details" title="View details" onClick={() => setSelected(request)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-600"><Eye size={16}/></button>
            {request.status === 'Approved' && <button type="button" aria-label={`Dispatch product for ${requestProductName(request)}`} title="Dispatch Product" onClick={() => setDispatching(request)} className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white hover:bg-indigo-700"><Truck size={14}/>Dispatch Product</button>}
            {request.status === 'Pending' && <>
              <Link aria-label="Edit request" title="Edit request" to={`/supplier/requests/new?edit=${request._id}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-600"><Pencil size={15}/></Link>
              <button type="button" aria-label="Cancel request" title="Cancel request" onClick={() => cancel(request)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"><XCircle size={16}/></button>
            </>}
          </div>
        ]
      }))}/>}
    <Modal open={Boolean(selected)} title="Supply request details" onClose={() => setSelected(null)} className="max-w-2xl">
      {selected && <RequestDetails request={selected}/>}
    </Modal>
    {dispatching && <SupplierDispatchModal key={dispatching._id} request={dispatching} onClose={() => setDispatching(null)} onDispatched={load}/>}
  </div>;
}

const emptyRequestForm = {
  productType: 'existing', product: '', proposedName: '', proposedCategory: '', proposedDescription: '',
  warehouse: '', quantity: '', unitPrice: '', expectedDeliveryDate: '', notes: '', batchNumber: '', expiryDate: ''
};

export function CreateSupplyRequestPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const editId = searchParams.get('edit');
  const [form, setForm] = useState(emptyRequestForm);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const selectedProduct = products.find(product => product._id === form.product);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [supplierProducts, warehouseResponse] = await Promise.all([
          loadSupplierProducts(),
          api.get('/warehouses')
        ]);
        if (!active) return;
        setProducts(supplierProducts);
        setWarehouses(warehouseResponse.data || []);
        if (editId) {
          const { data: request } = await api.get(`/supply-requests/${editId}`);
          if (!active) return;
          setForm({
            productType: request.product ? 'existing' : 'proposed',
            product: request.product?._id || '',
            proposedName: request.proposedProduct?.name || '',
            proposedCategory: request.proposedProduct?.category || '',
            proposedDescription: request.proposedProduct?.description || '',
            warehouse: request.warehouse?._id || '',
            quantity: String(request.quantity || ''),
            unitPrice: String(request.unitPrice ?? request.product?.price ?? ''),
            expectedDeliveryDate: request.expectedDeliveryDate ? new Date(request.expectedDeliveryDate).toISOString().slice(0, 10) : '',
            notes: request.notes || '',
            batchNumber: request.batchNumber || '',
            expiryDate: request.expiryDate ? new Date(request.expiryDate).toISOString().slice(0, 10) : ''
          });
        }
        setError('');
      } catch (requestError) {
        setError(requestError.response?.data?.message || requestError.message || 'Could not load products and warehouses.');
      } finally { if (active) setLoading(false); }
    };
    load();
    return () => { active = false; };
  }, [editId]);

  const submit = async event => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        product: form.productType === 'existing' ? form.product : '',
        proposedProduct: form.productType === 'proposed' ? {
          name: form.proposedName,
          category: form.proposedCategory,
          description: form.proposedDescription
        } : null,
        warehouse: form.warehouse,
        quantity: Number(form.quantity),
        unitPrice: Number(form.unitPrice),
        expectedDeliveryDate: form.expectedDeliveryDate,
        notes: form.notes,
        batchNumber: selectedProduct?.trackExpiry ? form.batchNumber : '',
        expiryDate: selectedProduct?.trackExpiry ? form.expiryDate : ''
      };
      if (editId) await api.put(`/supply-requests/${editId}`, payload);
      else await api.post('/supply-requests', payload);
      await alert.success(editId ? 'Request updated' : 'Request submitted', 'You can follow the request status from My Supply Requests.');
      navigate('/supplier/requests');
    } catch (requestError) {
      alert.error(editId ? 'Could not update request' : 'Could not submit request', requestError.response?.data?.message || requestError.message);
    } finally { setSaving(false); }
  };

  return <div>
    <PageTitle title={editId ? 'Edit supply request' : 'Create supply request'} description={editId ? 'Only pending requests can be edited.' : 'Request supply of an associated product or propose a new product for admin review.'} action={<Link to="/supplier/requests" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><ArrowLeft size={16}/>My requests</Link>}/>
    {loading ? <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white"/> : error
      ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{error}<Link to="/supplier/requests" className="ml-3 font-semibold underline">Return to requests</Link></div>
      : <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          {[['existing', 'Existing product', 'Request a product already associated with your supplier account.'], ['proposed', 'Propose a new product', 'Submit product information for admin review.']].map(([value, title, description]) => <button key={value} type="button" onClick={() => setForm(current => ({ ...current, productType: value, batchNumber: '', expiryDate: '' }))} className={`rounded-xl border p-4 text-left transition ${form.productType === value ? 'border-indigo-400 bg-indigo-50 ring-2 ring-indigo-100' : 'border-slate-200 hover:bg-slate-50'}`}><span className="font-semibold text-slate-800">{title}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span></button>)}
        </div>
        <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
          {form.productType === 'existing' ? <div className="space-y-3">
            <SearchableSelect label="Product" value={form.product} options={products.map(product => ({ id: product._id, label: `${product.name} · ${product.sku}`, product }))} placeholder="Search products by name or SKU" onChange={id => {
              const product = products.find(item => item._id === id);
              setForm(current => ({ ...current, product: id, unitPrice: product ? String(product.price) : '', batchNumber: '', expiryDate: '' }));
            }} renderOption={option => <><ProductImage src={option.product} alt={option.product.name} className="h-10 w-10 shrink-0"/><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{option.product.name}</span><span className="block truncate text-xs text-slate-500">SKU {option.product.sku} · {option.product.category}</span></span></>}/>
            {selectedProduct && <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><ProductImage src={selectedProduct} alt={selectedProduct.name} className="h-12 w-12 shrink-0"/><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{selectedProduct.name}</p><p className="truncate text-xs text-slate-500">SKU {selectedProduct.sku} · {selectedProduct.category}</p></div></div>}
          </div> : <div className="space-y-4">
            <Field label="Product name" value={form.proposedName} onChange={event => setForm(current => ({ ...current, proposedName: event.target.value }))} maxLength="120" required/>
            <Field label="Product category" value={form.proposedCategory} onChange={event => setForm(current => ({ ...current, proposedCategory: event.target.value }))} maxLength="80" required/>
            <Field label="Product description" textarea value={form.proposedDescription} onChange={event => setForm(current => ({ ...current, proposedDescription: event.target.value }))} maxLength="2000"/>
          </div>}
          <div className="space-y-4">
            <SearchableSelect label="Requested warehouse" value={form.warehouse} options={warehouses.map(warehouse => ({ id: warehouse._id, label: `${warehouse.name} · ${warehouse.location || 'Warehouse'}`, warehouse }))} placeholder="Search warehouses by name or location" onChange={id => setForm(current => ({ ...current, warehouse: id }))} renderOption={option => <><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><Building2 size={17}/></span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{option.warehouse.name}</span><span className="block truncate text-xs text-slate-500">{option.warehouse.location || 'Warehouse location not provided'}</span></span></>}/>
            {form.warehouse && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"><p className="font-semibold text-slate-800">{warehouses.find(warehouse => warehouse._id === form.warehouse)?.name}</p><p className="mt-1 text-xs text-slate-500">{warehouses.find(warehouse => warehouse._id === form.warehouse)?.location}</p></div>}
          </div>
          <Field label="Quantity" type="number" min="1" step="1" value={form.quantity} onChange={event => setForm(current => ({ ...current, quantity: event.target.value }))} required/>
          <Field label="Proposed unit price (Rs.)" type="number" min="0.01" step="0.01" value={form.unitPrice} onChange={event => setForm(current => ({ ...current, unitPrice: event.target.value }))} required/>
          <Field label="Expected delivery date" type="date" min={today()} value={form.expectedDeliveryDate} onChange={event => setForm(current => ({ ...current, expectedDeliveryDate: event.target.value }))} required/>
          {selectedProduct?.trackExpiry && <>
            <Field label="Batch / lot number" value={form.batchNumber} onChange={event => setForm(current => ({ ...current, batchNumber: event.target.value }))} maxLength="100" required/>
            <Field label="Expiry date" type="date" min={today()} value={form.expiryDate} onChange={event => setForm(current => ({ ...current, expiryDate: event.target.value }))} required/>
            {form.expiryDate && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 lg:col-start-2"><p className="font-semibold">Expiry preview</p><p className="mt-1">This batch will be checked again by the warehouse when it is received.</p></div>}
          </>}
          <Field label="Notes" textarea className="lg:col-span-2" value={form.notes} onChange={event => setForm(current => ({ ...current, notes: event.target.value }))} maxLength="1000" placeholder="Optional product or delivery notes"/>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-5">
          <Link to="/supplier/requests" className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</Link>
          <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">{saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"/> : <Send size={15}/>} {saving ? 'Saving…' : editId ? 'Save changes' : 'Submit request'}</button>
        </div>
      </form>}
  </div>;
}

export function SupplierDeliveriesPage() {
  const { requests, loading, error, load } = useSupplyRequests();
  const [dispatching, setDispatching] = useState(null);
  const deliveries = requests.filter(request => ['Approved', 'In Transit', 'Received', 'Completed'].includes(request.status));

  return <div>
    <PageTitle title="My deliveries" description="Submit shipment details for approved requests and track warehouse receipt."/>
    {loading ? <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white"/> : error
      ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{error}<button onClick={load} className="ml-3 font-semibold underline">Try again</button></div>
      : <DataTable columns={['Product', 'Warehouse', 'Quantity', 'Courier / tracking', 'Dispatch', 'Batch / expiry', 'Receipt', 'Status', 'Action']} empty="Approved and received deliveries will appear here." rows={deliveries.map(request => ({
        id: request._id,
        cells: [
          <div className="flex min-w-44 items-center gap-2" key={`${request._id}-product`}><ProductImage src={request.product} alt={requestProductName(request)} className="h-10 w-10 shrink-0"/><div><p className="font-semibold text-slate-800">{requestProductName(request)}</p><p className="text-xs text-slate-500">Request {request._id.slice(-6)}</p></div></div>,
          request.warehouse?.name || '—',
          request.dispatch?.quantity || request.quantity,
          request.dispatch ? <div key={`${request._id}-tracking`} className="max-w-44"><p className="truncate font-medium text-slate-800">{request.dispatch.carrier}</p><p className="truncate text-xs text-slate-500">{request.dispatch.trackingNumber}</p></div> : 'Awaiting dispatch',
          formatDate(request.dispatch?.date),
          (request.dispatch?.batchNumber || request.batchNumber || request.dispatch?.expiryDate || request.expiryDate)
            ? `${request.dispatch?.batchNumber || request.batchNumber || '—'} · ${formatDate(request.dispatch?.expiryDate || request.expiryDate)}`
            : '—',
          request.receipt ? `${request.receipt.quantity} received · ${formatDate(request.receipt.receivedAt)}` : request.legacyReceipt ? 'Previously received' : 'Awaiting warehouse',
          <StatusBadge key={`${request._id}-status`} status={request.status}/>,
          request.status === 'Approved'
            ? <button type="button" onClick={() => setDispatching(request)} className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white hover:bg-indigo-700"><Truck size={14}/>Submit dispatch</button>
            : <button type="button" onClick={() => setDispatching(request)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Eye size={14}/>Details</button>
        ]
      }))}/>}
    {dispatching?.status === 'Approved'
      ? <SupplierDispatchModal key={dispatching._id} request={dispatching} onClose={() => setDispatching(null)} onDispatched={load}/>
      : <Modal open={Boolean(dispatching)} title="Delivery tracking" onClose={() => setDispatching(null)} className="max-w-2xl">{dispatching && <RequestDetails request={dispatching}/>}</Modal>}
  </div>;
}

export function WarehouseReceiptsPage() {
  const { requests, loading, error, load } = useSupplyRequests();
  const [receiving, setReceiving] = useState(null);
  const [form, setForm] = useState({ receivedQuantity: '', receiptNotes: '' });
  const [saving, setSaving] = useState(false);
  const inTransit = requests.filter(request => request.status === 'In Transit');
  const startReceipt = request => {
    setReceiving(request);
    setForm({ receivedQuantity: String(request.dispatch?.quantity || request.quantity), receiptNotes: '' });
  };
  const submitReceipt = async event => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.patch(`/supply-requests/${receiving._id}/receive`, {
        ...form, receivedQuantity: Number(form.receivedQuantity)
      });
      setReceiving(null);
      await load();
      alert.success('Receipt verified', 'Verified stock and its transaction history were updated atomically.');
    } catch (requestError) {
      alert.error('Could not verify receipt', requestError.response?.data?.message || requestError.message);
    } finally { setSaving(false); }
  };
  return <div>
    <PageTitle title="Supply receipts" description="Verify shipments assigned to your warehouse. Inventory is added only after receipt confirmation."/>
    {loading ? <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white"/> : error
      ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{error}<button onClick={load} className="ml-3 font-semibold underline">Try again</button></div>
      : <DataTable columns={['Product', 'Supplier', 'Dispatch details', 'Expected', 'Batch / expiry', 'Status', 'Action']} empty="No in-transit supplier deliveries are assigned to your warehouse." rows={inTransit.map(request => ({
        id: request._id,
        cells: [
          <div className="flex min-w-40 items-center gap-2" key={`${request._id}-product`}><ProductImage src={request.product} alt={requestProductName(request)} className="h-10 w-10 shrink-0"/><div><p className="font-semibold text-slate-800">{requestProductName(request)}</p><p className="text-xs text-slate-500">{request.dispatch?.quantity} dispatched</p></div></div>,
          request.supplier?.companyName || request.supplier?.name || '—',
          <div key={`${request._id}-dispatch`}><p className="font-medium text-slate-800">{request.dispatch?.carrier}</p><p className="text-xs text-slate-500">{request.dispatch?.trackingNumber}</p></div>,
          formatDate(request.expectedDeliveryDate),
          (request.dispatch?.batchNumber || request.batchNumber || request.dispatch?.expiryDate || request.expiryDate)
            ? `${request.dispatch?.batchNumber || request.batchNumber || '—'} · ${formatDate(request.dispatch?.expiryDate || request.expiryDate)}`
            : '—',
          <StatusBadge key={`${request._id}-status`} status={request.status}/>,
          <button key={`${request._id}-receive`} type="button" onClick={() => startReceipt(request)} className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"><CheckCircle2 size={14}/>Verify receipt</button>
        ]
      }))}/>}
    <Modal open={Boolean(receiving)} title="Verify warehouse receipt" onClose={() => setReceiving(null)} className="max-w-xl">
      {receiving && <form onSubmit={submitReceipt} className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-3"><ProductImage src={receiving.product} alt={requestProductName(receiving)} className="h-12 w-12 shrink-0"/><div><p className="font-semibold text-slate-800">{requestProductName(receiving)}</p><p className="mt-1 text-xs text-slate-500">{receiving.supplier?.companyName || receiving.supplier?.name} · {receiving.warehouse?.name}</p></div></div>
          <dl className="mt-4 grid grid-cols-2 gap-3"><Detail label="Dispatch quantity" value={receiving.dispatch?.quantity}/><Detail label="Tracking number" value={receiving.dispatch?.trackingNumber}/>{(receiving.dispatch?.batchNumber || receiving.batchNumber) && <Detail label="Batch / expiry" value={`${receiving.dispatch?.batchNumber || receiving.batchNumber} · ${formatDate(receiving.dispatch?.expiryDate || receiving.expiryDate)}`}/>}</dl>
        </div>
        <Field label="Actual quantity received" type="number" min="1" step="1" value={form.receivedQuantity} onChange={event => setForm(current => ({ ...current, receivedQuantity: event.target.value }))} required/>
        <Field label="Receipt notes / discrepancy" textarea maxLength="1000" value={form.receiptNotes} onChange={event => setForm(current => ({ ...current, receiptNotes: event.target.value }))} placeholder="Record damaged, missing, or excess units and other checks"/>
        <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">Confirm the physical count before submitting. Only this verified quantity will be added to warehouse inventory.</p>
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><button type="button" onClick={() => setReceiving(null)} className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700">Cancel</button><button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white disabled:opacity-60"><Check size={15}/>{saving ? 'Verifying…' : 'Verify and receive'}</button></div>
      </form>}
    </Modal>
  </div>;
}

export function SupplierProductsPage() {
  const { requests, loading, error, load } = useSupplyRequests();
  const products = requests.filter(request => ['Received', 'Completed'].includes(request.status));
  return <div>
    <PageTitle title="Supplied products" description="Products and quantities verified by warehouse teams from your received deliveries." action={<Link to="/supplier/history" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"><FileText size={16}/>Supply history</Link>}/>
    {loading ? <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white"/> : error
      ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{error}<button onClick={load} className="ml-3 font-semibold underline">Try again</button></div>
      : <DataTable columns={['Product', 'SKU', 'Category', 'Quantity supplied', 'Warehouse', 'Batch', 'Supply date', 'Status']} empty="Received, warehouse-verified products will appear here." rows={products.map(request => ({
        id: request._id,
        cells: [
          <div className="flex min-w-40 items-center gap-2" key={`${request._id}-product`}><ProductImage src={request.product} alt={requestProductName(request)} className="h-10 w-10 shrink-0"/><span className="font-semibold text-slate-800">{requestProductName(request)}</span></div>,
          request.product?.sku || '—',
          request.product?.category || request.proposedProduct?.category || '—',
          request.receipt?.quantity || (request.legacyReceipt ? request.quantity : '—'),
          request.warehouse?.name || '—',
          request.dispatch?.batchNumber || request.batchNumber || '—',
          formatDate(request.receipt?.receivedAt || (request.legacyReceipt ? request.updatedAt : null)),
          <StatusBadge key={`${request._id}-status`} status={request.status}/>
        ]
      }))}/>}
  </div>;
}

export function SupplierHistoryPage() {
  const { requests, loading, error, load } = useSupplyRequests();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [month, setMonth] = useState('');
  const filtered = requests.filter(request => {
    const text = `${requestProductName(request)} ${request.product?.sku || ''} ${request.warehouse?.name || ''}`.toLowerCase();
    const createdMonth = request.createdAt ? new Date(request.createdAt).toISOString().slice(0, 7) : '';
    return (status === 'all' || request.status === status)
      && (!month || createdMonth === month)
      && text.includes(search.trim().toLowerCase());
  });
  return <div>
    <PageTitle title="Supply history" description="Search and review every submitted request, shipment and warehouse receipt."/>
    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      <label className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input aria-label="Search supply history" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search products or warehouse" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"/></label>
      <SelectField label="" ariaLabel="Filter supply history by status" value={status} onChange={setStatus} options={[['all', 'All statuses'], ...requestStatuses.map(value => [value, value])]}/>
      <Field aria-label="Filter by month" label="" type="month" value={month} onChange={event => setMonth(event.target.value)}/>
    </div>
    {loading ? <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white"/> : error
      ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{error}<button onClick={load} className="ml-3 font-semibold underline">Try again</button></div>
      : <DataTable columns={['Submitted', 'Product', 'Warehouse', 'Requested', 'Received', 'Dispatch tracking', 'Status']} empty="No supply history matches these filters." rows={filtered.map(request => ({
        id: request._id,
        cells: [
          formatDate(request.createdAt),
          <div className="flex min-w-40 items-center gap-2" key={`${request._id}-product`}><ProductImage src={request.product} alt={requestProductName(request)} className="h-9 w-9 shrink-0"/><span className="font-medium text-slate-800">{requestProductName(request)}</span></div>,
          request.warehouse?.name || '—',
          request.quantity,
          request.receipt?.quantity ?? '—',
          request.dispatch ? `${request.dispatch.carrier} · ${request.dispatch.trackingNumber}` : '—',
          <StatusBadge key={`${request._id}-status`} status={request.status}/>
        ]
      }))}/>}
  </div>;
}

export function SupplierProfilePage() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', companyName: '', address: '', productCategories: '', businessDetails: '' });
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const fileInput = useRef(null);
  const objectUrl = useRef('');
  const applyProfile = useCallback(data => {
    setProfile(data);
    updateUser(data);
    setForm({
        name: data.name || '', email: data.email || '', phone: data.phone || '',
        companyName: data.companyName || '', address: data.address || '',
        productCategories: (data.productCategories || []).join(', '),
        businessDetails: data.businessDetails || ''
      });
  }, [updateUser]);
  const fetchProfile = useCallback(async () => {
    const { data } = await api.get('/users/me');
    return data;
  }, []);
  const load = useCallback(async () => {
    setLoading(true);
    try { applyProfile(await fetchProfile()); setError(''); }
    catch (requestError) { setError(requestError.response?.data?.message || requestError.message || 'Could not load supplier profile.'); }
    finally { setLoading(false); }
  }, [applyProfile, fetchProfile]);
  useEffect(() => {
    let active = true;
    fetchProfile().then(data => {
      if (active) { applyProfile(data); setError(''); }
    }).catch(requestError => {
      if (active) setError(requestError.response?.data?.message || requestError.message || 'Could not load supplier profile.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [applyProfile, fetchProfile]);
  useEffect(() => () => { if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); }, []);
  const chooseLogo = event => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) || selected.size > 5 * 1024 * 1024) {
      alert.error('Unsupported company logo', 'Choose a JPG, PNG, or WEBP image up to 5 MB.');
      return;
    }
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(selected);
    setPreviewUrl(objectUrl.current);
    setFile(selected);
  };
  const save = async event => {
    event.preventDefault();
    const categories = form.productCategories.split(/[,\n]/).map(value => value.trim()).filter(Boolean);
    if (categories.length > 30 || categories.some(category => category.length > 80)) {
      alert.error('Check product categories', 'Enter up to 30 categories, each no longer than 80 characters.');
      return;
    }
    setSaving(true);
    try {
      const updates = {
        name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(),
        companyName: form.companyName.trim(), address: form.address.trim(),
        productCategories: categories,
        businessDetails: form.businessDetails.trim()
      };
      if (file) {
        const image = await uploadImage(file, { folder: `users/${profile._id}`, onProgress: setProgress });
        updates.image = image.imageUrl;
        updates.imageFileId = image.imageFileId;
      }
      const { data } = await api.put('/users/me/profile', updates);
      setProfile(data);
      updateUser(data);
      setFile(null);
      setPreviewUrl('');
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = '';
      await alert.success('Supplier profile updated', 'Your company and contact details have been saved.');
    } catch (requestError) {
      alert.error('Could not update supplier profile', requestError.response?.data?.message || requestError.message);
    } finally { setSaving(false); }
  };
  const displayedImage = previewUrl || profile?.image;
  return <div>
    <PageTitle title="Supplier profile" description="Manage your company details, contact person, product categories, and company logo."/>
    {loading ? <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white"/> : error && !profile
      ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">{error}<button onClick={load} className="ml-3 font-semibold underline">Try again</button></div>
      : <form onSubmit={save} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-slate-200 pb-6">
          <div className="relative">
            <UserAvatar user={{ ...profile, image: displayedImage }} size="h-20 w-20" iconSize={30}/>
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseLogo} className="sr-only"/>
          </div>
          <div className="min-w-0 flex-1"><h2 className="font-semibold text-slate-800">Company logo</h2><p className="mt-1 text-xs text-slate-500">JPG, PNG, or WEBP · maximum 5 MB</p>{saving && file && <p className="mt-1 text-xs text-slate-500">Uploading {progress}%</p>}</div>
          <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Camera size={15}/>{file || profile?.image ? 'Change logo' : 'Upload logo'}</button>
        </div>
        <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
          <Field label="Company name" value={form.companyName} onChange={event => setForm(current => ({ ...current, companyName: event.target.value }))} maxLength="120"/>
          <Field label="Contact person" value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} maxLength="100" required/>
          <Field label="Email" type="email" value={form.email} onChange={event => setForm(current => ({ ...current, email: event.target.value }))} maxLength="254" required/>
          <Field label="Phone" type="tel" value={form.phone} onChange={event => setForm(current => ({ ...current, phone: event.target.value }))} maxLength="32"/>
          <Field label="Address" textarea className="md:col-span-2" value={form.address} onChange={event => setForm(current => ({ ...current, address: event.target.value }))} maxLength="500"/>
          <Field label="Product categories" textarea className="md:col-span-2" value={form.productCategories} onChange={event => setForm(current => ({ ...current, productCategories: event.target.value }))} maxLength="2400" placeholder="Separate categories with commas"/>
          <Field label="Business details" textarea className="md:col-span-2" value={form.businessDetails} onChange={event => setForm(current => ({ ...current, businessDetails: event.target.value }))} maxLength="2000"/>
        </div>
        <div className="mt-6 flex justify-end border-t border-slate-200 pt-5"><button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"/> : <Check size={16}/>} {saving ? 'Saving…' : 'Save profile'}</button></div>
      </form>}
  </div>;
}
