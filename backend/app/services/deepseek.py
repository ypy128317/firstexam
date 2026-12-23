"""DeepSeek 流式对话服务：真实 API 客户端 + 内置 Mock 流式引擎。"""

import asyncio
import json
import logging
from collections.abc import AsyncIterator

import httpx

from ..config import get_settings

logger = logging.getLogger(__name__)

MOCK_MODEL_LABELS = {"flash": "Flash", "pro": "V4 Pro"}


class LLMError(RuntimeError):
    """上游模型调用异常。"""

    def __init__(self, message: str, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


def resolve_model(model_key: str, deep_think: bool) -> str:
    """根据前端模型选项与深度思考开关解析实际调用的上游模型。"""
    settings = get_settings()
    if deep_think:
        return settings.deepseek_model_reasoner
    if model_key == "pro":
        return settings.deepseek_model_pro
    return settings.deepseek_model_flash


def build_search_context(results: list[dict]) -> str:
    """把搜索结果整理为注入 system prompt 的引用上下文。"""
    if not results:
        return ""
    lines = [
        "以下是联网搜索得到的最新参考资料，请优先参考这些资料回答，并在引用处使用 [编号] 标注来源："
    ]
    for index, item in enumerate(results, 1):
        lines.append(
            f"[{index}] {item.get('title', '')}\n"
            f"链接：{item.get('url', '')}\n"
            f"摘要：{item.get('snippet', '')}"
        )
    return "\n\n".join(lines)


async def stream_chat(
    model_key: str,
    deep_think: bool,
    messages: list[dict],
    question: str,
    search_results: list[dict] | None = None,
) -> AsyncIterator[dict]:
    """流式生成回答，产出 {"type": "reasoning" | "content", "delta": str}。"""
    settings = get_settings()
    model = resolve_model(model_key, deep_think)
    if settings.use_mock_llm:
        async for chunk in _mock_stream(
            model_key=model_key,
            deep_think=deep_think,
            question=question,
            search_results=search_results or [],
        ):
            yield chunk
        return

    fallback_model = settings.deepseek_model_flash
    try:
        async for chunk in _real_stream(model, messages):
            yield chunk
    except LLMError as exc:
        # 账号无该模型权限（如 V4 Pro 名称不一致）时，自动降级到 Flash 模型重试
        if exc.status_code in (400, 404) and model != fallback_model:
            logger.warning(
                "模型 %s 调用失败（%s），自动降级到 %s 重试", model, exc, fallback_model
            )
            yield {"type": "model", "model": fallback_model}
            async for chunk in _real_stream(fallback_model, messages):
                yield chunk
        else:
            raise


async def _real_stream(model: str, messages: list[dict]) -> AsyncIterator[dict]:
    """调用 DeepSeek OpenAI 兼容接口并解析 SSE 增量。"""
    settings = get_settings()
    url = settings.deepseek_base_url.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.deepseek_api_key}",
        "Content-Type": "application/json",
        "Accept": "text/event-stream",
    }
    payload = {"model": model, "messages": messages, "stream": True}
    timeout = httpx.Timeout(settings.request_timeout, connect=15.0)

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream("POST", url, headers=headers, json=payload) as response:
                if response.status_code != 200:
                    body = (await response.aread()).decode("utf-8", errors="replace")
                    raise LLMError(
                        f"模型接口返回 {response.status_code}：{body[:300]}",
                        status_code=response.status_code,
                    )
                async for line in response.aiter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        obj = json.loads(data)
                    except json.JSONDecodeError:
                        continue
                    choices = obj.get("choices") or []
                    if not choices:
                        continue
                    delta = choices[0].get("delta") or {}
                    reasoning = (
                        delta.get("reasoning_content") or delta.get("reasoning") or ""
                    )
                    content = delta.get("content") or ""
                    if reasoning:
                        yield {"type": "reasoning", "delta": reasoning}
                    if content:
                        yield {"type": "content", "delta": content}
    except httpx.HTTPError as exc:
        raise LLMError(f"无法连接模型服务：{exc}") from exc


