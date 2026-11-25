import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Camera,
  Loader2,
  Search,
  X,
  FileSpreadsheet,
  FileText,
  Download,
} from 'lucide-react';

import api from '../services/api';
import { alert } from '../utils/alerts';
import ProductImage from '../components/ProductImage';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getStockStatusClass, STOCK_STATUSES } from '../utils/stockStatus';

function PageHeader({ title, subtitle, action }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-indigo-600">STOCKFLOW</p><h1 className="text-2xl font-bold tracking-tight text-slate-800 md:text-[28px]">{title}</h1><p className="mt-1.5 text-sm text-slate-500">{subtitle}</p></div>{action}</div>;
}
function StatePanel({ loading, error, onRetry, children }) {
  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading…</div>;
  if (error) return <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">{error}{onRetry&&<button onClick={onRetry} className="ml-3 font-semibold underline">Try again</button>}</div>;
  return children;
}

export function LowStockPage() {
  const [alerts,setAlerts]=useState([]); const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [search,setSearch]=useState(''); const [statusFilter,setStatusFilter]=useState(''); const {user}=useAuth();
  const load=useCallback(async()=>{setLoading(true);setError('');try{const {data}=await api.get('/stock-alerts');setAlerts(data)}catch(e){setError(e.response?.data?.message||e.message)}finally{setLoading(false)}},[]);
  useEffect(()=>{load()},[load]);
  const filtered=alerts.filter(item=>{
    const text=`${item.product?.name||''} ${item.product?.sku||''} ${item.warehouse?.name||''}`.toLowerCase();
    return text.includes(search.toLowerCase())&&(!statusFilter||item.stockStatus===statusFilter);
  });
  const urgentCount=alerts.filter(item=>item.stockStatus==='Out of Stock'||item.stockStatus==='Low Stock').length;
  const limitedCount=alerts.filter(item=>item.stockStatus==='Limited Stock').length;
  return <><PageHeader title="Inventory alerts" subtitle="Live low and limited stock thresholds with replenishment actions" action={<Link to="/purchase-orders" className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white">Create purchase order</Link>}/><div className="mb-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-medium text-slate-500">Active alerts</p><p className="mt-1 text-2xl font-bold text-slate-800">{alerts.length}</p></div><div className="rounded-xl border border-red-100 bg-red-50 p-4"><p className="text-xs font-medium text-red-700">Urgent / low stock</p><p className="mt-1 text-2xl font-bold text-red-700">{urgentCount}</p></div><div className="rounded-xl border border-amber-100 bg-amber-50 p-4"><p className="text-xs font-medium text-amber-800">Limited stock</p><p className="mt-1 text-2xl font-bold text-amber-800">{limitedCount}</p></div></div><div className="mb-4 flex flex-wrap gap-3"><label className="flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3"><Search size={16} className="text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} className="w-56 bg-transparent text-sm outline-none" placeholder="Search product or warehouse"/></label><select aria-label="Filter alerts by stock status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"><option value="">All statuses</option>{STOCK_STATUSES.map(status=><option key={status} value={status}>{status}</option>)}</select></div><StatePanel loading={loading} error={error} onRetry={load}><DataTable columns={['Product','SKU','Warehouse','Available quantity','Minimum stock','Limited stock threshold','Status','Action']} rows={filtered.map(item=>({id:item._id,cells:[<div key={`${item._id}-product`} className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><span>{item.product?.name}</span></div>,item.product?.sku,item.warehouse?.name,item.availableQuantity,item.minimumStock,item.limitedStockThreshold,<span key={`${item._id}-status`} className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${getStockStatusClass(item.stockStatus)}`}>{item.stockStatus}</span>,<Link key={item._id} to={user.role==='superAdmin'?'/admin/stock':'/warehouse/stock'} className="font-medium text-indigo-600">Receive stock</Link>]}))} empty="No active low or limited stock alerts."/></StatePanel></>;
}

export function TransfersPage() {
  const [transfers,setTransfers]=useState([]); const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]); const [stock,setStock]=useState([]);
  const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [saving,setSaving]=useState(false);
  const [form,setForm]=useState({product:'',sourceWarehouse:'',destinationWarehouse:'',quantity:'',referenceNumber:'',note:''});
  const load=useCallback(async()=>{setLoading(true);setError('');try{const [t,p,w,s]=await Promise.all([api.get('/transfers'),api.get('/products',{params:{limit:100}}),api.get('/warehouses'),api.get('/stock')]);setTransfers(t.data);setProducts(p.data.items);setWarehouses(w.data);setStock(s.data)}catch(e){setError(e.response?.data?.message||e.message)}finally{setLoading(false)}},[]);
  useEffect(()=>{load()},[load]);
  const available=stock.find(item=>item.product?._id===form.product&&item.warehouse?._id===form.sourceWarehouse)?.quantity||0;
  const selectedProduct=products.find(item=>item._id===form.product);
  const create=async event=>{event.preventDefault();setSaving(true);try{await api.post('/transfers',{...form,quantity:Number(form.quantity)});setForm({product:'',sourceWarehouse:'',destinationWarehouse:'',quantity:'',referenceNumber:'',note:''});await load();alert.success('Transfer requested','The transfer is pending dispatch approval.')}catch(e){alert.error('Could not create transfer',e.response?.data?.message||e.message)}finally{setSaving(false)}};
  const changeStatus=async(transfer,status)=>{const confirmation=await alert.confirm(`${status} transfer?`,`Confirm ${status.toLowerCase()} for transfer ${transfer.referenceNumber||''}.`,{confirmText:status,danger:status==='Cancelled'});if(!confirmation.isConfirmed)return;try{await api.put(`/transfers/${transfer._id}/status`,{status});await load();alert.success(`Transfer ${status.toLowerCase()}`)}catch(e){alert.error('Transfer update failed',e.response?.data?.message||e.message)}};
  const statusClass=status=>status==='Completed'?'bg-emerald-100 text-emerald-700':status==='Cancelled'?'bg-red-100 text-red-700':status==='In Transit'?'bg-indigo-100 text-indigo-700':'bg-amber-100 text-amber-800';
  return <><PageHeader title="Stock transfers" subtitle="Move inventory with a traceable dispatch and receipt history"/><div className="mb-6 rounded-xl border border-slate-200 bg-white p-5"><h2 className="mb-4 font-semibold">Request a transfer</h2><form onSubmit={create} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    <div className="space-y-2"><select required value={form.product} onChange={e=>setForm({...form,product:e.target.value})} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3"><option value="">Select product</option>{products.map(item=><option key={item._id} value={item._id}>{item.name} · {item.sku}</option>)}</select>{selectedProduct&&<div className="flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2"><ProductImage src={selectedProduct} alt={selectedProduct.name} className="h-10 w-10 shrink-0"/><span className="truncate text-xs font-medium text-slate-700">{selectedProduct.name}</span></div>}</div>
    <select required value={form.sourceWarehouse} onChange={e=>setForm({...form,sourceWarehouse:e.target.value})} className="h-10 rounded-lg border border-slate-300 bg-white px-3"><option value="">Source warehouse</option>{warehouses.map(item=><option key={item._id} value={item._id}>{item.name}</option>)}</select>
    <select required value={form.destinationWarehouse} onChange={e=>setForm({...form,destinationWarehouse:e.target.value})} className="h-10 rounded-lg border border-slate-300 bg-white px-3"><option value="">Destination warehouse</option>{warehouses.filter(item=>item._id!==form.sourceWarehouse).map(item=><option key={item._id} value={item._id}>{item.name}</option>)}</select>
    <label className="flex h-10 items-center rounded-lg border border-slate-300 px-3 text-xs text-slate-500">Available at source: <b className="ml-1 text-slate-800">{available}</b></label>
    <input required type="number" min="1" max={available} value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})} placeholder="Transfer quantity" className="h-10 rounded-lg border border-slate-300 px-3"/>
    <input value={form.referenceNumber} onChange={e=>setForm({...form,referenceNumber:e.target.value})} placeholder="Reference number (optional)" className="h-10 rounded-lg border border-slate-300 px-3"/>
    <input value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Notes (optional)" className="h-10 rounded-lg border border-slate-300 px-3"/>
    <button disabled={saving} className="h-10 rounded-lg bg-indigo-600 px-4 font-medium text-white disabled:opacity-60">{saving?'Submitting…':'Request transfer'}</button>
  </form></div><StatePanel loading={loading} error={error} onRetry={load}><DataTable columns={['Reference','Product','Source','Destination','Quantity','Status','Workflow']} rows={transfers.map(item=>({id:item._id,cells:[item.referenceNumber,<div key={`${item._id}-product`} className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><span>{item.product?.name}</span></div>,item.sourceWarehouse?.name,item.destinationWarehouse?.name,item.quantity,<span key={`${item._id}-status`} className={`rounded-full px-2.5 py-1 text-xs ${statusClass(item.status)}`}>{item.status}</span>,<div key={item._id} className="flex gap-2">{item.status==='Pending'&&<><button key="dispatch" onClick={()=>changeStatus(item,'In Transit')} className="text-xs font-medium text-indigo-600">Dispatch</button><button key="cancel" onClick={()=>changeStatus(item,'Cancelled')} className="text-xs text-red-600">Cancel</button></>}{item.status==='In Transit'&&<button key="receive" onClick={()=>changeStatus(item,'Completed')} className="text-xs font-medium text-emerald-700">Receive</button>}</div>]}))} empty="No stock transfers yet."/></StatePanel></>;
}

const reportOptions = [
  ['inventory','Product inventory'],['low-stock','Low stock'],['stock-in','Stock In'],['stock-out','Stock Out'],['sales-orders','Sales orders'],['transfers','Transfers'],['suppliers','Suppliers']
];

export function ReportsPage() {
  const { user } = useAuth();
  const { theme } = useTheme();

  const isDark = theme === 'dark';
  const isWarehouseManager = user?.role === 'warehouseManager';
  const isSalesRepresentative = user?.role === 'salesRepresentative';

  const exportAccent = isDark ? [67, 133, 146] : [59, 123, 136];
  const exportAccentHex = isDark ? 'FF438592' : 'FF3B7B88';

  const allowed = isSalesRepresentative
    ? reportOptions.filter(([type]) => type === 'sales-orders')
    : reportOptions.filter(
        ([type]) => type !== 'suppliers' || user?.role === 'superAdmin'
      );

  const [type, setType] = useState(
    isSalesRepresentative ? 'sales-orders' : 'inventory'
  );

  const [warehouses, setWarehouses] = useState([]);
  const [categories, setCategories] = useState([]);

  const [filters, setFilters] = useState({
    from: '',
    to: '',
    warehouse: '',
    category: '',
  });

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const assignedWarehouseIds = Array.isArray(user?.assignedWarehouses)
    ? user.assignedWarehouses
        .map(item =>
          typeof item === 'string' ? item : item?._id || item?.id
        )
        .filter(Boolean)
        .map(String)
    : [];

  const visibleWarehouses = isWarehouseManager
    ? warehouses.filter(item =>
        assignedWarehouseIds.includes(String(item._id))
      )
    : warehouses;

  const inputClass = `h-10 w-full rounded-lg border px-3 text-sm outline-none transition focus:ring-2 focus:ring-rose-300 ${
    isDark
      ? 'border-[#3B2E2A] bg-[#1E1816] text-[#F5F2F0]'
      : 'border-[#E9DEDA] bg-white text-[#1E1918]'
  }`;

  const cardClass = `rounded-xl border p-4 ${
    isDark
      ? 'border-[#3B2E2A] bg-[#1E1816] text-[#F5F2F0]'
      : 'border-[#E9DEDA] bg-white text-[#1E1918]'
  }`;

  const mutedText = isDark ? 'text-[#B6AAA5]' : 'text-[#746966]';

  // Load available report filters
  useEffect(() => {
    let active = true;

    const loadFilters = async () => {
      try {
        const [warehouseResponse, productResponse] = await Promise.all([
          api.get('/warehouses'),
          api.get('/products', { params: { limit: 100 } }),
        ]);

        if (!active) return;

        const warehouseData = Array.isArray(warehouseResponse.data)
          ? warehouseResponse.data
          : warehouseResponse.data?.items ||
            warehouseResponse.data?.warehouses ||
            [];

        const productData = Array.isArray(productResponse.data?.items)
          ? productResponse.data.items
          : [];

        setWarehouses(warehouseData);

        setCategories([
          ...new Set(
            productData
              .map(item => item.category)
              .filter(Boolean)
          ),
        ]);
      } catch (e) {
        if (active) {
          alert.error(
            'Could not load report filters',
            e.response?.data?.message || e.message
          );
        }
      }
    };

    loadFilters();

    return () => {
      active = false;
    };
  }, []);

  // Prevent unauthorized report types
  useEffect(() => {
    if (!allowed.some(([value]) => value === type) && allowed.length) {
      setType(allowed[0][0]);
      setReport(null);
    }
  }, [type, user?.role]);

  const updateFilter = (key, value) => {
    setFilters(previous => ({
      ...previous,
      [key]: value,
    }));
    setReport(null);
    setError('');
  };

  const run = async event => {
    event?.preventDefault();

    if (filters.from && filters.to && filters.from > filters.to) {
      setError('Start date cannot be later than end date.');
      setReport(null);
      return;
    }

    if (isSalesRepresentative && type !== 'sales-orders') {
      setError('You are only allowed to generate Sales Orders reports.');
      return;
    }

    if (isWarehouseManager && filters.warehouse) {
      if (!assignedWarehouseIds.includes(String(filters.warehouse))) {
        setError('You can only generate reports for your assigned warehouses.');
        return;
      }
    }

    setLoading(true);
    setError('');
    setReport(null);

    try {
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value)
      );

      const { data } = await api.get(`/reports/${type}`, { params });

      setReport(data);
    } catch (e) {
      setError(
        e.response?.data?.message ||
          e.message ||
          'Unable to generate report.'
      );
    } finally {
      setLoading(false);
    }
  };

  const formatCellValue = value => {
    if (value === null || value === undefined) return '';

    const dateValue =
      value instanceof Date
        ? value
        : typeof value === 'string' &&
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)
          ? new Date(value)
          : null;

    if (dateValue && !Number.isNaN(dateValue.getTime())) {
      return dateValue.toLocaleString();
    }

    return String(value);
  };

  const getExcelValue = value => {
    if (value instanceof Date) return value;

    if (
      typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)
    ) {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) return date;
    }

    return value ?? '';
  };

  const exportPdf = async () => {
    if (!report) return;

    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);

      const doc = new jsPDF({
        orientation: report.columns.length > 6 ? 'landscape' : 'portrait',
      });

      doc.setFontSize(18);
      doc.text('StockFlow', 14, 16);

      doc.setFontSize(12);
      doc.text(report.title, 14, 24);

      doc.setFontSize(9);
      doc.text(
        `Generated: ${new Date(report.generatedAt).toLocaleString()} | ${report.total} records`,
        14,
        30
      );

      autoTable(doc, {
        head: [report.columns],
        body: report.rows.map(row =>
          row.map(formatCellValue)
        ),
        startY: 36,
        styles: {
          fontSize: 8,
          cellPadding: 2,
          overflow: 'linebreak',
        },
        headStyles: {
          fillColor: exportAccent,
        },
        didDrawPage: () => {
          const page = doc.getNumberOfPages();

          doc.setFontSize(8);
          doc.text(
            `Page ${page}`,
            doc.internal.pageSize.getWidth() - 18,
            doc.internal.pageSize.getHeight() - 8,
            { align: 'right' }
          );
        },
      });

      doc.save(`${type}-report.pdf`);
    } catch (e) {
      alert.error('PDF export failed', e.message);
    }
  };

  const exportExcel = async () => {
    if (!report) return;

    try {
      const { default: ExcelJS } = await import('exceljs');

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(
        report.title.slice(0, 31) || 'Report'
      );

      sheet.addRow(report.columns);

      report.rows.forEach(row => {
        sheet.addRow(row.map(getExcelValue));
      });

      sheet.getRow(1).font = {
        bold: true,
        color: { argb: 'FFFFFFFF' },
      };

      sheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: exportAccentHex },
      };

      sheet.views = [{ state: 'frozen', ySplit: 1 }];

      sheet.columns = report.columns.map((header, index) => ({
        header,
        key: `column${index}`,
        width: Math.min(
          32,
          Math.max(14, String(header).length + 4)
        ),
      }));

      const bytes = await workbook.xlsx.writeBuffer();

      const blob = new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');

      anchor.href = url;
      anchor.download = `${type}-report.xlsx`;
      anchor.click();

      URL.revokeObjectURL(url);
    } catch (e) {
      alert.error('Excel export failed', e.message);
    }
  };

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Generate and export reports from authorized inventory data"
      />

      {/* Report filters */}
      <form
        onSubmit={run}
        className={`mb-5 grid gap-3 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 ${
          isDark
            ? 'border-[#3B2E2A] bg-[#1E1816]'
            : 'border-[#E9DEDA] bg-white'
        }`}
      >
        <select
          value={type}
          onChange={e => {
            setType(e.target.value);
            setReport(null);
            setError('');
          }}
          className={inputClass}
        >
          {allowed.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={filters.from}
          max={filters.to || undefined}
          onChange={e => updateFilter('from', e.target.value)}
          className={inputClass}
          aria-label="Start date"
        />

        <input
          type="date"
          value={filters.to}
          min={filters.from || undefined}
          onChange={e => updateFilter('to', e.target.value)}
          className={inputClass}
          aria-label="End date"
        />

        <select
          value={filters.warehouse}
          onChange={e => updateFilter('warehouse', e.target.value)}
          className={inputClass}
        >
          <option value="">All accessible warehouses</option>

          {visibleWarehouses.map(item => (
            <option key={item._id} value={item._id}>
              {item.name}
            </option>
          ))}
        </select>

        <select
          value={filters.category}
          onChange={e => updateFilter('category', e.target.value)}
          className={inputClass}
        >
          <option value="">All categories</option>

          {categories.map(item => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <button
          type="submit"
          disabled={loading}
          className="h-10 rounded-lg bg-[#B5654D] px-4 text-sm font-semibold text-white transition hover:bg-[#A45641] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? 'Preparing...' : 'Generate report'}
        </button>
      </form>

      {/* Error */}
      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className={`${cardClass} py-10 text-center`}>
          <p className={mutedText}>Generating your report...</p>
        </div>
      )}

      {/* Report summary and exports */}
      {report && !loading && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className={cardClass}>
              <p className={`text-sm ${mutedText}`}>Total records</p>
              <h3 className="mt-2 text-2xl font-bold">
                {report.total ?? report.rows.length}
              </h3>
            </div>

            <div className={cardClass}>
              <p className={`text-sm ${mutedText}`}>Report type</p>
              <h3 className="mt-2 text-lg font-semibold">
                {report.title}
              </h3>
            </div>

            <div className={cardClass}>
              <p className={`text-sm ${mutedText}`}>Generated at</p>
              <h3 className="mt-2 text-sm font-semibold">
                {new Date(report.generatedAt).toLocaleString()}
              </h3>
            </div>
          </div>

          <div className={`${cardClass} mb-4 flex flex-wrap items-center justify-between gap-3`}>
            <div>
              <h2 className="font-semibold">{report.title}</h2>
              <p className={`mt-1 text-sm ${mutedText}`}>
                {report.total ?? report.rows.length} records found
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportPdf}
                className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-sm transition ${
                  isDark
                    ? 'border-[#3B2E2A] hover:bg-[#342723]'
                    : 'border-[#E9DEDA] hover:bg-[#FAF7F5]'
                }`}
              >
                <FileText size={16} />
                PDF
              </button>

              <button
                type="button"
                onClick={exportExcel}
                className="flex h-9 items-center gap-2 rounded-lg bg-[#B5654D] px-3 text-sm font-medium text-white transition hover:bg-[#A45641]"
              >
                <FileSpreadsheet size={16} />
                Excel
              </button>
            </div>
          </div>

          <DataTable
            columns={report.columns}
            rows={report.rows.map((row, index) => ({
              id: index,
              cells: row.map(formatCellValue),
            }))}
            empty="This report returned no records."
          />
        </>
      )}

      {/* Empty state */}
      {!report && !error && !loading && (
        <div className={`${cardClass} border-dashed py-12 text-center`}>
          <FileSpreadsheet
            size={36}
            className={`mx-auto mb-3 ${mutedText}`}
          />

          <h3 className="font-semibold">No report generated yet</h3>

          <p className={`mt-2 text-sm ${mutedText}`}>
            Choose your filters and generate a report to view and export live data.
          </p>
        </div>
      )}
    </>
  );
}


export function ActivityPage() {
  const [data,setData]=useState({items:[],total:0,page:1,pages:0}); const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [users,setUsers]=useState([]); const [usersError,setUsersError]=useState(''); const [filters,setFilters]=useState({search:'',module:'',user:'',from:'',to:''});
  const load=useCallback(async(page=1)=>{setLoading(true);setError('');try{const {data:result}=await api.get('/activity',{params:{...filters,page,limit:30}});setData(result)}catch(e){setError(e.response?.data?.message||e.message)}finally{setLoading(false)}},[filters]);
  useEffect(()=>{load()},[load]);
  useEffect(()=>{api.get('/users').then(({data:result})=>setUsers(result)).catch(e=>setUsersError(e.response?.data?.message||e.message))},[]);
  return <><PageHeader title="Activity log" subtitle="Read-only audit trail of important operations"/><div className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5"><input value={filters.search} onChange={e=>setFilters({...filters,search:e.target.value})} placeholder="Search actions" className="h-10 rounded-lg border border-slate-300 px-3"/><select value={filters.module} onChange={e=>setFilters({...filters,module:e.target.value})} className="h-10 rounded-lg border border-slate-300 bg-white px-3"><option value="">All modules</option>{['auth','users','products','warehouses','inventory','orders','transfers','expiry','suppliers'].map(item=><option key={item}>{item}</option>)}</select><select value={filters.user} onChange={e=>setFilters({...filters,user:e.target.value})} className="h-10 rounded-lg border border-slate-300 bg-white px-3"><option value="">All users</option>{users.map(item=><option key={item._id} value={item._id}>{item.name}</option>)}</select><input type="date" value={filters.from} onChange={e=>setFilters({...filters,from:e.target.value})} className="h-10 rounded-lg border border-slate-300 px-3"/><input type="date" value={filters.to} onChange={e=>setFilters({...filters,to:e.target.value})} className="h-10 rounded-lg border border-slate-300 px-3"/></div>{usersError&&<p className="mb-3 text-sm text-amber-700">User filtering is unavailable: {usersError}</p>}<StatePanel loading={loading} error={error} onRetry={()=>load(data.page)}><div className="space-y-3">{data.items.length?data.items.map(item=><article key={item._id} data-animate className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4"><span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600"><Check size={17}/></span><div className="min-w-0 flex-1"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-medium">{item.description}</h2><time className="text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</time></div><p className="mt-1 text-xs capitalize text-slate-500">{item.user?.name||'System'} · {item.module} · {item.action}</p></div></article>):<div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No matching activity found.</div>}</div><div className="mt-4 flex justify-between text-sm"><span>{data.total} entries</span><div className="flex gap-2"><button disabled={data.page<=1} onClick={()=>load(data.page-1)} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button><button disabled={data.page>=data.pages} onClick={()=>load(data.page+1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button></div></div></StatePanel></>;
}

export function NotificationsPage() {
  const [data,setData]=useState({items:[],total:0,unread:0}); const [loading,setLoading]=useState(true); const [error,setError]=useState('');
  const load=useCallback(async()=>{setLoading(true);setError('');try{const {data:result}=await api.get('/notifications',{params:{limit:100}});setData(result)}catch(e){setError(e.response?.data?.message||e.message)}finally{setLoading(false)}},[]);
  useEffect(()=>{load()},[load]);
  const markRead=async item=>{try{await api.patch(`/notifications/${item._id}/read`);setData(current=>({...current,items:current.items.map(entry=>entry._id===item._id?{...entry,readAt:new Date().toISOString()}:entry),unread:Math.max(0,current.unread-(item.readAt?0:1))}))}catch(e){alert.error('Could not update notification',e.response?.data?.message||e.message)}};
  const remove=async item=>{try{await api.delete(`/notifications/${item._id}`);setData(current=>({...current,items:current.items.filter(entry=>entry._id!==item._id),total:current.total-1,unread:Math.max(0,current.unread-(item.readAt?0:1))}))}catch(e){alert.error('Could not delete notification',e.response?.data?.message||e.message)}};
  const markAll=async()=>{try{await api.patch('/notifications/read-all');setData(current=>({...current,items:current.items.map(item=>({...item,readAt:item.readAt||new Date().toISOString()})),unread:0}))}catch(e){alert.error('Could not update notifications',e.response?.data?.message||e.message)}};
  return <><PageHeader title="Notifications" subtitle={`${data.unread} unread`} action={<button onClick={markAll} disabled={!data.unread} className="h-9 rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-50">Mark all read</button>}/><StatePanel loading={loading} error={error} onRetry={load}><div className="space-y-3">{data.items.length?data.items.map(item=><article key={item._id} className={`rounded-xl border border-slate-200 bg-white p-4 ${item.readAt?'':'border-l-4 border-l-indigo-500'}`}><div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{item.title}</p><p className="mt-1 text-sm text-slate-600">{item.message}</p><time className="mt-2 block text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</time></div><div className="flex items-start gap-2">{!item.readAt&&<button onClick={()=>markRead(item)} className="text-sm text-indigo-600">Mark read</button>}<button onClick={()=>remove(item)} className="text-sm text-red-600">Delete</button></div></div></article>):<div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No notifications yet.</div>}</div></StatePanel></>;
}

export function ExpiryPage() {
  const [summary,setSummary]=useState({expired:[],expiringSoon:[],valid:[],within30:[],within60:[],within90:[],warningDays:30});
  const [batches,setBatches]=useState([]); const [products,setProducts]=useState([]); const [warehouses,setWarehouses]=useState([]);
  const [status,setStatus]=useState('all'); const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [open,setOpen]=useState(false); const [saving,setSaving]=useState(false);
  const [productSearch,setProductSearch]=useState(''); const [warehouseSearch,setWarehouseSearch]=useState('');
  const [form,setForm]=useState({product:'',warehouse:'',batchNumber:'',expiryDate:'',quantity:'',note:''});
  const [today]=useState(()=>{const date=new Date();date.setHours(0,0,0,0);return date;});
  const minExpiryDate=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
  const load=useCallback(async()=>{setLoading(true);setError('');try{const [s,b,p,w]=await Promise.all([api.get('/expiry/summary'),api.get('/expiry/batches'),api.get('/products',{params:{limit:100}}),api.get('/warehouses')]);setSummary(s.data);setBatches(b.data);setProducts(p.data.items.filter(item=>item.trackExpiry));setWarehouses(w.data)}catch(e){setError(e.response?.data?.message||e.message)}finally{setLoading(false)}},[]);
  useEffect(()=>{load()},[load]);
  const filtered=status==='all'?batches:batches.filter(item=>item.status===status);
  const selectedProduct=products.find(item=>item._id===form.product);
  const selectedWarehouse=warehouses.find(item=>item._id===form.warehouse);
  const filteredProducts=products.filter(item=>`${item.name||''} ${item.sku||''} ${item.category||''}`.toLowerCase().includes(productSearch.trim().toLowerCase()));
  const filteredWarehouses=warehouses.filter(item=>`${item.name||''} ${item.location||''}`.toLowerCase().includes(warehouseSearch.trim().toLowerCase()));
  const expiryDays=form.expiryDate?Math.ceil((new Date(`${form.expiryDate}T00:00:00`).getTime()-today.getTime())/86400000):null;
  const expiryLabel=expiryDays===null?'Select an expiry date':expiryDays===0?'Expires today':expiryDays<=30?'Expiring within 30 days':expiryDays<=60?'Expiring within 60 days':expiryDays<=90?'Expiring within 90 days':'More than 90 days shelf life';
  const expiryStyle=expiryDays!==null&&expiryDays<=30?'border-amber-200 bg-amber-50 text-amber-800':expiryDays!==null&&expiryDays<=90?'border-slate-200 bg-slate-50 text-slate-700':'border-emerald-200 bg-emerald-50 text-emerald-800';
  const receive=async event=>{
    event.preventDefault();
    const quantity=Number(form.quantity);
    if(!form.product||!form.warehouse){alert.error('Missing details','Select a tracked product and warehouse.');return;}
    if(!form.batchNumber.trim()){alert.error('Batch number required','Enter a valid batch or lot number.');return;}
    if(!form.expiryDate){alert.error('Expiry date required','Enter a valid expiry date.');return;}
    if(new Date(`${form.expiryDate}T00:00:00`) < new Date(new Date().setHours(0,0,0,0))){alert.error('Invalid expiry date','Expired batches cannot be received.');return;}
    if(!Number.isInteger(quantity)||quantity<=0){alert.error('Invalid quantity','Quantity must be a positive whole number.');return;}
    const duplicate=batches.find(item=>String(item.product?._id||item.product)===form.product&&String(item.warehouse?._id||item.warehouse)===form.warehouse&&item.batchNumber===form.batchNumber.trim());
    if(duplicate){alert.error('Duplicate batch','This batch number already exists for the selected product and warehouse.');return;}
    const confirmation=await alert.confirm('Receive this batch?','Inventory will be updated for the selected warehouse.',{confirmText:'Receive batch'});
    if(!confirmation.isConfirmed)return;
    setSaving(true);
    try{
      await api.post('/expiry/batches',{...form,batchNumber:form.batchNumber.trim(),quantity});
      setOpen(false);setForm({product:'',warehouse:'',batchNumber:'',expiryDate:'',quantity:'',note:''});setProductSearch('');setWarehouseSearch('');
      await load();alert.success('Expiry batch received');
    }catch(e){alert.error('Could not receive batch',e.response?.data?.message||e.message)}finally{setSaving(false)};
  };
  const badge=state=>state==='Expired'?'bg-red-100 text-red-700':state==='Expiring Soon'?'bg-amber-100 text-amber-800':'bg-emerald-100 text-emerald-700';
  return <><PageHeader title="Expiry tracking" subtitle={`Expiry warning window: ${summary.warningDays} days`} action={<button onClick={()=>setOpen(true)} className="h-10 rounded-lg bg-indigo-600 px-4 text-white">Receive tracked batch</button>}/>
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <div className="rounded-xl border border-red-200 bg-white p-4"><p className="text-sm text-slate-500">Expired</p><p className="mt-1 text-2xl font-semibold text-red-600">{summary.expiredQuantity||0}</p></div>
      <div className="rounded-xl border border-amber-200 bg-white p-4"><p className="text-sm text-slate-500">Within 30 days</p><p className="mt-1 text-2xl font-semibold text-amber-600">{summary.within30Quantity||0}</p></div>
      <div className="rounded-xl border border-amber-200 bg-white p-4"><p className="text-sm text-slate-500">31–60 days</p><p className="mt-1 text-2xl font-semibold text-amber-600">{summary.within60Quantity||0}</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">61–90 days</p><p className="mt-1 text-2xl font-semibold">{summary.within90Quantity||0}</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Tracked batches</p><p className="mt-1 text-2xl font-semibold">{batches.length}</p></div>
    </div>
    <div className="mb-4 flex flex-wrap gap-2">{['all','Expired','Expiring Soon','Valid'].map(value=><button key={value} onClick={()=>setStatus(value)} className={`rounded-full border px-3 py-1.5 text-sm ${status===value?'border-indigo-600 bg-indigo-600 text-white':'border-slate-300 bg-white'}`}>{value==='all'?'All batches':value}</button>)}</div>
    <StatePanel loading={loading} error={error} onRetry={load}><DataTable columns={['Product','SKU','Warehouse','Batch / Lot','Expiry date','Received','Available','Status']} rows={filtered.map(item=>({id:item._id,cells:[<div key={`${item._id}-product`} className="flex items-center gap-2"><ProductImage src={item.product} alt={item.product?.name} className="h-10 w-10 shrink-0"/><span>{item.product?.name}</span></div>,item.product?.sku,item.warehouse?.name,item.batchNumber,new Date(item.expiryDate).toLocaleDateString(),item.receivedQuantity??item.quantity,item.availableQuantity??item.quantity,<span key={`${item._id}-status`} className={`rounded-full px-2.5 py-1 text-xs ${badge(item.status)}`}>{item.status}</span>]}))} empty="No expiry-tracked stock batches found."/></StatePanel>
    <Modal open={open} title="Receive tracked batch" onClose={()=>!saving&&setOpen(false)} className="max-w-3xl">
      <form onSubmit={receive} className="space-y-5">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div><h3 className="text-sm font-semibold text-slate-800">Product and warehouse</h3><p className="mt-1 text-xs text-slate-500">Choose where this expiry-tracked stock will be stored.</p></div>
            <label className="block"><span className="mb-1.5 block text-sm font-medium">Search tracked products</span><span className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={productSearch} onChange={event=>setProductSearch(event.target.value)} placeholder="Search name, SKU or category" className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm"/></span></label>
            <Select label="Expiry-tracked product" value={form.product} onChange={value=>setForm({...form,product:value})} options={[['','Select product'],...filteredProducts.map(item=>[item._id,`${item.name}${item.sku?` · ${item.sku}`:''}`])]}/>
            {selectedProduct&&<div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><ProductImage src={selectedProduct} alt={selectedProduct.name} className="h-12 w-12 shrink-0"/><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{selectedProduct.name}</p><p className="mt-0.5 truncate text-xs text-slate-500">SKU {selectedProduct.sku||'—'} · {selectedProduct.category||'Uncategorized'}</p></div></div>}
            <label className="block"><span className="mb-1.5 block text-sm font-medium">Search warehouses</span><span className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={warehouseSearch} onChange={event=>setWarehouseSearch(event.target.value)} placeholder="Search name or location" className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm"/></span></label>
            <Select label="Warehouse" value={form.warehouse} onChange={value=>setForm({...form,warehouse:value})} options={[['','Select warehouse'],...filteredWarehouses.map(item=>[item._id,item.name])]}/>
            {selectedWarehouse&&<div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"><p className="text-sm font-semibold text-slate-800">{selectedWarehouse.name}</p><p className="mt-0.5 text-xs text-slate-500">Location: {selectedWarehouse.location||'Not specified'}</p></div>}
          </div>
          <div className="space-y-4">
            <div><h3 className="text-sm font-semibold text-slate-800">Batch details</h3><p className="mt-1 text-xs text-slate-500">Enter the lot identifier and received quantity.</p></div>
            <Input label="Batch / lot number" value={form.batchNumber} onChange={value=>setForm({...form,batchNumber:value})} required maxLength={100}/>
            <Input label="Expiry date" type="date" value={form.expiryDate} onChange={value=>setForm({...form,expiryDate:value})} min={minExpiryDate} required/>
            {form.expiryDate&&<div className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${expiryStyle}`}><AlertTriangle size={16} className="mt-0.5 shrink-0"/><div><p className="font-semibold">{expiryLabel}</p><p className="mt-1 opacity-80">Remaining shelf life is {expiryDays} day{expiryDays===1?'':'s'}.</p></div></div>}
            <Input label="Received quantity" type="number" min="1" step="1" value={form.quantity} onChange={value=>setForm({...form,quantity:value})} required/>
            <Input label="Note (optional)" value={form.note} onChange={value=>setForm({...form,note:value})} maxLength={500}/>
          </div>
        </div>
        <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 sm:flex-row">
          <button type="button" disabled={saving} onClick={()=>setOpen(false)} className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={saving} className="h-10 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60">{saving?'Receiving…':'Receive batch'}</button>
        </div>
      </form>
    </Modal>
  </>;
}

function Input({label,value,onChange,type='text',...props}) {return <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><input type={type} value={value} onChange={event=>onChange(event.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3" {...props}/></label>}
function Select({label,value,onChange,options}) {return <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><select value={value} onChange={event=>onChange(event.target.value)} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3">{options.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}




// export function ProductLookupPage() {
//   const [sku, setSku] = useState(
//     new URLSearchParams(window.location.search).get('sku') || ''
//   );

//   const [product, setProduct] = useState(null);
//   const [loading, setLoading] = useState(false);
//   const [error, setError] = useState('');

//   const [scanner, setScanner] = useState(false);
//   const [scannerError, setScannerError] = useState('');
//   const [scannerLoading, setScannerLoading] = useState(false);

//   const [searchResults, setSearchResults] = useState([]);
//   const [showResults, setShowResults] = useState(false);

//   const scanRoot = useRef(null);

//   // Clear previous search results
//   const clearResults = useCallback(() => {
//     setSearchResults([]);
//     setShowResults(false);
//   }, []);

//   // Fetch complete details of selected product
//   const selectProduct = useCallback(async (selectedProduct) => {
//     clearResults();
//     setLoading(true);
//     setError('');
//     setProduct(null);

//     try {
//       const details = await api.get(`/products/${selectedProduct._id}`);
//       setProduct(details.data);
//       setSku(selectedProduct.sku);
//     } catch (e) {
//       setProduct(null);
//       setError(
//         e.response?.data?.message ||
//         e.message ||
//         'Unable to load product details.'
//       );
//     } finally {
//       setLoading(false);
//     }
//   }, [clearResults]);

//   // Search by SKU or product name
//   const lookup = useCallback(async (value) => {
//     const query = String(value || '').trim();

//     if (!query) return;

//     clearResults();
//     setSku(query);
//     setProduct(null);
//     setLoading(true);
//     setError('');

//     try {
//       const { data } = await api.get('/products', {
//         params: {
//           search: query,
//           limit: 100,
//         },
//       });

//       const items = data.items || [];

//       // Exact SKU match gets highest priority
//       const exactSkuMatch = items.find(
//         (item) =>
//           item.sku?.toLowerCase() === query.toLowerCase()
//       );

//       if (exactSkuMatch) {
//         const details = await api.get(
//           `/products/${exactSkuMatch._id}`
//         );

//         setProduct(details.data);
//         return;
//       }

//       // Single matching product
//       if (items.length === 1) {
//         const details = await api.get(
//           `/products/${items[0]._id}`
//         );

//         setProduct(details.data);
//         return;
//       }

//       // Multiple matching products
//       if (items.length > 1) {
//         setSearchResults(items);
//         setShowResults(true);
//         return;
//       }

//       setError('No product found with that SKU or name.');
//     } catch (e) {
//       setProduct(null);
//       setError(
//         e.response?.data?.message ||
//         e.message ||
//         'Unable to find product.'
//       );
//     } finally {
//       setLoading(false);
//     }
//   }, [clearResults]);

//   // Load SKU from URL if provided
//   useEffect(() => {
//     const initial = new URLSearchParams(
//       window.location.search
//     ).get('sku');

//     if (initial) {
//       lookup(initial);
//     }
//   }, [lookup]);

//   // QR and barcode scanner
//   useEffect(() => {
//     if (!scanner || !scanRoot.current) return undefined;

//     let disposed = false;
//     let instance = null;
//     let started = false;
//     let starting = false;
//     let stopRequested = false;
//     let stopPromise = null;
//     let hasScanned = false;

//     const stopScanner = async () => {
//       if (stopPromise) return stopPromise;

//       // Wait until camera startup finishes before clearing it
//       if (starting && !started) {
//         stopRequested = true;
//         return;
//       }

//       stopPromise = (async () => {
//         if (instance && started) {
//           try {
//             await instance.stop();
//           } catch (err) {
//             console.warn('Scanner stop:', err);
//           }

//           started = false;
//         }

//         if (instance) {
//           try {
//             instance.clear();
//           } catch (err) {
//             console.warn('Scanner cleanup:', err);
//           }
//         }
//       })();

//       return stopPromise;
//     };

//     const startScanner = async () => {
//       try {
//         setScannerError('');
//         setScannerLoading(true);

//         const {
//           Html5Qrcode,
//           Html5QrcodeSupportedFormats,
//         } = await import('html5-qrcode');

//         if (disposed || !scanRoot.current) return;

//         instance = new Html5Qrcode('stockflow-qr-reader', {
//           verbose: false,
//           formatsToSupport: [
//             Html5QrcodeSupportedFormats.QR_CODE,
//             Html5QrcodeSupportedFormats.EAN_13,
//             Html5QrcodeSupportedFormats.EAN_8,
//             Html5QrcodeSupportedFormats.UPC_A,
//             Html5QrcodeSupportedFormats.UPC_E,
//             Html5QrcodeSupportedFormats.CODE_128,
//             Html5QrcodeSupportedFormats.CODE_39,
//           ],
//         });

//         starting = true;

//         await instance.start(
//           { facingMode: 'environment' },
//           {
//             fps: 10,
//             qrbox: {
//               width: 240,
//               height: 220,
//             },
//             aspectRatio: 1,
//           },
//           async (decodedText) => {
//             if (disposed || hasScanned) return;

//             hasScanned = true;

//             const raw = String(decodedText || '').trim();

//             console.log('SCANNED VALUE:', raw);

//             let normalized = raw;

//             // Extract SKU from a scanned URL if applicable
//             try {
//               const url = new URL(raw);

//               normalized =
//                 url.searchParams.get('sku') ||
//                 url.pathname.split('/').filter(Boolean).pop() ||
//                 raw;
//             } catch {
//               // Normal SKU or barcode value
//             }

//             normalized = normalized
//               .replace(/^stockflow:\/\/(?:sku\/)?/i, '')
//               .replace(/^SKU\s*[:#-]\s*/i, '')
//               .trim();

//             if (!normalized) {
//               hasScanned = false;
//               return;
//             }

//             // Stop camera before starting product lookup
//             await stopScanner();

//             if (!disposed) {
//               lookup(normalized);
//               setScanner(false);
//             }
//           },
//           () => {
//             // Ignore individual frame decoding errors
//           }
//         );

//         started = true;
//         starting = false;

//         if (disposed || stopRequested) {
//           await stopScanner();
//         }
//       } catch (err) {
//         starting = false;

//         if (!disposed) {
//           setScannerError(
//             err.message || 'Could not start the camera scanner.'
//           );
//         }

//         await stopScanner();
//       } finally {
//         if (!disposed) {
//           setScannerLoading(false);
//         }
//       }
//     };

//     startScanner();

//     return () => {
//       disposed = true;
//       stopScanner();
//     };
//   }, [scanner, lookup]);

//   return (
//     <>
//       <PageHeader
//         title="Product lookup"
//         subtitle="Scan a product QR code or search by SKU or product name"
//       />

//       {/* Search form */}
//       <form
//         onSubmit={(event) => {
//           event.preventDefault();
//           lookup(sku);
//         }}
//         className="mb-5 flex max-w-2xl flex-wrap gap-2"
//       >
//         <input
//           autoFocus
//           value={sku}
//           onChange={(e) => setSku(e.target.value)}
//           placeholder="Enter product name or SKU (e.g. MK-001)"
//           className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
//         />

//         <button
//           type="submit"
//           disabled={loading || !sku.trim()}
//           className="flex h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
//         >
//           <Search size={17} />
//           Search
//         </button>

//         <button
//           type="button"
//           onClick={() => {
//             if (scanner) {
//               setScanner(false);
//             } else {
//               setScannerError('');
//               setScannerLoading(true);
//               setScanner(true);
//             }
//           }}
//           className="flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-slate-700 transition hover:bg-slate-50"
//         >
//           {scanner ? <X size={17} /> : <Camera size={17} />}
//           <span>{scanner ? 'Close Scanner' : 'Scan'}</span>
//         </button>
//       </form>

//       {/* Scanner */}
//       {scanner && (
//         <div className="mb-6 w-full max-w-xl">
//           <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">

//             {/* Scanner header */}
//             <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
//               <div className="flex items-center gap-3">
//                 <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
//                   <Camera size={21} />
//                 </div>

//                 <div>
//                   <h3 className="font-semibold text-slate-800">
//                     Scan Product QR / Barcode
//                   </h3>

//                   <p className="mt-1 text-xs text-slate-500">
//                     Place the code inside the scanning frame.
//                   </p>
//                 </div>
//               </div>

//               <button
//                 type="button"
//                 onClick={() => setScanner(false)}
//                 className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-red-50 hover:text-red-600"
//                 aria-label="Close scanner"
//               >
//                 <X size={18} />
//               </button>
//             </div>

//             {/* Scanner content */}
//             <div className="p-4 sm:p-5">

//               {scannerLoading && (
//                 <div className="mb-3 flex items-center justify-center gap-2 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-700">
//                   <Loader2 size={18} className="animate-spin" />
//                   Starting camera...
//                 </div>
//               )}

//               {scannerError && (
//                 <div className="mb-3 flex gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
//                   <AlertCircle size={19} className="shrink-0" />

//                   <div>
//                     <p className="font-semibold">
//                       Unable to start scanner
//                     </p>

//                     <p className="mt-1">
//                       {scannerError}
//                     </p>
//                   </div>
//                 </div>
//               )}

//               {/* Only one scanner root - always mounted while scanner is open */}
//               <div className="relative overflow-hidden rounded-xl bg-black">
//                 <div
//                   id="stockflow-qr-reader"
//                   ref={scanRoot}
//                   className="min-h-[320px] w-full overflow-hidden sm:min-h-[380px]"
//                 />

//                 {!scannerError && (
//                   <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
//                     <div className="relative h-48 w-48 max-w-[75vw] rounded-xl border-2 border-indigo-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.30)]">
//                       <span className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white">
//                         Scan Area
//                       </span>
//                     </div>
//                   </div>
//                 )}
//               </div>

//               <p className="mt-4 text-center text-xs text-slate-500">
//                 Keep the QR code steady and make sure it is clearly visible.
//               </p>

//               <button
//                 type="button"
//                 onClick={() => setScanner(false)}
//                 className="mt-4 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
//               >
//                 Close Scanner
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Errors */}
//       {error && (
//         <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
//           {error}
//         </div>
//       )}

//       {/* Loading */}
//       {loading && (
//         <div className="h-40 animate-pulse rounded-xl bg-white" />
//       )}

//       {/* Multiple search results */}
//       {showResults && !loading && (
//         <div className="mb-5 max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white">
//           <div className="border-b border-slate-200 p-4">
//             <h3 className="font-semibold text-slate-800">
//               Matching Products
//             </h3>

//             <p className="mt-1 text-sm text-slate-500">
//               Select a product to view its complete details.
//             </p>
//           </div>

//           <div className="divide-y divide-slate-100">
//             {searchResults.map((item) => (
//               <button
//                 type="button"
//                 key={item._id}
//                 onClick={() => selectProduct(item)}
//                 className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-slate-50"
//               >
//                 <div>
//                   <p className="font-medium text-slate-800">
//                     {item.name}
//                   </p>

//                   <p className="mt-1 text-sm text-slate-500">
//                     SKU: {item.sku} · {item.category}
//                   </p>
//                 </div>

//                 <span className="shrink-0 text-sm font-medium text-indigo-600">
//                   View Details →
//                 </span>
//               </button>
//             ))}
//           </div>
//         </div>
//       )}

//       {/* Complete product details */}
//       {product && !loading && (
//         <article className="grid gap-6 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-[minmax(0,1fr)_230px]">
//           <div className="flex flex-col gap-5 sm:flex-row">
//             <ProductImage
//               src={product}
//               alt={product.name}
//               className="w-full shrink-0 sm:w-56"
//             />

//             <div>
//               <p className="text-sm font-medium text-indigo-600">
//                 {product.category}
//               </p>

//               <h2 className="mt-1 text-2xl font-semibold">
//                 {product.name}
//               </h2>

//               <p className="mt-1 text-sm text-slate-500">
//                 SKU: {product.sku}
//               </p>

//               <p className="mt-4 text-lg font-semibold">
//                 Rs. {Number(product.price).toLocaleString()}
//               </p>

//               <p className="mt-3 text-sm text-slate-600">
//                 {product.description || 'No description provided.'}
//               </p>

//               <h3 className="mt-5 font-medium">
//                 Warehouse stock
//               </h3>

//               {product.stock?.length ? (
//                 product.stock.map((item) => (
//                   <p key={item._id} className="mt-1 text-sm">
//                     {item.warehouse?.name}: <b>{item.quantity}</b>
//                   </p>
//                 ))
//               ) : (
//                 <p className="mt-1 text-sm text-slate-500">
//                   No stock recorded.
//                 </p>
//               )}
//             </div>
//           </div>

//           <div className="flex flex-col items-center justify-center rounded-lg bg-slate-50 p-4">
//             <QRCodeSVG
//               value={product.sku}
//               size={160}
//               level="M"
//             />

//             <p className="mt-2 text-center text-xs text-slate-500">
//               Print this QR code for shelf or product labels · SKU only
//             </p>
//           </div>
//         </article>
//       )}
//     </>
//   );
// }
export function ProductLookupPage() {
  const [sku, setSku] = useState(
    new URLSearchParams(window.location.search).get('sku') || ''
  );

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [scanner, setScanner] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [scannerLoading, setScannerLoading] = useState(false);

  const [searchResults, setSearchResults] = useState([]);
  const [showResults, setShowResults] = useState(false);

  const scanRoot = useRef(null);

  const clearResults = useCallback(() => {
    setSearchResults([]);
    setShowResults(false);
  }, []);

  // Load complete product details
  const selectProduct = useCallback(async (selectedProduct) => {
    clearResults();
    setLoading(true);
    setError('');
    setProduct(null);

    try {
      const details = await api.get(`/products/${selectedProduct._id}`);
      setProduct(details.data);
      setSku(selectedProduct.sku);
    } catch (e) {
      setProduct(null);
      setError(
        e.response?.data?.message ||
        e.message ||
        'Unable to load product details.'
      );
    } finally {
      setLoading(false);
    }
  }, [clearResults]);

  // Search product by SKU or name
  const lookup = useCallback(async (value) => {
    const query = String(value || '').trim();

    if (!query) return;

    clearResults();
    setSku(query);
    setProduct(null);
    setLoading(true);
    setError('');

    try {
      const { data } = await api.get('/products', {
        params: {
          search: query,
          limit: 100,
        },
      });

      const items = data.items || [];

      const exactSkuMatch = items.find(
        (item) =>
          item.sku?.toLowerCase() === query.toLowerCase()
      );

      if (exactSkuMatch) {
        const details = await api.get(
          `/products/${exactSkuMatch._id}`
        );

        setProduct(details.data);
        return;
      }

      if (items.length === 1) {
        const details = await api.get(`/products/${items[0]._id}`);
        setProduct(details.data);
        return;
      }

      if (items.length > 1) {
        setSearchResults(items);
        setShowResults(true);
        return;
      }

      setError('No product found with that SKU or name.');
    } catch (e) {
      setProduct(null);
      setError(
        e.response?.data?.message ||
        e.message ||
        'Unable to find product.'
      );
    } finally {
      setLoading(false);
    }
  }, [clearResults]);

  // Load SKU from URL
  useEffect(() => {
    const initial = new URLSearchParams(
      window.location.search
    ).get('sku');

    if (initial) {
      lookup(initial);
    }
  }, [lookup]);

  // QR / Barcode scanner
  useEffect(() => {
    if (!scanner || !scanRoot.current) return undefined;

    let disposed = false;
    let instance = null;
    let started = false;
    let starting = false;
    let stopRequested = false;
    let startPromise = null;
    let stopPromise = null;
    let hasScanned = false;

    const stopScanner = async () => {
      if (stopPromise) return stopPromise;

      stopPromise = (async () => {
        // Wait for camera startup before stopping or clearing it
        if (starting && !started && startPromise) {
          stopRequested = true;

          try {
            await startPromise;
          } catch {
            // Camera startup may have failed
          }
        }

        if (instance && started) {
          try {
            await instance.stop();
          } catch (err) {
            console.warn('Scanner stop:', err);
          }

          started = false;
        }

        if (instance) {
          try {
            instance.clear();
          } catch (err) {
            console.warn('Scanner cleanup:', err);
          }
        }
      })();

      return stopPromise;
    };

    const extractSku = (decodedText) => {
      const raw = String(decodedText || '').trim();

      if (!raw) return '';

      let value = raw;

      // Handle normal URLs containing ?sku=...
      try {
        const url = new URL(raw);

        value =
          url.searchParams.get('sku') ||
          url.pathname.split('/').filter(Boolean).pop() ||
          raw;
      } catch {
        // Not a full URL; process it as a SKU
      }

      // Handle StockFlow QR formats
      value = value
        .replace(/^stockflow:\/\/(?:sku\/)?/i, '')
        .replace(/^SKU\s*[:#-]\s*/i, '')
        .trim();

      return value;
    };

    const startScanner = async () => {
      try {
        setScannerError('');
        setScannerLoading(true);

        const {
          Html5Qrcode,
          Html5QrcodeSupportedFormats,
        } = await import('html5-qrcode');

        if (disposed || !scanRoot.current) return;

        instance = new Html5Qrcode('stockflow-qr-reader', {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
          ],
        });

        starting = true;

        startPromise = instance.start(
          { facingMode: { ideal: 'environment' } },
          {
            fps: 15,

            // Dynamic scanning area adapts to camera size
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const minEdge = Math.min(
                viewfinderWidth,
                viewfinderHeight
              );

              const size = Math.floor(minEdge * 0.75);

              return {
                width: size,
                height: size,
              };
            },

            aspectRatio: 1,
            disableFlip: false,
            videoConstraints: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },

          // Successful QR / barcode detection
          async (decodedText) => {
            if (disposed || hasScanned) return;

            const normalized = extractSku(decodedText);

            if (!normalized) return;

            hasScanned = true;

            console.log('SCANNED VALUE:', decodedText);
            console.log('EXTRACTED SKU:', normalized);

            try {
              // Stop camera before closing scanner
              await stopScanner();

              if (disposed) return;

              // Automatically search the scanned SKU
              setScanner(false);
              lookup(normalized);
            } catch (err) {
              console.error('Scan processing error:', err);

              if (!disposed) {
                hasScanned = false;
                setScannerError(
                  'Could not process the scanned code. Please try again.'
                );
              }
            }
          },

          // Ignore individual frame decoding errors
          () => {}
        );

        await startPromise;

        started = true;
        starting = false;

        if (disposed || stopRequested) {
          await stopScanner();
        }
      } catch (err) {
        starting = false;

        if (!disposed) {
          setScannerError(
            err.message ||
            'Could not start the camera scanner.'
          );
        }

        await stopScanner();
      } finally {
        if (!disposed) {
          setScannerLoading(false);
        }
      }
    };

    startScanner();

    return () => {
      disposed = true;
      stopScanner();
    };
  }, [scanner, lookup]);

  return (
    <>
      <PageHeader
        title="Product lookup"
        subtitle="Scan a product QR code or search by SKU or product name"
      />

      {/* Search form */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          lookup(sku);
        }}
        className="mb-5 flex max-w-2xl flex-wrap gap-2"
      >
        <input
          autoFocus
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          placeholder="Enter product name or SKU (e.g. MK-001)"
          className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />

        <button
          type="submit"
          disabled={loading || !sku.trim()}
          className="flex h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Search size={17} />
          Search
        </button>

        {/* <button
          type="button"
          onClick={() => {
            if (scanner) {
              setScanner(false);
            } else {
              setScannerError('');
              setScannerLoading(true);
              setScanner(true);
            }
          }}
          className="flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-slate-700 transition hover:bg-slate-50"
        >
          {scanner ? <X size={17} /> : <Camera size={17} />}
          <span>{scanner ? 'Close Scanner' : 'Scan'}</span>
        </button> */}
      </form>

      {/* Scanner */}
      {scanner && (
        <div className="mb-6 w-full max-w-xl">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">

            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
                  <Camera size={21} />
                </div>

                <div>
                  <h3 className="font-semibold text-slate-800">
                    Scan Product QR / Barcode
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">
                    Place the code inside the scanning frame.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setScanner(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-red-50 hover:text-red-600"
                aria-label="Close scanner"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 sm:p-5">
              {scannerLoading && (
                <div className="mb-3 flex items-center justify-center gap-2 rounded-lg bg-indigo-50 p-3 text-sm text-indigo-700">
                  <Loader2 size={18} className="animate-spin" />
                  Starting camera...
                </div>
              )}

              {scannerError && (
                <div className="mb-3 flex gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle size={19} className="shrink-0" />

                  <div>
                    <p className="font-semibold">
                      Scanner error
                    </p>

                    <p className="mt-1">
                      {scannerError}
                    </p>
                  </div>
                </div>
              )}

              <div className="relative overflow-hidden rounded-xl bg-black">
                <div
                  id="stockflow-qr-reader"
                  ref={scanRoot}
                  className="min-h-[320px] w-full overflow-hidden sm:min-h-[380px]"
                />

                {!scannerError && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="relative h-48 w-48 max-w-[75vw] rounded-xl border-2 border-indigo-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.30)]">
                      <span className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white">
                        Scan Area
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <p className="mt-4 text-center text-xs text-slate-500">
                Keep the QR code steady and make sure it is clearly visible.
              </p>

              <button
                type="button"
                onClick={() => setScanner(false)}
                className="mt-4 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Close Scanner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Errors */}
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="h-40 animate-pulse rounded-xl bg-white" />
      )}

      {/* Multiple search results */}
      {showResults && !loading && (
        <div className="mb-5 max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-4">
            <h3 className="font-semibold text-slate-800">
              Matching Products
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Select a product to view its complete details.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {searchResults.map((item) => (
              <button
                type="button"
                key={item._id}
                onClick={() => selectProduct(item)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-slate-50"
              >
                <div>
                  <p className="font-medium text-slate-800">
                    {item.name}
                  </p>

                  <p className="mt-1 text-sm text-slate-500">
                    SKU: {item.sku} · {item.category}
                  </p>
                </div>

                <span className="shrink-0 text-sm font-medium text-indigo-600">
                  View Details →
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Complete product details */}
      {product && !loading && (
        <article className="grid gap-6 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-[minmax(0,1fr)_230px]">
          <div className="flex flex-col gap-5 sm:flex-row">
            <ProductImage
              src={product}
              alt={product.name}
              className="w-full shrink-0 sm:w-56"
            />

            <div>
              <p className="text-sm font-medium text-indigo-600">
                {product.category}
              </p>

              <h2 className="mt-1 text-2xl font-semibold">
                {product.name}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                SKU: {product.sku}
              </p>

              <p className="mt-4 text-lg font-semibold">
                Rs. {Number(product.price).toLocaleString()}
              </p>

              <p className="mt-3 text-sm text-slate-600">
                {product.description || 'No description provided.'}
              </p>

              <h3 className="mt-5 font-medium">
                Warehouse stock
              </h3>

              {product.stock?.length ? (
                product.stock.map((item) => (
                  <p key={item._id} className="mt-1 text-sm">
                    {item.warehouse?.name}: <b>{item.quantity}</b>
                  </p>
                ))
              ) : (
                <p className="mt-1 text-sm text-slate-500">
                  No stock recorded.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-lg bg-slate-50 p-4">
            <QRCodeSVG
              value={product.sku}
              size={160}
              level="M"
            />

            <p className="mt-2 text-center text-xs text-slate-500">
              Print this QR code for shelf or product labels · SKU only
            </p>
          </div>
        </article>
      )}
    </>
  );
}


