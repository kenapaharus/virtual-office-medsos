#!/usr/bin/env python3
"""Platform credential doctor — honest live checks for YouTube/TikTok/Facebook.

Runs each publisher module's `check()` and prints:

    CONFIGURED  module exists, env complete, live API check ok
    INVALID     module/env exists but the live check failed
    MISSING     module not available or required env not filled

Exit codes:
    0  at least one platform is CONFIGURED (live check ok)
    1  all platforms MISSING/INVALID

Secrets are never printed. Error strings are redacted against known env values.
"""

from __future__ import annotations

import os
import pathlib
import sys
from typing import Any

WORKER_DIR = pathlib.Path(__file__).resolve().parent
if str(WORKER_DIR) not in sys.path:
    sys.path.insert(0, str(WORKER_DIR))

from publish_and_sync import (  # noqa: E402
    PLATFORM_MODULE_NAMES,
    PLATFORM_ORDER,
    PlatformRuntime,
    WorkerConfig,
    inspect_all_platforms,
    load_dotenv_fallback,
    load_system_settings_into_env,
    missing_env_for_runtime,
    redact_sensitive_text,
)


def _mask_secrets(text: object, env: dict[str, str]) -> str:
    return redact_sensitive_text(text, env)


def _print_runtime(runtime: PlatformRuntime, env: dict[str, str]) -> bool:
    module_name = PLATFORM_MODULE_NAMES[runtime.platform]
    check = runtime.check_result or {}
    check_ok = bool(check.get("ok"))
    account = _mask_secrets(check.get("account") or "-", env)
    error = _mask_secrets(check.get("error") or "-", env)
    missing = missing_env_for_runtime(runtime, env)

    if runtime.module is None:
        state = "MISSING"
    elif not runtime.configured:
        state = "MISSING"
    elif check_ok:
        state = "CONFIGURED"
    else:
        state = "INVALID"

    print(f"[{runtime.platform.upper()}] {state}")
    if runtime.module is None:
        print(f"  module : {module_name}.py — {runtime.module_error}")
    else:
        print(f"  module : {module_name}.py — tersedia")
    print(f"  env    : {'lengkap' if runtime.configured else 'BELUM LENGKAP'}")
    print(f"  missing: {', '.join(missing) if missing else '-'}")
    print(f"  account: {account}")
    print(f"  error  : {error}")
    if runtime.module_error and runtime.module is not None:
        print(f"  module error: {_mask_secrets(runtime.module_error, env)}")
    print("")
    return state == "CONFIGURED"


def main(argv: list[str] | None = None) -> int:
    del argv  # doctor takes no arguments
    load_dotenv_fallback()
    load_system_settings_into_env()
    env = dict(os.environ)
    config = WorkerConfig.from_env()

    print("=== PLATFORM DOCTOR (live check, token tidak dicetak) ===")
    print(
        f"Supabase configured: {config.has_supabase} | "
        f"TikTok mode: {config.tiktok_post_mode}"
    )
    print("")

    runtimes = inspect_all_platforms(config, env=env, run_check=True)
    valid_count = 0
    for platform in PLATFORM_ORDER:
        if _print_runtime(runtimes[platform], env):
            valid_count += 1

    print("=" * 60)
    print(f"RESULT: {valid_count}/{len(PLATFORM_ORDER)} platform valid (live check ok).")
    if valid_count == 0:
        print("Tidak ada platform yang siap publish. Isi kredensial yang 'missing' di atas.")
        print("Lokal: .env.local | Actions: GitHub Secrets.")
        print("=" * 60)
        return 1
    print("Minimal satu platform siap. Publisher tetap tidak akan mengklaim sukses")
    print("tanpa post_id nyata dari API.")
    print("=" * 60)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
