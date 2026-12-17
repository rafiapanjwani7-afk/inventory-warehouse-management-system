import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Boxes,
  Check,
  ChevronDown,
  CircleCheck,
  FileText,
  KeyRound,
  MapPin,
  Menu,
  Moon,
  Package,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Sun,
  Truck,
  Users,
  Warehouse,
  X
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import './LandingPage.css';

gsap.registerPlugin(ScrollTrigger);

const features = [
  {
    icon: Package,
    title: 'Product Management',
    description: 'Keep product details, categories, and variants organized in one dependable catalog.'
  },
  {
    icon: Activity,
    title: 'Inventory Tracking',
    description: 'Follow every stock change and see what is available across your operation.'
  },
  {
    icon: Warehouse,
    title: 'Warehouse Management',
    description: 'Manage multiple warehouse locations and keep teams aligned on stock levels.'
  },
  {
    icon: ScanLine,
    title: 'QR & Barcode Scanner',
    description: 'Look up products quickly with built-in QR and barcode scanning tools.'
  },
  {
    icon: BarChart3,
    title: 'Reports & Analytics',
    description: 'Turn inventory activity into clear reports that help you plan with confidence.'
  },
  {
    icon: Bell,
    title: 'Stock Alerts',
    description: 'Spot low-stock items early and stay ahead of replenishment needs.'
  },
  {
    icon: Truck,
    title: 'Supplier Management',
    description: 'Coordinate supplier details and requests alongside your inventory workflow.'
  },
  {
    icon: Users,
    title: 'User & Role Management',
    description: 'Give each teammate access suited to their role and responsibilities.'
  }
];

const steps = [
  {
    number: '01',
    title: 'Add your products',
    description: 'Build your product catalog with the details your team needs to keep stock organized.'
  },
  {
    number: '02',
    title: 'Manage warehouse inventory',
    description: 'Track stock across locations, record movements, and keep daily operations in sync.'
  },
  {
    number: '03',
    title: 'Track performance & reports',
    description: 'Review activity and inventory insights to make your next decision with clarity.'
  }
];

const benefits = [
  'Real-time inventory visibility',
  'Accurate stock tracking',
  'Faster warehouse operations',
  'Smart reporting',
  'Secure role-based access'
];

const currentYear = new Date().getFullYear();

const transactions = [
  { initials: 'WH', title: 'Warehouse transfer', detail: 'North hub · 12 products', time: '10:42 AM', tone: 'sage' },
  { initials: 'PO', title: 'Purchase received', detail: 'Supplier delivery · 28 units', time: '9:18 AM', tone: 'gold' },
  { initials: 'SO', title: 'Order fulfilled', detail: 'Online order · 6 items', time: 'Yesterday', tone: 'clay' }
];

const dashboardRanges = {
  week: {
    label: '7 days',
    inventoryValue: 181420,
    change: '+1.8%',
    chart: 'M0 86 C25 77 35 89 58 68 S92 71 116 62 S150 77 174 49 S210 56 232 44 S267 58 291 38 S329 51 350 27 S389 42 411 24 S431 28 440 15',
    area: 'M0 86 C25 77 35 89 58 68 S92 71 116 62 S150 77 174 49 S210 56 232 44 S267 58 291 38 S329 51 350 27 S389 42 411 24 S431 28 440 15 V110 H0Z',
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  },
  month: {
    label: '30 days',
    inventoryValue: 184260,
    change: '+4.6%',
    chart: 'M0 89 C22 82 30 88 48 73 S82 68 98 77 S132 62 148 58 S180 68 198 47 S230 51 248 42 S280 52 298 34 S330 39 348 27 S382 31 398 19 S422 23 440 9',
    area: 'M0 89 C22 82 30 88 48 73 S82 68 98 77 S132 62 148 58 S180 68 198 47 S230 51 248 42 S280 52 298 34 S330 39 348 27 S382 31 398 19 S422 23 440 9 V110 H0Z',
    labels: ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct']
  },
  quarter: {
    label: '90 days',
    inventoryValue: 192840,
    change: '+9.2%',
    chart: 'M0 95 C24 89 37 78 58 81 S96 64 118 70 S154 54 176 59 S211 44 235 48 S271 35 294 42 S329 24 352 31 S389 16 410 21 S430 13 440 7',
    area: 'M0 95 C24 89 37 78 58 81 S96 64 118 70 S154 54 176 59 S211 44 235 48 S271 35 294 42 S329 24 352 31 S389 16 410 21 S430 13 440 7 V110 H0Z',
    labels: ['Aug', 'Sep', 'Oct']
  }
};

