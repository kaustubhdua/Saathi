import sqlite3

from fastapi.testclient import TestClient
import pytest

from app import main
from app.sync_store import SyncStore

VAULT, TOKEN = "a" * 32, "b" * 64
CT = "AAAAAAAAAAAAAAAA." + "Q" * 40
ids = [f"00000000-0000-4000-8000-{n:012d}" for n in range(100)]


def ev(n, **extra):
    return {"id": ids[n], "ciphertext": CT, **extra}


@pytest.fixture
def client(monkeypatch, tmp_path):
    store = SyncStore(str(tmp_path / "s.sqlite3"))
    monkeypatch.setattr(main, "_sync_store", store)
    monkeypatch.setattr(main, "sync_limiter", main.InMemoryRateLimiter(limit=1000))
    yield TestClient(main.app)
    store.close()


def push(client, events, since=0, token=TOKEN, vault=VAULT):
    return client.post("/api/v1/journey/sync", json={"vault_id": vault, "since": since, "events": events}, headers={"X-Saathi-Vault-Token": token})


def test_round_trip_and_cursor(client):
    first = push(client, [ev(0), ev(1)]).json()
    assert first["accepted"] == ids[:2] and [e["id"] for e in first["events"]] == ids[:2]
    assert push(client, [], since=first["cursor"]).json()["events"] == []


def test_retry_after_lost_reply_is_a_no_op(client):
    push(client, [ev(0)])
    again = push(client, [ev(0)]).json()
    assert again["accepted"] == [ids[0]] and len(again["events"]) == 1


def test_second_submission_with_same_action_tag_is_refused(client):
    push(client, [ev(0, action_tag="c" * 64)])
    second = push(client, [ev(1, action_tag="c" * 64)]).json()
    assert second["accepted"] == [] and second["duplicates"] == [{"id": ids[1], "existing_id": ids[0]}]
    assert push(client, [ev(1, action_tag="c" * 64)], vault="d" * 32).json()["accepted"] == [ids[1]]


def test_wrong_token_is_denied_and_changes_nothing(client):
    push(client, [ev(0)])
    assert push(client, [ev(1)], token="e" * 64).status_code == 403
    assert len(push(client, []).json()["events"]) == 1


def test_erase_removes_ciphertext_and_reaches_devices_past_it(client):
    cursor = push(client, [ev(0, action_tag="c" * 64)]).json()["cursor"]
    push(client, [ev(1, erases=ids[0])])
    later = push(client, [], since=cursor).json()["events"]
    assert {"id": ids[0], "erased": True} in later
    # The step can be recorded again once its record is erased.
    assert push(client, [ev(2, action_tag="c" * 64)]).json()["duplicates"] == []


def test_deleted_vault_cannot_be_recreated_by_an_offline_device(client):
    push(client, [ev(0)])
    assert client.post("/api/v1/journey/delete", json={"vault_id": VAULT}, headers={"X-Saathi-Vault-Token": TOKEN}).status_code == 200
    assert push(client, [ev(0)]).status_code == 410


def test_plain_text_and_unknown_fields_are_rejected(client):
    assert push(client, [{"id": ids[0], "ciphertext": "Ram Singh, age 65, applied for pension"}]).status_code == 422
    assert push(client, [ev(0, text="hello")]).status_code == 422
    assert push(client, [ev(0)], token="short").status_code == 401


def test_pages_are_bounded(client):
    push(client, [ev(n) for n in range(50)])
    page = push(client, [ev(n) for n in range(50, 90)]).json()
    assert page["more"] and len(page["events"]) == 60
    assert len(push(client, [], since=page["cursor"]).json()["events"]) == 30


def test_token_is_stored_only_as_a_hash(tmp_path):
    path = tmp_path / "x.sqlite3"
    store = SyncStore(str(path))
    store.sync(VAULT, TOKEN, 0, [ev(0)])
    store.close()
    assert TOKEN not in "\n".join(sqlite3.connect(path).iterdump())


def test_assist_rejects_labels_outside_the_closed_list(monkeypatch):
    import asyncio
    import httpx
    from app import intent_assist

    def reply(content):
        transport = httpx.MockTransport(lambda _: httpx.Response(200, json={"message": {"content": content}}))
        real = httpx.AsyncClient
        monkeypatch.setattr(intent_assist.httpx, "AsyncClient", lambda **k: real(transport=transport))
        try:
            return asyncio.run(intent_assist.classify("x", base_url="http://m", model="m", timeout=1))
        finally:
            monkeypatch.undo()

    assert reply('{"goal":"pm_kisan","symptom":"payment_missing"}') == {"goal": "pm_kisan", "symptom": "payment_missing", "person": None}
    assert reply('{"goal":"ration_card","symptom":"unclear","person":"mother"}') == {"goal": "ration_card", "symptom": None, "person": "mother"}
    for bad in ('{"goal":"pay_a_bribe","symptom":"unclear"}', "not json", "[]", '{"goal":"pm_kisan","symptom":"unclear","person":"the_minister"}'):
        with pytest.raises(intent_assist.AssistUnavailable):
            reply(bad)
