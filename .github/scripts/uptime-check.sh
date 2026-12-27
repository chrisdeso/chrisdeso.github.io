#!/usr/bin/env bash
# External uptime check for chrisdeso.com, run by .github/workflows/uptime.yml.
#
# Checks each page (HTTP 200, body contains MATCH, total time < MAX_TIME s) and the TLS
# certificate (valid for > CERT_MIN_DAYS days). Every check is retried RETRIES times with
# backoff before it counts as failed. Then it syncs one GitHub issue labelled `uptime`:
#   failing, no open issue        -> open "Site down: <summary>"
#   failing, failure set changed  -> comment on the open issue
#   failing, same failure set     -> nothing (no spam)
#   passing, open issue           -> comment and close
#
# Exit status: 0 whenever the checks ran (site up or down: the issue is the alert);
# non-zero only if the monitor itself broke (e.g. gh/API errors), so a red run means
# "the monitor is broken", which the homelab watches for.
#
# Local test without touching GitHub:  DRY_RUN=1 .github/scripts/uptime-check.sh
# Simulate an outage:                  DRY_RUN=1 PATHS="/ /no-such-page/" .github/scripts/uptime-check.sh
set -euo pipefail

SITE="${SITE:-https://chrisdeso.com}"
PATHS="${PATHS:-/ /blog/ /projects/ /now/ /blog/2026/12/rtpscope/ /blog/2026/12/listening-to-the-pantanal/}"
MATCH="${MATCH:-Chris de Sousa}"
MAX_TIME="${MAX_TIME:-5}"
CERT_MIN_DAYS="${CERT_MIN_DAYS:-14}"
RETRIES="${RETRIES:-3}"
BACKOFF="${BACKOFF:-10}"   # seconds; attempt n waits BACKOFF*n before retrying
DRY_RUN="${DRY_RUN:-0}"
LABEL="uptime"
HOST="${SITE#https://}"; HOST="${HOST%%/*}"

work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
summary_file="${GITHUB_STEP_SUMMARY:-/dev/null}"

# One attempt at a page. Prints a reason and returns 1 on failure.
check_page() {
  local url="$1" out code time
  if ! out="$(curl -sS -o "$work/body" -w '%{http_code} %{time_total}' \
        --max-time 15 -A 'chrisdeso-uptime-check (GitHub Actions)' "$url" 2>"$work/err")"; then
    echo "curl error: $(sed 's/^curl: //' "$work/err" | head -n1)"; return 1
  fi
  read -r code time <<<"$out"
  [[ "$code" == 200 ]] || { echo "HTTP $code"; return 1; }
  grep -qF "$MATCH" "$work/body" || { echo "body missing \"$MATCH\""; return 1; }
  awk -v t="$time" -v m="$MAX_TIME" 'BEGIN { exit !(t < m) }' || { echo "slow: ${time}s (limit ${MAX_TIME}s)"; return 1; }
  echo "200 in ${time}s"
}

# One attempt at the certificate.
check_cert() {
  local pem end
  pem="$(openssl s_client -connect "$HOST:443" -servername "$HOST" </dev/null 2>/dev/null \
         | openssl x509 2>/dev/null)" || { echo "could not fetch certificate"; return 1; }
  end="$(openssl x509 -noout -enddate <<<"$pem" | cut -d= -f2)"
  if openssl x509 -noout -checkend $((CERT_MIN_DAYS * 86400)) <<<"$pem" >/dev/null; then
    echo "expires $end"
  else
    echo "expires $end (< ${CERT_MIN_DAYS} days)"; return 1
  fi
}

