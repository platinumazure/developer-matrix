#!/usr/bin/env bash
# Claude Code hook: fires on agent notifications, routes to Developer Matrix command bus.
#
# Usage in Claude Code settings:
#   Hook event: "Notification" (or "Stop" for session end)
#   Command: /path/to/developer-matrix/hooks/claude-code/notification.sh
#
# The hook receives JSON on stdin. For "request-input" events, it blocks until
# the user responds in the Developer Matrix dashboard, then writes the response
# to stdout so Claude Code can resume.
#
# If the user responds directly in Claude Code (bypassing the dashboard), the
# next hook invocation cancels the stale pending command so the dashboard
# dismisses the input prompt automatically.
#
# Environment variables (optional overrides):
#   DEVELOPER_MATRIX_URL  — base URL of the server (default: http://localhost:3001)
#   DEVELOPER_MATRIX_POLL_INTERVAL — seconds between polls (default: 2)
#   DEVELOPER_MATRIX_POLL_TIMEOUT  — max seconds to wait for input (default: 300)

set -euo pipefail

MATRIX_URL="${DEVELOPER_MATRIX_URL:-http://localhost:3001}"
POLL_INTERVAL="${DEVELOPER_MATRIX_POLL_INTERVAL:-2}"
POLL_TIMEOUT="${DEVELOPER_MATRIX_POLL_TIMEOUT:-300}"

# Read stdin (hook payload from Claude Code)
INPUT="$(cat)"

# Extract fields from the hook payload
HOOK_EVENT_NAME="$(echo "$INPUT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('hook_event_name',''))" 2>/dev/null || echo "")"
SESSION_ID="$(echo "$INPUT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('session_id',''))" 2>/dev/null || echo "")"
MESSAGE="$(echo "$INPUT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('message',''))" 2>/dev/null || echo "")"
CWD="$(echo "$INPUT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('cwd',''))" 2>/dev/null || echo "")"

# ── Stale command cancellation ───────────────────────────────────────────────
# If the user responded directly in Claude Code, a previous Notification hook
# may have left a pending command in the database. Cancel it now so the
# dashboard dismisses the input prompt.
#
# The commandId is written to a temp file when the command is submitted.
# It is cleared (deleted) when polling ends normally (completed/cancelled/failed).

PENDING_CMD_FILE="/tmp/dm-cmd-${SESSION_ID}"

cancel_stale_command() {
  if [[ -f "$PENDING_CMD_FILE" ]]; then
    local stale_id
    stale_id="$(cat "$PENDING_CMD_FILE" 2>/dev/null || echo "")"
    if [[ -n "$stale_id" ]]; then
      # Fire-and-forget — ignore errors (command may already be resolved)
      curl -sf -X POST "${MATRIX_URL}/api/modules/agent-tracker/commands/${stale_id}/cancel" \
        -o /dev/null 2>/dev/null || true
    fi
    rm -f "$PENDING_CMD_FILE"
  fi
}

# If the server isn't running, exit silently — don't break the agent loop
if ! curl -sf "${MATRIX_URL}/api/modules" -o /dev/null 2>/dev/null; then
  # Still clean up the temp file so stale state doesn't linger
  rm -f "$PENDING_CMD_FILE"
  exit 0
fi

# Cancel any leftover pending command from a previous hook invocation
cancel_stale_command

# ── Session lifecycle events ────────────────────────────────────────────────

if [[ "$HOOK_EVENT_NAME" == "Stop" ]]; then
  # Agent session ended — update session status
  curl -sf -X POST "${MATRIX_URL}/api/modules/agent-tracker/sessions/${SESSION_ID}/stop" \
    -H "Content-Type: application/json" \
    -d "{\"message\": $(echo "$MESSAGE" | python3 -c "import sys,json; print(json.dumps(sys.stdin.read().strip()))" 2>/dev/null || echo '""')}" \
    -o /dev/null 2>/dev/null || true
  exit 0
fi

