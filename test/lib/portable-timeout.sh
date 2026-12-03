#!/usr/bin/env bash
# =============================================================================
# portable-timeout.sh - the one definition of smoke_timeout
# =============================================================================
# Sourced by test/smoke/lib/assert.sh and test/evals/framework/run-session.sh.
# Holds only the function: it sets no shell options and keeps no state, so it is
# safe to source from a script with its own `set` flags.
# =============================================================================

# smoke_timeout <seconds> <cmd...> - portable timeout wrapper.
#
# Prefers GNU `timeout`/`gtimeout` when present. Neither ships by default on
# macOS without `brew install coreutils` (confirmed absent on the machine
# this harness was built on) — falls back to a perl fork/alarm/kill
# implementation so the harness doesn't silently require a package the base
# OS doesn't provide. Exit 124 signals a timeout, matching GNU `timeout`'s
# convention, so callers can treat 124 uniformly regardless of which path ran.
smoke_timeout() {
    local secs="$1"
    shift
    if command -v timeout &>/dev/null; then
        timeout "$secs" "$@"
        return $?
    elif command -v gtimeout &>/dev/null; then
        gtimeout "$secs" "$@"
        return $?
    else
        perl -e '
            my $secs = shift @ARGV;
            my $pid = fork();
            if (!defined $pid) { exit 127; }
            if ($pid == 0) { exec @ARGV or exit 127; }
            my $fired = 0;
            local $SIG{ALRM} = sub { $fired = 1; kill "TERM", $pid; sleep 1; kill "KILL", $pid; };
            alarm($secs);
            waitpid($pid, 0);
            alarm(0);
            my $rc = $?;
            # 124 whenever the alarm fired, as GNU timeout does, even if the
            # child caught TERM and exited with a status of its own.
            exit(($fired || ($rc & 127)) ? 124 : ($rc >> 8));
        ' "$secs" "$@"
        return $?
    fi
}
