import { useState } from 'react';
import { api } from '../api';
import Logo from './Logo';

export default function AuthPage({ onAuthed }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isRegister = mode === 'register';

  function switchMode(next) {
    setMode(next);
    setError('');
    setConfirm('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const name = username.trim();

    if (!name) {
      setError('请输入用户名');
      return;
    }
    if (!password) {
      setError('请输入密码');
      return;
    }
    if (isRegister) {
      if (name.length < 2) {
        setError('用户名至少需要 2 个字符');
        return;
      }
      if (password.length < 6) {
        setError('密码至少需要 6 位');
        return;
      }
      if (password !== confirm) {
        setError('两次输入的密码不一致');
        return;
      }
    }

    setLoading(true);
    try {
      const data = isRegister
        ? await api.register(name, password)
        : await api.login(name, password);
      onAuthed(data);
    } catch (err) {
      setError(err.message || '操作失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-brand">
        <div className="brand-logo-lg">
          <Logo size={64} />
        </div>
        <h1>DeepSeek</h1>
        <p>探索未至之境</p>
      </div>

      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={!isRegister ? 'active' : ''}
            onClick={() => switchMode('login')}
          >
            登录
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={isRegister ? 'active' : ''}
            onClick={() => switchMode('register')}
          >
            注册
          </button>
        </div>

        <label className="field">
          <span>用户名</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="2~50 位，支持中文 / 字母 / 数字"
            autoComplete="username"
            maxLength={50}
            autoFocus
          />
        </label>

        <label className="field">
          <span>密码</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isRegister ? '至少 6 位' : '请输入密码'}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            maxLength={64}
          />
        </label>

        {isRegister && (
          <label className="field">
            <span>确认密码</span>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="请再次输入密码"
              autoComplete="new-password"
              maxLength={64}
            />
          </label>
        )}

        {error && <div className="auth-error">{error}</div>}

        <button className="btn-primary auth-submit" type="submit" disabled={loading}>
          {loading ? '处理中…' : isRegister ? '注册并登录' : '登录'}
        </button>

        <p className="auth-tip">
          {isRegister ? '已有账号？' : '还没有账号？'}
          <button
            type="button"
            className="link-btn"
            onClick={() => switchMode(isRegister ? 'login' : 'register')}
          >
            {isRegister ? '去登录' : '立即注册'}
          </button>
        </p>
      </form>

      <p className="auth-footer">DeepSeek 聊天页面 · 第一周周考技能项目</p>
    </div>
  );
}