async def _mock_stream(
    model_key: str,
    deep_think: bool,
    question: str,
    search_results: list[dict],
) -> AsyncIterator[dict]:
    """Mock 流式引擎：无 API Key 时模拟真实的 SSE 推送时序。"""
    settings = get_settings()
    delay = max(settings.mock_stream_delay, 0.0)
    label = MOCK_MODEL_LABELS.get(model_key, model_key)
    short_question = " ".join(question.split())
    if len(short_question) > 40:
        short_question = short_question[:40] + "…"

    if deep_think:
        reasoning_text = (
            f"用户的问题是：「{short_question}」。\n"
            "第一步，明确问题的核心概念与使用场景，避免答非所问。\n"
            "第二步，梳理回答结构：先给出简要结论，再分点展开关键细节，必要时用代码示例和表格辅助说明。\n"
            "第三步，检查是否遗漏重要信息"
            + ("（已结合联网搜索结果）" if search_results else "")
            + "，并确保输出使用规范的 Markdown 格式。\n"
            "思路已经清晰，可以开始组织最终回答。"
        )
        for piece in _chunk_text(reasoning_text):
            yield {"type": "reasoning", "delta": piece}
            await asyncio.sleep(delay)

    answer = _build_mock_answer(short_question, label, deep_think, search_results)
    for piece in _chunk_text(answer):
        yield {"type": "content", "delta": piece}
        await asyncio.sleep(delay)


def _chunk_text(text: str, size: int = 4):
    for index in range(0, len(text), size):
        yield text[index : index + size]


def _build_mock_answer(
    question: str,
    label: str,
    deep_think: bool,
    search_results: list[dict],
) -> str:
    lines = [
        f"### 关于「{question}」",
        "",
        "这是 **Mock 模式** 下的流式回答（当前未配置 `DEEPSEEK_API_KEY`，配置后将自动调用 DeepSeek 官方接口）。",
        "",
        f"> 当前模型：**{label}** ｜ 深度思考：**{'开启' if deep_think else '关闭'}** ｜ 联网搜索：**{'开启' if search_results else '关闭'}**",
        "",
        "#### 核心要点",
        "",
        "1. **实时流式输出**：服务端通过 SSE 逐段推送内容，前端收到即渲染，首字响应更快。",
        "2. **上下文连贯**：每次请求携带最近的对话历史，多轮问答保持语义连贯。",
        "3. **Markdown 渲染**：标题、列表、表格、代码块在生成过程中即时排版。",
        "",
        "#### 示例代码",
        "",
        "```python",
        "async def stream_answer(question: str):",
        "    async for chunk in llm.stream(question):",
        '        yield f"data: {chunk}\\n\\n"',
        "```",
        "",
        "#### 能力对照",
        "",
        "| 能力 | 状态 | 说明 |",
        "| --- | --- | --- |",
        "| SSE 流式对话 | ✅ | 逐 token 推送增量内容 |",
        "| 深度思考 | ✅ | 独立思考过程实时展示 |",
        "| 联网搜索 | ✅ | 搜索结果注入上下文并引用 |",
        "| 会话管理 | ✅ | 新建 / 重命名 / 删除 / 切换 |",
        "| 模型切换 | ✅ | Flash / V4 Pro 自由切换 |",
    ]
    if search_results:
        lines += ["", "#### 参考来源", ""]
        for index, item in enumerate(search_results, 1):
            lines.append(
                f"{index}. [{item.get('title', '来源')}]({item.get('url', '')}) — {item.get('snippet', '')}"
            )
    lines += [
        "",
        "---",
        "",
        "如果你有更具体的问题，可以继续追问，我会结合上下文为你解答。",
    ]
    return "\n".join(lines)
