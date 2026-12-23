"""Ciphertext-only store for end-to-end encrypted journey sync.

The server never holds a key. It sees a random vault id, a hash of the vault
token, opaque ciphertext and a keyed action tag. The UNIQUE index on that tag
is what makes a second submission of the same step impossible across devices.
"""

from __future__ import annotations

from hashlib import sha256
from hmac import compare_digest
from pathlib import Path
import sqlite3
from threading import Lock

PAGE = 60  # keeps a full page under the web proxy response limit
MAX_EVENTS_PER_VAULT = 20_000

SCHEMA = """
CREATE TABLE IF NOT EXISTS vaults (
    vault_id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS vault_events (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    vault_id TEXT NOT NULL REFERENCES vaults(vault_id),
    event_id TEXT NOT NULL,
    ciphertext TEXT,
    action_tag TEXT,
    UNIQUE (vault_id, event_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_action ON vault_events (vault_id, action_tag) WHERE action_tag IS NOT NULL;
CREATE INDEX IF NOT EXISTS vault_events_page ON vault_events (vault_id, seq);
"""


class VaultDenied(Exception):
    pass


class VaultDeleted(Exception):
    pass


class VaultFull(Exception):
    pass


def _hash(token: str) -> str:
    # The token is 256 random bits, so a fast hash is enough; there is nothing to guess.
    return sha256(token.encode()).hexdigest()


class SyncStore:
    def __init__(self, path: str) -> None:
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = Lock()
        self._db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self._db.execute("PRAGMA foreign_keys = ON")
        self._db.execute("PRAGMA secure_delete = ON")
        self._db.executescript(SCHEMA)

    def close(self) -> None:
        self._db.close()

    def _open(self, vault_id: str, token: str) -> None:
        row = self._db.execute("SELECT token_hash, deleted FROM vaults WHERE vault_id = ?", (vault_id,)).fetchone()
        if row is None:
            self._db.execute("INSERT INTO vaults (vault_id, token_hash) VALUES (?, ?)", (vault_id, _hash(token)))
            return
        if not compare_digest(row[0], _hash(token)):
            raise VaultDenied
        if row[1]:
            raise VaultDeleted

    def sync(self, vault_id: str, token: str, since: int, events: list[dict]) -> dict:
        """Apply a batch atomically and return everything after `since`."""
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                self._open(vault_id, token)
                accepted, duplicates = [], []
                held = self._db.execute("SELECT COUNT(*) FROM vault_events WHERE vault_id = ?", (vault_id,)).fetchone()[0]
                if held + len(events) > MAX_EVENTS_PER_VAULT:
                    raise VaultFull
                for event in events:
                    known = self._db.execute("SELECT 1 FROM vault_events WHERE vault_id = ? AND event_id = ?", (vault_id, event["id"])).fetchone()
                    if known:
                        accepted.append(event["id"])  # a retry of a push whose reply was lost
                        continue
                    if event.get("action_tag"):
                        first = self._db.execute("SELECT event_id FROM vault_events WHERE vault_id = ? AND action_tag = ?", (vault_id, event["action_tag"])).fetchone()
                        if first:
                            duplicates.append({"id": event["id"], "existing_id": first[0]})
                            continue
                    self._db.execute("INSERT INTO vault_events (vault_id, event_id, ciphertext, action_tag) VALUES (?, ?, ?, ?)", (vault_id, event["id"], event["ciphertext"], event.get("action_tag")))
                    if event.get("erases"):
                        self._erase(vault_id, event["erases"])
                    accepted.append(event["id"])
                rows = self._db.execute("SELECT seq, event_id, ciphertext FROM vault_events WHERE vault_id = ? AND seq > ? ORDER BY seq LIMIT ?", (vault_id, since, PAGE + 1)).fetchall()
                self._db.execute("COMMIT")
            except BaseException:
                self._db.execute("ROLLBACK")
                raise
        more, rows = len(rows) > PAGE, rows[:PAGE]
        return {
            "accepted": accepted,
            "duplicates": duplicates,
            "events": [{"id": r[1], "erased": True} if r[2] is None else {"id": r[1], "ciphertext": r[2]} for r in rows],
            "cursor": rows[-1][0] if rows else since,
            "more": more,
        }

    def _erase(self, vault_id: str, event_id: str) -> None:
        # Replace the row, so devices that already passed it receive the tombstone too.
        self._db.execute("DELETE FROM vault_events WHERE vault_id = ? AND event_id = ?", (vault_id, event_id))
        self._db.execute("INSERT INTO vault_events (vault_id, event_id) VALUES (?, ?)", (vault_id, event_id))

    def delete(self, vault_id: str, token: str) -> None:
        """Remove all ciphertext. A tombstone stops an offline device from re-creating the vault."""
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                try:
                    self._open(vault_id, token)
                except VaultDeleted:
                    pass
                self._db.execute("DELETE FROM vault_events WHERE vault_id = ?", (vault_id,))
                self._db.execute("UPDATE vaults SET deleted = 1 WHERE vault_id = ?", (vault_id,))
                self._db.execute("COMMIT")
            except BaseException:
                self._db.execute("ROLLBACK")
                raise
