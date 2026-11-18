import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { alert } from '../utils/alerts';
import { Boxes, LayoutDashboard, Users, Package, Warehouse, ShoppingCart, ClipboardList, UserRound, LogOut, Menu, Search, Bell } from 'lucide-react';

const navByRole = {
  admin: [['Dashboard', '/admin', LayoutDashboard], ['Users', '/admin/users', Users], ['Products', '/admin/products', Package], ['Warehouses', '/admin/warehouses', Warehouse], ['Orders', '/admin/orders', ShoppingCart], ['Stock', '/admin/stock', Boxes], ['Requests', '/admin/requests', ClipboardList]],
  warehouseManager: [['Dashboard', '/warehouse', LayoutDashboard], ['Inventory', '/warehouse/inventory', Boxes], ['Stock Operations', '/warehouse/stock', Package], ['Transactions', '/warehouse/transactions', ClipboardList]],
  supplier: [['Dashboard', '/supplier', LayoutDashboard], ['Products', '/supplier/products', Package], ['Supply Requests', '/supplier/requests', ClipboardList], ['Profile', '/supplier/profile', UserRound]],
  salesRepresentative: [['Dashboard', '/sales', LayoutDashboard], ['Catalog', '/sales/catalog', Package], ['Create Order', '/sales/orders/new', ShoppingCart], ['My Orders', '/sales/orders', ClipboardList]]
};

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);
  const nav = navByRole[user?.role] || [];
  const signOut = async () => {
    const result = await alert.confirm('Logout?', 'You will need to sign in again.');
    if (result.isConfirmed) { logout(); navigate('/login'); }
  };
  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className={`${open ? 'w-64' : 'w-20'} hidden md:flex flex-col bg-slate-900 text-slate-100 transition-all`}>
        <div className="h-16 flex items-center gap-3 px-5 border-b border-slate-800">
          <div className="h-9 w-9 rounded-lg bg-emerald-500 grid place-items-center"><Boxes size={20}/></div>
          {open && <span className="font-semibold tracking-tight">StockFlow</span>}
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {nav.map(([label, path, Icon]) => <NavLink key={path} to={path} end={path === '/admin' || path === '/warehouse' || path === '/supplier' || path === '/sales'} className={({isActive}) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${isActive ? 'bg-emerald-500 text-white' : 'text-slate-300 hover:bg-slate-800'}`}><Icon size={19}/>{open && label}</NavLink>)}
        </nav>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="h-16 px-4 md:px-7 flex items-center justify-between bg-white border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpen(v => !v)} className="hidden md:block p-2 text-slate-500"><Menu size={20}/></button>
            <div className="hidden sm:flex items-center gap-2 bg-slate-100 rounded-lg px-3 h-10 w-72"><Search size={17} className="text-slate-400"/><input className="bg-transparent outline-none text-sm w-full" placeholder="Search..."/></div>
          </div>
          <div className="flex items-center gap-3">
            <button className="p-2 text-slate-500"><Bell size={19}/></button>
            <div className="text-right hidden sm:block"><p className="text-sm font-semibold">{user?.name}</p><p className="text-xs text-slate-500 capitalize">{user?.role?.replace(/([A-Z])/g,' $1')}</p></div>
            <button onClick={signOut} title="Logout" className="h-9 w-9 rounded-full bg-emerald-100 text-emerald-700 grid place-items-center"><LogOut size={17}/></button>
          </div>
        </header>
        <main className="p-4 md:p-7 max-w-[1600px] mx-auto">{children}</main>
      </div>
    </div>
  );
}
