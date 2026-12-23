"""应用配置：全部支持通过环境变量 / .env 覆盖。"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # ---- 基本信息 ----
    app_name: str = "DeepSeek Chat API"
    app_version: str = "1.0.0"

    # ---- 数据库 ----
    database_url: str = (
        "mysql+pymysql://root:root123456@localhost:3306/deepseek_chat?charset=utf8mb4"
    )

    # ---- JWT ----
    jwt_secret: str = "deepseek-chat-exam-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 天

    # ---- CORS ----
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost"
    )

    # ---- DeepSeek 模型 ----
    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model_flash: str = "deepseek-chat"
    deepseek_model_pro: str = "deepseek-v4-pro"
    deepseek_model_reasoner: str = "deepseek-reasoner"
    request_timeout: float = 120.0
    max_history_messages: int = 20

    # ---- Mock 模式流式延迟（秒/块）----
    mock_stream_delay: float = 0.015

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def use_mock_llm(self) -> bool:
        """未配置 API Key 时自动启用 Mock 模式，保证离线可完整演示。"""
        return not self.deepseek_api_key.strip()


@lru_cache
def get_settings() -> Settings:
    return Settings()
