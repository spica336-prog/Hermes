"""赫密斯占星 APP 後端。

啟動：HERMES_PASSWORD=… HERMES_SECRET=… HERMES_EPHEMERIS=/path/de440.bsp uvicorn hermes_api.main:app
"""

from __future__ import annotations

import json
import os
import re
from datetime import date, datetime
from zoneinfo import available_timezones

from fastapi import Depends, FastAPI, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from hermes_calc import compute_chart, timing
from hermes_calc.transits import transits as compute_transits
from hermes_calc.chart import resolve_timezone

from .auth import COOKIE_NAME, MAX_AGE, check_password, make_token, require_login
from .db import Client, ClientSessions, Report, Setting, get_session, init_db

app = FastAPI(title="Hermes API")


@app.on_event("startup")
def _startup() -> None:
    init_db()


# ── 登入 ────────────────────────────────────────────────

class LoginIn(BaseModel):
    password: str


@app.post("/api/login")
def login(body: LoginIn, response: Response):
    if not check_password(body.password):
        raise HTTPException(status_code=401, detail="密碼錯誤")
    response.set_cookie(
        COOKIE_NAME, make_token(), max_age=MAX_AGE, httponly=True, samesite="lax",
        secure=os.environ.get("HERMES_COOKIE_SECURE", "1") == "1",
    )
    return {"ok": True}


