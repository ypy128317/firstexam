import { useEffect, useRef } from 'react';

function BulbIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2v.3h6V17c0-.8.4-1.5 1-2A7 7 0 0 0 12 2Z" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18Z" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

export default function Composer({
  value,
  onChange,
  onSend,
  onStop,
  generating,
  deepThink,
  onToggleDeepThink,
  webSearch,
  onToggleWebSearch,
}) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  function handleKeyDown(event) {
    // 输入法组合输入期间不触发发送
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!generating) onSend();
    }
  }

  const canSend = value.trim().length > 0 && !generating;

  return (
    <div className="composer-wrap">
      <div className="composer">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={generating ? '正在生成回答，可点击下方按钮停止…' : '给 DeepSeek 发送消息（Enter 发送，Shift + Enter 换行）'}
          aria-label="输入消息"
        />
        <div className="composer-bar">
          <div className="composer-tools">
            <button
              type="button"
              className={`tool-pill ${deepThink ? 'active' : ''}`}
              onClick={onToggleDeepThink}
              aria-pressed={deepThink}
              title="开启后展示模型的思考过程"
            >
              <BulbIcon />
              深度思考
            </button>
            <button
              type="button"
              className={`tool-pill ${webSearch ? 'active' : ''}`}
              onClick={onToggleWebSearch}
              aria-pressed={webSearch}
              title="开启后先联网搜索再回答"
            >
              <GlobeIcon />
              联网搜索
            </button>
          </div>
          {generating ? (
            <button type="button" className="send-btn stop" onClick={onStop} title="停止生成" aria-label="停止生成">
              <StopIcon />
            </button>
          ) : (
            <button
              type="button"
              className="send-btn"
              onClick={onSend}
              disabled={!canSend}
              title="发送"
              aria-label="发送"
            >
              <SendIcon />
            </button>
          )}
        </div>
      </div>
      <p className="composer-tip">内容由 AI 生成，仅供参考</p>
    </div>
  );
}
