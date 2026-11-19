import { useState } from 'react';
import { UserRound } from 'lucide-react';

export default function UserAvatar({ user, size = 'h-10 w-10', iconSize = 18 }) {
  const [failed, setFailed] = useState(false);
  return <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-indigo-50 text-indigo-700 ${size}`}>
    {user?.image && !failed
      ? <img key={user.image} src={user.image} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover"/>
      : <UserRound size={iconSize}/>}
  </span>;
}