@app.post("/api/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME)
    return {"ok": True}


@app.get("/api/me", dependencies=[Depends(require_login)])
def me():
    return {"ok": True}


# ── 客戶資料 ────────────────────────────────────────────

class BirthData(BaseModel):
    birth_local: str = Field(description="當地出生時間，例如 1990-05-15T14:30")
    tz: str = Field(description="IANA 時區、LMT 或 UTC±HH:MM")
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

    @field_validator("birth_local")
    @classmethod
    def _valid_time(cls, v: str) -> str:
        datetime.fromisoformat(v)
        return v

    @field_validator("tz")
    @classmethod
    def _valid_tz(cls, v: str) -> str:
        try:
            resolve_timezone(v, 0.0)
        except Exception as exc:
            raise ValueError(f"無法辨識的時區：{v}") from exc
        return v


class ClientIn(BirthData):
    name: str = Field(min_length=1, max_length=200)
    place: str = ""
    time_source: str = ""
    notes: str = ""
    tags: str = ""

    @field_validator("tags")
    @classmethod
    def _norm_tags(cls, v: str) -> str:
        parts = [t.strip() for t in re.split(r"[,，、\s]+", v) if t.strip()]
        return ", ".join(dict.fromkeys(parts))


class ClientOut(ClientIn):
    id: int
    sun_sign: int | None = None
    asc_sign: int | None = None
    next_followup: str | None = None  # 最近一個未完成的追蹤日


def _client_out(c: Client, with_signs: bool = False) -> ClientOut:
    out = ClientOut(
        id=c.id, name=c.name, birth_local=c.birth_local, tz=c.tz, latitude=c.latitude,
        longitude=c.longitude, place=c.place, time_source=c.time_source, notes=c.notes,
        tags=c.tags or "",
    )
    if with_signs:
        try:
            chart = compute_chart(c.birth_local, c.tz, c.latitude, c.longitude)
            out.sun_sign, out.asc_sign = chart.points["sun"].sign, chart.ascendant.sign
        except ValueError:
            pass
    return out


@app.get("/api/clients", dependencies=[Depends(require_login)])
def list_clients(q: str = "", db: Session = Depends(get_session)) -> list[ClientOut]:
    stmt = select(Client).order_by(Client.updated_at.desc())
    if q:
        stmt = stmt.where(or_(Client.name.contains(q), Client.place.contains(q), Client.notes.contains(q), Client.tags.contains(q)))
    followups = {r.client_id: _next_followup(json.loads(r.data)) for r in db.scalars(select(ClientSessions))}
    out = []
    for c in db.scalars(stmt):
        o = _client_out(c, with_signs=True)
        o.next_followup = followups.get(c.id)
        out.append(o)
    return out


def _next_followup(sessions: list) -> str | None:
    dates = [s.get("followup") for s in sessions if isinstance(s, dict) and s.get("followup") and not s.get("done")]
    return min(dates) if dates else None


@app.post("/api/clients", dependencies=[Depends(require_login)], status_code=201)
def create_client(body: ClientIn, db: Session = Depends(get_session)) -> ClientOut:
    c = Client(**body.model_dump())
    db.add(c)
    db.commit()
    return _client_out(c)


def _get(db: Session, client_id: int) -> Client:
    c = db.get(Client, client_id)
    if not c:
        raise HTTPException(status_code=404, detail="找不到這位客戶")
    return c


@app.get("/api/clients/{client_id}", dependencies=[Depends(require_login)])
def get_client(client_id: int, db: Session = Depends(get_session)) -> ClientOut:
    return _client_out(_get(db, client_id))


@app.put("/api/clients/{client_id}", dependencies=[Depends(require_login)])
def update_client(client_id: int, body: ClientIn, db: Session = Depends(get_session)) -> ClientOut:
    c = _get(db, client_id)
    for k, v in body.model_dump().items():
        setattr(c, k, v)
    db.commit()
    return _client_out(c)


@app.delete("/api/clients/{client_id}", dependencies=[Depends(require_login)])
def delete_client(client_id: int, db: Session = Depends(get_session)):
    db.delete(_get(db, client_id))
    for model in (Report, ClientSessions):
        r = db.get(model, client_id)
        if r:
            db.delete(r)
    db.commit()
    return {"ok": True}


# ── 報告 ────────────────────────────────────────────────

@app.get("/api/clients/{client_id}/report", dependencies=[Depends(require_login)])
def get_report(client_id: int, db: Session = Depends(get_session)):
    _get(db, client_id)
    r = db.get(Report, client_id)
    return json.loads(r.data) if r else None


@app.put("/api/clients/{client_id}/report", dependencies=[Depends(require_login)])
def save_report(client_id: int, body: dict, db: Session = Depends(get_session)):
    _get(db, client_id)
    body = {**body, "updated_at": datetime.now().astimezone().isoformat()}
    text = json.dumps(body, ensure_ascii=False)
    if len(text) > 2_000_000:
        raise HTTPException(status_code=413, detail="報告內容太大")
    r = db.get(Report, client_id)
    if r:
        r.data = text
    else:
        db.add(Report(client_id=client_id, data=text))
    db.commit()
    return body


# ── 解盤記錄 ──────────────────────────────────────────

@app.get("/api/clients/{client_id}/sessions", dependencies=[Depends(require_login)])
def get_sessions(client_id: int, db: Session = Depends(get_session)) -> list:
    _get(db, client_id)
    r = db.get(ClientSessions, client_id)
    return json.loads(r.data) if r else []


@app.put("/api/clients/{client_id}/sessions", dependencies=[Depends(require_login)])
def save_sessions(client_id: int, body: list[dict], db: Session = Depends(get_session)) -> list:
    _get(db, client_id)
    text = json.dumps(body, ensure_ascii=False)
    if len(text) > 2_000_000:
        raise HTTPException(status_code=413, detail="記錄太多")
    r = db.get(ClientSessions, client_id)
    if r:
        r.data = text
    else:
        db.add(ClientSessions(client_id=client_id, data=text))
    db.commit()
    return body


# ── 其他設定：評分配分、報告品牌 ──────────────────────────

SETTING_KEYS = {"score_weights", "brand"}


@app.get("/api/settings/{key}", dependencies=[Depends(require_login)])
def get_setting(key: str, db: Session = Depends(get_session)):
    if key not in SETTING_KEYS:
        raise HTTPException(status_code=404, detail="沒有這個設定")
    s = db.get(Setting, key)
    return json.loads(s.data) if s else None


@app.put("/api/settings/{key}", dependencies=[Depends(require_login)])
def save_setting(key: str, body: dict, db: Session = Depends(get_session)):
    if key not in SETTING_KEYS:
        raise HTTPException(status_code=404, detail="沒有這個設定")
    text = json.dumps(body, ensure_ascii=False)
    if len(text) > 3_000_000:
        raise HTTPException(status_code=413, detail="資料太大")
    s = db.get(Setting, key)
    if s:
        s.data = text
    else:
        db.add(Setting(key=key, data=text))
    db.commit()
    return body


# ── 解讀條目的修改 ──────────────────────────────────────

@app.get("/api/rules", dependencies=[Depends(require_login)])
def get_rule_edits(db: Session = Depends(get_session)):
    s = db.get(Setting, "rule_edits")
    return json.loads(s.data) if s else {}


@app.put("/api/rules", dependencies=[Depends(require_login)])
def save_rule_edits(body: dict, db: Session = Depends(get_session)):
    text = json.dumps(body, ensure_ascii=False)
    if len(text) > 5_000_000:
        raise HTTPException(status_code=413, detail="資料太大")
    s = db.get(Setting, "rule_edits")
    if s:
        s.data = text
    else:
        db.add(Setting(key="rule_edits", data=text))
    db.commit()
    return body


# ── 星盤 ────────────────────────────────────────────────

def _analysis(data: BirthData, on: date) -> dict:
    try:
        chart = compute_chart(data.birth_local, data.tz, data.latitude, data.longitude)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    result = chart.to_dict()
    result["timing"] = {
        "on": on.isoformat(),
        "profection": timing.profection(chart, on),
        "releasing": {
            lot: timing.zodiacal_releasing(chart, lot, until_age=100, on=on)
            for lot in ("fortune", "spirit")
        },
        "transits": compute_transits(chart, on),
    }
    return result


@app.get("/api/clients/{client_id}/chart", dependencies=[Depends(require_login)])
def client_chart(client_id: int, on: date | None = None, db: Session = Depends(get_session)):
    c = _get(db, client_id)
    data = BirthData(birth_local=c.birth_local, tz=c.tz, latitude=c.latitude, longitude=c.longitude)
    return _analysis(data, on or date.today())


@app.post("/api/chart", dependencies=[Depends(require_login)])
def preview_chart(body: BirthData, on: date | None = None):
    return _analysis(body, on or date.today())


@app.get("/api/timezones", dependencies=[Depends(require_login)])
def timezones() -> list[str]:
    return ["LMT"] + sorted(available_timezones())
