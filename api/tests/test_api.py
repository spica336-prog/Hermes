import os

os.environ.setdefault("HERMES_PASSWORD", "test-pass")
os.environ.setdefault("HERMES_SECRET", "test-secret")
os.environ["DATABASE_URL"] = "sqlite:///./test_hermes.db"
os.environ["HERMES_COOKIE_SECURE"] = "0"

import pytest
from fastapi.testclient import TestClient

from hermes_api.db import Base, engine
from hermes_api.main import app

SAMPLE = {
    "name": "範例客戶", "birth_local": "1990-05-15T14:30", "tz": "Asia/Taipei",
    "latitude": 25.033, "longitude": 121.5654, "place": "台北", "time_source": "出生證明", "notes": "",
}


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with TestClient(app) as c:
        yield c


def login(c):
    assert c.post("/api/login", json={"password": "test-pass"}).status_code == 200


def test_requires_login(client):
    assert client.get("/api/clients").status_code == 401
    assert client.post("/api/login", json={"password": "wrong"}).status_code == 401


def test_client_crud_and_chart(client):
    login(client)
    created = client.post("/api/clients", json=SAMPLE).json()
    listed = client.get("/api/clients").json()
    assert listed[0]["id"] == created["id"] and listed[0]["sun_sign"] == 1 and listed[0]["asc_sign"] == 6
    assert client.get("/api/clients", params={"q": "台北"}).json()
    assert client.get("/api/clients", params={"q": "高雄"}).json() == []

    chart = client.get(f"/api/clients/{created['id']}/chart", params={"on": "2026-12-03"}).json()
    assert chart["is_day"] and chart["ascendant"]["sign"] == 6
    assert chart["timing"]["profection"]["lord_of_year"] == "venus"
    assert chart["timing"]["releasing"]["spirit"]["current"]["level1"]["sign"] == 11
    assert "jupiter" in chart["dignities"] and "sun-moon" in chart["relations"]["pairs"]

    updated = client.put(f"/api/clients/{created['id']}", json={**SAMPLE, "name": "改名"}).json()
    assert updated["name"] == "改名"
    assert client.delete(f"/api/clients/{created['id']}").status_code == 200
    assert client.get(f"/api/clients/{created['id']}").status_code == 404


def test_validation(client):
    login(client)
    assert client.post("/api/clients", json={**SAMPLE, "tz": "Mars/Base"}).status_code == 422
    assert client.post("/api/clients", json={**SAMPLE, "birth_local": "昨天"}).status_code == 422
    r = client.post("/api/chart", json={**SAMPLE, "birth_local": "1800-01-01T12:00"})
    assert r.status_code == 422 and "星曆" in r.json()["detail"]


def test_report_roundtrip(client):
    login(client)
    cid = client.post("/api/clients", json=SAMPLE).json()["id"]
    assert client.get(f"/api/clients/{cid}/report").json() is None
    doc = {"on": "2026-12-04", "mode": "client", "chapters": ["cover", "closing"], "topics": ["love"],
           "overrides": {"gifts": "## 改寫\n\n內容"}, "closing": "祝福你", "astrologer": "Acon"}
    saved = client.put(f"/api/clients/{cid}/report", json=doc).json()
    assert saved["closing"] == "祝福你" and "updated_at" in saved
    assert client.get(f"/api/clients/{cid}/report").json()["overrides"]["gifts"].startswith("## 改寫")
    client.delete(f"/api/clients/{cid}")
    assert client.get(f"/api/clients/{cid}/report").status_code == 404


def test_rule_edits(client):
    login(client)
    assert client.get("/api/rules").json() == {}
    edits = {"asc.sign.0": {"client": "改寫", "status": "reviewed", "updated_at": "2026-12-04T12:00:00Z"}}
    assert client.put("/api/rules", json=edits).json() == edits
    assert client.get("/api/rules").json()["asc.sign.0"]["status"] == "reviewed"


def test_sessions_and_followup(client):
    login(client)
    cid = client.post("/api/clients", json=SAMPLE).json()["id"]
    assert client.get(f"/api/clients/{cid}/sessions").json() == []
    notes = [
        {"id": "a", "date": "2026-12-04", "title": "第一次解盤", "notes": "談事業", "followup": "2027-03-01"},
        {"id": "b", "date": "2026-10-01", "title": "試解", "notes": "", "followup": "2026-11-01", "done": True},
    ]
    assert len(client.put(f"/api/clients/{cid}/sessions", json=notes).json()) == 2
    assert client.get("/api/clients").json()[0]["next_followup"] == "2027-03-01"


def test_settings(client):
    login(client)
    assert client.get("/api/settings/score_weights").json() is None
    assert client.put("/api/settings/score_weights", json={"domicile": 6}).json() == {"domicile": 6}
    assert client.get("/api/settings/score_weights").json()["domicile"] == 6
    assert client.get("/api/settings/other").status_code == 404
