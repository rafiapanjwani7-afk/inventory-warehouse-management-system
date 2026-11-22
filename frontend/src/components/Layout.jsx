import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Boxes, LayoutDashboard, Users, Package, Warehouse, ShoppingCart,
  ClipboardList, UserRound, LogOut, Menu, Search, Sun, Moon,
  PanelLeftClose, PanelLeftOpen, ArrowLeftRight, ShieldAlert,
  FileSpreadsheet, ScanLine, Clock, X, Bell, History, PackageCheck,
  Plus, Settings2, Truck, ClipboardCheck, TrendingUp
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { alert } from '../utils/alerts';
import { useGsapDropdown } from '../hooks/useGsapDropdown';
import UserAvatar from './UserAvatar';
import AnimatedPage from './AnimatedPage';
import NotificationDropdown from './NotificationDropdown';

const navByRole = {
  superAdmin: [
    ['Workspace', [['Dashboard', '/admin', LayoutDashboard]]],
    ['Catalog', [['Products', '/admin/products', Package], ['Warehouses', '/admin/warehouses', Warehouse], ['Users', '/admin/users', Users], ['Warehouse Managers', '/admin/warehouse-managers', Users]]],
    ['Operations', [['Orders', '/admin/orders', ShoppingCart], ['Inventory', '/admin/stock', Boxes], ['Inventory alerts', '/low-stock', ShieldAlert], ['Transfers', '/transfers', ArrowLeftRight], ['Expiry tracking', '/expiry', Clock], ['Supply requests', '/admin/requests', ClipboardList], ['Purchase orders', '/purchase-orders', PackageCheck], ['Stock audits', '/stock-audits', ClipboardCheck]]],
    ['Insights', [['Demand forecast', '/forecast', TrendingUp], ['Reports', '/reports', FileSpreadsheet], ['Activity log', '/activity', ClipboardList], ['Product lookup', '/lookup', ScanLine]]]
  ],
  warehouseManager: [
    ['Workspace', [['Dashboard', '/warehouse', LayoutDashboard]]],
    ['Inventory', [['Inventory', '/warehouse/inventory', Boxes], ['Stock operations', '/warehouse/stock', Package], ['Transactions', '/warehouse/transactions', ClipboardList], ['Supply receipts', '/warehouse/receipts', PackageCheck], ['Inventory alerts', '/low-stock', ShieldAlert], ['Transfers', '/transfers', ArrowLeftRight], ['Expiry tracking', '/expiry', Clock], ['Purchase orders', '/purchase-orders', PackageCheck], ['Stock audits', '/stock-audits', ClipboardCheck]]],
    ['Insights', [['Demand forecast', '/forecast', TrendingUp], ['Reports', '/reports', FileSpreadsheet], ['Product lookup', '/lookup', ScanLine]]]
  ],
  supplier: [
    ['Workspace', [['Dashboard', '/supplier', LayoutDashboard]]],
    ['Supply management', [['Purchase orders', '/purchase-orders', PackageCheck], ['Create supply request', '/supplier/requests/new', Plus], ['My supply requests', '/supplier/requests', ClipboardList], ['My deliveries', '/supplier/deliveries', Truck], ['Supplied products', '/supplier/products', Package], ['Supply history', '/supplier/history', History]]],
    ['Account', [['Notifications', '/notifications', Bell], ['My profile', '/supplier/profile', UserRound], ['Settings', '/settings', Settings2]]]
  ],
  salesRepresentative: [
    ['Workspace', [['Dashboard', '/sales', LayoutDashboard]]],
    ['Commerce', [['Catalog', '/sales/catalog', Package], ['Create order', '/sales/orders/new', ShoppingCart], ['My orders', '/sales/orders', ClipboardList]]],
    ['Insights', [['Reports', '/reports', FileSpreadsheet], ['Product lookup', '/lookup', ScanLine]]]
  ]
};

