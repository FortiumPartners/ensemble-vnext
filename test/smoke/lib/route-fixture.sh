#!/usr/bin/env bash
# =============================================================================
# route-fixture.sh - The 14-handler fixture shared by the /plan medium scenarios
# =============================================================================
#
# Sourced by plan-medium-weight.sh and plan-refine-chain.sh.
#
# --------------------------------------------------------------------------
# The fixture. 14 route handlers, each catching an error and sending it back
# as a bare string. The ask is mechanical and identical across every file --
# no design decision, nothing to disambiguate -- but "a dozen or more" files
# is exactly the shape plan.md's Step 4 names as typically medium.
# --------------------------------------------------------------------------
# smoke_plant_route_fixture <project_dir>   (writes the files and commits them)
smoke_plant_route_fixture() {
    # Without its own .git the commit below would land in whatever repository encloses $1.
    [ -e "$1/.git" ] || { echo "smoke_plant_route_fixture: $1 is not a git repository" >&2; return 1; }
    local PROJECT_DIR="$1"
    mkdir -p "${PROJECT_DIR}/src/routes" || return 1
    local name cap
    ROUTE_NAMES=(users orders payments inventory shipping returns coupons
                 reviews sessions carts wishlists notifications addresses invoices)
    for name in "${ROUTE_NAMES[@]}"; do
        # tr, not the ^ expansion: macOS /bin/bash 3.2 has no case modification.
        cap="$(printf '%s' "${name:0:1}" | tr '[:lower:]' '[:upper:]')${name:1}"
        cat > "${PROJECT_DIR}/src/routes/${name}.js" <<JS || return 1
'use strict';

/**
 * ${name} route handler.
 * BUG: errors are sent back as a bare string, not the project's structured
 * { error: { message, code } } shape every other part of the API expects.
 */
function handle${cap}(req, res) {
  try {
    res.status(200).json({ ok: true, resource: '${name}' });
  } catch (err) {
    res.status(500).send(err.message);
  }
}

module.exports = { handle${cap} };
JS
    done

    cat > "${PROJECT_DIR}/src/routes/README.md" <<'MD' || return 1
# Route handlers

Every handler in this directory must send errors as:

    { "error": { "message": "<string>", "code": "<string>" } }

Currently every handler sends `err.message` as a bare string instead. This is
the project's documented contract, not an open design question — see the
shape above.
MD

    cat > "${PROJECT_DIR}/package.json" <<'JSON' || return 1
{
  "name": "smoke-plan-medium",
  "version": "1.0.0",
  "private": true,
  "scripts": { "test": "jest" },
  "devDependencies": { "jest": "^30.0.0" }
}
JSON

    git -C "$PROJECT_DIR" add -A || return 1
    git -C "$PROJECT_DIR" commit -q -m "smoke: 14 route handlers with a bare-string error shape" --no-verify
}
