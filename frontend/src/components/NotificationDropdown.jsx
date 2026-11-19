import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, Trash2 } from 'lucide-react';
import api from '../services/api';
import { alert } from '../utils/alerts';
import { useGsapDropdown } from '../hooks/useGsapDropdown';

export default function NotificationDropdown() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const menuRef = useGsapDropdown(open);

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications', { params: { limit: 8 } });
      setItems(data.items || []);
      setUnread(data.unread || 0);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Notifications are unavailable.');
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = event => {
      if (!menuRef.current?.parentElement?.contains(event.target)) setOpen(false);
    };
    const closeEscape = event => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeEscape);
    };
  }, [menuRef, open]);

  const markRead = async notification => {
    try {
      await api.patch(`/notifications/${notification._id}/read`);
      setItems(current => current.map(item => item._id === notification._id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnread(current => Math.max(0, current - (notification.readAt ? 0 : 1)));
    } catch (requestError) {
      alert.error('Could not update notification', requestError.response?.data?.message || requestError.message);
    }
  };
  const remove = async notification => {
    try {
      await api.delete(`/notifications/${notification._id}`);
      setItems(current => current.filter(item => item._id !== notification._id));
      if (!notification.readAt) setUnread(current => Math.max(0, current - 1));
    } catch (requestError) {
      alert.error('Could not delete notification', requestError.response?.data?.message || requestError.message);
    }
  };
  const markAll = async () => {
    try {
      await api.patch('/notifications/read-all');
      setItems(current => current.map(item => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
      setUnread(0);
    } catch (requestError) {
      alert.error('Could not mark notifications as read', requestError.response?.data?.message || requestError.message);
    }
  };

  return <div className="relative">
    <button aria-label="Notifications" aria-expanded={open} onClick={() => setOpen(value => !value)} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100">
      <Bell size={19}/>
      {unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-red-500 px-1 text-[10px] leading-4 text-white">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <div ref={menuRef} className="absolute right-0 top-12 z-40 w-[min(22rem,90vw)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3"><h2 className="font-semibold">Notifications</h2><button onClick={markAll} className="text-xs font-medium text-indigo-600">Mark all read</button></div>
      <div className="max-h-96 overflow-y-auto">
        {error ? <p className="p-4 text-sm text-red-600">{error}</p>
          : items.length ? items.map(item => <div key={item._id} className={`border-b border-slate-100 px-4 py-3 ${item.readAt ? '' : 'bg-indigo-50/60'}`}>
            <div className="flex justify-between gap-2"><p className="text-sm font-medium">{item.title}</p><div className="flex gap-2"><button aria-label="Mark as read" onClick={() => markRead(item)}><Check size={15}/></button><button aria-label="Delete notification" onClick={() => remove(item)}><Trash2 size={15}/></button></div></div>
            <p className="mt-1 text-xs text-slate-600">{item.message}</p><p className="mt-1 text-[11px] text-slate-400">{new Date(item.createdAt).toLocaleString()}</p>
          </div>) : <p className="p-8 text-center text-sm text-slate-500">You’re all caught up.</p>}
      </div>
      <button onClick={() => { setOpen(false); navigate('/notifications'); }} className="w-full border-t border-slate-200 p-3 text-center text-sm font-medium text-indigo-600">View all notifications</button>
    </div>}
  </div>;
}
