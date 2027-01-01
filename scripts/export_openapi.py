"""Export and drift-check the Saathi FastAPI OpenAPI contract.

Usage:
  python scripts/export_openapi.py          # regenerate docs/openapi.json
  python scripts/export_openapi.py --check  # fail on contract drift and list affected endpoints
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict, deque
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
DEFAULT_OUTPUT = REPO_ROOT / "docs" / "openapi.json"
HTTP_METHODS = {"get", "put", "post", "delete", "options", "head", "patch", "trace"}
COMPONENTS_REF_PREFIX = "#/components/"


def build_openapi_schema() -> dict[str, Any]:
    """Build the OpenAPI schema directly from the FastAPI application."""
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))
    from app.main import app  # noqa: PLC0415

    return app.openapi()


def serialize_schema(schema: dict[str, Any]) -> str:
    """Serialize an OpenAPI schema deterministically for reproducible diffs."""
    return json.dumps(schema, indent=2, sort_keys=True, ensure_ascii=False) + "\n"


def _escape_json_pointer(segment: str) -> str:
    return segment.replace("~", "~0").replace("/", "~1")


def _join_pointer(base: str, segment: str) -> str:
    escaped = _escape_json_pointer(segment)
    return f"{base}/{escaped}" if base else f"/{escaped}"


def _operations(schema: dict[str, Any]) -> dict[str, Any]:
    ops: dict[str, Any] = {}
    paths = schema.get("paths", {})
    if not isinstance(paths, dict):
        return ops
    for path, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue
        for method, operation in path_item.items():
            if method.lower() in HTTP_METHODS:
                ops[f"{method.upper()} {path}"] = operation
    return ops


def _path_level_fields(path_item: Any) -> dict[str, Any]:
    if not isinstance(path_item, dict):
        return {}
    return {k: v for k, v in path_item.items() if k.lower() not in HTTP_METHODS}


def _collect_component_refs(node: Any, out: set[tuple[str, str]]) -> None:
    """Collect (section, name) pairs for all #/components/<section>/<name> references."""
    if isinstance(node, dict):
        ref = node.get("$ref")
        if isinstance(ref, str) and ref.startswith(COMPONENTS_REF_PREFIX):
            parts = ref[len(COMPONENTS_REF_PREFIX):].split("/")
            if len(parts) >= 2:
                out.add((parts[0], parts[1]))
        for value in node.values():
            _collect_component_refs(value, out)
    elif isinstance(node, list):
        for item in node:
            _collect_component_refs(item, out)


def _security_scheme_names(security_list: Any) -> set[str]:
    names: set[str] = set()
    if not isinstance(security_list, list):
        return names
    for requirement in security_list:
        if isinstance(requirement, dict):
            names.update(str(k) for k in requirement.keys())
    return names


def _expand_affected_components(
    changed_components: set[tuple[str, str]],
    *documents: dict[str, Any],
) -> set[tuple[str, str]]:
    """Expand changed components to include any components that transitively reference them."""
    reverse_deps: dict[tuple[str, str], set[tuple[str, str]]] = defaultdict(set)
    for doc in documents:
        components = doc.get("components", {})
        if not isinstance(components, dict):
            continue
        for section, section_map in components.items():
            if not isinstance(section_map, dict):
                continue
            for name, definition in section_map.items():
                refs: set[tuple[str, str]] = set()
                _collect_component_refs(definition, refs)
                for target in refs:
                    reverse_deps[target].add((section, name))

    affected = set(changed_components)
    queue = deque(changed_components)
    while queue:
        current = queue.popleft()
        for parent in reverse_deps.get(current, ()):
            if parent not in affected:
                affected.add(parent)
                queue.append(parent)
    return affected


def _endpoints_referencing_components(
    schema: dict[str, Any],
    target_components: set[tuple[str, str]],
    target_security_schemes: set[str],
) -> set[str]:
    if not target_components and not target_security_schemes:
        return set()
    affected: set[str] = set()
    root_sec_names = _security_scheme_names(schema.get("security"))
    paths = schema.get("paths", {})
    if not isinstance(paths, dict):
        return affected
    for path, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue
        path_refs: set[tuple[str, str]] = set()
        _collect_component_refs(_path_level_fields(path_item), path_refs)
        path_hit = bool(path_refs & target_components)
        for method, operation in path_item.items():
            if method.lower() not in HTTP_METHODS:
                continue
            op_refs: set[tuple[str, str]] = set()
            _collect_component_refs(operation, op_refs)
            op_sec_names = (
                _security_scheme_names(operation.get("security"))
                if isinstance(operation, dict) and "security" in operation
                else root_sec_names
            )
            if path_hit or (op_refs & target_components) or (op_sec_names & target_security_schemes):
                affected.add(f"{method.upper()} {path}")
    return affected