if [[ "$HOOK_EVENT_NAME" == "PreToolUse" ]] || [[ "$HOOK_EVENT_NAME" == "PostToolUse" ]]; then
  # Tool use events — forward as session heartbeat/activity update
  TOOL_NAME="$(echo "$INPUT" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('tool_name',''))" 2>/dev/null || echo "")"
  curl -sf -X POST "${MATRIX_URL}/api/modules/agent-tracker/sessions/${SESSION_ID}/activity" \
    -H "Content-Type: application/json" \
    -d "$(python3 -c "import json,sys; print(json.dumps({'event': sys.argv[1], 'tool': sys.argv[2], 'cwd': sys.argv[3]}))" "$HOOK_EVENT_NAME" "$TOOL_NAME" "$CWD" 2>/dev/null || echo '{}')" \
    -o /dev/null 2>/dev/null || true
  exit 0
fi

# ── Notification event (default) ────────────────────────────────────────────
# This is the primary hook for "agent needs user input" flows.

if [[ "$HOOK_EVENT_NAME" != "Notification" ]] && [[ -z "$HOOK_EVENT_NAME" ]]; then
  # Unknown or empty event — forward as generic notification and exit
  curl -sf -X POST "${MATRIX_URL}/api/modules/agent-tracker/sessions/${SESSION_ID}/notify" \
    -H "Content-Type: application/json" \
    -d "$INPUT" \
    -o /dev/null 2>/dev/null || true
  exit 0
fi

# Submit a request-input command to the command bus
PAYLOAD="$(python3 -c "
import sys, json

raw = sys.argv[1]
session_id = sys.argv[2]
message = sys.argv[3]
cwd = sys.argv[4]

try:
    data = json.loads(raw)
except Exception:
    data = {}

payload = {
    'sessionId': session_id,
    'prompt': message or data.get('message', ''),
    'context': {
        'cwd': cwd or data.get('cwd', ''),
        'hookPayload': data
    }
}
print(json.dumps(payload))
" "$INPUT" "$SESSION_ID" "$MESSAGE" "$CWD" 2>/dev/null)"

RESPONSE="$(curl -sf -X POST "${MATRIX_URL}/api/modules/agent-tracker/commands" \
  -H "Content-Type: application/json" \
  -d "{\"type\": \"request-input\", \"payload\": ${PAYLOAD}}" 2>/dev/null || echo "")"

if [[ -z "$RESPONSE" ]]; then
  # Server rejected or unreachable — exit cleanly
  exit 0
fi

COMMAND_ID="$(echo "$RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin).get('commandId',''))" 2>/dev/null || echo "")"

if [[ -z "$COMMAND_ID" ]]; then
  exit 0
fi

# Persist commandId so the next hook invocation can cancel it if needed
printf '%s' "$COMMAND_ID" > "$PENDING_CMD_FILE"

# ── Poll for user response ───────────────────────────────────────────────────

ELAPSED=0
while true; do
  if (( ELAPSED >= POLL_TIMEOUT )); then
    # Timed out — cancel the command so the dashboard cleans up
    curl -sf -X POST "${MATRIX_URL}/api/modules/agent-tracker/commands/${COMMAND_ID}/cancel" \
      -o /dev/null 2>/dev/null || true
    rm -f "$PENDING_CMD_FILE"
    exit 0
  fi

  RESULT="$(curl -sf "${MATRIX_URL}/api/modules/agent-tracker/commands/${COMMAND_ID}" 2>/dev/null || echo "")"
  STATUS="$(echo "$RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status',''))" 2>/dev/null || echo "")"

  if [[ "$STATUS" == "completed" ]]; then
    USER_INPUT="$(echo "$RESULT" | python3 -c "
import sys, json
d = json.load(sys.stdin)
result = d.get('result', {})
if isinstance(result, dict):
    print(result.get('userInput', ''))
else:
    print(result or '')
" 2>/dev/null || echo "")"
    rm -f "$PENDING_CMD_FILE"
    # Write user's response to stdout — Claude Code reads this
    printf '%s' "$USER_INPUT"
    exit 0
  fi

  if [[ "$STATUS" == "failed" ]]; then
    rm -f "$PENDING_CMD_FILE"
    exit 1
  fi

  # Command was cancelled externally (e.g., timeout endpoint or manual cancel)
  if [[ "$STATUS" == "cancelled" ]]; then
    rm -f "$PENDING_CMD_FILE"
    exit 0
  fi

  sleep "$POLL_INTERVAL"
  ELAPSED=$(( ELAPSED + POLL_INTERVAL ))
done