# with_retries NAME CMD ARGS...: retry with backoff; record result.
failures=()   # "name|reason"
with_retries() {
  local name="$1"; shift
  local attempt msg ok
  for ((attempt = 1; attempt <= RETRIES; attempt++)); do
    if msg="$("$@")"; then ok=1; else ok=0; fi
    msg="$(printf '%s' "$msg" | tr '\n|' '  ')"   # one line, no table/record separators
    if ((ok)); then
      echo "PASS $name: $msg"; echo "| \`$name\` | pass | $msg |" >>"$summary_file"; return 0
    fi
    echo "     $name attempt $attempt/$RETRIES failed: $msg"
    if ((attempt < RETRIES)); then sleep $((BACKOFF * attempt)); fi
  done
  echo "FAIL $name: $msg"; echo "| \`$name\` | **FAIL** | $msg |" >>"$summary_file"
  failures+=("$name|$msg")
}

{ echo "### Uptime check: $SITE"; echo; echo "| Check | Result | Detail |"; echo "|---|---|---|"; } >>"$summary_file"
for p in $PATHS; do with_retries "$p" check_page "$SITE$p"; done
with_retries "tls-cert" check_cert

# --- GitHub issue sync -------------------------------------------------------------------
gh_do() {  # mutating gh calls go through here so DRY_RUN can intercept them
  if [[ "$DRY_RUN" == 1 ]]; then printf '[dry-run] gh'; printf ' %q' "$@"; echo; else gh "$@"; fi
}

now="$(date -u '+%Y-%m-%d %H:%M UTC')"
run_url="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-local}/actions/runs/${GITHUB_RUN_ID:-0}"

# Failure set = sorted names of failing checks (reasons vary run to run, names don't).
failset=""; details=""
if ((${#failures[@]})); then
  failset="$(printf '%s\n' "${failures[@]}" | cut -d'|' -f1 | LC_ALL=C sort | paste -sd' ' -)"
  details="$(printf '%s\n' "${failures[@]}" | awk -F'|' '{ printf "- `%s`: %s\n", $1, $2 }')"
fi
marker="<!-- uptime-failset: ${failset} -->"

if [[ "$DRY_RUN" == 1 && -z "${GH_REPO:-}" ]]; then
  echo "[dry-run] no GH_REPO set: assuming no open issue"; issue=""
else
  gh_do label create "$LABEL" --color d73a4a --description "External uptime check (uptime.yml)" --force >/dev/null
  issue="$(gh issue list --label "$LABEL" --state open --limit 1 --json number --jq '.[0].number // empty')"
fi

if [[ -n "$failset" ]]; then
  count=${#failures[@]}
  title="Site down: $(printf '%s' "$failset" | sed 's/ /, /g') failing"
  ((${#title} > 120)) && title="Site down: $count checks failing on $HOST"
  body="$(printf '%s\n\nFailing checks on %s as of %s (each retried %s times):\n\n%s\n\nRun: %s\n\nThis issue is managed by `.github/workflows/uptime.yml`; it is commented on when the set of failing checks changes and closed automatically on recovery.' \
    "$marker" "$SITE" "$now" "$RETRIES" "$details" "$run_url")"
  if [[ -z "$issue" ]]; then
    echo "Opening issue: $title"
    gh_do issue create --title "$title" --label "$LABEL" --body "$body"
  else
    last="$(gh issue view "$issue" --json body,comments \
      --jq '[.body] + [.comments[].body] | map(select(test("<!-- uptime-failset:"))) | last // ""' \
      | grep -o '<!-- uptime-failset:[^>]*-->' | tail -n1 || true)"
    if [[ "$last" == "$marker" ]]; then
      echo "Issue #$issue already reports this failure set; not commenting."
    else
      echo "Failure set changed; commenting on #$issue"
      gh_do issue comment "$issue" --body "$(printf '%s\n\nFailing checks changed (%s):\n\n%s\n\nRun: %s' "$marker" "$now" "$details" "$run_url")"
    fi
  fi
  echo "::warning::Site checks failing: $failset"
elif [[ -n "$issue" ]]; then
  echo "All checks pass; closing #$issue"
  gh_do issue comment "$issue" --body "Recovered: all checks passing as of $now. Run: $run_url"
  gh_do issue close "$issue"
else
  echo "All checks pass."
fi
