import { useEffect, useState } from 'react';
import Logo from './Logo';
import Markdown from './Markdown';

const SUGGESTIONS = [
  { icon: '✍️', title: '帮我写一段代码', desc: '用 Python 实现快速排序并解释思路' },
  { icon: '📚', title: '解释一个概念', desc: '什么是 SSE？和 WebSocket 有什么区别？' },
  { icon: '🧭', title: '制定一个学习计划', desc: '如何在一周内入门 React？' },
  { icon: '🔍', title: '联网搜索一个问题', desc: '最近有哪些值得关注的 AI 技术进展？' },
];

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

function GlobeSmall() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18Z" />
    </svg>
  );
}

function BulbSmall() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2v.3h6V17c0-.8.4-1.5 1-2A7 7 0 0 0 12 2Z" />
    </svg>
  );
}

function UserBubble({ message }) {
  return (
    <div className="msg-row user">
      <div className="user-bubble">{message.content}</div>
      <div className="user-avatar" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      </div>
    </div>
  );
}

function AssistantBubble({ message }) {
  const [thinkOpen, setThinkOpen] = useState(() => Boolean(message.streaming));
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const hasReasoning = Boolean(message.reasoning && message.reasoning.trim());
  const hasContent = Boolean(message.content);
  const hasSources = Array.isArray(message.search_results) && message.search_results.length > 0;
  const isStreaming = Boolean(message.streaming);
  const waiting = isStreaming && !hasContent && !hasReasoning;
  const thinking = isStreaming && !hasContent && hasReasoning;

  // 正文开始输出后，自动收起思考过程
  useEffect(() => {
    if (hasContent) setThinkOpen(false);
  }, [hasContent]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 剪贴板不可用时忽略
    }
  }

  return (
    <div className="msg-row assistant">
      <div className="assistant-avatar">
        <Logo size={30} />
      </div>
      <div className="assistant-body">
        {(hasSources || message.web_search) && (
          <div className="search-block">
            {hasSources ? (
              <>
                <button type="button" className="collapse-toggle" onClick={() => setSourcesOpen((v) => !v)}>
                  <GlobeSmall />
                  <span>已联网搜索 · {message.search_results.length} 个来源</span>
                  <Chevron open={sourcesOpen} />
                </button>
                {sourcesOpen && (
                  <ul className="source-list">
                    {message.search_results.map((source, index) => (
                      <li key={`${source.url}-${index}`}>
                        <span className="source-index">{index + 1}</span>
                        <div className="source-body">
                          <a href={source.url} target="_blank" rel="noopener noreferrer">
                            {source.title || source.url}
                          </a>
                          {source.snippet && <p>{source.snippet}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <div className="search-badge">
                <GlobeSmall />
                <span>已联网搜索</span>
              </div>
            )}
          </div>
        )}

        {hasReasoning && (
          <div className={`think-block ${thinkOpen ? 'open' : ''}`}>
            <button type="button" className="collapse-toggle" onClick={() => setThinkOpen((v) => !v)}>
              {thinking ? <span className="mini-spinner" /> : <BulbSmall />}
              <span>{thinking ? '思考中…' : '已深度思考'}</span>
              <Chevron open={thinkOpen} />
            </button>
            {thinkOpen && <div className="think-content">{message.reasoning}</div>}
          </div>
        )}

        {waiting && (
          <div className="typing-dots" aria-label="正在生成回答">
            <span />
            <span />
            <span />
          </div>
        )}

        {hasContent && (
          <div className="answer-content">
            <Markdown>{message.content}</Markdown>
            {isStreaming && <span className="cursor-blink" />}
          </div>
        )}

        {message.error && <div className="msg-error">⚠️ {message.error}</div>}
        {message.stopped && !message.error && <div className="msg-stopped">已停止生成</div>}

        {!isStreaming && (hasContent || message.model) && (
          <div className="msg-footer">
            {message.model && <span className="msg-meta">模型：{message.model}</span>}
            {hasContent && (
              <button type="button" className="copy-btn" onClick={handleCopy}>
                {copied ? '已复制 ✓' : '复制'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function MessageList({ messages, loading, onSuggestion, scrollRef }) {
  if (loading) {
    return (
      <div className="messages" ref={scrollRef}>
        <div className="msg-loading">
          <span className="spinner" />
          <span>正在加载消息…</span>
        </div>
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="messages welcome" ref={scrollRef}>
        <div className="welcome-inner">
          <div className="welcome-logo">
            <Logo size={56} />
          </div>
          <h1>我是 DeepSeek，很高兴见到你！</h1>
          <p className="welcome-sub">我可以帮你写代码、解释概念、制定计划……开启深度思考或联网搜索试试看</p>
          <div className="suggestions">
            {SUGGESTIONS.map((item) => (
              <button
                key={item.title}
                type="button"
                className="suggestion"
                onClick={() => onSuggestion(item.desc)}
              >
                <span className="suggestion-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="suggestion-text">
                  <strong>{item.title}</strong>
                  <small>{item.desc}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="messages" ref={scrollRef}>
      <div className="messages-inner">
        {messages.map((message) =>
          message.role === 'user' ? (
            <UserBubble key={message.localKey || message.id} message={message} />
          ) : (
            <AssistantBubble key={message.localKey || message.id} message={message} />
          ),
        )}
      </div>
    </div>
  );
}
