import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, AlertTriangle, ArrowDownToLine, ArrowRight, ArrowUpFromLine, Boxes,
  Bell, CheckCircle2, CircleDollarSign, ClipboardList, Clock3, Package, PackageCheck, ShoppingCart,
  Truck, Warehouse, XCircle
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useGsapEntrance } from '../hooks/useGsapEntrance';
import ProductImage from '../components/ProductImage';
import { getStockStatusClass } from '../utils/stockStatus';
import Modal from '../components/Modal';
import { alert } from '../utils/alerts';

const currentDate = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const chartColors = ['var(--sf-accent)', 'var(--sf-chart-accent)', 'var(--sf-accent-secondary)', 'var(--sf-chart-purple)', 'var(--sf-chart-teal)', 'var(--sf-chart-warm)'];
const money = value => `Rs. ${Number(value || 0).toLocaleString()}`;

function Stat({ title, value, icon: Icon, tone = 'teal', detail }) {
  const backgrounds = {
    teal: 'bg-indigo-50 text-indigo-600',
    blue: 'bg-cyan-50 text-cyan-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-600',
    purple: 'bg-violet-50 text-violet-700'
  };
  return <article data-animate className="group flex min-h-[132px] min-w-0 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
    <div className="min-w-0"><p className="text-sm font-medium text-slate-500">{title}</p><p className="mt-3 truncate text-[26px] font-bold leading-tight tracking-tight text-slate-800">{value ?? 0}</p>{detail && <p className="mt-1 truncate text-xs text-slate-500">{detail}</p>}</div>
    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105 ${backgrounds[tone]}`}><Icon size={20} strokeWidth={1.9}/></span>
  </article>;
}

function DashboardHeader({ eyebrow, title, subtitle, action }) {
  return <div className="flex flex-wrap items-end justify-between gap-4">
    <div><p className="text-[11px] font-bold tracking-[0.16em] text-indigo-600">{eyebrow}</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-800 md:text-[28px]">{title}</h1><p className="mt-1.5 text-sm text-slate-500">{subtitle}</p></div>
    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">{action}<p className="w-full text-right text-xs font-medium text-slate-500 sm:w-auto sm:text-sm">{currentDate}</p></div>
  </div>;
}

function ChartPanel({ title, subtitle, children, empty = false, emptyMessage = 'Activity will appear here as records are created.' }) {
  return <section data-animate className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="mb-5"><h2 className="font-semibold tracking-tight text-slate-800">{title}</h2>{subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}</div>
    {empty ? <div className="grid min-h-[230px] place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 text-center"><div><span className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Boxes size={18}/></span><p className="text-sm font-medium text-slate-700">No data available yet</p><p className="mt-1 text-xs text-slate-500">{emptyMessage}</p></div></div> : <div className="h-[270px]">{children}</div>}
  </section>;
}

function TablePanel({ title, subtitle, action, children, empty = 'No records found.' }) {
  return <section data-animate className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="flex min-h-[72px] items-center justify-between gap-3 border-b border-slate-200 px-5 py-4"><div><h2 className="font-semibold text-slate-800">{title}</h2>{subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}</div>{action}</div>
    {children || <p className="px-5 py-8 text-center text-sm text-slate-500">{empty}</p>}
  </section>;
}

function DataTable({ columns, rows = [], empty }) {
  if (!rows.length) {
    return (
      <p className="px-5 py-8 text-center text-sm text-slate-500">
        {empty || 'No records found.'}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="bg-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            {columns.map((column, index) => (
              <th
                key={`${column}-${index}`}
                className="whitespace-nowrap px-4 py-3"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-200">
          {rows.map((row, index) => {
            // Structured rows: { id, cells }
            if (row && Array.isArray(row.cells)) {
              return (
                <TableRow key={row.id || index}>
                  {row.cells.map((cell, cellIndex) => (
                    <td
                      key={cellIndex}
                      className="px-4 py-3 align-middle"
                    >
                      {cell ?? '—'}
                    </td>
                  ))}
                </TableRow>
              );
            }

            // Existing JSX TableRow elements remain supported.
            return row;
          })}
        </tbody>
      </table>
    </div>
  );
}

function TableRow({ children }) {
  return <tr className="transition-colors hover:bg-slate-50/70">{children}</tr>;
}

function StatusBadge({ status }) {
  const tone = status === 'Received' || status === 'Completed' || status === 'Approved'
    ? 'bg-emerald-100 text-emerald-700'
    : status === 'Rejected' || status === 'Cancelled'
      ? 'bg-red-100 text-red-700'
      : status === 'Processing'
        ? 'bg-indigo-50 text-indigo-600'
        : 'bg-amber-100 text-amber-800';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{status}</span>;
}

function StockStatusBadge({ status }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${getStockStatusClass(status)}`}>{status}</span>;
}

