"""对话路由：SSE 流式输出（支持深度思考、联网搜索）。"""

import asyncio
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import SessionLocal, get_db
from ..deps import get_current_user
from ..models import Conversation, Message, User, utcnow
from ..schemas import ChatRequest
from ..services.deepseek import (
    build_search_context,
    resolve_model,
    stream_chat,
)
from ..services.search import web_search

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["对话"])

BASE_SYSTEM_PROMPT = (
    "你是 DeepSeek，一个乐于助人的 AI 助手，由深度求索公司创造。"
    "请使用简体中文回答，回答准确、清晰、有条理，适当使用 Markdown 格式（标题、列表、表格、代码块等）。"
)


def _sse(event: str, data: dict) -> str:
    """按 SSE 规范编码一个事件。"""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _make_title(text: str) -> str:
    title = " ".join(text.strip().split())
    if not title:
        return "新对话"
    return title[:20] + "…" if len(title) > 20 else title


@router.post("/stream")
async def chat_stream(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    # 1. 校验 / 创建会话
    if payload.conversation_id is not None:
        conversation = db.get(Conversation, payload.conversation_id)
        if conversation is None or conversation.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="会话不存在")
        if conversation.title in ("", "新对话"):
            conversation.title = _make_title(payload.message)
    else:
        conversation = Conversation(
            user_id=current_user.id, title=_make_title(payload.message)
        )
        db.add(conversation)
        db.flush()

    # 2. 保存用户消息并更新会话时间
    user_message = Message(
        conversation_id=conversation.id,
        role="user",
        content=payload.message,
        model=payload.model,
        web_search=payload.web_search,
    )
    db.add(user_message)
    conversation.updated_at = utcnow()
    db.commit()
    db.refresh(conversation)
    db.refresh(user_message)

    # 3. 读取最近历史（含刚保存的用户消息），作为上下文
    settings = get_settings()
    rows = (
        db.query(Message)
        .filter(Message.conversation_id == conversation.id)
        .order_by(Message.id.desc())
        .limit(settings.max_history_messages)
        .all()
    )
    history = [
        {"role": row.role, "content": row.content}
        for row in reversed(rows)
        if row.content.strip()
    ]

    conversation_id = conversation.id
    title = conversation.title
    return StreamingResponse(
        _event_stream(
            conversation_id=conversation_id,
            title=title,
            history=history,
            payload=payload,
        ),
        media_type="text/event-stream; charset=utf-8",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


async def _event_stream(
    conversation_id: int,
    title: str,
    history: list[dict],
    payload: ChatRequest,
):
    settings = get_settings()
    model_name = resolve_model(payload.model, payload.deep_think)
    content_parts: list[str] = []
    reasoning_parts: list[str] = []
    saved = False

    def save_assistant_message() -> int | None:
        """把已生成内容落库（含取消时的部分内容）。"""
        nonlocal saved
        if saved:
            return None
        saved = True
        content = "".join(content_parts)
        reasoning = "".join(reasoning_parts)
        if not content and not reasoning:
            return None
        try:
            with SessionLocal() as session:
                message = Message(
                    conversation_id=conversation_id,
                    role="assistant",
                    content=content,
                    reasoning=reasoning,
                    model=model_name,
                    web_search=payload.web_search,
                )
                session.add(message)
                conversation = session.get(Conversation, conversation_id)
                if conversation is not None:
                    conversation.updated_at = utcnow()
                session.commit()
                session.refresh(message)
                return message.id
        except Exception:
            logger.exception("保存助手消息失败")
            return None

    yield _sse(
        "meta",
        {
            "conversation_id": conversation_id,
            "title": title,
            "model": model_name,
            "mock": settings.use_mock_llm,
        },
    )

    try:
        messages: list[dict] = [{"role": "system", "content": BASE_SYSTEM_PROMPT}]
        search_results: list[dict] = []
        if payload.web_search:
            search_results = await web_search(payload.message)
            yield _sse("search", {"results": search_results})
            context = build_search_context(search_results)
            if context:
                messages[0]["content"] += "\n\n" + context
        messages.extend(history)

        async for chunk in stream_chat(
            model_key=payload.model,
            deep_think=payload.deep_think,
            messages=messages,
            question=payload.message,
            search_results=search_results,
        ):
            if chunk["type"] == "model":
                # 上游模型不可用时自动降级，通知前端更新实际模型
                model_name = chunk["model"]
                yield _sse(
                    "meta",
                    {
                        "conversation_id": conversation_id,
                        "title": title,
                        "model": model_name,
                        "mock": False,
                        "fallback": True,
                    },
                )
            elif chunk["type"] == "reasoning":
                # 仅当用户开启“深度思考”时向界面推送思考过程
                if payload.deep_think:
                    reasoning_parts.append(chunk["delta"])
                    yield _sse("reasoning", {"delta": chunk["delta"]})
            else:
                content_parts.append(chunk["delta"])
                yield _sse("content", {"delta": chunk["delta"]})

        message_id = save_assistant_message()
        yield _sse(
            "done",
            {"message_id": message_id, "conversation_id": conversation_id, "title": title},
        )
    except asyncio.CancelledError:
        # 客户端点击“停止生成”：保存已生成的部分内容
        save_assistant_message()
        raise
    except Exception as exc:  # 上游异常转为 error 事件，避免连接异常中断
        logger.exception("对话流式生成失败")
        save_assistant_message()
        yield _sse("error", {"message": f"生成回答失败：{exc}"})
