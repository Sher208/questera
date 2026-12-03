#!/usr/bin/env python3
"""Run on trusted GitHub-hosted runners. The Pi receives only deployment data."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


REPO = os.environ["GITHUB_REPOSITORY"]
REGISTRY = f"ghcr.io/{REPO.lower()}"
SERVICES = ("api", "migrate", "web")
SHA = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"sha256:[0-9a-f]{64}")
COMMENT_MARKER = "<!-- questera-pi-preview -->"


def run(*args, **kwargs):
    return subprocess.run(args, check=True, text=True, **kwargs)


def output(*args, **kwargs):
    return run(*args, stdout=subprocess.PIPE, **kwargs).stdout.strip()


def api(endpoint, *, paginate=False):
    args = ("--paginate", "--slurp") if paginate else ()
    return json.loads(output("gh", "api", *args, f"repos/{REPO}/{endpoint}"))


def run_info(run_id):
    if not re.fullmatch(r"[1-9][0-9]*", str(run_id)):
        raise ValueError("Invalid CI run ID")
    return api(f"actions/runs/{run_id}")


def successful_ci(run, events):
    return (
        run["path"].partition("@")[0] == ".github/workflows/ci.yml"
        and run["event"] in events
        and run["head_repository"]["full_name"].lower() == REPO.lower()
        and run["status"] == "completed"
        and run["conclusion"] == "success"
        and SHA.fullmatch(run["head_sha"])
    )


def eligible(pr):
    trusted_users = set(os.getenv("PI_PREVIEW_TRUSTED_USERS", "").lower().split())
    repo = pr["head"]["repo"]
    return (
        pr["state"] == "open"
        and pr["base"]["ref"] == "main"
        and repo is not None
        and repo["full_name"].lower() == REPO.lower()
        and pr["user"]["login"].lower() in trusted_users
    )


def preview_prs():
    pages = api("pulls?state=open&base=main&sort=created&direction=asc&per_page=100", paginate=True)
    return sorted(
        (pr for page in pages for pr in page if eligible(pr)),
        key=lambda pr: (pr["created_at"], pr["number"]),
    )


def matches(run, pr):
    return run["head_sha"] == pr["head"]["sha"] and run["head_branch"] == pr["head"]["ref"]


def download(run_id, name, directory):
    run("gh", "run", "download", str(run_id), "--repo", REPO, "--name", name, "--dir", str(directory))


def release(kind, sha, images):
    if not SHA.fullmatch(sha) or set(images) != set(SERVICES):
        raise ValueError("Invalid release")
    prefix = f"{REGISTRY}-{kind}" if kind != "main" else REGISTRY
    for service, image in images.items():
        name, at, digest = image.partition("@")
        if name != f"{prefix}-{service}" or not at or not DIGEST.fullmatch(digest):
            raise ValueError(f"Invalid {kind} {service} image digest")
    return {"sha": sha, "images": images}


def publish_preview(run_id):
    ci = run_info(run_id)
    if not successful_ci(ci, {"pull_request"}):
        print("Skipping publication because the run is not successful same-repository PR CI.")
        return
    if not any(matches(ci, pr) for pr in preview_prs()):
        print("Skipping publication because the checked SHA has no matching eligible open PR.")
        return

    sha = ci["head_sha"]
    images = {}
    with tempfile.TemporaryDirectory() as tmp:
        for service in SERVICES:
            directory = Path(tmp) / service
            download(run_id, f"preview-{service}", directory)
            run("docker", "load", "--input", str(directory / "image.tar"))
            source = f"questera-preview-{service}:{sha}"
            if output("docker", "image", "inspect", "--format", "{{.Os}}/{{.Architecture}}", source) != "linux/arm64":
                raise ValueError(f"Expected an ARM64 {service} image")
            name = f"{REGISTRY}-preview-{service}"
            publisher_id = os.environ["GITHUB_RUN_ID"]
            publisher_attempt = os.environ["GITHUB_RUN_ATTEMPT"]
            tag = f"{name}:ci-{run_id}-{ci['run_attempt']}-{publisher_id}-{publisher_attempt}"
            run("docker", "tag", source, tag)
            push_log = output("docker", "push", tag)
            print(push_log)
            digests = re.findall(r"digest: (sha256:[0-9a-f]{64})", push_log)
            if not digests:
                raise RuntimeError(f"Registry did not report a digest for {service}")
            images[service] = f"{name}@{digests[-1]}"
            run("docker", "image", "rm", source, tag)
            (directory / "image.tar").unlink()

    manifest = release("preview", sha, images)
    Path("preview-release.json").write_text(json.dumps(manifest) + "\n")
    name = f"preview-release-{run_id}-{ci['run_attempt']}"
    with open(os.environ["GITHUB_OUTPUT"], "a") as out:
        out.write(f"artifact={name}\n")
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        summary.write("\n".join(images.values()) + "\n")


def preview_release(pr):
    pages = api(
        "actions/workflows/ci.yml/runs?event=pull_request&status=success"
        f"&head_sha={pr['head']['sha']}&per_page=100",
        paginate=True,
    )
    for page in pages:
        for ci in page["workflow_runs"]:
            if not successful_ci(ci, {"pull_request"}) or not matches(ci, pr):
                continue
            name = f"preview-release-{ci['id']}-{ci['run_attempt']}"
            pages_with_artifacts = api(f"actions/artifacts?name={name}&per_page=100", paginate=True)
            for artifacts in pages_with_artifacts:
                for artifact in artifacts["artifacts"]:
                    if artifact["expired"] or artifact["workflow_run"] is None:
                        continue
                    publisher = run_info(artifact["workflow_run"]["id"])
                    if not (
                        publisher["path"].partition("@")[0] == ".github/workflows/preview-publish.yml"
                        and publisher["head_branch"] == "main"
                        and publisher["head_repository"]["full_name"].lower() == REPO.lower()
                        and publisher["event"] in {"workflow_run", "workflow_dispatch"}
                        and publisher["conclusion"] == "success"
                    ):
                        continue
                    with tempfile.TemporaryDirectory() as tmp:
                        download(publisher["id"], name, tmp)
                        manifest = json.loads((Path(tmp) / "preview-release.json").read_text())
                    if manifest["sha"] != pr["head"]["sha"]:
                        raise ValueError("Preview manifest SHA differs from the checked PR SHA")
                    return release("preview", manifest["sha"], manifest["images"])
    return None


def ssh(payload):
    host = os.environ["PI_SSH_HOST"]
    user = os.environ["PI_SSH_USER"]
    port = os.getenv("PI_SSH_PORT") or "22"
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9.-]*", host) or not re.fullmatch(r"[a-z_][a-z0-9_-]*", user):
        raise ValueError("Set a valid PI_SSH_HOST and PI_SSH_USER")
    if not port.isdecimal() or not 1 <= int(port) <= 65535:
        raise ValueError("Set a valid PI_SSH_PORT")
    tmp = Path(os.environ["RUNNER_TEMP"])
    return output(
        "ssh", "-T", "-p", port, "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
        "-o", "IdentitiesOnly=yes", "-o", "ConnectTimeout=15", "-o", "ServerAliveInterval=15",
        "-o", f"UserKnownHostsFile={tmp / 'questera-pi.known_hosts'}",
        "-i", str(tmp / "questera-pi.key"), f"{user}@{host}",
        input=json.dumps(payload),
    )


def comment(pr, message):
    body = f"{COMMENT_MARKER}\n{message}"
    comments = api(f"issues/{pr}/comments?per_page=100", paginate=True)
    for page in comments:
        for existing in page:
            if existing["user"]["login"] == "github-actions[bot]" and existing["body"].startswith(COMMENT_MARKER):
                if existing["body"] != body:
                    run("gh", "api", "--method", "PATCH", f"repos/{REPO}/issues/comments/{existing['id']}", "-f", f"body={body}", stdout=subprocess.DEVNULL)
                return
    run("gh", "api", "--method", "POST", f"repos/{REPO}/issues/{pr}/comments", "-f", f"body={body}", stdout=subprocess.DEVNULL)


def reconcile():
    candidates = []
    errors = []
    for pr in preview_prs():
        pending = {"pr": pr["number"], "sha": pr["head"]["sha"], "release": None}
        try:
            pending["release"] = preview_release(pr)
        except (OSError, ValueError, subprocess.CalledProcessError) as error:
            errors.append(f"Could not resolve PR #{pr['number']} release: {error}")
        candidates.append(pending)
    staged = json.loads(ssh({"operation": "reconcile", "candidates": candidates}))
    # Re-read all current heads after image pulls, migrations and readiness checks.
    current = [{"pr": pr["number"], "sha": pr["head"]["sha"]} for pr in preview_prs()]
    applied = json.loads(ssh({"operation": "routes", "current": current}))
    active_prs = {slot["pr"] for slot in applied["active"]}
    acknowledged = []
    for pr in applied["removed"]:
        if pr not in active_prs:
            comment(pr, "The Questera preview and its disposable data were removed.")
        acknowledged.append(pr)
    for slot in applied["active"]:
        comment(slot["pr"], f"Questera preview {slot['url']} is serving commit `{slot['sha']}`.")
    if acknowledged:
        ssh({"operation": "acknowledge", "removed": acknowledged})
    errors.extend(staged["errors"] + applied["errors"])
    if errors:
        raise RuntimeError("\n".join(errors))


def deploy_production(run_id):
    ci = run_info(run_id)
    if not successful_ci(ci, {"push", "workflow_dispatch"}) or ci["head_branch"] != "main":
        raise ValueError("Select a successful main CI and container images run")
    images = {}
    with tempfile.TemporaryDirectory() as tmp:
        for service in SERVICES:
            directory = Path(tmp) / service
            download(run_id, f"main-{service}", directory)
            images[service] = (directory / "image.txt").read_text().strip()
    print(ssh(release("main", ci["head_sha"], images)))


if __name__ == "__main__":
    command, *arguments = sys.argv[1:]
    {
        "publish": publish_preview,
        "reconcile": reconcile,
        "production": deploy_production,
    }[command](*arguments)