function WarehouseManagerRequests() {
  const [requests, setRequests] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [details, setDetails] = useState(null);
  const [approval, setApproval] = useState(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
      setError('');
    }
    try {
      const [requestResponse, warehouseResponse, managerResponse] = await Promise.all([
        api.get('/users/warehouse-manager-requests'),
        api.get('/warehouses'),
        api.get('/users/warehouse-managers')
      ]);
      if (!Array.isArray(requestResponse.data) || !Array.isArray(warehouseResponse.data) || !Array.isArray(managerResponse.data)) {
        throw new Error('Unexpected response while loading manager applications.');
      }
      setRequests(requestResponse.data);
      setWarehouses(warehouseResponse.data);
      setManagers(managerResponse.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Could not load manager applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load({ showLoading: false }); }, [load]);

  const availableWarehouses = warehouses.filter(warehouse => {
    const assignedManagerId = warehouse.manager?._id || warehouse.manager;
    return !assignedManagerId && !managers.some(manager =>
      manager.assignedWarehouses?.some(assigned => String(assigned._id || assigned) === warehouse._id)
    );
  });

  const approve = async event => {
    event.preventDefault();
    if (!approval || !warehouseId) return;
    const warehouse = availableWarehouses.find(item => item._id === warehouseId);
    if (!warehouse) {
      alert.error('Warehouse unavailable', 'Refresh the page and choose an available warehouse.');
      return;
    }
    const confirmation = await alert.confirm(
      'Approve Warehouse Manager?',
      `Assign ${approval.name} to ${warehouse.name} in ${warehouse.city || warehouse.location}.`,
      { confirmText: 'Approve and assign' }
    );
    if (!confirmation.isConfirmed) return;
    setSaving(true);
    try {
      await api.post(`/users/${approval._id}/approve`, { warehouseId });
      setApproval(null);
      setWarehouseId('');
      await load();
      alert.success('Manager approved', `${approval.name} can now sign in to the assigned warehouse.`);
    } catch (requestError) {
      alert.error('Could not approve manager', requestError.response?.data?.message || requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const reject = async manager => {
    const confirmation = await alert.confirm(
      'Reject this application?',
      `${manager.name} will not be able to sign in.`,
      { confirmText: 'Reject application', danger: true }
    );
    if (!confirmation.isConfirmed) return;
    try {
      await api.post(`/users/${manager._id}/reject`);
      await load();
      alert.success('Application rejected');
    } catch (requestError) {
      alert.error('Could not reject application', requestError.response?.data?.message || requestError.message);
    }
  };

  const rows = requests.map(manager => ({
    id: manager._id,
    cells: [
      <span key={`${manager._id}-name`} className="font-semibold text-slate-800">{manager.name}</span>,
      manager.email,
      manager.phone || '—',
      manager.city || '—',
      manager.address || '—',
      new Date(manager.createdAt).toLocaleDateString(),
      <span key={`${manager._id}-status`} className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Pending approval</span>,
      <div key={`${manager._id}-actions`} className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setDetails(manager)} className="text-sm font-semibold text-indigo-600">View details</button>
        <button type="button" onClick={() => { setApproval(manager); setWarehouseId(''); }} className="text-sm font-semibold text-emerald-700">Approve</button>
        <button type="button" onClick={() => reject(manager)} className="text-sm font-semibold text-red-700">Reject</button>
      </div>
    ]
  }));

  return <>
    <TablePanel
      title="Warehouse Manager Requests"
      subtitle="Review applications and assign a warehouse before approval."
      action={<Link to="/admin/warehouse-managers" className="text-xs font-semibold text-indigo-600 hover:underline">Manage managers</Link>}
    >
      {loading
        ? <p className="px-5 py-8 text-sm text-slate-500">Loading Warehouse Manager requests…</p>
        : error
          ? <div role="alert" className="px-5 py-6 text-sm text-red-700">{error}<button type="button" onClick={load} className="ml-3 font-semibold underline">Try again</button></div>
          : <DataTable columns={['Manager','Email','Phone','City','Address','Registered','Status','Actions']} rows={rows} empty="There are no pending Warehouse Manager applications."/>}
    </TablePanel>

    <Modal open={Boolean(details)} title="Warehouse Manager application" onClose={() => setDetails(null)}>
      {details && <div className="space-y-3 text-sm">
        <p><span className="block text-xs text-slate-500">Full name</span><strong>{details.name}</strong></p>
        <p><span className="block text-xs text-slate-500">Email</span><strong>{details.email}</strong></p>
        <p><span className="block text-xs text-slate-500">Phone</span><strong>{details.phone || '—'}</strong></p>
        <p><span className="block text-xs text-slate-500">City</span><strong>{details.city || '—'}</strong></p>
        <p><span className="block text-xs text-slate-500">Complete address</span><strong>{details.address || '—'}</strong></p>
        <p><span className="block text-xs text-slate-500">Experience</span><strong>{details.experience || 'Not provided'}</strong></p>
        <p><span className="block text-xs text-slate-500">Registration date</span><strong>{new Date(details.createdAt).toLocaleString()}</strong></p>
        <p><span className="block text-xs text-slate-500">Approval status</span><strong>Pending approval</strong></p>
      </div>}
    </Modal>

    <Modal open={Boolean(approval)} title="Approve and assign warehouse" onClose={() => setApproval(null)}>
      {approval && <form onSubmit={approve} className="space-y-4">
        <p className="text-sm text-slate-600">Choose an available warehouse for {approval.name}. The account activates only after the assignment succeeds.</p>
        <label className="block"><span className="mb-1.5 block text-sm font-semibold text-slate-700">Warehouse</span>
          <select required value={warehouseId} onChange={event => setWarehouseId(event.target.value)} className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm">
            <option value="">Select a warehouse</option>
            {availableWarehouses.map(warehouse => <option key={warehouse._id} value={warehouse._id}>{warehouse.name} · {warehouse.city || warehouse.location}</option>)}
          </select>
        </label>
        {!availableWarehouses.length && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">No unassigned warehouses are available. Create a warehouse or change an existing manager assignment.</p>}
        <button type="submit" disabled={saving || !warehouseId} className="h-10 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Approving…' : 'Approve application'}</button>
      </form>}
    </Modal>
  </>;
}

function DashboardSkeleton() {
  return <div className="space-y-5" aria-label="Loading dashboard">
    <div className="h-10 w-64 animate-pulse rounded bg-slate-200"/>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-[132px] animate-pulse rounded-2xl bg-white"/>)}</div>
    <div className="grid gap-5 xl:grid-cols-2"><div className="h-80 animate-pulse rounded-2xl bg-white"/><div className="h-80 animate-pulse rounded-2xl bg-white"/></div>
  </div>;
}

function DistributionPanel({ title, subtitle, rows, dataKey, labelKey = 'name', centerLabel }) {
  const total = rows.reduce((sum, item) => sum + Number(item[dataKey] || 0), 0);
  const shares = rows.map(item => Math.floor(Number(item[dataKey] || 0) / (total || 1) * 1000));
  let remainder = total > 0 ? 1000 - shares.reduce((sum, value) => sum + value, 0) : 0;
  const remainderOrder = rows.map((item, index) => ({
    index,
    remainder: Number(item[dataKey] || 0) / (total || 1) * 1000 - shares[index]
  })).sort((left, right) => right.remainder - left.remainder);
  for (let index = 0; index < remainder; index++) shares[remainderOrder[index % remainderOrder.length].index] += 1;
  const chartRows = rows.map((item, index) => ({
    ...item,
    label: item[labelKey],
    value: Number(item[dataKey] || 0),
    color: chartColors[index % chartColors.length],
    percent: shares[index] / 10
  })).filter(item => item.value > 0);
  const chartTotal = chartRows.reduce((sum, item) => sum + item.value, 0);
  return <section data-animate className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="mb-4"><h2 className="font-semibold tracking-tight text-slate-800">{title}</h2><p className="mt-1 text-xs text-slate-500">{subtitle}</p></div>
    {chartRows.length ? <div className="grid items-center gap-3 sm:grid-cols-[minmax(190px,0.9fr)_minmax(150px,1fr)]">
      <div className="relative mx-auto h-[220px] w-full max-w-[280px]">
        <ResponsiveContainer width="100%" height="100%"><PieChart>
          <Pie data={chartRows} dataKey="value" nameKey="label" cx="50%" cy="50%" innerRadius={66} outerRadius={96} paddingAngle={2} stroke="var(--sf-surface)" strokeWidth={3}>
            {chartRows.map(item => <Cell key={item.label} fill={item.color}/>)}
          </Pie>
          <Tooltip formatter={(value, name, payload) => [`${Number(value).toLocaleString()} · ${payload.payload.percent.toFixed(1)}%`, name]} contentStyle={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border)', color: 'var(--sf-text)', borderRadius: 12 }}/>
        </PieChart></ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[11px] font-medium text-slate-500">{centerLabel}</span><strong className="mt-1 max-w-[118px] truncate text-2xl font-bold tracking-tight text-slate-800">{chartTotal.toLocaleString()}</strong></div>
      </div>
      <div className="max-h-[220px] space-y-1 overflow-y-auto pr-1" aria-label={`${title} legend`}>
        {chartRows.map(item => <div key={item.label} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }}/>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700" title={item.label}>{item.label}</span>
          <span className="shrink-0 text-right"><span className="block text-xs font-semibold text-slate-800">{item.value.toLocaleString()}</span><span className="text-[10px] text-slate-500">{item.percent.toFixed(1)}%</span></span>
        </div>)}
      </div>
    </div> : <div className="grid min-h-[220px] place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center"><div><p className="text-sm font-medium text-slate-700">No data available yet</p><p className="mt-1 text-xs text-slate-500">The chart updates when new records are created.</p></div></div>}
  </section>;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: dashboard } = await api.get('/dashboard');
      setData(dashboard);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    api.get('/dashboard')
      .then(({ data: dashboard }) => { if (active) setData(dashboard); })
      .catch(requestError => { if (active) setError(requestError.response?.data?.message || requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const root = useGsapEntrance('[data-animate]', !loading && !error);
  if (loading) return <DashboardSkeleton/>;
  if (error) return <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error}<button onClick={load} className="ml-3 font-semibold underline">Try again</button></div>;
  const props = { data, user };
  if (user.role === 'warehouseManager') return <div ref={root}><WarehouseDashboard {...props}/></div>;
  if (user.role === 'supplier') return <div ref={root}><SupplierDashboard {...props}/></div>;
  if (user.role === 'salesRepresentative') return <div ref={root}><SalesDashboard {...props}/></div>;
  return <div ref={root}><SuperAdminDashboard {...props}/></div>;
}

function SuperAdminDashboard({ data, user }) {
  const chartAccent = 'var(--sf-chart-accent)';
  const secondaryAccent = 'var(--sf-accent)';
  const palette = chartColors;
  return <div className="space-y-6">
    <DashboardHeader eyebrow="STOCKFLOW · SUPER ADMIN" title={`Good to see you, ${user.name}`} subtitle="A real-time overview of company-wide inventory operations." action={<Link to="/admin/products" className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition-all hover:bg-indigo-700"><Package size={16}/>Add product</Link>}/>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Stat title="Total products" value={data.products} icon={Package} tone="teal"/>
      <Stat title="Total warehouses" value={data.warehouses} icon={Warehouse} tone="blue"/>
      <Stat title="Total stock value" value={money(data.stockValue)} icon={Boxes} tone="green"/>
      <Stat title="Low stock items" value={data.lowStockCount} icon={AlertTriangle} tone="red"/>
      <Stat title="Limited stock items" value={data.limitedStockCount} icon={AlertTriangle} tone="amber"/>
      <Stat title="Pending orders" value={data.pendingOrders} icon={ShoppingCart} tone="amber"/>
      <Stat title="Total suppliers" value={data.suppliers} icon={Truck} tone="purple"/>
    </div>
    <WarehouseManagerRequests/>
    <div className="grid gap-5 xl:grid-cols-2">
      <ChartPanel title="Stock In vs Stock Out" subtitle="Monthly inventory movement" empty={!data.stockMovement?.length}><ResponsiveContainer width="100%" height="100%"><BarChart data={data.stockMovement} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><Tooltip contentStyle={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border)', color: 'var(--sf-text)', borderRadius: 12 }}/><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 12 }}/><Bar dataKey="stockIn" name="Stock in" fill={chartAccent} radius={[4, 4, 0, 0]}/><Bar dataKey="stockOut" name="Stock out" fill={secondaryAccent} radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></ChartPanel>
      <ChartPanel title="Monthly sales" subtitle="Booked sales by month" empty={!data.monthlySales?.length}><ResponsiveContainer width="100%" height="100%"><LineChart data={data.monthlySales} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><Tooltip formatter={value => money(value)} contentStyle={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border)', color: 'var(--sf-text)', borderRadius: 12 }}/><Line type="monotone" dataKey="sales" name="Sales" stroke={chartAccent} strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }}/></LineChart></ResponsiveContainer></ChartPanel>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <DistributionPanel title="Warehouse distribution" subtitle="Share of current inventory by warehouse" rows={data.warehouseDistribution || []} dataKey="quantity" centerLabel="Total stock"/>
      <ChartPanel title="Product category distribution" subtitle="Current units by category" empty={!data.categoryDistribution?.length}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.categoryDistribution} dataKey="quantity" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>{data.categoryDistribution.map((item, index) => <Cell key={item.name} fill={palette[index % palette.length]}/>)}</Pie><Tooltip contentStyle={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border)', color: 'var(--sf-text)', borderRadius: 12 }}/></PieChart></ResponsiveContainer></ChartPanel>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <TablePanel title="Recent transactions" subtitle="Latest company stock movements"><DataTable columns={['Product', 'Warehouse', 'Movement']} rows={(data.recentTransactions || []).map(item => <TableRow key={item._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><div><p className="font-medium text-slate-800">{item.product?.name || 'Product'}</p><p className="mt-0.5 text-xs text-slate-500">{new Date(item.date).toLocaleString()}</p></div></div></td><td className="px-4 py-3 text-slate-600">{item.warehouse?.name || '—'}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.transactionType === 'stock-in' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{item.transactionType === 'stock-in' ? '+' : '−'}{item.quantity}</span></td></TableRow>)} empty="No stock transactions recorded yet."/></TablePanel>
      <TablePanel title="Recent orders" subtitle="Latest customer orders" action={<Link to="/admin/orders" className="text-xs font-semibold text-indigo-600 hover:underline">View orders</Link>}><DataTable columns={['Order', 'Customer', 'Status']} rows={(data.recentOrders || []).map(order => <TableRow key={order._id}><td className="px-4 py-3 font-semibold text-slate-800">{order.orderNumber}</td><td className="px-4 py-3 text-slate-600">{order.customerName}</td><td className="px-4 py-3"><StatusBadge status={order.status}/></td></TableRow>)} empty="No recent orders."/></TablePanel>
      <TablePanel title="Inventory alerts" subtitle="Products requiring replenishment" action={<Link to="/low-stock" className="text-xs font-semibold text-indigo-600 hover:underline">View all</Link>}><DataTable columns={['Product', 'SKU', 'Warehouse', 'Available', 'Minimum', 'Status']} rows={(data.stockAlerts || []).slice(0, 6).map(item => <TableRow key={item._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><span className="font-medium text-slate-800">{item.product?.name}</span></div></td><td className="px-4 py-3 text-slate-500">{item.product?.sku}</td><td className="px-4 py-3 text-slate-600">{item.warehouse?.name || '—'}</td><td className="px-4 py-3 font-semibold text-slate-800">{item.availableQuantity}</td><td className="px-4 py-3 text-slate-600">{item.minimumStock}</td><td className="px-4 py-3"><StockStatusBadge status={item.stockStatus}/></td></TableRow>)} empty="No limited, low, or out-of-stock items."/></TablePanel>
      <TablePanel title="Recent activity" subtitle="Latest account activity" action={<Link to="/activity" className="text-xs font-semibold text-indigo-600 hover:underline">View all</Link>}>{data.recentActivity?.length ? <div className="divide-y divide-slate-200">{data.recentActivity.map(item => <div key={item._id} className="px-5 py-3"><p className="text-sm font-medium text-slate-800">{item.description}</p><p className="mt-1 text-xs text-slate-500">{item.user?.name || 'System'} · {new Date(item.createdAt).toLocaleString()}</p></div>)}</div> : <p className="px-5 py-8 text-center text-sm text-slate-500">No recent activity.</p>}</TablePanel>
    </div>
  </div>;
}

function WarehouseDashboard({ data, user }) {
  const expiry = data.expiryAlerts || {};
  const assigned = data.assignedWarehouses || [];
  return <div className="space-y-6">
    <DashboardHeader eyebrow="STOCKFLOW · WAREHOUSE OPERATIONS" title={`Welcome, ${user.name}`} subtitle={assigned.length ? assigned.map(item => item.name).join(' · ') : 'No warehouse assignment'} action={<Link to="/warehouse/stock" className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"><Boxes size={16}/>Manage inventory</Link>}/>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Stat title="Assigned warehouse" value={assigned.length === 1 ? assigned[0].name : `${assigned.length} locations`} detail={assigned.length > 1 ? assigned.map(item => item.name).join(', ') : assigned[0]?.location} icon={Warehouse} tone="blue"/>
      <Stat title="Total products" value={data.products} icon={Package} tone="teal"/>
      <Stat title="Available stock" value={Number(data.availableStock || 0).toLocaleString()} icon={Boxes} tone="green"/>
      <Stat title="Low stock items" value={data.lowStockCount} icon={AlertTriangle} tone="red"/>
      <Stat title="Limited stock items" value={data.limitedStockCount} icon={AlertTriangle} tone="amber"/>
      <Stat title="Today's stock in" value={Number(data.todayStockIn || 0).toLocaleString()} icon={ArrowDownToLine} tone="blue"/>
      <Stat title="Today's stock out" value={Number(data.todayStockOut || 0).toLocaleString()} icon={ArrowUpFromLine} tone="amber"/>
    </div>
    <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
      <ChartPanel title="Stock movement" subtitle="Monthly stock in and stock out across assigned warehouses" empty={!data.stockMovement?.length}><ResponsiveContainer width="100%" height="100%"><BarChart data={data.stockMovement} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><Tooltip contentStyle={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border)', color: 'var(--sf-text)', borderRadius: 12 }}/><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 12 }}/><Bar dataKey="stockIn" name="Stock in" fill="var(--sf-chart-accent)" radius={[4, 4, 0, 0]}/><Bar dataKey="stockOut" name="Stock out" fill="var(--sf-accent)" radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></ChartPanel>
      <TablePanel title="Assigned locations" subtitle="Warehouse scope for your account">{assigned.length ? <div className="divide-y divide-slate-200">{assigned.map(item => <div key={item._id} className="flex items-start gap-3 px-5 py-4"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600"><Warehouse size={17}/></span><div><p className="text-sm font-semibold text-slate-800">{item.name}</p><p className="mt-1 text-xs text-slate-500">{item.location}</p></div></div>)}</div> : null}</TablePanel>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <TablePanel title="Warehouse inventory overview" subtitle="Top stock records from assigned locations" action={<Link to="/warehouse/inventory" className="text-xs font-semibold text-indigo-600 hover:underline">Open inventory</Link>}><DataTable columns={['Product', 'SKU', 'Warehouse', 'Available', 'Minimum', 'Status']} rows={(data.warehouseInventory || []).map(item => <TableRow key={item._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><span className="font-medium text-slate-800">{item.product?.name || 'Product'}</span></div></td><td className="px-4 py-3 text-slate-500">{item.product?.sku || '—'}</td><td className="px-4 py-3 text-slate-600">{item.warehouse?.name || '—'}</td><td className="px-4 py-3 font-semibold text-slate-800">{Number(item.availableQuantity).toLocaleString()}</td><td className="px-4 py-3 text-slate-600">{item.minimumStock}</td><td className="px-4 py-3"><StockStatusBadge status={item.stockStatus}/></td></TableRow>)} empty="No stock is recorded in your assigned locations."/></TablePanel>
      <TablePanel title="Recent stock transactions" subtitle="Latest movements at assigned locations"><DataTable columns={['Product', 'Date', 'Type', 'Quantity']} rows={(data.recentTransactions || []).map(item => <TableRow key={item._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><div className="font-medium text-slate-800">{item.product?.name || 'Product'}<span className="mt-1 block text-xs text-slate-500">{item.warehouse?.name}</span></div></div></td><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{new Date(item.date).toLocaleDateString()}</td><td className="px-4 py-3 text-slate-600">{item.transactionType === 'stock-in' ? 'Stock in' : 'Stock out'}</td><td className="px-4 py-3 font-semibold text-slate-800">{item.quantity}</td></TableRow>)} empty="No warehouse transactions yet."/></TablePanel>
    </div>
    <TablePanel title="Inventory alerts" subtitle="Limited and low stock in assigned warehouses" action={<Link to="/low-stock" className="text-xs font-semibold text-indigo-600 hover:underline">View all</Link>}><DataTable columns={['Product', 'SKU', 'Warehouse', 'Available', 'Minimum', 'Status']} rows={(data.stockAlerts || []).slice(0, 6).map(item => <TableRow key={item._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><span className="font-medium text-slate-800">{item.product?.name}</span></div></td><td className="px-4 py-3 text-slate-500">{item.product?.sku}</td><td className="px-4 py-3 text-slate-600">{item.warehouse?.name || '—'}</td><td className="px-4 py-3 font-semibold text-slate-800">{item.availableQuantity}</td><td className="px-4 py-3 text-slate-600">{item.minimumStock}</td><td className="px-4 py-3"><StockStatusBadge status={item.stockStatus}/></td></TableRow>)} empty="No limited, low, or out-of-stock items."/></TablePanel>
    <div className="grid gap-5 xl:grid-cols-2">
      <TablePanel title="Pending supply receipts" subtitle="In-transit deliveries awaiting your physical verification" action={<Link to="/warehouse/receipts" className="text-xs font-semibold text-indigo-600 hover:underline">Verify receipts</Link>}><DataTable columns={['Product', 'Supplier', 'Warehouse', 'Dispatched', 'Tracking']} rows={(data.pendingSupplyReceipts || []).map(item => <TableRow key={item._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><span className="font-medium text-slate-800">{item.product?.name || 'Product'}</span></div></td><td className="px-4 py-3 text-slate-600">{item.supplier?.name || '—'}</td><td className="px-4 py-3 text-slate-600">{item.warehouse?.name || '—'}</td><td className="px-4 py-3 font-semibold text-slate-800">{item.dispatch?.quantity || '—'}</td><td className="px-4 py-3 text-xs text-slate-600">{item.dispatch?.trackingNumber || '—'}</td></TableRow>)} empty="No in-transit supplier deliveries are assigned to your locations."/></TablePanel>
      <section data-animate className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-semibold text-slate-800">Expiry alerts</h2><p className="mt-1 text-xs text-slate-500">Tracked batches at assigned locations</p></div><Link to="/expiry" className="text-xs font-semibold text-indigo-600 hover:underline">View batches</Link></div><div className="grid grid-cols-2 gap-3">{[['Expired', expiry.expired, 'red'], ['Within 30 days', expiry.within30, 'amber'], ['31–60 days', expiry.within60, 'amber'], ['61–90 days', expiry.within90, 'blue']].map(([label, value, tone]) => <div key={label} className={`rounded-xl border p-4 ${tone === 'red' ? 'border-red-200 bg-red-50' : tone === 'amber' ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}><p className="text-xs font-medium text-slate-500">{label}</p><p className={`mt-2 text-2xl font-bold ${tone === 'red' ? 'text-red-700' : tone === 'amber' ? 'text-amber-700' : 'text-slate-800'}`}>{value || 0}</p></div>)}</div>{expiry.expiringBatches?.length > 0 && <div className="mt-4 border-t border-slate-200 pt-3">{expiry.expiringBatches.slice(0, 3).map(batch => <p key={batch._id} className="flex justify-between gap-3 py-1.5 text-xs"><span className="truncate font-medium text-slate-700">{batch.product?.name} · {batch.batchNumber}</span><span className="shrink-0 text-amber-700">{new Date(batch.expiryDate).toLocaleDateString()}</span></p>)}</div>}</section>
    </div>
  </div>;
}

function SupplierDashboard({ data, user }) {
  const chartAccent = 'var(--sf-chart-accent)';
  const secondaryAccent = 'var(--sf-accent)';
  const statuses = ['Pending', 'Approved', 'In Transit', 'Received', 'Completed', 'Rejected', 'Cancelled'];
  const requestStatus = data.requestStatus || {};
  const statusChart = statuses.map(status => ({ name: status, count: requestStatus[status] || 0 }));
  const productName = item => item.product?.name || item.proposedProduct?.name || 'Proposed product';
  return <div className="space-y-6">
    <DashboardHeader eyebrow="STOCKFLOW · SUPPLIER PORTAL" title={`Welcome, ${user.name}`} subtitle="Manage supply requests, dispatches and warehouse-verified deliveries." action={<Link to="/supplier/requests/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"><ClipboardList size={16}/>Create supply request<ArrowRight size={15}/></Link>}/>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Stat title="Total supply requests" value={data.totalRequests} icon={ClipboardList} tone="teal"/>
      <Stat title="Pending requests" value={data.pendingRequests} icon={Clock3} tone="amber"/>
      <Stat title="Approved requests" value={data.approvedRequests} icon={CheckCircle2} tone="green"/>
      <Stat title="In transit" value={data.inTransitDeliveries} icon={Truck} tone="blue"/>
      <Stat title="Completed deliveries" value={data.completedDeliveries} detail="Confirmed by the assigned warehouse" icon={PackageCheck} tone="blue"/>
      <Stat title="Rejected requests" value={data.rejectedRequests} icon={XCircle} tone="red"/>
    </div>
    <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
      <DistributionPanel title="Request status" subtitle="Your request outcomes" rows={statusChart} dataKey="count" centerLabel="Requests"/>
      <TablePanel title="Recent requests" subtitle="Your latest supply submissions" action={<Link to="/supplier/requests" className="text-xs font-semibold text-indigo-600 hover:underline">View all</Link>}><DataTable columns={['Product', 'Warehouse', 'Quantity', 'Submitted', 'Status']} rows={(data.recentRequests || []).map(item => <TableRow key={item._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={productName(item)} className="h-10 w-10 shrink-0"/><div className="font-medium text-slate-800">{productName(item)}<span className="mt-1 block text-xs text-slate-500">{item.product?.sku || (item.proposedProduct ? 'Proposed product' : '')}</span></div></div></td><td className="px-4 py-3 text-slate-600">{item.warehouse?.name || '—'}</td><td className="px-4 py-3 font-semibold text-slate-800">{item.quantity}</td><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{new Date(item.createdAt).toLocaleDateString()}</td><td className="px-4 py-3"><StatusBadge status={item.status}/></td></TableRow>)} empty="No requests yet. Create a supply request to get started."/></TablePanel>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <ChartPanel title="Monthly supply history" subtitle="Requested and warehouse-received quantities" empty={!data.monthlySupplyHistory?.length}><ResponsiveContainer width="100%" height="100%"><BarChart data={data.monthlySupplyHistory} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><Tooltip contentStyle={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border)', color: 'var(--sf-text)', borderRadius: 12 }}/><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 12 }}/><Bar dataKey="requestedQuantity" name="Requested" fill={chartAccent} radius={[4, 4, 0, 0]}/><Bar dataKey="receivedQuantity" name="Received" fill={secondaryAccent} radius={[4, 4, 0, 0]}/></BarChart></ResponsiveContainer></ChartPanel>
      <TablePanel title="Delivery tracking" subtitle="Shipment status through warehouse receipt" action={<Link to="/supplier/deliveries" className="text-xs font-semibold text-indigo-600 hover:underline">Open deliveries</Link>}><DataTable columns={['Product', 'Warehouse', 'Tracking', 'Received', 'Status']} rows={(data.deliveryTracking || []).map(item => <TableRow key={item._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={productName(item)} className="h-10 w-10 shrink-0"/><span className="font-medium text-slate-800">{productName(item)}</span></div></td><td className="px-4 py-3 text-slate-600">{item.warehouse?.name || '—'}</td><td className="px-4 py-3 text-xs text-slate-600">{item.dispatch?.trackingNumber || '—'}</td><td className="px-4 py-3 font-semibold text-slate-800">{item.receipt?.quantity ?? (item.legacyReceipt ? item.quantity : '—')}</td><td className="px-4 py-3"><StatusBadge status={item.status}/></td></TableRow>)} empty="Approved shipments will appear here after dispatch."/></TablePanel>
    </div>
    <TablePanel title="Notifications" subtitle={`${data.unreadNotifications || 0} unread updates`} action={<Link to="/notifications" className="text-xs font-semibold text-indigo-600 hover:underline">View all</Link>}><DataTable columns={['Update', 'Message', 'Date']} rows={(data.notifications || []).map(item => <TableRow key={item._id}><td className="px-4 py-3"><span className="inline-flex items-center gap-2 font-semibold text-slate-800"><Bell size={14} className={item.readAt ? 'text-slate-400' : 'text-indigo-600'}/>{item.title}</span></td><td className="max-w-xl px-4 py-3 text-slate-600">{item.message}</td><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{new Date(item.createdAt).toLocaleDateString()}</td></TableRow>)} empty="No supplier notifications yet."/></TablePanel>
  </div>;
}

function SalesDashboard({ data, user }) {
  const counts = data.orderStatus || {};
  const inventory = data.availableInventory || [];
  return <div className="space-y-6">
    <DashboardHeader eyebrow="STOCKFLOW · SALES" title={`Welcome, ${user.name}`} subtitle="Your orders, sales performance and live available inventory." action={<Link to="/sales/orders/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"><ShoppingCart size={16}/>Create sales order<ArrowRight size={15}/></Link>}/>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Stat title="Total sales orders" value={data.totalOrders} icon={ClipboardList} tone="teal"/>
      <Stat title="Pending orders" value={counts.Pending} icon={Clock3} tone="amber"/>
      <Stat title="Processing orders" value={counts.Processing} icon={Activity} tone="blue"/>
      <Stat title="Completed orders" value={counts.Completed} icon={CheckCircle2} tone="green"/>
      <Stat title="Total sales value" value={money(data.totalSalesValue)} detail="Excludes cancelled orders" icon={CircleDollarSign} tone="purple"/>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <ChartPanel title="Monthly sales" subtitle="Your booked sales value by month" empty={!data.monthlySales?.length}><ResponsiveContainer width="100%" height="100%"><LineChart data={data.monthlySales} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><Tooltip formatter={value => money(value)} contentStyle={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border)', color: 'var(--sf-text)', borderRadius: 12 }}/><Line type="monotone" dataKey="sales" name="Sales" stroke="var(--sf-accent)" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }}/></LineChart></ResponsiveContainer></ChartPanel>
      <DistributionPanel title="Order status" subtitle="Status of your sales orders" rows={['Pending', 'Processing', 'Completed', 'Cancelled'].map(status => ({ name: status, count: counts[status] || 0 }))} dataKey="count" centerLabel="Orders"/>
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <TablePanel title="Recent sales orders" subtitle="Orders created by your account" action={<Link to="/sales/orders" className="text-xs font-semibold text-indigo-600 hover:underline">View all</Link>}><DataTable columns={['Order', 'Customer', 'Date', 'Items', 'Total', 'Status']} rows={(data.recentOrders || []).map(order => <TableRow key={order._id}><td className="px-4 py-3 font-semibold text-slate-800">{order.orderNumber}</td><td className="px-4 py-3 text-slate-600">{order.customerName}</td><td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{new Date(order.createdAt).toLocaleDateString()}</td><td className="px-4 py-3"><div className="flex items-center gap-1"><div className="flex gap-1">{(order.products||[]).slice(0,3).map((line,index)=><ProductImage key={`${line.product?._id||line.product}-${index}`} src={line.product} alt={line.product?.name} className="h-8 w-8 shrink-0 rounded-md"/>)}</div><span className="ml-1 text-slate-600">{order.products?.length || 0}</span></div></td><td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">{money(order.products?.reduce((sum, line) => sum + Number(line.totalAmount || 0), 0))}</td><td className="px-4 py-3"><StatusBadge status={order.status}/></td></TableRow>)} empty="You have not created any sales orders."/></TablePanel>
      <ChartPanel title="Top selling products" subtitle="Units sold in processing and completed orders" empty={!data.topSellingProducts?.length}><ResponsiveContainer width="100%" height="100%"><BarChart data={data.topSellingProducts} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" horizontal={false}/><XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11 }}/><YAxis dataKey="product.name" type="category" width={110} axisLine={false} tickLine={false} tick={{ fontSize: 10 }}/><Tooltip formatter={(value, name, payload) => [Number(value).toLocaleString(), name === 'quantity' ? 'Units sold' : payload.payload.product?.name]} contentStyle={{ backgroundColor: 'var(--sf-surface)', borderColor: 'var(--sf-border)', color: 'var(--sf-text)', borderRadius: 12 }}/><Bar dataKey="quantity" name="Units sold" fill="var(--sf-chart-accent)" radius={[0, 5, 5, 0]}/></BarChart></ResponsiveContainer></ChartPanel>
    </div>
    <TablePanel title="Available inventory" subtitle="Top in-stock products across your warehouses" action={<Link to="/sales/catalog" className="text-xs font-semibold text-indigo-600 hover:underline">Browse catalog</Link>}><DataTable columns={['Product', 'SKU', 'Available units', 'Warehouses']} rows={inventory.map(item => <TableRow key={item.product?._id}><td className="px-4 py-3"><div className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><span className="font-medium text-slate-800">{item.product?.name || 'Product'}</span></div></td><td className="px-4 py-3 text-slate-500">{item.product?.sku || '—'}</td><td className="px-4 py-3 font-semibold text-slate-800">{Number(item.quantity).toLocaleString()}</td><td className="px-4 py-3 text-slate-600">{item.warehouseCount}</td></TableRow>)} empty="No available inventory is recorded."/></TablePanel>
  </div>;
}
