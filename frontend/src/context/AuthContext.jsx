import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const storedUser = JSON.parse(localStorage.getItem('user') || 'null');
    return storedUser;
  });
  useEffect(() => {
    const clearSession = () => setUser(null);
    window.addEventListener('stockflow:unauthorized', clearSession);
    return () => window.removeEventListener('stockflow:unauthorized', clearSession);
  }, []);
  const login = useCallback((token, nextUser) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);
  const updateUser = useCallback(nextUser => {
    localStorage.setItem('user', JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);
  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }, []);
  return <AuthContext.Provider value={{ user, login, updateUser, logout }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
