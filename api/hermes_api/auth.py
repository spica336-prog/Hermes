"""單一帳號登入（MVP 只有 Acon 一人）。

密碼由環境變數 HERMES_PASSWORD 設定，登入後發一個以 HERMES_SECRET 簽章、30 天有效的 HttpOnly cookie。
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import time

from fastapi import HTTPException, Request

COOKIE_NAME = "hermes_session"
MAX_AGE = 30 * 24 * 3600


def _secret() -> bytes:
    secret = os.environ.get("HERMES_SECRET")
    if not secret:
        raise RuntimeError("請設定環境變數 HERMES_SECRET（任意長亂數字串）")
    return secret.encode()


def check_password(password: str) -> bool:
    expected = os.environ.get("HERMES_PASSWORD")
    if not expected:
        raise RuntimeError("請設定環境變數 HERMES_PASSWORD")
    return hmac.compare_digest(password.encode(), expected.encode())


def make_token(now: float | None = None) -> str:
    expires = int((now or time.time()) + MAX_AGE)
    payload = f"{expires}.{secrets.token_hex(8)}"
    sig = hmac.new(_secret(), payload.encode(), hashlib.sha256).digest()
    return payload + "." + base64.urlsafe_b64encode(sig).decode().rstrip("=")


def verify_token(token: str) -> bool:
    try:
        expires, nonce, sig = token.split(".")
    except ValueError:
        return False
    payload = f"{expires}.{nonce}"
    expected = base64.urlsafe_b64encode(
        hmac.new(_secret(), payload.encode(), hashlib.sha256).digest()
    ).decode().rstrip("=")
    return hmac.compare_digest(sig, expected) and int(expires) > time.time()


def require_login(request: Request) -> None:
    token = request.cookies.get(COOKIE_NAME)
    if not token or not verify_token(token):
        raise HTTPException(status_code=401, detail="請先登入")