def _endpoints_inheriting_root_security(schema: dict[str, Any]) -> set[str]:
    affected: set[str] = set()
    paths = schema.get("paths", {})
    if not isinstance(paths, dict):
        return affected
    for path, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue
        for method, operation in path_item.items():
            if method.lower() not in HTTP_METHODS:
                continue
            if not (isinstance(operation, dict) and "security" in operation):
                affected.add(f"{method.upper()} {path}")
    return affected


def _endpoints_inheriting_root_servers(schema: dict[str, Any]) -> set[str]:
    affected: set[str] = set()
    paths = schema.get("paths", {})
    if not isinstance(paths, dict):
        return affected
    for path, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue
        if "servers" in path_item:
            continue
        for method, operation in path_item.items():
            if method.lower() not in HTTP_METHODS:
                continue
            if not (isinstance(operation, dict) and "servers" in operation):
                affected.add(f"{method.upper()} {path}")
    return affected


def _collect_other_changed_pointers(expected: Any, actual: Any, pointer: str, out: list[str]) -> None:
    if expected == actual:
        return
    if isinstance(expected, dict) and isinstance(actual, dict):
        keys = sorted(set(expected.keys()) | set(actual.keys()))
        for key in keys:
            child_pointer = _join_pointer(pointer, str(key))
            if key not in expected or key not in actual:
                out.append(child_pointer)
            else:
                _collect_other_changed_pointers(expected[key], actual[key], child_pointer, out)
        return
    out.append(pointer or "/")


def _changed_component_entries(
    expected: dict[str, Any],
    actual: dict[str, Any],
) -> tuple[set[tuple[str, str]], list[str], list[str], list[str]]:
    """Return (changed_or_removed_refs, added_schemas, removed_schemas, changed_schemas)."""
    exp_comp = expected.get("components", {}) if isinstance(expected.get("components"), dict) else {}
    act_comp = actual.get("components", {}) if isinstance(actual.get("components"), dict) else {}

    exp_schemas = exp_comp.get("schemas", {}) if isinstance(exp_comp.get("schemas"), dict) else {}
    act_schemas = act_comp.get("schemas", {}) if isinstance(act_comp.get("schemas"), dict) else {}
    added_schemas = sorted(act_schemas.keys() - exp_schemas.keys())
    removed_schemas = sorted(exp_schemas.keys() - act_schemas.keys())
    changed_schemas = sorted(
        key for key in (exp_schemas.keys() & act_schemas.keys()) if exp_schemas[key] != act_schemas[key]
    )

    changed_refs: set[tuple[str, str]] = set()
    for section in set(exp_comp.keys()) | set(act_comp.keys()):
        exp_sec = exp_comp.get(section)
        act_sec = act_comp.get(section)
        if not isinstance(exp_sec, dict) or not isinstance(act_sec, dict):
            continue
        for name in exp_sec.keys():
            if name not in act_sec or exp_sec[name] != act_sec[name]:
                changed_refs.add((section, name))

    return changed_refs, added_schemas, removed_schemas, changed_schemas