const warehouseLocations = [
  { name: 'North warehouse', code: 'WH-01', units: '5,420', products: '1,284 products', level: 'Healthy', fill: '76%' },
  { name: 'Central warehouse', code: 'WH-02', units: '3,180', products: '946 products', level: 'Healthy', fill: '58%' },
  { name: 'South warehouse', code: 'WH-03', units: '1,240', products: '682 products', level: 'Review stock', fill: '34%' }
];

const reportBars = [
  { month: 'May', inbound: 50, outbound: 38 },
  { month: 'Jun', inbound: 68, outbound: 48 },
  { month: 'Jul', inbound: 59, outbound: 43 },
  { month: 'Aug', inbound: 83, outbound: 55 },
  { month: 'Sep', inbound: 72, outbound: 51 },
  { month: 'Oct', inbound: 94, outbound: 64 }
];

const roleAccess = [
  { icon: ShieldCheck, title: 'Administrator', description: 'Manage users, products, warehouses, and organization-wide settings.' },
  { icon: Warehouse, title: 'Warehouse manager', description: 'Coordinate assigned locations, stock activity, and warehouse operations.' },
  { icon: Truck, title: 'Supplier', description: 'Submit supply requests and review assigned orders and deliveries.' },
  { icon: Users, title: 'Sales representative', description: 'Browse the product catalog, create orders, and review sales reports.' }
];

const faqs = [
  {
    question: 'Can I manage inventory across multiple warehouses?',
    answer: 'Yes. StockFlow brings warehouse locations and their inventory into one workspace, with stock activity and transfers available to your team.'
  },
  {
    question: 'Does StockFlow support QR and barcode scanning?',
    answer: 'Yes. The product lookup workflow supports QR and barcode scanning so teams can find product information without searching the catalog manually.'
  },
  {
    question: 'Can each team member have different access?',
    answer: 'StockFlow includes role-based workspaces for administrators, warehouse managers, suppliers, and sales representatives.'
  },
  {
    question: 'What can I review in reports?',
    answer: 'Reports cover inventory, low-stock items, stock movements, sales orders, transfers, and suppliers, subject to your role permissions.'
  }
];

const formatCount = value => Math.round(value).toLocaleString();
const formatCurrency = value => `$${Math.round(value).toLocaleString()}`;

function Brand({ footer = false }) {
  return (
    <a className={`sf-brand${footer ? ' sf-brand-footer' : ''}`} href="#home" aria-label="StockFlow home">
      <span className="sf-brand-mark"><Boxes size={21} strokeWidth={1.8} /></span>
      <span>Stock<span>Flow</span></span>
    </a>
  );
}

