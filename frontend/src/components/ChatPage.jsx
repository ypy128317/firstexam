import { useCallback, useEffect, useRef, useState } from 'react';
import { api, streamChat } from '../api';
import Sidebar from './Sidebar';
import MessageList from './MessageList';
import Composer from './Composer';

const MODEL_OPTIONS = [
  { key: 'flash', label: 'Flash', description: '快速响应，适合日常问答' },
  { key: 'pro', label: 'V4 Pro', description: '更强能力，适合复杂任务' },
];

const MODEL_STORAGE_KEY = 'deepseek_chat_model';

function Chevron({ open }) {
  return (
    <svg
      className={`chevron ${open ? 'open' : ''}`}
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export default function ChatPage({ user, onLogout }) {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [input, setInput] = useState('');
  const [model, setModel] = useState(() => localStorage.getItem(MODEL_STORAGE_KEY) || 'flash');
  const [deepThink, setDeepThink] = useState(false);
  const [webSearch, setWebSearch] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [toast, setToast] = useState('');

  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const modelRef = useRef(null);

  const showToast = useCallback((message) => setToast(message), []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshConversations = useCallback(async () => {
    const list = await api.listConversations();
    setConversations(list);
    return list;
  }, []);

  useEffect(() => {
    refreshConversations().catch((err) => showToast(err.message || '加载会话列表失败'));
  }, [refreshConversations, showToast]);

  // 新消息 / 流式增量到达时滚动到底部
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loadingMessages]);

  // 点击模型菜单外部时关闭
  useEffect(() => {
    if (!modelMenuOpen) return undefined;
    const onClickOutside = (event) => {
      if (modelRef.current && !modelRef.current.contains(event.target)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [modelMenuOpen]);

  async function handleSelectConversation(id) {
    setSidebarOpen(false);
    if (generating || id === activeId) return;
    setActiveId(id);
    setMessages([]);
    setLoadingMessages(true);
    try {
      const list = await api.listMessages(id);
      setMessages(
        list.map((item) => ({
          ...item,
          search_results: [],
          deep_think: Boolean(item.reasoning),
          streaming: false,
        })),
      );
    } catch (err) {
      showToast(err.message || '加载消息失败');
    } finally {
      setLoadingMessages(false);
    }
  }

  function handleNewChat() {
    if (generating) return;
    setActiveId(null);
    setMessages([]);
    setSidebarOpen(false);
    setInput('');
  }

  async function handleRenameConversation(id, title) {
    const updated = await api.renameConversation(id, title);
    setConversations((prev) =>
      prev
        .map((item) => (item.id === id ? updated : item))
        .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)),
    );
  }

  async function handleDeleteConversation(id) {
    if (generating) {
      showToast('正在生成回答，请先停止后再删除会话');
      return;
    }
    if (!window.confirm('确定删除这个会话吗？删除后消息记录无法恢复。')) return;
    try {
      await api.deleteConversation(id);
      setConversations((prev) => prev.filter((item) => item.id !== id));
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
      }
    } catch (err) {
      showToast(err.message || '删除会话失败');
    }
  }

  async function handleSend(textFromArg) {
    const text = (textFromArg !== undefined ? textFromArg : input).trim();
    if (!text || generating) return;

    const localKey = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const userMessage = {
      localKey: `${localKey}-user`,
      id: null,
      role: 'user',
      content: text,
      reasoning: '',
      model,
      web_search: webSearch,
      created_at: new Date().toISOString(),
    };
    const assistantMessage = {
      localKey,
      id: null,
      role: 'assistant',
      content: '',
      reasoning: '',
      search_results: [],
      model: '',
      deep_think: deepThink,
      web_search: webSearch,
      streaming: true,
      stopped: false,
      error: '',
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInput('');
    setGenerating(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let targetConversationId = activeId;

    const patchAssistant = (patch) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.localKey === localKey
            ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) }
            : m,
        ),
      );

    try {
      await streamChat(
        {
          conversation_id: activeId,
          message: text,
          model,
          deep_think: deepThink,
          web_search: webSearch,
        },
        {
          signal: controller.signal,
          onMeta: (data) => {
            if (targetConversationId == null) {
              targetConversationId = data.conversation_id;
              setActiveId(data.conversation_id);
            }
            patchAssistant({ model: data.model });
          },
          onSearch: (data) => patchAssistant({ search_results: data.results || [] }),
          onReasoning: (data) =>
            patchAssistant((m) => ({ reasoning: m.reasoning + data.delta })),
          onContent: (data) => patchAssistant((m) => ({ content: m.content + data.delta })),
          onDone: (data) => patchAssistant({ id: data.message_id, streaming: false }),
          onError: (data) =>
            patchAssistant({ streaming: false, error: data.message || '生成失败' }),
        },
      );
      await refreshConversations();
    } catch (err) {
      if (err.name === 'AbortError') {
        patchAssistant({ streaming: false, stopped: true });
        refreshConversations().catch(() => {});
      } else {
        patchAssistant({ streaming: false, error: err.message || '发送失败，请重试' });
      }
    } finally {
      patchAssistant({ streaming: false });
      setGenerating(false);
      abortRef.current = null;
    }
  }

  function handleStop() {
    if (abortRef.current) abortRef.current.abort();
  }

  function handleModelChange(key) {
    setModel(key);
    localStorage.setItem(MODEL_STORAGE_KEY, key);
    setModelMenuOpen(false);
  }

  const currentModel = MODEL_OPTIONS.find((item) => item.key === model) || MODEL_OPTIONS[0];

  return (
    <div className="chat-page">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={handleSelectConversation}
        onNew={handleNewChat}
        onRename={handleRenameConversation}
        onDelete={handleDeleteConversation}
        user={user}
        onLogout={onLogout}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        disabled={generating}
      />
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

      <main className="chat-main">
        <header className="chat-header">
          <button
            type="button"
            className="icon-btn menu-btn"
            onClick={() => setSidebarOpen(true)}
            aria-label="打开会话列表"
          >
            <MenuIcon />
          </button>

          <div className="model-select" ref={modelRef}>
            <button
              type="button"
              className="model-btn"
              onClick={() => setModelMenuOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={modelMenuOpen}
            >
              <span className={`model-dot ${model}`} />
              <span>{currentModel.label}</span>
              <Chevron open={modelMenuOpen} />
            </button>
            {modelMenuOpen && (
              <div className="model-menu" role="listbox">
                {MODEL_OPTIONS.map((option) => (
                  <button
                    type="button"
                    key={option.key}
                    role="option"
                    aria-selected={model === option.key}
                    className={`model-option ${model === option.key ? 'selected' : ''}`}
                    onClick={() => handleModelChange(option.key)}
                  >
                    <div className="model-option-head">
                      <span className={`model-dot ${option.key}`} />
                      <strong>{option.label}</strong>
                      {model === option.key && <span className="check">✓</span>}
                    </div>
                    <p>{option.description}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="header-right">
            <span className="header-user" title={user.username}>
              {user.username}
            </span>
          </div>
        </header>

        <MessageList
          messages={messages}
          loading={loadingMessages}
          onSuggestion={handleSend}
          scrollRef={scrollRef}
        />

        <Composer
          value={input}
          onChange={setInput}
          onSend={() => handleSend()}
          onStop={handleStop}
          generating={generating}
          deepThink={deepThink}
          onToggleDeepThink={() => setDeepThink((v) => !v)}
          webSearch={webSearch}
          onToggleWebSearch={() => setWebSearch((v) => !v)}
        />
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
