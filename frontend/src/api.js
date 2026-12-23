// 前端 API 封装：普通 JSON 请求 + SSE 流式对话解析

const TOKEN_KEY = 'deepseek_chat_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseError(resp) {
  let message = `请求失败（${resp.status}）`;
  try {
    const data = await resp.json();
    if (typeof data.detail === 'string') {
      message = data.detail;
    } else if (Array.isArray(data.detail) && data.detail.length) {
      message = data.detail[0].msg || message;
    }
  } catch {
    // 响应体不是 JSON，保留默认提示
  }
  return message;
}

function notifyAuthExpired() {
  window.dispatchEvent(new CustomEvent('auth:expired'));
}

export async function request(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  const finalHeaders = { ...headers };
  if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
  }
  const token = getToken();
  if (auth && token) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }

  let resp;
  try {
    resp = await fetch(path, {
      method,
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('网络异常，请确认后端服务已启动', 0);
  }

  if (resp.status === 401 && auth) {
    notifyAuthExpired();
  }
  if (!resp.ok) {
    throw new ApiError(await parseError(resp), resp.status);
  }
  if (resp.status === 204) {
    return null;
  }
  return resp.json();
}

export const api = {
  register: (username, password) =>
    request('/api/auth/register', { method: 'POST', body: { username, password }, auth: false }),
  login: (username, password) =>
    request('/api/auth/login', { method: 'POST', body: { username, password }, auth: false }),
  me: () => request('/api/auth/me'),

  listConversations: () => request('/api/conversations'),
  createConversation: (title) =>
    request('/api/conversations', { method: 'POST', body: title ? { title } : {} }),
  renameConversation: (id, title) =>
    request(`/api/conversations/${id}`, { method: 'PATCH', body: { title } }),
  deleteConversation: (id) => request(`/api/conversations/${id}`, { method: 'DELETE' }),
  listMessages: (id) => request(`/api/conversations/${id}/messages`),

  listModels: () => request('/api/models', { auth: false }),
};

/**
 * SSE 流式对话。
 * 后端事件：meta / search / reasoning / content / done / error
 */
export async function streamChat(payload, handlers = {}) {
  const { onMeta, onSearch, onReasoning, onContent, onDone, onError, signal } = handlers;
  const token = getToken();

  let resp;
  try {
    resp = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('网络异常，请确认后端服务已启动', 0);
  }

  if (resp.status === 401) {
    notifyAuthExpired();
  }
  if (!resp.ok) {
    throw new ApiError(await parseError(resp), resp.status);
  }
  if (!resp.body) {
    throw new ApiError('当前浏览器不支持流式响应', 0);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const dispatch = (raw) => {
    let event = 'message';
    const dataLines = [];
    for (const line of raw.split('\n')) {
      if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (!dataLines.length) return;
    let data;
    try {
      data = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }
    if (event === 'meta') onMeta?.(data);
    else if (event === 'search') onSearch?.(data);
    else if (event === 'reasoning') onReasoning?.(data);
    else if (event === 'content') onContent?.(data);
    else if (event === 'done') onDone?.(data);
    else if (event === 'error') onError?.(data);
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let index;
      while ((index = buffer.indexOf('\n\n')) !== -1) {
        const raw = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (raw.trim()) dispatch(raw);
      }
    }
    buffer += decoder.decode().replace(/\r\n/g, '\n');
    if (buffer.trim()) dispatch(buffer);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // 忽略释放异常
    }
  }
}
