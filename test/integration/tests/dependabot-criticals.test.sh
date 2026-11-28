#!/usr/bin/env bats
#
# Guards what cleared the critical Dependabot alerts (fix-dependabot-criticals
# TRD): the dependency bumps in the Fly.io skill examples, and the removal of
# test/evals/analysis-archive. The examples ship to user projects, so this test
# lives here and not under packages/skills/.
#
# The versions are floors, not exact pins: a later bump passes, a revert fails.

setup() {
    REPO_ROOT="$(cd "$BATS_TEST_DIRNAME/../../.." && pwd)"
    EXAMPLES="$REPO_ROOT/packages/skills/flyio/examples"
    NEXT_PKG="$EXAMPLES/nodejs-nextjs-web/package.json"
    DJANGO_REQS="$EXAMPLES/python-django-web/requirements.txt"
    ARCHIVE="test/evals/analysis-archive"
    EVALS_README="$REPO_ROOT/test/evals/README.md"
}

# The evals README section about the removed archive, on one line so that a
# re-wrap cannot split a phrase. Empty when the section is gone.
archive_note() {
    awk '/^## / { in_note = ($0 == "## The removed analysis archive") }
         in_note' "$EVALS_README" | tr '\n' ' '
}

# The version string package.json declares for $1, in either dependency block.
declared_version() {
    node -e '
        const pkg = require(process.argv[1]);
        const all = Object.assign({}, pkg.dependencies, pkg.devDependencies);
        process.stdout.write(all[process.argv[2]] || "");
    ' "$NEXT_PKG" "$1"
}

# True when version $1 is at least $2 (both MAJOR.MINOR.PATCH). A leading range
# operator is dropped, so a range is judged by the lowest version it admits.
# Anything else that is not three numbers fails.
at_least() {
    node -e '
        const parse = (v) => {
            const m = /^(?:\^|~=|~|>=|==)?(\d+)\.(\d+)\.(\d+)$/.exec(v);
            if (!m) process.exit(1);
            return m.slice(1).map(Number);
        };
        const have = parse(process.argv[1]);
        const floor = parse(process.argv[2]);
        const i = have.findIndex((n, k) => n !== floor[k]);
        process.exit(i === -1 || have[i] > floor[i] ? 0 : 1);
    ' "$1" "$2"
}

@test "flyio next.js example: next is at least 15.5.29" {
    version="$(declared_version next)"
    echo "next: '$version'"
    at_least "$version" 15.5.29
}

@test "flyio next.js example: eslint-config-next equals next" {
    next_version="$(declared_version next)"
    eslint_version="$(declared_version eslint-config-next)"
    echo "next: '$next_version' eslint-config-next: '$eslint_version'"
    [ -n "$next_version" ]
    [ "$eslint_version" = "$next_version" ]
}

@test "flyio django example: Django is at least 5.1.14" {
    version="$(sed -n 's/^Django\([=~>]=[0-9.]*\).*$/\1/p' "$DJANGO_REQS")"
    echo "Django: '$version'"
    at_least "$version" 5.1.14
}

# grep exits 1 for "no match"; 0 is a stale mention and 2 is a broken search.
@test "flyio example READMEs: none says Next.js 14 or Django 5.0" {
    run grep -rnE --include='README.md' \
        'Next(\.js)? 14([^0-9]|$)|Django 5\.0([^0-9]|$)' "$EXAMPLES"
    echo "$output"
    [ "$status" -eq 1 ]
}

# The index, not the disk: ignored local output may sit there without raising an
# alert. A failing git fails the test at the assignment.
@test "eval analysis archive: no path under it is tracked" {
    tracked="$(git -C "$REPO_ROOT" ls-files -- "$ARCHIVE")"
    echo "$tracked" | head -n 5
    [ -z "$tracked" ]
}

@test "evals README: records the archive's removal, date and git history" {
    note="$(archive_note)"
    echo "note: '$note'"
    echo "$note" | grep -qF 'analysis-archive/'
    echo "$note" | grep -qF 'removed on 2026-11-28'
    echo "$note" | grep -qE 'still in git +history'
}