function DashboardMockup() {
  return (
    <div className="sf-dashboard-preview" aria-label="Illustrative StockFlow dashboard preview">
      <div className="sf-preview-topbar">
        <div className="sf-window-dots" aria-hidden="true"><i /><i /><i /></div>
        <span className="sf-preview-workspace"><span /> Workspace overview</span>
        <div className="sf-preview-avatar">JD</div>
      </div>
      <div className="sf-preview-layout">
        <aside className="sf-preview-sidebar" aria-hidden="true">
          <div className="sf-preview-side-logo"><Boxes size={18} /></div>
          <span className="is-current"><BarChart3 size={16} /></span>
          <span><Package size={16} /></span>
          <span><Warehouse size={16} /></span>
          <span><ScanLine size={16} /></span>
        </aside>
        <div className="sf-preview-content">
          <div className="sf-preview-heading">
            <div><p>MONDAY, OCTOBER 21, 2024</p><h3>Good morning, Jordan</h3></div>
            <span className="sf-preview-period">Last 30 days <span>⌄</span></span>
          </div>
          <div className="sf-metric-grid">
            <div className="sf-metric-card">
              <span className="sf-metric-icon"><Boxes size={15} /></span>
              <p>Total products</p><strong>2,486</strong><small className="sf-positive"><ArrowUpRight size={12} /> 8.2% <span>vs last month</span></small>
            </div>
            <div className="sf-metric-card">
              <span className="sf-metric-icon sf-icon-gold"><Warehouse size={15} /></span>
              <p>Warehouses</p><strong>12</strong><small>Across 4 regions</small>
            </div>
            <div className="sf-metric-card">
              <span className="sf-metric-icon sf-icon-coral"><Bell size={15} /></span>
              <p>Low stock items</p><strong>18</strong><small className="sf-alert-text">Needs attention</small>
            </div>
            <div className="sf-metric-card">
              <span className="sf-metric-icon sf-icon-olive"><BarChart3 size={15} /></span>
              <p>Inventory value</p><strong>$184.2k</strong><small className="sf-positive"><ArrowUpRight size={12} /> 4.6% <span>vs last month</span></small>
            </div>
          </div>
          <div className="sf-preview-lower">
            <div className="sf-chart-card">
              <div className="sf-chart-heading"><div><h4>Stock overview</h4><p>Inventory movement over time</p></div><span className="sf-chart-legend"><i /> Stock value</span></div>
              <div className="sf-chart-wrap">
                <div className="sf-chart-ylabels"><span>$200k</span><span>$150k</span><span>$100k</span><span>$50k</span></div>
                <svg className="sf-chart" viewBox="0 0 440 118" role="img" aria-label="Stock value trending upward over six months">
                  <defs>
                    <linearGradient id="sf-chart-fill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#4d887a" stopOpacity=".22" />
                      <stop offset="100%" stopColor="#4d887a" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path className="sf-chart-grid" d="M0 10H440M0 40H440M0 70H440M0 100H440" />
                  <path className="sf-chart-area" d="M0 89 C22 82 30 88 48 73 S82 68 98 77 S132 62 148 58 S180 68 198 47 S230 51 248 42 S280 52 298 34 S330 39 348 27 S382 31 398 19 S422 23 440 9 V110 H0Z" />
                  <path className="sf-chart-line" d="M0 89 C22 82 30 88 48 73 S82 68 98 77 S132 62 148 58 S180 68 198 47 S230 51 248 42 S280 52 298 34 S330 39 348 27 S382 31 398 19 S422 23 440 9" />
                  <circle cx="440" cy="9" r="4" className="sf-chart-dot" />
                </svg>
              </div>
              <div className="sf-chart-xlabels"><span>May</span><span>Jun</span><span>Jul</span><span>Aug</span><span>Sep</span><span>Oct</span></div>
            </div>
            <div className="sf-activity-card">
              <div className="sf-activity-heading"><h4>Recent activity</h4><span>•••</span></div>
              {transactions.slice(0, 2).map(item => (
                <div className="sf-activity-row" key={item.title}>
                  <span className={`sf-activity-icon sf-tone-${item.tone}`}>{item.initials}</span>
                  <span className="sf-activity-copy"><strong>{item.title}</strong><small>{item.detail}</small></span>
                  <time>{item.time}</time>
                </div>
              ))}
              <a className="sf-activity-link" href="#about">View all activity <ArrowRight size={13} /></a>
            </div>
          </div>
        </div>
      </div>
      <div className="sf-float-chip sf-float-chip-stock"><span><Check size={13} /></span><div><strong>Stock updated</strong><small>Just now · East warehouse</small></div></div>
    </div>
  );
}

