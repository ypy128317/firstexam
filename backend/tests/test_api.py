"""后端接口自测脚本（SQLite + Mock 模式，不依赖 MySQL 与外部网络）。

运行方式：
    cd backend
    python tests/test_api.py
"""

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEST_DB = ROOT / "test_exam.db"
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)

# 必须在导入 app 之前设置环境变量
os.environ["DATABASE_URL"] = "sqlite:///./test_exam.db"
os.environ["DEEPSEEK_API_KEY"] = ""
os.environ["MOCK_STREAM_DELAY"] = "0"
os.environ["JWT_SECRET"] = "test-secret"

if TEST_DB.exists():
    TEST_DB.unlink()

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


def parse_sse(text: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in text.replace("\r\n", "\n").split("\n\n"):
        if not block.strip():
            continue
        event = "message"
        data_lines = []
        for line in block.split("\n"):
            if line.startswith("event:"):
                event = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if data_lines:
            events.append((event, json.loads("\n".join(data_lines))))
    return events


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def run() -> None:
    with TestClient(app) as client:
        # ---------- 健康检查与模型 ----------
        r = client.get("/api/health")
        assert r.status_code == 200 and r.json()["status"] == "ok", r.text
        r = client.get("/api/models")
        assert r.status_code == 200 and {m["key"] for m in r.json()} == {"flash", "pro"}, r.text

        # ---------- 注册 / 登录 ----------
        r = client.post("/api/auth/register", json={"username": "tester", "password": "123456"})
        assert r.status_code == 201, r.text
        data = r.json()
        token = data["access_token"]
        assert data["user"]["username"] == "tester"
        assert "password" not in json.dumps(data["user"])

        # 重复用户名
        r = client.post("/api/auth/register", json={"username": "tester", "password": "123456"})
        assert r.status_code == 400, r.text

        # 弱密码校验
        r = client.post("/api/auth/register", json={"username": "other", "password": "123"})
        assert r.status_code == 422, r.text

        # 登录失败 / 成功
        r = client.post("/api/auth/login", json={"username": "tester", "password": "wrong-pass"})
        assert r.status_code == 401, r.text
        r = client.post("/api/auth/login", json={"username": "tester", "password": "123456"})
        assert r.status_code == 200 and r.json()["access_token"], r.text

        # 未授权访问
        assert client.get("/api/conversations").status_code == 401
        assert client.get("/api/auth/me", headers={"Authorization": "Bearer invalid"}).status_code == 401
        r = client.get("/api/auth/me", headers=auth_header(token))
        assert r.status_code == 200 and r.json()["username"] == "tester", r.text

        # ---------- 会话 CRUD ----------
        r = client.post("/api/conversations", json={"title": "测试会话"}, headers=auth_header(token))
        assert r.status_code == 201, r.text
        conv = r.json()
        conv_id = conv["id"]
        assert conv["title"] == "测试会话"

        r = client.get("/api/conversations", headers=auth_header(token))
        assert r.status_code == 200 and len(r.json()) == 1, r.text

        r = client.patch(f"/api/conversations/{conv_id}", json={"title": "重命名后的会话"}, headers=auth_header(token))
        assert r.status_code == 200 and r.json()["title"] == "重命名后的会话", r.text

        r = client.patch(f"/api/conversations/{conv_id}", json={"title": "   "}, headers=auth_header(token))
        assert r.status_code == 422, r.text

        r = client.get(f"/api/conversations/{conv_id}/messages", headers=auth_header(token))
        assert r.status_code == 200 and r.json() == [], r.text

        # ---------- SSE：自动新建会话 + 深度思考 + 联网搜索 ----------
        r = client.post(
            "/api/chat/stream",
            json={
                "message": "你好，介绍一下 SSE",
                "model": "pro",
                "deep_think": True,
                "web_search": True,
            },
            headers=auth_header(token),
        )
        assert r.status_code == 200, r.text
        assert "text/event-stream" in r.headers["content-type"]
        events = parse_sse(r.text)
        names = [name for name, _ in events]
        assert names[0] == "meta", names
        assert "search" in names and "reasoning" in names and "content" in names, names
        assert names[-1] == "done", names
        assert names.index("search") < names.index("reasoning") < names.index("content"), names

        meta = events[0][1]
        assert meta["conversation_id"] and meta["mock"] is True
        assert meta["model"] == "deepseek-reasoner", meta
        assert meta["title"].startswith("你好")

        search_payload = dict(events)["search"]
        assert len(search_payload["results"]) >= 1
        assert all({"title", "url", "snippet"} <= set(item) for item in search_payload["results"])

        content = "".join(data["delta"] for name, data in events if name == "content")
        reasoning = "".join(data["delta"] for name, data in events if name == "reasoning")
        assert "Mock 模式" in content and "参考来源" in content
        assert len(reasoning) > 20
        done = events[-1][1]
        assert done["message_id"] and done["conversation_id"] == meta["conversation_id"]

        # 自动创建的会话出现在列表中
        r = client.get("/api/conversations", headers=auth_header(token))
        assert r.status_code == 200 and len(r.json()) == 2, r.text
        auto_conv_id = meta["conversation_id"]

        # 消息历史已落库（1 条 user + 1 条 assistant）
        r = client.get(f"/api/conversations/{auto_conv_id}/messages", headers=auth_header(token))
        msgs = r.json()
        assert len(msgs) == 2, msgs
        assert msgs[0]["role"] == "user" and msgs[0]["content"] == "你好，介绍一下 SSE"
        assert msgs[1]["role"] == "assistant" and "Mock 模式" in msgs[1]["content"]
        assert "参考来源" in msgs[1]["content"]
        assert len(msgs[1]["reasoning"]) > 20
        assert msgs[1]["model"] == "deepseek-reasoner"
        assert msgs[1]["web_search"] is True

        # ---------- SSE：普通对话 + Flash 模型 ----------
        r = client.post(
            "/api/chat/stream",
            json={"conversation_id": conv_id, "message": "继续聊", "model": "flash"},
            headers=auth_header(token),
        )
        events = parse_sse(r.text)
        names = [name for name, _ in events]
        assert names[0] == "meta" and names[-1] == "done"
        assert "search" not in names and "reasoning" not in names, names
        assert events[0][1]["model"] == "deepseek-chat", events[0][1]
        # 已重命名的会话标题保持不变
        r = client.get("/api/conversations", headers=auth_header(token))
        target = [c for c in r.json() if c["id"] == conv_id][0]
        assert target["title"] == "重命名后的会话", target

        # 默认标题“新对话”的会话，首条消息自动生成标题
        r = client.post("/api/conversations", json={}, headers=auth_header(token))
        auto_title_id = r.json()["id"]
        assert r.json()["title"] == "新对话", r.text
        r = client.post(
            "/api/chat/stream",
            json={"conversation_id": auto_title_id, "message": "帮我写一个快速排序"},
            headers=auth_header(token),
        )
        assert r.status_code == 200, r.text
        r = client.get("/api/conversations", headers=auth_header(token))
        target2 = [c for c in r.json() if c["id"] == auto_title_id][0]
        assert target2["title"] == "帮我写一个快速排序", target2

        # 非法模型名 → 422
        r = client.post(
            "/api/chat/stream",
            json={"conversation_id": conv_id, "message": "hi", "model": "unknown"},
            headers=auth_header(token),
        )
        assert r.status_code == 422, r.text

        # 不存在的会话 → 404
        r = client.post(
            "/api/chat/stream",
            json={"conversation_id": 999999, "message": "hi"},
            headers=auth_header(token),
        )
        assert r.status_code == 404, r.text

        # ---------- 越权隔离 ----------
        r = client.post("/api/auth/register", json={"username": "tester2", "password": "123456"})
        token2 = r.json()["access_token"]
        assert client.get("/api/conversations", headers=auth_header(token2)).json() == []
        assert client.patch(
            f"/api/conversations/{conv_id}", json={"title": "hack"}, headers=auth_header(token2)
        ).status_code == 404
        assert client.delete(f"/api/conversations/{conv_id}", headers=auth_header(token2)).status_code == 404
        assert client.get(f"/api/conversations/{conv_id}/messages", headers=auth_header(token2)).status_code == 404

        # ---------- 删除会话（级联删除消息） ----------
        r = client.delete(f"/api/conversations/{auto_conv_id}", headers=auth_header(token))
        assert r.status_code == 204, r.text
        r = client.get(f"/api/conversations/{auto_conv_id}/messages", headers=auth_header(token))
        assert r.status_code == 404, r.text
        r = client.get("/api/conversations", headers=auth_header(token))
        assert all(c["id"] != auto_conv_id for c in r.json())

        print("ALL BACKEND API TESTS PASSED")


if __name__ == "__main__":
    try:
        run()
    finally:
        # 清理测试数据库文件
        from app.database import engine

        engine.dispose()
        if TEST_DB.exists():
            try:
                TEST_DB.unlink()
            except OSError:
                pass
