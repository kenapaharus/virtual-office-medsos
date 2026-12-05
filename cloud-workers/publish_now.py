#!/usr/bin/env python3
"""Local publisher runner for `videos_queue` — real API results only.

Usage (from the repository root)::

    python cloud-workers/publish_now.py --check
    python cloud-workers/publish_now.py --due --limit 2
    python cloud-workers/publish_now.py --id vid-underpass-001
    python cloud-workers/publish_now.py --id vid-underpass-001 --dry-run

What it does:
  1. Loads `.env.local` (never overwriting real environment secrets).
  2. Reads one due row / one explicit ID from Supabase REST using the service key.
  3. Downloads the MP4 from the `videos-queue` Storage bucket to a temp folder.
  4. Calls only the configured publisher modules (YouTube/Facebook/TikTok).
  5. Updates `videos_queue` (status + youtube_id/fb_id/tiktok_id) ONLY when the
     platform API returned a real `post_id`.

No platform configured -> print the missing env keys per platform, exit 2, and
upload nothing. A failed platform never marks the row `published`; if only some
platforms succeed the row becomes `partial`. TikTok `inbox_draft` is stored as
`draft_inbox`, never `published`.
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import pathlib
import sys
import tempfile
from typing import Any, Optional

WORKER_DIR = pathlib.Path(__file__).resolve().parent
if str(WORKER_DIR) not in sys.path:
    sys.path.insert(0, str(WORKER_DIR))

from publish_and_sync import (  # noqa: E402
    DB_STATUS_DRAFT_INBOX,
    DB_STATUS_PARTIAL,
    DB_STATUS_PROCESSING,
    DB_STATUS_PUBLISHED,
    PLATFORM_ORDER,
    PublishOutcome,
    SupabaseRestClient,
    WorkerConfig,
    configured_platform_names,
    format_publish_outcome_table,
    inspect_all_platforms,
    is_terminal_success_status,
    load_dotenv_fallback,
    load_system_settings_into_env,
    normalize_storage_object_key,
    persist_video_patch,
    platform_config_report_lines,
    publish_row_to_platforms,
    summarize_publish_outcomes,
)

EXIT_OK = 0
EXIT_FAILED = 1
EXIT_CONFIG = 2


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Publish a real `videos_queue` row locally with honest API results.",
    )
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument(
        "--check",
        action="store_true",
        help="Show which publisher modules/credentials are configured, then exit.",
    )
    actions.add_argument(
        "--due",
        action="store_true",
        help="Process rows with status=scheduled and scheduled_for <= now.",
    )
    actions.add_argument(
        "--id",
        dest="video_id",
        metavar="VIDEO_ID",
        help="Process one explicit videos_queue.id (even if not due yet).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Call publishers with dry_run=True; never upload or write to the DB.",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=5,
        help="Maximum due rows to process in --due mode (default: 5).",
    )
    return parser.parse_args(argv)


def _print_platform_check(runtimes: dict[str, Any], env: dict[str, str]) -> list[str]:
    configured = configured_platform_names(runtimes)
    print("=== PLATFORM CHECK (lokal, tanpa panggilan API) ===")
    print("\n".join(platform_config_report_lines(runtimes, env=env)))
    for platform in PLATFORM_ORDER:
        runtime = runtimes[platform]
        if runtime.module is None:
            print(
                f"  ! {platform}: {runtime.module_error} — "
                "fallback inline hanya dipakai jika env legacy lengkap."
            )
    print("")
    if configured:
        print(f"Platform siap dipanggil: {', '.join(configured)}")
    else:
        print("=" * 78)
        print("ERROR: 0 platform terkonfigurasi. Tidak ada file yang diupload.")
        print("Isi env di atas di .env.local (lokal) atau GitHub Secrets (Actions).")
        print("=" * 78)
    return configured


def _storage_suffix(storage_path: str) -> str:
    key = normalize_storage_object_key(storage_path)
    suffix = pathlib.PurePosixPath(key).suffix.lower()
    if not suffix or len(suffix) > 8:
        return ".mp4"
    return suffix


def _download_failure_outcomes(
    platforms: list[str], error: str
) -> list[PublishOutcome]:
    return [
        PublishOutcome(
            platform=platform,
            ok=False,
            status="download_failed",
            error=error,
        )
        for platform in platforms
    ]


def _print_row_header(row: dict[str, Any], index: int, total: int) -> None:
    print("")
    print("=" * 78)
    print(
        f"[{index}/{total}] {row.get('id')} | status={row.get('status')} | "
        f"scheduled_for={row.get('scheduled_for')}"
    )
    print(f"Judul: {row.get('title')}")
    print("=" * 78)


def _process_row(
    client: SupabaseRestClient,
    row: dict[str, Any],
    runtimes: dict[str, Any],
    platforms: list[str],
    config: WorkerConfig,
    *,
    dry_run: bool,
    env: dict[str, str],
) -> bool:
    """Return True when every selected platform has a real post_id (or dry-run is clean)."""
    video_id = str(row.get("id") or "")
    title = str(row.get("title") or "Untitled")
    storage_path = str(row.get("storage_path") or "")

    if not video_id:
        print("ERROR: row tidak punya id; tidak ada yang diproses.")
        return False

    local_mp4 = pathlib.Path("")
    outcomes: list[PublishOutcome] = []

    with tempfile.TemporaryDirectory(prefix="medsos_now_") as tmp_dir:
        if storage_path:
            local_mp4 = pathlib.Path(tmp_dir) / f"{video_id}{_storage_suffix(storage_path)}"
            try:
                size_bytes = client.download_mp4(storage_path, local_mp4)
                print(
                    f"Downloaded: {storage_path} -> {local_mp4.name} "
                    f"({round(size_bytes / (1024 * 1024), 2)} MB)"
                )
            except Exception as exc:  # noqa: BLE001 - report, never fake success
                error = f"Gagal unduh MP4 dari {storage_path}: {exc}"
                print(f"ERROR: {error}")
                outcomes = _download_failure_outcomes(platforms, error)
        else:
            print("Catatan: storage_path kosong; hanya platform yang sudah punya ID yang bisa dilewati.")

        if not outcomes:
            outcomes = publish_row_to_platforms(
                row,
                local_mp4,
                runtimes,
                config,
                platforms=platforms,
                dry_run=dry_run,
                env=env,
            )

        summary = summarize_publish_outcomes(outcomes, dry_run=dry_run)
        print("")
        print(format_publish_outcome_table(outcomes))
        print("")
        print(
            f"Sukses: {', '.join(summary.succeeded_platforms) or '-'} | "
            f"Gagal: {', '.join(summary.failed_platforms) or '-'}"
        )

        if dry_run:
            print(
                "DRY-RUN: tidak ada upload nyata dan videos_queue TIDAK diubah. "
                f"Status hipotetis: {summary.row_status or '(tidak berubah)'}"
            )
            return not summary.failed_platforms

        if not summary.any_ok:
            print(
                "TIDAK ADA post_id dari API. Status videos_queue TIDAK diubah "
                "(baris tetap scheduled untuk retry)."
            )
            return False

        all_existing = bool(outcomes) and all(o.skipped_existing for o in outcomes)
        current_status = str(row.get("status") or "")
        if all_existing and current_status in (
            DB_STATUS_PUBLISHED,
            DB_STATUS_DRAFT_INBOX,
            DB_STATUS_PROCESSING,
            DB_STATUS_PARTIAL,
        ):
            print(
                f"Semua platform sudah punya ID dan status row sudah '{current_status}'. "
                "Tidak ada perubahan."
            )
            return True

        patch: dict[str, Any] = dict(summary.patch)
        if summary.row_status:
            patch["status"] = summary.row_status

        if not persist_video_patch(client, video_id, patch):
            print("ERROR: hasil publish gagal disimpan ke Supabase. Cek manual (risiko duplikat).")
            return False

        print(f"DB updated: {patch}")

        if is_terminal_success_status(summary.row_status):
            if storage_path:
                cleaned = client.delete_mp4(storage_path)
                if cleaned:
                    persist_video_patch(client, video_id, {"storage_path": ""})
                    print(f"Storage dibersihkan: {storage_path}")
                else:
                    print(f"PERINGATAN: gagal hapus {storage_path}; cek manual.")
            if summary.row_status == DB_STATUS_PUBLISHED:
                print("Status akhir: PUBLISHED (API mengembalikan post_id untuk semua platform).")
            elif summary.row_status == DB_STATUS_DRAFT_INBOX:
                print(
                    "Status akhir: DRAFT_INBOX — TikTok masih draft di inbox, "
                    "BUKAN tayang publik. Tekan Post di aplikasi TikTok."
                )
            elif summary.row_status == DB_STATUS_PROCESSING:
                print(
                    "Status akhir: PROCESSING — TikTok menerima upload tetapi belum "
                    "mengonfirmasi tayang publik."
                )
        elif summary.row_status == DB_STATUS_PARTIAL:
            print(
                "Status akhir: PARTIAL — sebagian platform sukses, sebagian gagal. "
                "MP4 dipertahankan untuk retry."
            )

    return not summary.failed_platforms


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    load_dotenv_fallback()
    load_system_settings_into_env()
    env = dict(os.environ)
    config = WorkerConfig.from_env()
    runtimes = inspect_all_platforms(config, env=env)

    if args.check:
        configured = _print_platform_check(runtimes, env)
        return EXIT_OK if configured else EXIT_CONFIG

    if not (args.due or args.video_id):
        print("Pilih salah satu: --check, --due, atau --id <video_id>.")
        print("Contoh: python cloud-workers/publish_now.py --check")
        return EXIT_CONFIG

    configured = _print_platform_check(runtimes, env)
    if not configured:
        return EXIT_CONFIG

    if not config.has_supabase:
        print("=" * 78)
        print("ERROR: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.")
        print("Tidak ada baris yang dibaca dan tidak ada upload.")
        print("=" * 78)
        return EXIT_CONFIG

    limit = max(1, int(args.limit))
    client = SupabaseRestClient(config.supabase_url, config.supabase_service_key)
    rows: list[dict[str, Any]] = []
    try:
        if args.video_id:
            row = client.fetch_video_by_id(args.video_id)
            if row is None:
                print(f"ERROR: video id '{args.video_id}' tidak ditemukan di videos_queue.")
                return EXIT_FAILED
            rows = [row]
        else:
            now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
            rows = client.fetch_due_scheduled_videos(now_iso, limit=limit)

        if not rows:
            print(
                "Tidak ada video yang perlu diproses"
                + (f" (status=scheduled, due <= {now_iso})." if args.due else ".")
            )
            return EXIT_OK

        print(f"\nAkan memproses {len(rows)} baris. Mode: {'DRY-RUN' if args.dry_run else 'LIVE'}.")
        success_count = 0
        failed_count = 0
        for index, row in enumerate(rows, start=1):
            _print_row_header(row, index, len(rows))
            ok = _process_row(
                client,
                row,
                runtimes,
                configured,
                config,
                dry_run=args.dry_run,
                env=env,
            )
            if ok:
                success_count += 1
            else:
                failed_count += 1
    finally:
        client.close()

    print("")
    print("=" * 78)
    print(
        f"RINGKASAN: {success_count} baris sukses, {failed_count} baris gagal/ditahan."
    )
    print("=" * 78)
    return EXIT_OK if failed_count == 0 else EXIT_FAILED


if __name__ == "__main__":
    raise SystemExit(main())