function DashboardShowcase() {
  const [range, setRange] = useState('month');
  const chartRef = useRef(null);
  const data = dashboardRanges[range];

  useEffect(() => {
    const path = chartRef.current;
    if (!path) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      path.style.strokeDasharray = 'none';
      path.style.strokeDashoffset = '0';
      return undefined;
    }

    const length = path.getTotalLength();
    const tween = gsap.fromTo(path, { strokeDasharray: length, strokeDashoffset: length }, {
      strokeDashoffset: 0,
      duration: 0.85,
      ease: 'power2.out'
    });
    return () => tween.kill();
  }, [range]);

  return (
    <div className="sf-showcase-board" aria-label="Illustrative dashboard preview">
      <div className="sf-showcase-sidebar">
        <div className="sf-showcase-logo"><span><Boxes size={17} /></span><b>StockFlow</b></div>
        <small>WORKSPACE</small>
        <span className="is-active"><BarChart3 size={15} /> Overview</span>
        <span><Package size={15} /> Products</span>
        <span><Warehouse size={15} /> Warehouses</span>
        <span><Activity size={15} /> Movements</span>
        <span><BarChart3 size={15} /> Reports</span>
        <div className="sf-sidebar-profile"><span>JD</span><div><b>Jordan Davis</b><small>Administrator</small></div></div>
      </div>
      <div className="sf-showcase-main">
        <div className="sf-showcase-header">
          <div><p>OVERVIEW</p><h3>Your inventory at a glance</h3></div>
          <div className="sf-showcase-periods" role="group" aria-label="Dashboard preview date range">
            {Object.entries(dashboardRanges).map(([key, item]) => (
              <button key={key} type="button" aria-pressed={range === key} onClick={() => setRange(key)}>{item.label}</button>
            ))}
          </div>
        </div>
        <p className="sf-preview-note">Illustrative preview data</p>
        <div className="sf-showcase-stats">
          <div><span><Boxes size={16} /></span><small>Total products</small><AnimatedMetric value={2486} format={formatCount} /><em>Across all categories</em></div>
          <div><span className="sf-showcase-icon-gold"><Warehouse size={16} /></span><small>Total warehouses</small><AnimatedMetric value={12} format={formatCount} /><em>Across 4 regions</em></div>
          <div><span className="sf-showcase-icon-coral"><Bell size={16} /></span><small>Low stock items</small><AnimatedMetric value={18} format={formatCount} /><em className="sf-em-alert">Needs attention</em></div>
          <div><span className="sf-showcase-icon-olive"><BarChart3 size={16} /></span><small>Inventory value</small><AnimatedMetric value={data.inventoryValue} format={formatCurrency} /><em>{data.change} over this period</em></div>
        </div>
        <div className="sf-showcase-panels">
          <div className="sf-showcase-chart">
            <div className="sf-panel-title"><div><b>Inventory value</b><small>Value across the selected period</small></div><span><i /> Value</span></div>
            <svg viewBox="0 0 440 110" preserveAspectRatio="none" role="img" aria-label="Illustrative inventory value chart trending up over time">
              <defs><linearGradient id="sf-showcase-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#4d887a" stopOpacity=".2" /><stop offset="100%" stopColor="#4d887a" stopOpacity="0" /></linearGradient></defs>
              <path className="sf-showcase-grid" d="M0 20H440M0 45H440M0 70H440M0 95H440" />
              <path className="sf-showcase-area" d={data.area} />
              <path ref={chartRef} className="sf-showcase-line" d={data.chart} />
            </svg>
            <div className="sf-showcase-months">{data.labels.map(label => <span key={label}>{label}</span>)}</div>
          </div>
          <div className="sf-showcase-activity">
            <div className="sf-panel-title"><div><b>Recent activity</b><small>Latest stock movements</small></div><ArrowRight size={14} /></div>
            {transactions.map(item => (
              <div className="sf-showcase-activity-row" key={item.title}>
                <span className={`sf-activity-icon sf-tone-${item.tone}`}>{item.initials}</span>
                <span><b>{item.title}</b><small>{item.detail}</small></span>
                <time>{item.time}</time>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function AnimatedMetric({ value, format }) {
  const valueRef = useRef(null);

  useEffect(() => {
    const element = valueRef.current;
    if (!element) return undefined;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      element.textContent = format(value);
      element.dataset.current = String(value);
      return undefined;
    }

    const counter = { value: Number(element.dataset.current || 0) };
    const tween = gsap.to(counter, {
      value,
      duration: 0.8,
      ease: 'power2.out',
      onUpdate: () => {
        element.textContent = format(counter.value);
        element.dataset.current = String(counter.value);
      }
    });
    return () => tween.kill();
  }, [value, format]);

  return <strong ref={valueRef} data-current="0">{format(0)}</strong>;
}

function InventoryShowcase() {
  return (
    <div className="sf-inventory-demo sf-reveal">
      <div className="sf-inventory-demo-header">
        <div><span className="sf-demo-live"><i /> DEMO WORKSPACE</span><h3>Stock across your locations</h3></div>
        <span className="sf-inventory-total"><Boxes size={15} /> 9,840 units</span>
      </div>
      <div className="sf-inventory-locations">
        {warehouseLocations.map((location, index) => (
          <article className="sf-location-card" key={location.code}>
            <div className="sf-location-top">
              <span className={`sf-location-icon sf-location-icon-${index}`}><Warehouse size={17} /></span>
              <span className={`sf-location-status${index === 2 ? ' is-review' : ''}`}><i />{location.level}</span>
            </div>
            <p>{location.code}</p>
            <h4>{location.name}</h4>
            <div className="sf-location-count"><strong>{location.units}</strong><span>units on hand</span></div>
            <div className="sf-location-progress"><span style={{ width: location.fill }} /></div>
            <small>{location.products}</small>
          </article>
        ))}
      </div>
      <div className="sf-inventory-foot"><span><Activity size={15} /> Stock movement stays connected to its location.</span><span><MapPin size={14} /> Multi-location view</span></div>
    </div>
  );
}

function ScannerShowcase() {
  return (
    <div className="sf-scanner-demo sf-reveal">
      <div className="sf-scanner-demo-top"><span><ScanLine size={16} /> QUICK PRODUCT LOOKUP</span><span className="sf-scanner-status"><i /> Scanner ready</span></div>
      <div className="sf-scan-stage">
        <span className="sf-scan-corner sf-corner-tl" /><span className="sf-scan-corner sf-corner-tr" />
        <span className="sf-scan-corner sf-corner-bl" /><span className="sf-scan-corner sf-corner-br" />
        <div className="sf-scan-code-label"><span>BARCODE</span><span>QR CODE</span></div>
        <div className="sf-scan-visuals">
          <svg className="sf-barcode-art" viewBox="0 0 260 76" role="img" aria-label="Illustrative barcode">
            <g fill="currentColor">
              <path d="M5 8h4v60H5zm9 0h2v60h-2zm7 0h6v60h-6zm11 0h2v60h-2zm7 0h4v60h-4zm10 0h2v60h-2zm7 0h7v60h-7zm12 0h2v60h-2zm7 0h4v60h-4zm9 0h2v60h-2zm8 0h6v60h-6zm11 0h2v60h-2zm8 0h5v60h-5zm11 0h2v60h-2zm7 0h7v60h-7zm12 0h3v60h-3zm9 0h2v60h-2zm7 0h5v60h-5zm11 0h2v60h-2zm7 0h7v60h-7zm12 0h2v60h-2zm8 0h5v60h-5zm10 0h2v60h-2zm8 0h6v60h-6zm11 0h3v60h-3z" />
            </g>
          </svg>
          <svg className="sf-qr-art" viewBox="0 0 7 7" role="img" aria-label="Illustrative QR code">
            <path fill="currentColor" fillRule="evenodd" d="M.2.2h2.1v2.1H.2zm.55.55v1h1v-1zM4.7.2h2.1v2.1H4.7zm.55.55v1h1v-1zM.2 4.7h2.1v2.1H.2zm.55.55v1h1v-1z" />
            <path fill="currentColor" d="M3 .2h.7v.7H3zm0 1.4h.7v.7H3zm.7.7h.7V3h-.7zm.7.7h.7v.7h-.7zm.7-.7h.7V3h-.7zm.7.7h.7v.7h-.7zm-2.8.7h.7v.7H3zm1.4.7h.7v.7h-.7zm1.4 0h.7v.7h-.7zm.7-.7h.7v.7h-.7zM3 5.1h.7v.7H3zm.7.7h.7v.7h-.7zm1.4-.7h.7v.7h-.7z" />
          </svg>
        </div>
        <span className="sf-scan-beam" aria-hidden="true" />
        <span className="sf-scan-caption">Point your scanner at a product code</span>
      </div>
      <div className="sf-scanned-product">
        <span className="sf-scanned-product-icon"><Package size={18} /></span>
        <span><strong>Everyday Storage Box</strong><small>SKU · ST-2048</small></span>
        <span className="sf-scanned-stock"><CircleCheck size={14} /> In stock</span>
      </div>
      <p className="sf-mock-note">Illustrative preview · no camera or product data is connected</p>
    </div>
  );
}

function ReportsShowcase() {
  return (
    <div className="sf-reports-demo sf-reveal">
      <div className="sf-report-demo-header">
        <div><span className="sf-section-kicker">SAMPLE REPORT</span><h3>Stock movement</h3><p>Inbound and outbound units · last 6 months</p></div>
        <span className="sf-report-format"><FileText size={15} /> Report preview</span>
      </div>
      <div className="sf-report-summary">
        <div><span>Units received</span><strong>1,284</strong><small><ArrowUpRight size={12} /> Inbound</small></div>
        <div><span>Units issued</span><strong>1,106</strong><small><ArrowUpRight size={12} /> Outbound</small></div>
      </div>
      <div className="sf-report-chart">
        <div className="sf-report-y-axis"><span>100</span><span>75</span><span>50</span><span>25</span></div>
        <div className="sf-report-bars" role="img" aria-label="Illustrative monthly inbound and outbound stock movement">
          {reportBars.map(item => (
            <div className="sf-report-month" key={item.month}>
              <div className="sf-report-bar-pair">
                <span className="sf-report-bar sf-bar-inbound" style={{ height: `${item.inbound}%` }} />
                <span className="sf-report-bar sf-bar-outbound" style={{ height: `${item.outbound}%` }} />
              </div>
              <small>{item.month}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="sf-report-legend"><span><i className="sf-legend-inbound" /> Units received</span><span><i className="sf-legend-outbound" /> Units issued</span></div>
      <div className="sf-report-footer"><span><Check size={14} /> Filter by date, warehouse, and category</span><span>PDF · CSV</span></div>
      <p className="sf-mock-note">Illustrative preview data</p>
    </div>
  );
}

function SecurityShowcase() {
  return (
    <div className="sf-security-layout">
      <div className="sf-security-copy sf-reveal">
        <span className="sf-section-kicker">ACCESS THAT FITS THE WORK</span>
        <h2>Every role gets <em>the right view.</em></h2>
        <p>Keep teams focused with role-based access across the StockFlow workspace.</p>
        <div className="sf-security-points">
          <span><KeyRound size={16} /> Role-specific permissions</span>
          <span><ShieldCheck size={16} /> Protected workspaces</span>
        </div>
      </div>
      <div className="sf-role-grid">
        {roleAccess.map(({ icon: Icon, title, description }, index) => (
          <article className="sf-role-card" key={title}>
            <span className={`sf-role-icon sf-role-icon-${index}`}><Icon size={18} /></span>
            <h3>{title}</h3>
            <p>{description}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const pageRef = useRef(null);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !pageRef.current) return undefined;

    const context = gsap.context(() => {
      gsap.fromTo('.sf-hero-copy > *', { autoAlpha: 0, y: 14 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.7,
        stagger: 0.1,
        ease: 'power2.out',
        delay: 0.1
      });
      gsap.fromTo('.sf-dashboard-preview', { autoAlpha: 0, y: 20, scale: 0.985 }, {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        duration: 0.8,
        ease: 'power2.out',
        delay: 0.28
      });
      gsap.fromTo('.sf-chart-line', { strokeDasharray: 600, strokeDashoffset: 600 }, {
        strokeDashoffset: 0,
        duration: 1.25,
        delay: 0.45,
        ease: 'power2.out'
      });
      gsap.utils.toArray('.sf-reveal').forEach(element => {
        gsap.fromTo(element, { autoAlpha: 0, y: 22 }, {
          autoAlpha: 1,
          y: 0,
          duration: 0.65,
          ease: 'power2.out',
          scrollTrigger: { trigger: element, start: 'top 88%', once: true }
        });
      });
      gsap.fromTo('.sf-feature-card', { autoAlpha: 0, y: 18 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.45,
        stagger: 0.07,
        ease: 'power2.out',
        scrollTrigger: { trigger: '.sf-features-grid', start: 'top 86%', once: true }
      });
      gsap.fromTo('.sf-role-card', { autoAlpha: 0, y: 18 }, {
        autoAlpha: 1,
        y: 0,
        duration: 0.45,
        stagger: 0.08,
        ease: 'power2.out',
        scrollTrigger: { trigger: '.sf-role-grid', start: 'top 86%', once: true }
      });
      gsap.fromTo('.sf-report-bar', { scaleY: 0, transformOrigin: 'bottom' }, {
        scaleY: 1,
        duration: 0.55,
        stagger: 0.06,
        ease: 'power2.out',
        scrollTrigger: { trigger: '.sf-report-bars', start: 'top 88%', once: true }
      });
      gsap.fromTo('.sf-scan-beam', { y: 0 }, {
        y: 142,
        duration: 1.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        scrollTrigger: { trigger: '.sf-scanner-demo', start: 'top 90%' }
      });
    }, pageRef);

    return () => context.revert();
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="sf-landing" ref={pageRef}>
      <header className="sf-header">
        <div className="sf-header-inner">
          <Brand />
          <nav className={`sf-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
            <a href="#home" onClick={closeMenu}>Home</a>
            <a href="#features" onClick={closeMenu}>Features</a>
            <a href="#how-it-works" onClick={closeMenu}>How It Works</a>
            <a href="#about" onClick={closeMenu}>About</a>
            <a href="#faq" onClick={closeMenu}>FAQ</a>
            <a href="#contact" onClick={closeMenu}>Contact</a>
            <div className="sf-mobile-actions">
              <button type="button" className="sf-theme-toggle" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} onClick={toggleTheme}>
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <Link className="sf-button sf-button-outline" to="/login" onClick={closeMenu}>Log in</Link>
              <Link className="sf-button sf-button-primary" to="/register" onClick={closeMenu}>Get started <ArrowRight size={15} /></Link>
            </div>
          </nav>
          <div className="sf-header-actions">
            <button type="button" className="sf-theme-toggle" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} onClick={toggleTheme}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link className="sf-login-link" to="/login">Log in</Link>
            <Link className="sf-button sf-button-primary sf-nav-cta" to="/register">Get started <ArrowRight size={15} /></Link>
          </div>
          <button type="button" className="sf-menu-toggle" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </header>

      <main>
        <section className="sf-hero" id="home">
          <div className="sf-hero-glow" aria-hidden="true" />
          <div className="sf-container sf-hero-grid">
            <div className="sf-hero-copy">
              <div className="sf-eyebrow"><span><Sparkles size={13} /></span> INVENTORY, IN BETTER FLOW</div>
              <h1>Take Control of Your Inventory. <em>Grow Your Business.</em></h1>
              <p>Manage products, track warehouse stock, monitor inventory movements, and make smarter business decisions with StockFlow.</p>
              <div className="sf-hero-actions">
                <Link className="sf-button sf-button-primary sf-button-large" to="/register">Get Started <ArrowRight size={17} /></Link>
                <a className="sf-button sf-button-quiet sf-button-large" href="#features">Explore Features <span className="sf-play-icon">↘</span></a>
              </div>
              <div className="sf-hero-proof"><span className="sf-proof-mark" aria-hidden="true"><Check size={14} /></span><span><b>Made for teams that keep business moving.</b><small>One clear view of your inventory operations.</small></span></div>
            </div>
            <div className="sf-hero-visual">
              <div className="sf-hero-orbit sf-orbit-one" aria-hidden="true" />
              <div className="sf-hero-orbit sf-orbit-two" aria-hidden="true" />
              <DashboardMockup />
            </div>
          </div>
          <div className="sf-container sf-trust-row">
            <span>BUILT TO BRING YOUR OPERATIONS TOGETHER</span>
            <div><span><Boxes size={15} /> PRODUCT CATALOG</span><span><Warehouse size={15} /> WAREHOUSE OPERATIONS</span><span><BarChart3 size={15} /> CLEARER INSIGHTS</span></div>
          </div>
        </section>

        <section className="sf-section sf-features" id="features">
          <div className="sf-container">
            <div className="sf-section-heading sf-reveal">
              <span className="sf-section-kicker">EVERYTHING IN ITS PLACE</span>
              <h2>Inventory management, <em>made effortless.</em></h2>
              <p>From the first scan to the latest report, get the tools your team needs to stay in control.</p>
            </div>
            <div className="sf-features-grid">
              {features.map(({ icon: Icon, title, description }, index) => (
                <article className="sf-feature-card" key={title}>
                  <span className={`sf-feature-icon sf-feature-icon-${index % 4}`}><Icon size={20} strokeWidth={1.8} /></span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <span className="sf-feature-arrow" aria-hidden="true"><ArrowUpRight size={17} /></span>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="sf-section sf-how" id="how-it-works">
          <div className="sf-container">
            <div className="sf-section-heading sf-reveal">
              <span className="sf-section-kicker">A CLEARER WAY TO WORK</span>
              <h2>Up and running in <em>three simple steps.</em></h2>
              <p>Keep the process simple, from organizing your catalog to understanding what is moving.</p>
            </div>
            <div className="sf-steps">
              {steps.map((step, index) => (
                <article className="sf-step-card sf-reveal" key={step.number}>
                  <div className="sf-step-top"><span>{step.number}</span>{index < steps.length - 1 && <i aria-hidden="true" />}</div>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="sf-showcase-section" id="about">
          <div className="sf-container sf-showcase-grid">
            <div className="sf-showcase-copy sf-reveal">
              <span className="sf-section-kicker">YOUR OPERATIONS, IN FOCUS</span>
              <h2>See the whole picture. <em>Act with confidence.</em></h2>
              <p>StockFlow brings the numbers and activity that matter into one considered view, so your next move is easier to make.</p>
              <ul>
                {benefits.map(benefit => <li key={benefit}><span><Check size={13} /></span>{benefit}</li>)}
              </ul>
              <Link className="sf-text-link" to="/register">See what StockFlow can do <ArrowRight size={16} /></Link>
            </div>
            <div className="sf-showcase-visual sf-reveal"><DashboardShowcase /></div>
          </div>
        </section>

        <section className="sf-section sf-inventory-section" id="inventory">
          <div className="sf-container">
            <div className="sf-section-heading sf-reveal">
              <span className="sf-section-kicker">ONE CONNECTED STOCK VIEW</span>
              <h2>Know what is on hand, <em>and where it lives.</em></h2>
              <p>Bring product levels and warehouse locations together to make day-to-day stock decisions with confidence.</p>
            </div>
            <article className="sf-warehouse-banner sf-reveal" aria-labelledby="sf-warehouse-banner-title">
              <div className="sf-warehouse-banner-content">
                <span className="sf-warehouse-banner-kicker">WAREHOUSE MANAGEMENT</span>
                <h3 id="sf-warehouse-banner-title">Smarter Warehouse. Better Control.</h3>
                <p>Track warehouse operations, manage stock movement, and keep your inventory organized in one place.</p>
                <a className="sf-button sf-button-champagne sf-button-large" href="#features">Explore Features <ArrowRight size={17} /></a>
              </div>
            </article>
            <div className="sf-inventory-grid">
              <InventoryShowcase />
              <div className="sf-inventory-copy sf-reveal">
                <span className="sf-feature-icon sf-feature-icon-1"><Warehouse size={20} /></span>
                <h3>Inventory that follows your operation.</h3>
                <p>Keep a clear view of quantities across locations, see where attention is needed, and follow stock movement without switching between disconnected views.</p>
                <ul>
                  <li><Check size={15} /> Multi-warehouse stock visibility</li>
                  <li><Check size={15} /> Product-level quantity overview</li>
                  <li><Check size={15} /> Stock status at a glance</li>
                </ul>
                <Link className="sf-text-link" to="/register">Explore StockFlow <ArrowRight size={16} /></Link>
              </div>
            </div>
          </div>
        </section>

        <section className="sf-section sf-scanner-section" id="scanning">
          <div className="sf-container sf-scanner-grid">
            <div className="sf-scanner-copy sf-reveal">
              <span className="sf-section-kicker">LOOK UP PRODUCTS FASTER</span>
              <h2>Scan a code. <em>Get straight to the product.</em></h2>
              <p>Use QR and barcode scanning to find product details quickly and keep warehouse lookups moving.</p>
              <div className="sf-scanner-tags"><span><ScanLine size={15} /> QR code lookup</span><span><Boxes size={15} /> Barcode lookup</span></div>
              <Link className="sf-text-link" to="/register">Get started with StockFlow <ArrowRight size={16} /></Link>
            </div>
            <ScannerShowcase />
          </div>
        </section>

        <section className="sf-section sf-reports-section" id="reports">
          <div className="sf-container sf-reports-grid">
            <ReportsShowcase />
            <div className="sf-reports-copy sf-reveal">
              <span className="sf-section-kicker">TURN ACTIVITY INTO INSIGHT</span>
              <h2>Clear reports for <em>better decisions.</em></h2>
              <p>Review stock movement and key inventory activity with reports that help your team spot patterns and decide what needs attention.</p>
              <div className="sf-report-capabilities">
                <span><BarChart3 size={16} /> Inventory and movement summaries</span>
                <span><FileText size={16} /> Filters for the details that matter</span>
                <span><ArrowUpRight size={16} /> Exportable report views</span>
              </div>
              <Link className="sf-text-link" to="/register">Explore reports <ArrowRight size={16} /></Link>
            </div>
          </div>
        </section>

        <section className="sf-section sf-security-section" id="security">
          <div className="sf-container">
            <SecurityShowcase />
          </div>
        </section>

        <section className="sf-section sf-benefits">
          <div className="sf-container sf-benefit-banner sf-reveal">
            <div className="sf-benefit-heading">
              <span className="sf-section-kicker">THE STOCKFLOW DIFFERENCE</span>
              <h2>More clarity for the work <em>behind every order.</em></h2>
            </div>
            <div className="sf-benefit-list">
              {benefits.map((benefit, index) => (
                <div className="sf-benefit-item" key={benefit}>
                  <span className="sf-benefit-count">0{index + 1}</span><span>{benefit}</span><Check size={16} />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="sf-section sf-faq-section" id="faq">
          <div className="sf-container">
            <div className="sf-section-heading sf-reveal">
              <span className="sf-section-kicker">A FEW HELPFUL DETAILS</span>
              <h2>Questions about <em>StockFlow?</em></h2>
              <p>Learn a little more about the tools and workflows in one place.</p>
            </div>
            <div className="sf-faq-list">
              {faqs.map((item, index) => {
                const isOpen = openFaq === index;
                const answerId = `sf-faq-answer-${index}`;
                return (
                  <article className={`sf-faq-item sf-reveal${isOpen ? ' is-open' : ''}`} key={item.question}>
                    <h3>
                      <button type="button" aria-expanded={isOpen} aria-controls={answerId} onClick={() => setOpenFaq(isOpen ? -1 : index)}>
                        <span>{item.question}</span><ChevronDown size={19} aria-hidden="true" />
                      </button>
                    </h3>
                    <div className="sf-faq-answer" id={answerId} role="region" aria-hidden={!isOpen}>
                      <p>{item.answer}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="sf-cta-section" id="contact">
          <div className="sf-cta-pattern" aria-hidden="true" />
          <div className="sf-container sf-cta-content sf-reveal">
            <span className="sf-cta-icon"><Boxes size={22} /></span>
            <span className="sf-section-kicker">MAKE ROOM FOR WHAT'S NEXT</span>
            <h2>Ready to Simplify Your Inventory Management?</h2>
            <p>Start managing your inventory smarter with StockFlow.</p>
            <Link className="sf-button sf-button-champagne sf-button-large" to="/register">Get started <ArrowRight size={17} /></Link>
          </div>
        </section>
      </main>

      <footer className="sf-footer">
        <div className="sf-container">
          <div className="sf-footer-main">
            <div className="sf-footer-about"><Brand footer /><p>A clearer way to manage inventory, warehouses, and the work that keeps your business moving.</p></div>
            <div className="sf-footer-links">
              <div><h3>Explore</h3><a href="#home">Home</a><a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#about">About</a><a href="#faq">FAQ</a></div>
              <div><h3>Get started</h3><Link to="/login">Log in</Link><Link to="/register">Create an account</Link><a href="#contact">Contact</a></div>
            </div>
          </div>
          <div className="sf-footer-bottom"><span>© {currentYear} StockFlow. All rights reserved.</span><span><ShieldCheck size={14} /> Thoughtful tools for better operations.</span></div>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
