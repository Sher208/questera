#!/usr/bin/env python3
"""Administrator-installed entry point for the Pi's SSH forced commands."""
import fcntl
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from urllib.parse import urlsplit


ROOT = Path("/etc/questera-deploy")
STATE = Path("/var/lib/questera-deploy")
SERVICES = ("api", "migrate", "web")
SHA = re.compile(r"[0-9a-f]{40}")
PROJECT = re.compile(r"[a-z0-9][a-z0-9_-]*")
PREVIEW_PROJECTS = ("questera-preview-1", "questera-preview-2")
STATUS_TEXT = "API and database connected"


def invoke(args, *, capture=False, env=None):
    return subprocess.run(
        args, check=True, text=True, env=env,
        stdout=subprocess.PIPE if capture else sys.stderr,
    ).stdout


def write(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", delete=False) as file:
        file.write(content)
        file.flush()
        os.fsync(file.fileno())
    os.replace(file.name, path)
    descriptor = os.open(path.parent, os.O_DIRECTORY)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def write_json(path, value):
    write(path, json.dumps(value, indent=2) + "\n")


def https_origin(value):
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or value != f"https://{url.hostname}":
        raise ValueError("Set an HTTPS origin with a hostname and no trailing slash")
    return value


def validate_release(payload, repository, channel):
    images = payload["images"]
    if not SHA.fullmatch(payload["sha"]) or set(images) != set(SERVICES):
        raise ValueError("Expected an exact commit SHA and the API, migration and web image digests")
    prefix = f"ghcr.io/{repository.lower()}"
    if channel != "production":
        prefix += f"-{channel}"
    for service in SERVICES:
        if not re.fullmatch(re.escape(f"{prefix}-{service}@sha256:") + "[0-9a-f]{64}", images[service]):
            raise ValueError(f"Unexpected {channel} {service} image reference")
    return payload


def compose(directory, project, files, release, *, profiles=(), port=None):
    command = ["docker", "compose", "--project-directory", str(directory), "-p", project, "--env-file", str(directory / ".env")]
    for file in files:
        command.extend(("-f", str(file)))
    for profile in profiles:
        command.extend(("--profile", profile))
    env = os.environ | {f"{service.upper()}_IMAGE": image for service, image in release["images"].items()}
    if port is not None:
        env["WEB_PORT"] = str(port)

    def execute(*args):
        invoke([*command, *args], env=env)

    return execute


def check_web(url):
    last_error = None
    for attempt in range(15):
        try:
            page = invoke(["curl", "--fail", "--silent", "--show-error", "--max-time", "8", f"{url}/status"], capture=True)
            if STATUS_TEXT in page:
                return
            last_error = "web status did not report API and database connectivity"
        except subprocess.CalledProcessError as error:
            last_error = f"request exited with status {error.returncode}"
        if attempt != 14:
            time.sleep(2)
    raise RuntimeError(f"{url}/status failed: {last_error}")


def release_env(release):
    return "".join(f"{service.upper()}_IMAGE={release['images'][service]}\n" for service in SERVICES)


def production(config, release):
    validate_release(release, config["repository"], "production")
    api = https_origin(config["production_api_origin"])
    web = https_origin(config["production_web_origin"])
    directory = Path(config["production_directory"])
    project = config["production_project"]
    reserved_projects = {*PREVIEW_PROJECTS, "questera-foundation", "questera-local"}
    if not PROJECT.fullmatch(project) or project in reserved_projects:
        raise ValueError("Set a valid production Compose project distinct from development and previews")
    files = [directory / "compose.pi.yaml"]
    if (directory / "compose.site.yaml").is_file():
        files.append(directory / "compose.site.yaml")
    stack = compose(directory, project, files, release, profiles=("release",))
    stack("config", "--quiet")
    stack("pull", *SERVICES)

    containers = invoke([
        "docker", "ps", "--all", "--quiet", "--filter", f"label=com.docker.compose.project={project}",
    ], capture=True).splitlines()
    previous_images = {}
    if containers:
        previous = invoke([
            "docker", "inspect", "--format",
            '{{index .Config.Labels "com.docker.compose.service"}} {{.Config.Image}}', *containers,
        ], capture=True)
        previous_images = dict(line.split(maxsplit=1) for line in previous.splitlines())
    previous_release = directory / "release.env"
    if previous_release.is_file():
        for line in previous_release.read_text().splitlines():
            if line.startswith("MIGRATE_IMAGE="):
                previous_images["migrate"] = line.removeprefix("MIGRATE_IMAGE=")
    backup_dir = directory / "backups"
    backup_dir.mkdir(mode=0o700, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    backup = backup_dir / f"questera-{stamp}.dump"
    journal = backup_dir / f"questera-{stamp}.json"
    record = {
        **release, "previous_images": previous_images, "backup": str(backup), "status": "started",
    }
    write_json(journal, record)

    pg_env = os.environ | {
        "PGSERVICEFILE": str(directory / "pg_service.conf"),
        "PGPASSFILE": str(directory / "pgpass"),
    }
    invoke([
        "pg_dump", "--dbname=service=questera-backup", "--format=custom", "--schema=public",
        "--no-owner", "--no-acl", f"--file={backup}.partial",
    ], env=pg_env)
    subprocess.run(["pg_restore", "--list", f"{backup}.partial"], check=True, stdout=subprocess.DEVNULL)
    with Path(f"{backup}.partial").open("rb") as dump:
        os.fsync(dump.fileno())
    os.replace(f"{backup}.partial", backup)
    checksum = invoke(["sha256sum", str(backup)], capture=True)
    write(backup.with_suffix(".dump.sha256"), checksum)
    record["status"] = "backup verified"
    write_json(journal, record)

    stack("run", "--rm", "--no-deps", "migrate")
    record["status"] = "migration applied"
    write_json(journal, record)
    stack("up", "-d", "--no-build", "--wait", "--wait-timeout", "120", "api", "web")
    readiness = json.loads(invoke([
        "curl", "--fail", "--silent", "--show-error", "--max-time", "8",
        "--retry", "6", "--retry-all-errors", "--retry-delay", "2",
        f"{api}/api/v1/health/ready",
    ], capture=True))
    if readiness.get("status") != "ok" or readiness.get("database") != "up":
        raise RuntimeError("Production API did not report database readiness")
    check_web(web)
    write(directory / "release.env", release_env(release))
    record["status"] = "verified"
    write_json(journal, record)
    return {"sha": release["sha"], "backup": str(backup), "release_record": str(journal)}


def preview_heads(entries):
    heads = {}
    for entry in entries:
        pr = entry["pr"]
        if type(pr) is not int or pr < 1 or pr in heads or not SHA.fullmatch(entry["sha"]):
            raise ValueError("Invalid or repeated preview PR")
        heads[pr] = entry["sha"]
    return heads


class Previews:
    def __init__(self, config):
        self.repository = config["repository"]
        count = config["preview_slots"]
        if type(count) is not int or not 0 <= count <= len(PREVIEW_PROJECTS):
            raise ValueError("Set preview_slots to 0, 1 or 2")
        self.projects = PREVIEW_PROJECTS[:count]
        self.origins = {project: https_origin(origin) for project, origin in zip(self.projects, config["preview_origins"])}
        if len(self.origins) != count or len(set(self.origins.values())) != count:
            raise ValueError("Set a separate preview_origins entry for every enabled slot")
        self.path = STATE / "previews.json"
        self.state = json.loads(self.path.read_text()) if self.path.exists() else {"slots": {}, "removed": []}
        self.slots = self.state["slots"]
        self.errors = []

    def save(self):
        write_json(self.path, self.state)

    @staticmethod
    def port(project):
        return 3101 + PREVIEW_PROJECTS.index(project)

    def stack(self, project, release):
        files = [ROOT / "compose.yaml", ROOT / "compose.preview.yaml"]
        return compose(ROOT / project, project, files, release, profiles=("app", "web"), port=self.port(project))

    def clear_route(self, project):
        current = json.loads(invoke(["tailscale", "serve", "get-config", "--all"], capture=True))
        if f"svc:{project}" in (current.get("services") or {}):
            invoke(["tailscale", "serve", "clear", f"svc:{project}"])

    def remove(self, project):
        slot = self.slots[project]
        slot["phase"] = "removing"
        self.save()
        self.clear_route(project)
        self.stack(project, slot["release"])("down", "--volumes")
        self.state["removed"] = sorted(set(self.state["removed"]) | {slot["pr"]})
        del self.slots[project]
        self.save()

    def cleanup(self, heads):
        for project, slot in list(self.slots.items()):
            if project not in self.projects or slot["pr"] not in heads or slot["phase"] == "removing":
                try:
                    self.remove(project)
                except (OSError, ValueError, subprocess.CalledProcessError) as error:
                    self.errors.append(f"{project} cleanup failed: {error}")

    def stage(self, project, pr, release):
        if project not in self.slots:
            existing = invoke([
                "docker", "ps", "--all", "--quiet", "--filter",
                f"label=com.docker.compose.project={project}",
            ], capture=True)
            if existing:
                raise RuntimeError("an unmanaged Compose stack already uses this slot")
        self.slots[project] = {"pr": pr, "release": release, "phase": "starting"}
        self.save()
        self.clear_route(project)
        stack = self.stack(project, release)
        stack("config", "--quiet")
        stack("pull")
        stack("up", "-d", "--no-build", "--wait", "--wait-timeout", "180")
        check_web(f"http://127.0.0.1:{self.port(project)}")
        self.slots[project]["phase"] = "ready"
        self.save()

    def reconcile(self, candidates):
        heads = preview_heads(candidates)
        for candidate in candidates:
            release = candidate["release"]
            if release is not None:
                validate_release(release, self.repository, "preview")
                if release["sha"] != candidate["sha"]:
                    raise ValueError("Preview release does not match the candidate SHA")

        self.cleanup(heads)
        waiting = [entry for entry in candidates if entry["release"] is not None]
        for entry in waiting:
            pr, release = entry["pr"], entry["release"]
            project = next((name for name, slot in self.slots.items() if slot["pr"] == pr), None)
            if project is None:
                project = next((name for name in self.projects if name not in self.slots), None)
                if project is None:
                    continue
            current = self.slots.get(project)
            if current and (
                current["phase"] == "removing"
                or (current["release"]["sha"] == release["sha"] and current["phase"] in {"ready", "active"})
            ):
                continue
            try:
                self.stage(project, pr, release)
            except (OSError, ValueError, subprocess.CalledProcessError, RuntimeError) as error:
                self.errors.append(f"{project} deployment failed: {error}")
        return {"errors": self.errors}

    def routes(self, entries):
        heads = preview_heads(entries)
        self.cleanup(heads)
        active = []
        for project, slot in self.slots.items():
            sha = slot["release"]["sha"]
            pr = slot["pr"]
            if slot["phase"] == "ready" and heads.get(pr) == sha:
                try:
                    check_web(f"http://127.0.0.1:{self.port(project)}")
                    invoke([
                        "tailscale", "serve", f"--service=svc:{project}", "--https=443",
                        f"http://127.0.0.1:{self.port(project)}",
                    ])
                    slot["phase"] = "active"
                    self.save()
                except (OSError, subprocess.CalledProcessError, RuntimeError) as error:
                    self.errors.append(f"{project} route activation failed: {error}")
            if slot["phase"] == "active":
                active.append({"pr": pr, "sha": sha, "url": self.origins[project]})
        return {"active": active, "removed": self.state["removed"], "errors": self.errors}

    def acknowledge(self, removed):
        self.state["removed"] = sorted(set(self.state["removed"]) - set(removed))
        self.save()
        return {}


def main(command):
    os.umask(0o077)
    config = json.loads((ROOT / "config.json").read_text())
    data = sys.stdin.read(2_000_001)
    if len(data) > 2_000_000:
        raise ValueError("Deployment request is too large")
    payload = json.loads(data)

    STATE.mkdir(mode=0o700, exist_ok=True)
    with (STATE / f"{command}.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if command == "production":
            result = production(config, payload)
        else:
            preview = Previews(config)
            operation = payload["operation"]
            if operation == "reconcile":
                result = preview.reconcile(payload["candidates"])
            elif operation == "routes":
                result = preview.routes(payload["current"])
            elif operation == "acknowledge":
                result = preview.acknowledge(payload["removed"])
            else:
                raise ValueError("Unsupported preview operation")
    print(json.dumps(result))


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in {"preview", "production"}:
        sys.exit("Usage: pi-deploy.py {preview|production}")
    main(sys.argv[1])