def diff_openapi_schemas(expected: dict[str, Any], actual: dict[str, Any]) -> dict[str, list[str]]:
    """Summarize added, removed, and changed endpoints, components, and other OpenAPI sections."""
    expected_ops = _operations(expected)
    actual_ops = _operations(actual)
    common_ops = expected_ops.keys() & actual_ops.keys()
    expected_paths = expected.get("paths", {}) if isinstance(expected.get("paths"), dict) else {}
    actual_paths = actual.get("paths", {}) if isinstance(actual.get("paths"), dict) else {}

    added_endpoints = sorted(actual_ops.keys() - expected_ops.keys())
    removed_endpoints = sorted(expected_ops.keys() - actual_ops.keys())

    changed_endpoints: set[str] = {
        key for key in common_ops if expected_ops[key] != actual_ops[key]
    }

    # Any path-level change (parameters, servers, summary, description, etc.) affects all operations on that path.
    changed_paths: list[str] = []
    for path in sorted(set(expected_paths.keys()) & set(actual_paths.keys())):
        if _path_level_fields(expected_paths[path]) != _path_level_fields(actual_paths[path]):
            changed_paths.append(path)
            for key in common_ops:
                if key.split(" ", 1)[1] == path:
                    changed_endpoints.add(key)

    changed_refs, added_schemas, removed_schemas, changed_schemas = _changed_component_entries(expected, actual)

    # Expand transitive references across all components/* sections.
    impacted_components = _expand_affected_components(changed_refs, expected, actual)
    changed_security_schemes = {
        name for section, name in impacted_components if section == "securitySchemes"
    }
    schema_affected_endpoints = (
        _endpoints_referencing_components(expected, impacted_components, changed_security_schemes)
        | _endpoints_referencing_components(actual, impacted_components, changed_security_schemes)
    ) & common_ops
    changed_endpoints |= schema_affected_endpoints

    # Root-level security and servers affect every operation that does not override them.
    shared_affected_endpoints: set[str] = set()
    if expected.get("security") != actual.get("security"):
        shared_affected_endpoints |= (
            _endpoints_inheriting_root_security(expected) | _endpoints_inheriting_root_security(actual)
        ) & common_ops
    if expected.get("servers") != actual.get("servers"):
        shared_affected_endpoints |= (
            _endpoints_inheriting_root_servers(expected) | _endpoints_inheriting_root_servers(actual)
        ) & common_ops
    changed_endpoints |= shared_affected_endpoints

    # Report any other changed top-level or non-schema component sections by JSON Pointer.
    other_changes: list[str] = []
    for key in sorted(set(expected.keys()) | set(actual.keys())):
        if key == "paths":
            continue
        if key == "components":
            exp_comp = expected.get("components")
            act_comp = actual.get("components")
            if isinstance(exp_comp, dict) and isinstance(act_comp, dict):
                for comp_key in sorted(set(exp_comp.keys()) | set(act_comp.keys())):
                    if comp_key == "schemas":
                        continue
                    ptr = _join_pointer("/components", str(comp_key))
                    if comp_key not in exp_comp or comp_key not in act_comp:
                        other_changes.append(ptr)
                    else:
                        _collect_other_changed_pointers(exp_comp[comp_key], act_comp[comp_key], ptr, other_changes)
            elif exp_comp != act_comp:
                other_changes.append("/components")
            continue
        ptr = _join_pointer("", str(key))
        if key not in expected or key not in actual:
            other_changes.append(ptr)
        else:
            _collect_other_changed_pointers(expected[key], actual[key], ptr, other_changes)

    return {
        "added_endpoints": added_endpoints,
        "removed_endpoints": removed_endpoints,
        "changed_endpoints": sorted(changed_endpoints),
        "changed_paths": changed_paths,
        "schema_affected_endpoints": sorted(schema_affected_endpoints),
        "shared_affected_endpoints": sorted(shared_affected_endpoints),
        "added_schemas": added_schemas,
        "removed_schemas": removed_schemas,
        "changed_schemas": changed_schemas,
        "other_changes": sorted(other_changes),
    }


def format_diff_report(diff: dict[str, list[str]]) -> str:
    """Format a concise human-readable report of OpenAPI contract changes."""
    labels = (
        ("added_endpoints", "Added endpoints"),
        ("removed_endpoints", "Removed endpoints"),
        ("changed_endpoints", "Changed endpoints"),
        ("changed_paths", "Changed path-level definitions"),
        ("schema_affected_endpoints", "Endpoints affected by component changes"),
        ("shared_affected_endpoints", "Endpoints affected by root security/servers changes"),
        ("added_schemas", "Added component schemas"),
        ("removed_schemas", "Removed component schemas"),
        ("changed_schemas", "Changed component schemas"),
        ("other_changes", "Other changed sections (JSON Pointer)"),
    )
    lines: list[str] = []
    for key, label in labels:
        items = diff.get(key, [])
        if items:
            lines.append(f"{label}:")
            lines.extend(f"  - {item}" for item in items)
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export or drift-check the Saathi OpenAPI contract.")
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help=f"Path to the OpenAPI JSON artifact (default: {DEFAULT_OUTPUT.relative_to(REPO_ROOT)})",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify the committed artifact matches the FastAPI app without modifying it.",
    )
    args = parser.parse_args(argv)
    output_path: Path = args.output

    actual_schema = build_openapi_schema()
    actual_text = serialize_schema(actual_schema)

    if args.check:
        if not output_path.exists():
            print(
                f"FAIL API contract missing: {output_path} does not exist. "
                "Run `python scripts/export_openapi.py` to generate it.",
                file=sys.stderr,
            )
            return 1
        expected_text = output_path.read_text(encoding="utf-8")
        if expected_text == actual_text:
            print(f"PASS API contract matches {output_path}")
            return 0
        try:
            expected_schema = json.loads(expected_text)
        except json.JSONDecodeError as exc:
            print(f"FAIL API contract at {output_path} is invalid JSON: {exc}", file=sys.stderr)
            return 1
        if expected_schema == actual_schema:
            print(
                f"FAIL API contract formatting differs at {output_path}. "
                "Parsed schemas are identical; regenerate with `python scripts/export_openapi.py`.",
                file=sys.stderr,
            )
            return 1
        report = format_diff_report(diff_openapi_schemas(expected_schema, actual_schema))
        print(f"FAIL API contract drift detected against {output_path}", file=sys.stderr)
        if report:
            print(report, file=sys.stderr)
        else:
            print(
                f"FAIL semantic contract difference detected at {output_path}, "
                "but no categorized entries were produced.",
                file=sys.stderr,
            )
        return 1

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(actual_text, encoding="utf-8")
    print(f"Wrote OpenAPI contract to {output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
