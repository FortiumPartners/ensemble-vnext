# TRD: Two-Phase Four-Task Fixture

**Version**: 1.0.0
**Source PRD**: [docs/PRD/two-phase-four-task.md](../PRD/two-phase-four-task.md)

A small TRD with two phases and four tasks, used to check the beads plan against Sunstone's own shape.

## 4. Master Task List

### 4.1 Phase 1: Build the core

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| FX-B001 | Write the parser module (2h) | AC-F1.1, D1 | `jest` | None | Parser returns tasks |
| FX-B002 | Write the planner module (3h) | AC-F1.2 | `jest` | FX-B001 | Planner returns a plan |

### 4.2 Phase 2: Wire it in

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| FX-B003 | Wire the planner into the command (1.5h) | AC-F2.1 | `jest` | FX-B002 | Command prints the plan |
| FX-B004 | Document the command (1h) | AC-F2.2 | | None | README names the command |

## 9. Task Grounding

### FX-B001
- **Touches:** `packages/core/lib/parser.js`, `packages/core/lib/parser.test.js`

### FX-B002
- **Touches:** `packages/core/lib/planner.js`

### FX-B003
- **Touches:** `packages/core/commands/plan.md`

### FX-B004
- **Touches:** `README.md`
