#!/usr/bin/env python3
"""Generate local development secrets and build/start the Docker Compose app."""

from __future__ import annotations

import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = ROOT / ".env"
ENV_EXAMPLE = ROOT / ".env.example"
ASSIGNMENT = re.compile(r"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$")


def parse_value(raw: str) -> str:
    value = raw.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
        return value[1:-1]
    return value.split(" #", 1)[0].strip()


def read_env(lines: list[str]) -> dict[str, str]:
    values = {}
    for line in lines:
        match = ASSIGNMENT.match(line)
        if match:
            values[match.group(1)] = parse_value(match.group(2))
    return values


def is_placeholder(value: str | None) -> bool:
    if not value:
        return True
    lowered = value.lower()
    return lowered.startswith(("replace_with_", "change_me"))


def make_bip39_mnemonic() -> str:
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js is required to generate the development BIP39 mnemonic.")

    try:
        result = subprocess.run(
            [
                node,
                "-e",
                "process.stdout.write(require('bip39').generateMnemonic(256))",
            ],
            cwd=ROOT / "packages" / "backend",
            check=True,
            capture_output=True,
            text=True,
        )
    except subprocess.CalledProcessError as error:
        raise RuntimeError(
            "Could not generate the BIP39 mnemonic. Install the project dependencies with npm install and retry."
        ) from error
    mnemonic = result.stdout.strip()
    if len(mnemonic.split()) != 24:
        raise RuntimeError("BIP39 did not return the expected 24-word mnemonic.")
    return mnemonic


def set_env_value(lines: list[str], key: str, value: str) -> None:
    pattern = re.compile(rf"^\s*{re.escape(key)}\s*=")
    for index, line in enumerate(lines):
        if pattern.match(line):
            newline = "\n" if line.endswith("\n") else ""
            lines[index] = f"{key}={value}{newline}"
            return
    if lines and not lines[-1].endswith("\n"):
        lines[-1] += "\n"
    lines.append(f"{key}={value}\n")


def write_env(lines: list[str]) -> None:
    fd, temp_path = tempfile.mkstemp(prefix=".env-", dir=ROOT, text=True)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as env_file:
            env_file.writelines(lines)
        os.replace(temp_path, ENV_FILE)
    except Exception:
        try:
            os.unlink(temp_path)
        except FileNotFoundError:
            pass
        raise


def prepare_env() -> list[str]:
    if not ENV_EXAMPLE.is_file():
        raise FileNotFoundError(f"Environment template not found: {ENV_EXAMPLE}")

    if ENV_FILE.exists():
        lines = ENV_FILE.read_text(encoding="utf-8").splitlines(keepends=True)
    else:
        lines = ENV_EXAMPLE.read_text(encoding="utf-8").splitlines(keepends=True)

    values = read_env(lines)
    generated: dict[str, str] = {}

    if is_placeholder(values.get("JWT_SECRET")):
        generated["JWT_SECRET"] = secrets.token_hex(64)
    if is_placeholder(values.get("ENCRYPTION_KEY")):
        generated["ENCRYPTION_KEY"] = secrets.token_hex(32)
    if is_placeholder(values.get("POSTGRES_PASSWORD")):
        generated["POSTGRES_PASSWORD"] = secrets.token_hex(24)
    if is_placeholder(values.get("MASTER_SEED_MNEMONIC")):
        generated["MASTER_SEED_MNEMONIC"] = make_bip39_mnemonic()

    for key, value in generated.items():
        set_env_value(lines, key, value)
    database_password = generated.get("POSTGRES_PASSWORD", values.get("POSTGRES_PASSWORD"))
    if database_password and values.get("DATABASE_URL"):
        set_env_value(
            lines,
            "DATABASE_URL",
            values["DATABASE_URL"].replace("change_me_db_password", database_password),
        )

    write_env(lines)
    if generated:
        print("Generated missing local development secrets:", ", ".join(sorted(generated)))
    else:
        print("Kept existing secrets; no placeholders needed replacing.")
    print(f"Environment file ready: {ENV_FILE}", flush=True)
    if "MASTER_SEED_MNEMONIC" in generated:
        print(
            "The generated wallet mnemonic is for local development only; do not fund its wallets.",
            flush=True,
        )
    print(
        "SMTP settings, OAuth credentials, and Twilio credentials must be configured separately.",
        flush=True,
    )
    return lines


def main() -> int:
    try:
        values = read_env(prepare_env())
        command = [
            "docker",
            "compose",
            "up",
            "--build",
            "--detach",
            "--wait",
            "--wait-timeout",
            "180",
        ]
        print("Building and starting the application with Docker Compose...", flush=True)
        subprocess.run(command, cwd=ROOT, check=True)
        print("Application services are running.")
        print(f"Frontend: http://localhost:{values.get('FRONTEND_PORT', '80')}")
        print(f"Backend:  http://localhost:{values.get('PORT', '3000')}")
        return 0
    except FileNotFoundError as error:
        print(f"Setup failed: {error}", file=sys.stderr)
        return 1
    except subprocess.CalledProcessError as error:
        print(f"Command failed with exit code {error.returncode}: {error.cmd}", file=sys.stderr)
        if error.cmd and error.cmd[0] == "docker":
            print("Check that Docker Desktop is running, then run this script again.", file=sys.stderr)
        return error.returncode or 1
    except RuntimeError as error:
        print(f"Setup failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
