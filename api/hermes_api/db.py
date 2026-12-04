"""資料庫：本機開發用 SQLite，正式環境以 DATABASE_URL 指向 PostgreSQL。"""

from __future__ import annotations

import os
from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, Integer, String, Text, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./hermes.db")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Client(Base):
    __tablename__ = "clients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    birth_local: Mapped[str] = mapped_column(String(32))  # 當地時間 ISO 格式，例如 1990-05-15T14:30
    tz: Mapped[str] = mapped_column(String(64))  # IANA 時區、LMT 或 UTC±HH:MM
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    place: Mapped[str] = mapped_column(String(200), default="")
    time_source: Mapped[str] = mapped_column(String(100), default="")  # 出生時間來源，例如出生證明
    notes: Mapped[str] = mapped_column(Text, default="")
    tags: Mapped[str] = mapped_column(String(500), default="")  # 以逗號分隔，例如「家人, 學生」
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)


class Report(Base):
    """客戶報告的編修內容（章節選擇、改寫文字、占星師的話、封存版本），以 JSON 存放。"""

    __tablename__ = "reports"

    client_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    data: Mapped[str] = mapped_column(Text, default="{}")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)


class ClientSessions(Base):
    """每位客戶的解盤記錄（日期、主題、筆記、下次追蹤日），以 JSON 陣列存放。"""

    __tablename__ = "client_sessions"

    client_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    data: Mapped[str] = mapped_column(Text, default="[]")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)


class Setting(Base):
    """其他設定（例如占星師對解讀條目的修改），以 JSON 存放。"""

    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    data: Mapped[str] = mapped_column(Text, default="{}")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)


def init_db() -> None:
    Base.metadata.create_all(engine)
    # 舊資料庫補上新欄位
    from sqlalchemy import inspect, text
    cols = {c["name"] for c in inspect(engine).get_columns("clients")}
    if "tags" not in cols:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE clients ADD COLUMN tags VARCHAR(500) DEFAULT ''"))


def get_session():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
