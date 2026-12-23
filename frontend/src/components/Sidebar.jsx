import { useEffect, useRef, useState } from 'react';
import Logo from './Logo';

function EditIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

export default function Sidebar({
  conversations,
  activeId,
  onSelect,
  onNew,
  onRename,
  onDelete,
  user,
  onLogout,
  open,
  onClose,
  disabled,
}) {
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (editingId != null && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingId]);

  function startEdit(conversation, event) {
    event.stopPropagation();
    if (disabled) return;
    setEditingId(conversation.id);
    setDraft(conversation.title);
  }

  async function commitEdit(conversation) {
    if (editingId !== conversation.id) return;
    const title = draft.trim();
    setEditingId(null);
    if (!title || title === conversation.title) return;
    try {
      await onRename(conversation.id, title);
    } catch (err) {
      window.alert(err.message || '重命名失败，请重试');
    }
  }

  function handleEditKeyDown(event, conversation) {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitEdit(conversation);
    } else if (event.key === 'Escape') {
      setEditingId(null);
    }
  }

  return (
    <aside className={`sidebar ${open ? 'open' : ''}`}>
      <div className="sidebar-head">
        <div className="brand">
          <Logo size={30} />
          <span>DeepSeek</span>
        </div>
        <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="收起侧边栏">
          ✕
        </button>
      </div>

      <button type="button" className="new-chat-btn" onClick={onNew} disabled={disabled}>
        <span className="new-chat-plus">＋</span>
        开启新对话
      </button>

      <div className="conv-list">
        {conversations.length === 0 && <div className="conv-empty">暂无历史会话</div>}
        {conversations.map((conversation) => {
          const isActive = conversation.id === activeId;
          return (
            <div
              key={conversation.id}
              className={`conv-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(conversation.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onSelect(conversation.id);
              }}
            >
              {editingId === conversation.id ? (
                <input
                  ref={inputRef}
                  className="conv-edit-input"
                  value={draft}
                  maxLength={200}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => handleEditKeyDown(e, conversation)}
                  onBlur={() => commitEdit(conversation)}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <>
                  <span className="conv-icon" aria-hidden="true">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
                    </svg>
                  </span>
                  <span className="conv-title" title={conversation.title}>
                    {conversation.title}
                  </span>
                  <span className="conv-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      title="重命名会话"
                      aria-label="重命名会话"
                      disabled={disabled}
                      onClick={(e) => startEdit(conversation, e)}
                    >
                      <EditIcon />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="删除会话"
                      aria-label="删除会话"
                      disabled={disabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(conversation.id);
                      }}
                    >
                      <TrashIcon />
                    </button>
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>

      <div className="sidebar-foot">
        <div className="user-chip">
          <span className="avatar">{(user.username || '?').slice(0, 1).toUpperCase()}</span>
          <span className="user-name" title={user.username}>
            {user.username}
          </span>
        </div>
        <button type="button" className="logout-btn" onClick={onLogout}>
          退出
        </button>
      </div>
    </aside>
  );
}