const titles = {
  '/admin': 'Dashboard', '/warehouse': 'Dashboard', '/supplier': 'Dashboard', '/sales': 'Dashboard',
  '/admin/users': 'Users', '/admin/products': 'Products', '/admin/warehouses': 'Warehouses', '/admin/warehouse-managers': 'Warehouse Managers',
  '/admin/orders': 'Sales orders', '/admin/stock': 'Inventory', '/admin/requests': 'Supply requests',
  '/warehouse/inventory': 'Inventory', '/warehouse/stock': 'Stock operations', '/warehouse/transactions': 'Transactions', '/warehouse/receipts': 'Supply receipts',
  '/supplier/products': 'Supplied products', '/supplier/requests': 'My supply requests', '/supplier/requests/new': 'Create supply request', '/supplier/deliveries': 'My deliveries', '/supplier/history': 'Supply history', '/supplier/profile': 'Supplier profile',
  '/profile': 'My Profile', '/settings': 'Account settings', '/settings/password': 'Change password',
  '/sales/catalog': 'Product catalog', '/sales/orders': 'My orders', '/sales/orders/new': 'Create order',
  '/low-stock': 'Inventory alerts', '/purchase-orders': 'Purchase orders', '/stock-audits': 'Stock audit & cycle counting', '/forecast': 'Stock demand forecasting', '/transfers': 'Stock transfers', '/reports': 'Reports',
  '/activity': 'Activity log', '/notifications': 'Notifications', '/expiry': 'Expiry tracking', '/lookup': 'Product lookup'
};

