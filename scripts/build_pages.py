#!/usr/bin/env python3
"""Validate the static history records and stage a Pages artifact with build identity."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from datetime import datetime, timezone


ROOT = Path(__file__).resolve().parents[1]
REQUIRED = {
    "recordId", "workId", "title", "type", "summary", "changes",
    "targetMode", "status", "deployments", "recordLevel",
}
REQUIRED_STATUSES = {
    "implementation", "staticChecks", "independentReview", "merge", "pages",
    "artifact", "publicDirectCheck", "runtime", "initialization",
    "userVerification", "promotion", "overall",
}
RECORD_LEVELS = {"LEGACY_SUMMARY", "RETROSPECTIVE", "STANDARD"}
MODES = {"NORMAL", "DEVELOPER", "BOTH"}
STATES = {
    "PASS", "FAIL", "PARTIAL", "NOT_RUN", "UNVERIFIED", "BLOCKED", "HOLD",
    "N/A", "SUCCESS", "FAILED", "MATCH", "MISMATCH", "ERROR", "PENDING", "IN_PROGRESS",
}
ASSETS = [
    "index.html", "game/index.html", "assets/style.css", "assets/developer-config.js",
    "assets/developer-view.js", "assets/developer-menu.js", "assets/developer-entry.js",
    "assets/developer-page.js", "assets/economy.js", "assets/game-save.js",
    "assets/game-rules.js", "assets/balanced-ai.js", "assets/game-view.js",
    "assets/tutorial.js", "assets/property-presentation.js", "assets/game-graphics.js",
    "developer/index.html", "developer/guide/index.html", "developer/settings/index.html",
    "dev/index.html", "dev/game/index.html",
    "assets/game.js", "assets/view-layout.css",
    "dev/assets/game.js", "dev/assets/view-layout.css",
    "dev/game-gate.js", "dev/init-diagnostics.js", "dev/version-manifest.json",
    "dev/development-history.json", "dev/history/index.html",
    "dev/history/history.js", "dev/history/history.css",
]
NON_SITE_PATHS = {".github", "scripts", "tests"}


def fail(message: str) -> None:
    raise SystemExit(f"build-pages: {message}")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def tracked_files(source: Path) -> list[Path]:
    try:
        raw = subprocess.check_output(["git", "-C", str(source), "ls-files", "-z"])
    except (OSError, subprocess.CalledProcessError) as exc:
        fail(f"cannot list tracked source files: {exc}")
    return [source / os.fsdecode(name) for name in raw.split(b"\0") if name]


def validate_history(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        fail(f"history JSON cannot be read: {exc}")
    if data.get("schemaVersion") != 1 or not isinstance(data.get("records"), list):
        fail("unsupported history schema or records list")
    seen: set[str] = set()
    for index, record in enumerate(data["records"]):
        missing = REQUIRED - record.keys() if isinstance(record, dict) else REQUIRED
        if missing:
            fail(f"record {index} is missing: {', '.join(sorted(missing))}")
        if record["recordId"] in seen:
            fail(f"duplicate recordId: {record['recordId']}")
        seen.add(record["recordId"])
        if not isinstance(record["changes"], list) or not isinstance(record["deployments"], list):
            fail(f"record lists invalid: {record['recordId']}")
        if record["recordLevel"] not in RECORD_LEVELS or record["targetMode"] not in MODES:
            fail(f"record classification invalid: {record['recordId']}")
        if not isinstance(record["status"], dict):
            fail(f"record status is not an object: {record['recordId']}")
        missing_statuses = REQUIRED_STATUSES - record["status"].keys()
        if missing_statuses:
            fail(f"record {record['recordId']} is missing status fields: {', '.join(sorted(missing_statuses))}")
        for key, value in record["status"].items():
            if value not in STATES:
                fail(f"unrecognized status {key}={value!r} in {record['recordId']}")
        if any(not isinstance(item, dict) for item in record["deployments"]):
            fail(f"deployment entry invalid: {record['recordId']}")
        for deployment in record["deployments"]:
            needed = {"deploymentId", "targetMode", "result", "sourceSha", "pagesRunId", "publicUrl"}
            if needed - deployment.keys() or deployment["targetMode"] not in MODES or deployment["result"] not in STATES | {"SUCCESS"}:
                fail(f"deployment metadata incomplete or invalid: {record['recordId']}")
        if not isinstance(record["summary"], str) or not record["summary"].strip() or not record["changes"]:
            fail(f"summary or actual changes are missing: {record['recordId']}")
        for check in record.get("verificationItems", []):
            if not isinstance(check, dict) or not {"id", "target", "status"}.issubset(check) or check["status"] not in STATES:
                fail(f"verification item invalid: {record['recordId']}")
        for link in record.get("evidenceLinks", []):
            if not isinstance(link, str) or not link.startswith("https://"):
                fail(f"public evidence link must use HTTPS: {record['recordId']}")
    if "dev-hist-01-current" not in seen:
        fail("the DEV-HIST-01 current work record is missing")
    return data


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=ROOT)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--source-sha", default=os.environ.get("GITHUB_SHA", "local"))
    parser.add_argument("--run-id", default=os.environ.get("GITHUB_RUN_ID", "local"))
    parser.add_argument("--run-number", default=os.environ.get("GITHUB_RUN_NUMBER", ""))
    parser.add_argument("--run-attempt", default=os.environ.get("GITHUB_RUN_ATTEMPT", "1"))
    parser.add_argument("--built-at", default=datetime.now(timezone.utc).isoformat(timespec="seconds"))
    parser.add_argument("--repository", default=os.environ.get("GITHUB_REPOSITORY", "ksh0080/estate-tictactoe"))
    parser.add_argument("--event-name", default=os.environ.get("GITHUB_EVENT_NAME", "local"))
    parser.add_argument("--ref", default=os.environ.get("GITHUB_REF", "refs/heads/main"))
    args = parser.parse_args()
    source = args.source.resolve()
    output = args.output.resolve()
    if source == output or source in output.parents:
        fail("output must be outside the tracked source tree")

    history_path = source / "dev/development-history.json"
    history = validate_history(history_path)
    try:
        manifest = json.loads((source / "dev/version-manifest.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        fail(f"version manifest cannot be read: {exc}")
    if manifest.get("schemaVersion") != 1 or manifest.get("history", {}).get("recordsPath") != "development-history.json":
        fail("version manifest does not reference the supported history data")
    economy_source = (source / "assets/economy.js").read_text(encoding="utf-8")
    version_match = re.search(r"\bversion\s*:\s*'([^']+)'", economy_source[:1000])
    if not version_match or manifest.get("productVersion") != version_match.group(1):
        fail("product version in the manifest does not match the existing game Config.version")

    if output.exists():
        shutil.rmtree(output)
    output.mkdir(parents=True)
    for path in tracked_files(source):
        relative = path.relative_to(source)
        if not path.is_file() or relative.parts[0] in NON_SITE_PATHS or relative.as_posix() == "AGENTS.md":
            continue
        target = output / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, target)
    (output / ".nojekyll").write_text("", encoding="utf-8")

    candidate = manifest.get("remediation", {}).get("followUp", {}).get("id", "SCR-DD05-R3")
    run_id = str(args.run_id)
    run_url = f"https://github.com/{args.repository}/actions/runs/{run_id}" if run_id != "local" else None
    build_id = f"{run_id}.{args.run_attempt}"
    output_manifest_path = output / "dev/version-manifest.json"
    output_manifest = json.loads(output_manifest_path.read_text(encoding="utf-8"))
    output_manifest["build"] = {
        "id": build_id,
        "sourceSha": args.source_sha,
        "generatedAt": args.built_at,
        "githubRunId": run_id,
        "githubRunNumber": str(args.run_number) or None,
        "workflowUrl": run_url,
        "eventName": args.event_name,
        "candidateId": candidate,
        "developerProductSourceSha": args.source_sha,
        "normalStableMainSha": output_manifest.get("normalStableMainSha"),
        "historySchemaVersion": history["schemaVersion"],
    }
    output_manifest_path.write_text(json.dumps(output_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Bind the code that actually executes to this build without committing generated metadata.
    game_js_path = output / "dev/assets/game.js"
    game_js = game_js_path.read_text(encoding="utf-8")
    strict_directive = "'use strict';"
    if strict_directive not in game_js[:200]:
        fail("developer game entry lacks the expected strict-mode directive")
    identity = (
        f"\nwindow.__estateGameInit?.identifyCandidate({json.dumps({'buildId': build_id, 'sourceSha': args.source_sha, 'candidateId': candidate}, ensure_ascii=False)});"
    )
    game_js = game_js.replace(strict_directive, strict_directive + identity, 1)
    game_js_path.write_text(game_js, encoding="utf-8")

    output_history_path = output / "dev/development-history.json"
    output_history = json.loads(output_history_path.read_text(encoding="utf-8"))
    current_record = next(record for record in output_history["records"] if record["workId"] == "DEV-HIST-01")
    current_record["sourceSha"] = args.source_sha
    current_record["candidateId"] = candidate
    is_main_deploy = args.event_name in {"push", "workflow_dispatch"} and args.ref == "refs/heads/main"
    if not is_main_deploy:
        current_record["status"]["merge"] = "NOT_RUN"
        current_record["status"]["pages"] = "NOT_RUN"
    else:
        current_record["status"]["merge"] = "PASS"
        current_record["status"]["pages"] = "PENDING"
        current_record["pagesRunId"] = run_id
        current_record["deployments"].append({
            "deploymentId": f"DEV-HIST-01-build-{build_id}",
            "targetMode": "DEVELOPER",
            "result": "PENDING",
            "candidateId": candidate,
            "sourceSha": args.source_sha,
            "pagesRunId": run_id,
            "builtAt": args.built_at,
            "publicUrl": output_manifest.get("publicBaseUrl", "https://ksh0080.github.io/estate-tictactoe/"),
            "evidence": "Pages build identity generated. Deployment result remains pending until the workflow reports completion."
        })
    output_history_path.write_text(json.dumps(output_history, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    missing = [item for item in ASSETS if not (output / item).is_file()]
    if missing:
        fail(f"required published assets missing: {', '.join(missing)}")
    assets = {path: {"sha256": sha256(output / path)} for path in ASSETS if path != "dev/version-manifest.json"}
    manifest_digest = sha256(output_manifest_path)
    info = {
        "schemaVersion": 1,
        "candidateId": candidate,
        "sourceSha": args.source_sha,
        "buildId": build_id,
        "builtAt": args.built_at,
        "normalStableMainSha": output_manifest.get("normalStableMainSha"),
        "developerProductSourceSha": args.source_sha,
        "githubRun": {
            "id": run_id,
            "number": str(args.run_number) or None,
            "attempt": str(args.run_attempt),
            "url": run_url,
            "state": "PENDING",
        },
        "publicBaseUrl": "https://ksh0080.github.io/estate-tictactoe/",
        "modePaths": {"normal": "game/", "developer": "dev/game/", "history": "dev/history/"},
        "manifestSha256": manifest_digest,
        "historySha256": sha256(output_history_path),
        "assets": assets,
        "actualRuntime": {"state": "NOT_RUN", "note": "Build identity is not proof that a browser executed or initialized the game."},
    }
    info_path = output / "dev/build-info.json"
    info_path.write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"sourceSha={args.source_sha}")
    print(f"buildId={build_id}")
    print(f"historyRecords={len(history['records'])}")
    print(f"integrityAssets={len(assets)}")
    print(f"manifestSha256={manifest_digest}")
    print(f"buildInfo={info_path}")


if __name__ == "__main__":
    main()
