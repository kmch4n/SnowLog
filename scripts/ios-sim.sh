#!/usr/bin/env bash
# Runs the iOS simulator workflow from a machine without a Mac and fetches its evidence.
#
#   scripts/ios-sim.sh [--ref REF] [--suite full|smoke] [--flows "05_techniques 06_tags"] [--out DIR] [--no-wait]
#       Dispatches .github/workflows/ios-simulator.yml on REF (default: the current
#       branch), finds the run through a request tag in its name, waits for it,
#       downloads the `ios-simulator` artifact and prints report.md.
#   scripts/ios-sim.sh --run RUN_ID [--out DIR]
#       Waits for an existing run (e.g. an automatic push or PR run) and fetches it.
#
# Exits 0 only when the run succeeded. The workflow tests the pushed REF, not the
# working tree, so push first. Needs gh with a token that can dispatch workflows.
# See docs/spec/verification-and-release.md.
set -euo pipefail

WORKFLOW=ios-simulator.yml
ARTIFACT=ios-simulator
ref=""
suite=full
flows=""
out=""
run_id=""
wait=1

usage() {
    sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
    exit "${1:-0}"
}

while [ $# -gt 0 ]; do
    case "$1" in
        --ref) ref=$2; shift 2 ;;
        --suite) suite=$2; shift 2 ;;
        --flows) flows=$2; shift 2 ;;
        --out) out=$2; shift 2 ;;
        --run) run_id=$2; shift 2 ;;
        --no-wait) wait=0; shift ;;
        -h | --help) usage 0 ;;
        *) echo "Unknown argument: $1" >&2; usage 2 ;;
    esac
done

cd "$(git rev-parse --show-toplevel)"
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)

if [ -z "$run_id" ]; then
    case "$suite" in full | smoke) ;; *) echo "--suite must be full or smoke" >&2; exit 2 ;; esac
    [ -n "$ref" ] || ref=$(git rev-parse --abbrev-ref HEAD)
    remote_sha=$(git ls-remote origin "refs/heads/$ref" | cut -f1)
    if [ -z "$remote_sha" ]; then
        echo "origin has no branch $ref; push it first." >&2
        exit 2
    fi
    if [ "$ref" = "$(git rev-parse --abbrev-ref HEAD)" ] && [ "$remote_sha" != "$(git rev-parse HEAD)" ]; then
        echo "warning: local HEAD differs from origin/$ref; the run tests ${remote_sha:0:7}." >&2
    fi

    request_id="agent-$(date +%Y%m%d%H%M%S)-$$"
    gh workflow run "$WORKFLOW" --repo "$repo" --ref "$ref" \
        -f suite="$suite" -f flows="$flows" -f request_id="$request_id"
    echo "Dispatched $WORKFLOW on $ref (${remote_sha:0:7}), request $request_id; looking for the run..."

    for _ in $(seq 1 30); do
        run_id=$(gh run list --repo "$repo" --workflow "$WORKFLOW" --event workflow_dispatch --limit 30 \
            --json databaseId,displayTitle \
            -q "map(select(.displayTitle | contains(\"[$request_id]\"))) | .[0].databaseId // empty")
        [ -n "$run_id" ] && break
        sleep 5
    done
    if [ -z "$run_id" ]; then
        echo "Could not find the dispatched run after 150 seconds." >&2
        exit 1
    fi
fi

echo "Run $run_id: https://github.com/$repo/actions/runs/$run_id"
[ "$wait" -eq 1 ] || exit 0

status=0
gh run watch "$run_id" --repo "$repo" --exit-status --interval 60 > /dev/null || status=$?
conclusion=$(gh run view "$run_id" --repo "$repo" --json conclusion -q .conclusion)
echo "Run $run_id finished: $conclusion"

[ -n "$out" ] || out="${TMPDIR:-/tmp}/snowlog-ios-sim/$run_id"
rm -rf "$out"
mkdir -p "$out"
if gh run download "$run_id" --repo "$repo" -n "$ARTIFACT" -D "$out"; then
    echo "Evidence: $out"
    if [ -f "$out/report.md" ]; then
        cat "$out/report.md"
    else
        echo "The artifact has no report.md." >&2
        status=1
    fi
else
    echo "No $ARTIFACT artifact could be downloaded for run $run_id." >&2
    status=1
fi

[ "$conclusion" = success ] || [ "$status" -ne 0 ] || status=1
exit "$status"
