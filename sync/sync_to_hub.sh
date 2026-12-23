#!/usr/bin/env bash
# Push this Mac's AI sessions & usage to the Personal Workflow Hub Google Sheet.
# Everything lives in sync_to_hub.py; arguments (quota, --dry-run) are passed through.
exec python3 "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/sync_to_hub.py" "$@"