const roleLabels = {
  superAdmin: 'Super Admin',
  warehouseManager: 'Warehouse Manager',
  supplier: 'Supplier',
  salesRepresentative: 'Sales Representative'
};

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const homePath = { superAdmin: '/admin', warehouseManager: '/warehouse', supplier: '/supplier', salesRepresentative: '/sales' }[user?.role] || '/login';
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [search, setSearch] = useState('');
  const sidebarRef=useRef(null);
  const profileMenuRef=useGsapDropdown(profileOpen);
  const navGroups = navByRole[user?.role] || [];
  const title = titles[location.pathname] || 'StockFlow';

  const signOut = async () => {
    const result = await alert.logout();
    if (result.isConfirmed) { logout(); navigate('/login'); }
  };
  const submitSearch = event => {
    event.preventDefault();
    if (!search.trim()) return;
    navigate(`/lookup?sku=${encodeURIComponent(search.trim())}`);
  };
  const navLinks = <nav aria-label="Primary navigation" className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-4">
    {navGroups.map(([group,links])=><section key={group} className="space-y-1.5">
      {(!collapsed||mobileOpen)&&<h2 className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">{group}</h2>}
      {links.map(([label, path, Icon]) => <NavLink
        key={path} to={path} end={['/admin','/warehouse','/supplier','/sales','/supplier/requests','/supplier/products','/supplier/deliveries','/supplier/history'].includes(path)}
        title={collapsed ? label : undefined}
        onClick={() => {setMobileOpen(false);setProfileOpen(false)}}
        className={({isActive}) => `nav-item group relative flex min-h-10 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? 'nav-item-active bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
      ><Icon size={18} strokeWidth={1.9} className="shrink-0"/>{(!collapsed || mobileOpen) && <span>{label}</span>}</NavLink>)}
    </section>)}
  </nav>;
  useEffect(()=>{
    const sidebar=sidebarRef.current;
    if(!sidebar)return undefined;
    const desktop=window.matchMedia('(min-width: 768px)');
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    if(!desktop.matches){sidebar.style.width='';return undefined;}
    if(reduced.matches){sidebar.style.width=collapsed?'76px':'256px';return undefined;}
    gsap.to(sidebar,{width:collapsed?'76px':'245px',duration:0.24,ease:'power2.out'});
    return ()=>gsap.killTweensOf(sidebar);
  },[collapsed]);
  useEffect(()=>{
    if(!profileOpen)return undefined;
    const closeOutside=event=>{if(!profileMenuRef.current?.parentElement?.contains(event.target))setProfileOpen(false)};
    const closeEscape=event=>{if(event.key==='Escape')setProfileOpen(false)};
    document.addEventListener('mousedown',closeOutside);
    document.addEventListener('keydown',closeEscape);
    return ()=>{document.removeEventListener('mousedown',closeOutside);document.removeEventListener('keydown',closeEscape)};
  },[profileOpen,profileMenuRef]);

  return <div className="min-h-dvh bg-slate-50 text-slate-800">
    {mobileOpen && <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-slate-950/55 md:hidden"/>}
    <aside ref={sidebarRef} className={`${mobileOpen ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-50 flex w-[min(280px,86vw)] flex-col border-r border-white/10 bg-slate-900 text-slate-100 transition-transform duration-200 md:w-[245px] md:translate-x-0`}>
      <div className={`flex h-[68px] shrink-0 items-center border-b border-white/10 px-4 ${collapsed ? 'md:justify-center' : 'justify-between'}`}>
        <button onClick={() => navigate(homePath)} aria-label="StockFlow home" className="flex min-w-0 items-center gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-100">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cyan-50 text-indigo-700 shadow-sm"><Boxes size={21} strokeWidth={2.2}/></span>
          {(!collapsed || mobileOpen) && <span className="min-w-0">
          <span className="stockflow-brand-name block font-semibold tracking-wide">
  StockFlow
</span>
          <span className="mt-0.5 block text-[9px] font-semibold tracking-[0.18em] text-slate-400">INVENTORY OPERATIONS</span></span>}
        </button>
        <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="md:hidden"><X size={20}/></button>
        {!mobileOpen && <button aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} onClick={() => setCollapsed(value => !value)} className="hidden rounded-lg p-2 text-slate-400 hover:bg-slate-800 md:block">
          {collapsed?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}
        </button>}
      </div>
      {navLinks}
      <div className="shrink-0 border-t border-white/10 p-3">
        <div className={`flex items-center gap-3 rounded-xl bg-slate-800/70 p-2.5 ${collapsed ? 'md:justify-center' : ''}`}>
        <UserAvatar key={user?.image || 'sidebar-default'} user={user} size="h-10 w-10 border-white/20 bg-cyan-50 text-indigo-700"/>
          {(!collapsed || mobileOpen) && <div className="min-w-0">
            <p className="stockflow-user-name truncate text-sm font-semibold">
  {user?.name}
</p>
            <p className="mt-0.5 truncate text-xs text-slate-400">{roleLabels[user?.role] || user?.role}</p></div>}
        </div>
        {(!collapsed || mobileOpen) && <button onClick={signOut} className="mt-2 flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"><LogOut size={17}/>Sign out</button>}
      </div>
    </aside>
    <div className={`${collapsed?'md:ml-[76px]':'md:ml-[245px]'} min-h-dvh min-w-0`}>
      <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 md:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <button aria-label="Open navigation" onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"><Menu size={20}/></button>
          <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{title}</p><p className="hidden text-xs text-slate-500 sm:block"><Link to={homePath} className="transition-colors hover:text-indigo-600">Home</Link><span className="px-1.5 text-slate-400">/</span>{title}</p></div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <form onSubmit={submitSearch} className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-100 sm:flex">
            <Search size={16} className="text-slate-400"/><input value={search} onChange={event=>setSearch(event.target.value)} aria-label="Search products by SKU" className="w-36 border-0 bg-transparent text-sm outline-none focus:ring-0 lg:w-48" placeholder="Search SKU or product"/>
          </form>
          <NotificationDropdown/>
          <button aria-label={`Switch to ${theme==='dark'?'light':'dark'} mode`} title={`Switch to ${theme==='dark'?'light':'dark'} mode`} onClick={toggleTheme} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600">{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
          <div className="relative">
            <button aria-label={`Account menu for ${user?.name || 'user'}`} aria-expanded={profileOpen} onClick={()=>setProfileOpen(value=>!value)} className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-slate-100">
              <UserAvatar key={user?.image || 'header-default'} user={user} size="h-9 w-9"/>
              <span className="hidden max-w-32 truncate text-left text-xs font-semibold text-slate-700 sm:block">{user?.name}</span>
            </button>
            {profileOpen&&<div ref={profileMenuRef} className="absolute right-0 top-12 z-40 w-64 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
              <div className="flex items-center gap-3 border-b border-slate-200 px-3 py-3">
                <UserAvatar key={user?.image || 'menu-default'} user={user} size="h-10 w-10"/>
                <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{user?.name}</p><p className="truncate text-xs text-slate-500">{user?.email}</p><p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">{roleLabels[user?.role] || user?.role}</p></div>
              </div>
              <Link to="/profile" onClick={()=>setProfileOpen(false)} className="mt-1 block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">My Profile</Link>
              <Link to="/settings" onClick={()=>setProfileOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">Account Settings</Link>
              <Link to="/settings/password" onClick={()=>setProfileOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">Change Password</Link>
              <div className="my-1 border-t border-slate-200"/>
              <button onClick={signOut} className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-red-700 hover:bg-red-50">Sign Out</button>
            </div>}
          </div>
        </div>
      </header>
      <main className="mx-auto min-h-[calc(100dvh-68px)] min-w-0 max-w-[1600px] p-4 md:p-6"><AnimatedPage key={location.pathname}>{children}</AnimatedPage></main>
    </div>
  </div>;
}
