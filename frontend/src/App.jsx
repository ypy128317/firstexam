import { useCallback, useEffect, useState } from 'react';
import AuthPage from './components/AuthPage';
import ChatPage from './components/ChatPage';
import { api, getToken, setToken } from './api';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function restore() {
      if (!getToken()) {
        setChecking(false);
        return;
      }
      try {
        const me = await api.me();
        if (!cancelled) setUser(me);
      } catch {
        setToken('');
      } finally {
        if (!cancelled) setChecking(false);
      }
    }

    restore();

    const onExpired = () => {
      setToken('');
      setUser(null);
    };
    window.addEventListener('auth:expired', onExpired);
    return () => {
      cancelled = true;
      window.removeEventListener('auth:expired', onExpired);
    };
  }, []);

  const handleAuthed = useCallback((data) => {
    setToken(data.access_token);
    setUser(data.user);
  }, []);

  const handleLogout = useCallback(() => {
    setToken('');
    setUser(null);
  }, []);

  if (checking) {
    return (
      <div className="app-loading">
        <span className="spinner" />
        <p>正在进入 DeepSeek…</p>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthed={handleAuthed} />;
  }

  return <ChatPage user={user} onLogout={handleLogout} />;
}
