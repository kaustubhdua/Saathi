from __future__ import annotations

import importlib.util
import json
from pathlib import Path

from fastapi.testclient import TestClient

import app.main as main

REPO_ROOT = Path(__file__).resolve().parents[2]
EXPORT_SCRIPT = REPO_ROOT / "scripts" / "export_openapi.py"
SNAPSHOT_PATH = REPO_ROOT / "docs" / "openapi.json"


def _load_export_module():
    spec = importlib.util.spec_from_file_location("export_openapi", EXPORT_SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_openapi_schema_generation_is_reproducible_and_excludes_internal_routes():
    exporter = _load_export_module()
    first = exporter.serialize_schema(exporter.build_openapi_schema())
    second = exporter.serialize_schema(exporter.build_openapi_schema())
    assert first == second

    schema = json.loads(first)
    assert schema["info"]["title"] == "Saathi API"
    assert "/internal/hosted-demo-rate-limit" not in schema["paths"]
    assert "/health" in schema["paths"]
    assert "/api/v1/agent" in schema["paths"]
    assert "/api/v1/conversation" in schema["paths"]
    assert "/api/v1/voice/turn" in schema["paths"]
    assert "/api/v1/schemes" in schema["paths"]


def test_openapi_diff_reports_operation_path_schema_and_root_changes():
    exporter = _load_export_module()
    base = {
        "openapi": "3.1.0",
        "info": {"title": "Saathi API", "version": "0.7.0"},
        "security": [{"ApiKey": []}],
        "paths": {
            "/health": {"get": {"summary": "health"}},
            "/api/v1/old": {"get": {"summary": "old"}},
            "/api/v1/items": {
                "parameters": [{"name": "x-test", "in": "header", "required": False}],
                "get": {"summary": "list"},
                "post": {
                    "summary": "create",
                    "responses": {
                        "200": {
                            "content": {
                                "application/json": {
                                    "schema": {"$ref": "#/components/schemas/Outer"}
                                }
                            }
                        }
                    },
                },
            },
        },
        "components": {
            "schemas": {
                "Outer": {
                    "type": "object",
                    "properties": {"inner": {"$ref": "#/components/schemas/Inner"}},
                },
                "Inner": {"type": "object", "properties": {"id": {"type": "string"}}},
            },
            "securitySchemes": {"ApiKey": {"type": "apiKey", "in": "header", "name": "X-API-Key"}},
        },
    }
    updated = {
        "openapi": "3.1.0",
        "info": {"title": "Saathi API", "version": "0.7.0"},
        "security": [{"BearerAuth": []}],
        "servers": [{"url": "https://api.example.test"}],
        "paths": {
            "/health": {"get": {"summary": "health changed"}},
            "/api/v1/new": {"post": {"summary": "new"}},
            "/api/v1/items": {
                "parameters": [{"name": "x-test", "in": "header", "required": True}],
                "get": {"summary": "list"},
                "post": {
                    "summary": "create",
                    "responses": {
                        "200": {
                            "content": {
                                "application/json": {
                                    "schema": {"$ref": "#/components/schemas/Outer"}
                                }
                            }
                        }
                    },
                },
            },
        },
        "components": {
            "schemas": {
                "Outer": {
                    "type": "object",
                    "properties": {"inner": {"$ref": "#/components/schemas/Inner"}},
                },
                "Inner": {"type": "object", "properties": {"id": {"type": "integer"}}},
                "Added": {"type": "object"},
            },
            "securitySchemes": {"ApiKey": {"type": "apiKey", "in": "header", "name": "X-API-Key"}},
        },
    }

    diff = exporter.diff_openapi_schemas(base, updated)
    assert diff["added_endpoints"] == ["POST /api/v1/new"]
    assert diff["removed_endpoints"] == ["GET /api/v1/old"]
    assert diff["changed_paths"] == ["/api/v1/items"]
    assert "GET /health" in diff["changed_endpoints"]
    assert "GET /api/v1/items" in diff["changed_endpoints"]
    assert "POST /api/v1/items" in diff["changed_endpoints"]
    assert diff["changed_schemas"] == ["Inner"]
    assert diff["added_schemas"] == ["Added"]
    # Transitive reference: Inner -> Outer -> POST /api/v1/items
    assert diff["schema_affected_endpoints"] == ["POST /api/v1/items"]
    assert "/security" in diff["other_changes"]
    assert "/servers" in diff["other_changes"]

    report = exporter.format_diff_report(diff)
    assert "POST /api/v1/new" in report
    assert "GET /api/v1/old" in report
    assert "POST /api/v1/items" in report
    assert "/security" in report
    assert "/servers" in report


def test_openapi_check_distinguishes_formatting_only_from_semantic_drift(tmp_path, capsys):
    exporter = _load_export_module()
    actual = exporter.build_openapi_schema()

    # Formatting-only difference (same parsed JSON, compact indentation).
    compact_path = tmp_path / "compact.json"
    compact_path.write_text(json.dumps(actual), encoding="utf-8")
    exit_code = exporter.main(["--check", "--output", str(compact_path)])
    assert exit_code == 1
    compact_err = capsys.readouterr().err
    assert "formatting differs" in compact_err

    # Semantic difference outside paths (e.g., root security section).
    semantic = json.loads(exporter.serialize_schema(actual))
    semantic["security"] = [{"ApiKey": []}]
    semantic_path = tmp_path / "semantic.json"
    semantic_path.write_text(exporter.serialize_schema(semantic), encoding="utf-8")
    exit_code = exporter.main(["--check", "--output", str(semantic_path)])
    assert exit_code == 1
    semantic_err = capsys.readouterr().err
    assert "formatting differs" not in semantic_err.lower()
    assert "/security" in semantic_err
    assert "POST /api/v1/agent" in semantic_err
    assert "GET /health" in semantic_err


def test_openapi_diff_maps_root_security_servers_and_security_schemes_to_endpoints():
    exporter = _load_export_module()
    base = {
        "openapi": "3.1.0",
        "info": {"title": "Saathi API", "version": "0.7.0"},
        "security": [{"ApiKey": []}],
        "servers": [{"url": "https://old.example.test"}],
        "paths": {
            "/inherited": {
                "get": {"summary": "inherits root security and servers"},
            },
            "/overridden": {
                "servers": [{"url": "https://custom.example.test"}],
                "get": {"summary": "overrides both", "security": [{"CustomAuth": []}]},
            },
            "/uses-param": {
                "get": {
                    "summary": "uses shared parameter",
                    "parameters": [{"$ref": "#/components/parameters/Locale"}],
                    "security": [],
                    "servers": [{"url": "https://custom.example.test"}],
                }
            },
        },
        "components": {
            "securitySchemes": {
                "ApiKey": {"type": "apiKey", "in": "header", "name": "X-API-Key"},
                "CustomAuth": {"type": "http", "scheme": "bearer"},
            },
            "parameters": {
                "Locale": {"name": "lang", "in": "query", "schema": {"type": "string"}},
            },
        },
    }
    updated = json.loads(json.dumps(base))
    updated["servers"] = [{"url": "https://new.example.test"}]
    updated["components"]["securitySchemes"]["CustomAuth"]["bearerFormat"] = "JWT"
    updated["components"]["parameters"]["Locale"]["required"] = True

    diff = exporter.diff_openapi_schemas(base, updated)
    # Root servers change affects only /inherited (not overridden paths/ops).
    assert diff["shared_affected_endpoints"] == ["GET /inherited"]
    # securitySchemes.CustomAuth and parameters.Locale affect /overridden and /uses-param.
    assert diff["schema_affected_endpoints"] == ["GET /overridden", "GET /uses-param"]
    assert set(diff["changed_endpoints"]) == {"GET /inherited", "GET /overridden", "GET /uses-param"}
    assert "/servers" in diff["other_changes"]
    assert "/components/securitySchemes/CustomAuth/bearerFormat" in diff["other_changes"]
    assert "/components/parameters/Locale/required" in diff["other_changes"]

    report = exporter.format_diff_report(diff)
    assert "GET /inherited" in report
    assert "GET /overridden" in report
    assert "GET /uses-param" in report


def test_openapi_contract_documents_applicable_error_responses():
    exporter = _load_export_module()
    schema = exporter.build_openapi_schema()
    paths = schema["paths"]

    assert "ErrorResponse" in schema["components"]["schemas"]
    assert schema["components"]["schemas"]["ErrorResponse"]["properties"]["detail"]["type"] == "string"

    # Health endpoint does not claim auth/rate-limit/provider error codes.
    health_codes = set(paths["/health"]["get"]["responses"].keys())
    assert health_codes == {"200"}

    # Assistant endpoint documents auth, forbidden, validation, rate-limit, and config errors.
    agent_responses = paths["/api/v1/agent"]["post"]["responses"]
    assert {"200", "401", "403", "422", "429", "503"} <= set(agent_responses.keys())
    assert (
        agent_responses["429"]["content"]["application/json"]["schema"]["$ref"]
        == "#/components/schemas/ErrorResponse"
    )

    # Voice turn documents upload validation and provider errors.
    voice_responses = paths["/api/v1/voice/turn"]["post"]["responses"]
    voice_codes = set(voice_responses.keys())
    assert {"200", "401", "403", "413", "415", "422", "429", "502", "503"} <= voice_codes
    voice_422_one_of = voice_responses["422"]["content"]["application/json"]["schema"]["oneOf"]
    assert {item["$ref"] for item in voice_422_one_of} == {
        "#/components/schemas/HTTPValidationError",
        "#/components/schemas/ErrorResponse",
    }

    # Outbound calls documents consent/auth/provider errors and not unrelated 429.
    calls_responses = paths["/api/v1/calls"]["post"]["responses"]
    calls_codes = set(calls_responses.keys())
    assert {"200", "400", "401", "403", "422", "502", "503"} <= calls_codes
    assert "429" not in calls_codes
    calls_422_one_of = calls_responses["422"]["content"]["application/json"]["schema"]["oneOf"]
    assert {item["$ref"] for item in calls_422_one_of} == {
        "#/components/schemas/HTTPValidationError",
        "#/components/schemas/ErrorResponse",
    }

    # Webhook documents raw-body signature verification errors.
    webhook_codes = set(paths["/api/v1/webhooks/telephony"]["post"]["responses"].keys())
    assert {"200", "400", "401", "415", "422", "503"} <= webhook_codes


def test_runtime_422_examples_match_both_validation_and_error_envelopes(monkeypatch):
    monkeypatch.setattr(main.settings, "demo_mode", True)
    monkeypatch.setattr(main.settings, "app_env", "development")
    client = TestClient(main.app)

    # FastAPI validation error -> detail is a list of error objects (HTTPValidationError).
    pydantic_422 = client.post("/api/v1/calls", json={"consent": True})
    assert pydantic_422.status_code == 422
    assert isinstance(pydantic_422.json()["detail"], list)
    assert pydantic_422.json()["detail"]

    # Explicit HTTPException -> detail is a string (ErrorResponse).
    explicit_422 = client.post("/api/v1/calls", json={"to": "abcdefgh", "consent": True})
    assert explicit_422.status_code == 422
    assert explicit_422.json() == {"detail": "invalid_phone_number"}
    assert isinstance(explicit_422.json()["detail"], str)


def test_representative_success_and_error_envelopes(monkeypatch):
    monkeypatch.setattr(main.settings, "demo_mode", True)
    monkeypatch.setattr(main.settings, "app_env", "development")
    monkeypatch.delenv("SAATHI_HOUSEHOLD_FEATURES_ENABLED", raising=False)
    client = TestClient(main.app)

    health = client.get("/health")
    assert health.status_code == 200
    assert health.headers.get("x-correlation-id")
    assert health.json()["status"] == "ok"

    ready = client.get("/health/ready")
    assert ready.status_code == 200
    assert "provider_contracts" in ready.json()
    assert "missing_requirements" in ready.json()

    # Pydantic validation envelope (422)
    invalid_agent = client.post("/api/v1/agent", json={"message": ""})
    assert invalid_agent.status_code == 422
    assert isinstance(invalid_agent.json().get("detail"), list)

    # Not-found envelope (404)
    missing_scheme = client.get("/api/v1/schemes/does-not-exist")
    assert missing_scheme.status_code == 404
    assert missing_scheme.json() == {"detail": "scheme_not_found"}

    # Feature-flag disabled envelope (503)
    disabled_consent = client.get("/api/v1/household/consent")
    assert disabled_consent.status_code == 503
    assert disabled_consent.json() == {"detail": "household_features_disabled"}

    # Explicit consent validation envelope (400)
    missing_consent_call = client.post("/api/v1/calls", json={"to": "+911234567890", "consent": False})
    assert missing_consent_call.status_code == 400
    assert missing_consent_call.json() == {"detail": "explicit_outbound_call_consent_required"}

    # Rate-limit envelope (429)
    monkeypatch.setattr(main.limiter, "allow", lambda _key: False)
    limited = client.post("/api/v1/agent", json={"message": "नमस्ते", "language": "hi"})
    assert limited.status_code == 429
    assert limited.json() == {"detail": "rate_limited"}


def test_committed_openapi_snapshot_matches_app():
    assert SNAPSHOT_PATH.exists(), (
        f"Missing required OpenAPI contract artifact: {SNAPSHOT_PATH}. "
        "Run `python scripts/export_openapi.py` to generate it."
    )
    exporter = _load_export_module()
    expected = SNAPSHOT_PATH.read_text(encoding="utf-8")
    actual = exporter.serialize_schema(exporter.build_openapi_schema())
    assert expected == actual
