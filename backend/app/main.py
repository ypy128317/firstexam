"""FastAPI 应用入口。"""

import asyncio
import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from . import models  # noqa: F401  确保 ORM 模型注册到 Base.metadata
from .config import get_settings
from .database import Base, engine
from .routers import auth, chat, conversations

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("deepseek-chat")

settings = get_settings()


def init_db(max_retries: int = 30, delay: float = 2.0) -> None:
    """等待数据库就绪并自动建表（兼容 MySQL 容器启动较慢的情况）。"""
    last_error: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            Base.metadata.create_all(bind=engine)
            logger.info("数据库连接成功，数据表已就绪")
            return
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            logger.warning("数据库尚未就绪（第 %s/%s 次）：%s", attempt, max_retries, exc)
            time.sleep(delay)
    raise RuntimeError(f"数据库连接失败：{last_error}") from last_error


@asynccontextmanager
async def lifespan(_: FastAPI):
    await asyncio.to_thread(init_db)
    logger.info(
        "服务启动完成（%s 模式）",
        "Mock" if settings.use_mock_llm else f"真实 API：{settings.deepseek_base_url}",
    )
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="DeepSeek 聊天页面后端：登录注册、会话管理、SSE 流式对话、深度思考、联网搜索、模型切换。",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(conversations.router)
app.include_router(chat.router)


@app.get("/api/health", tags=["系统"])
def health() -> dict:
    return {"status": "ok", "version": settings.app_version}


@app.get("/api/models", tags=["系统"])
def list_models() -> list[dict]:
    return [
        {
            "key": "flash",
            "label": "Flash",
            "description": "快速响应，适合日常问答",
            "upstream": settings.deepseek_model_flash,
        },
        {
            "key": "pro",
            "label": "V4 Pro",
            "description": "更强能力，适合复杂任务",
            "upstream": settings.deepseek_model_pro,
        },
    ]
