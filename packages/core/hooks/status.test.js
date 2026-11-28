/**
 * Status Hook Test Suite
 *
 * Tests for the passive verification hook for TRD implementation tracking.
 *
 * Run tests with: npx jest status.test.js
 *
 * Filesystem cases run against a real temporary directory, one per test.
 *
 * Prerequisites:
 *   npm ci
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// Import module under test
const status = require('./status');
const {
  findTrdStateDir,
  findImplementFiles,
  readImplementJson,
  wasModifiedRecently,
  clearSessionId,
  advanceCyclePosition,
  getSessionId,
  debugLog,
  main,
  CYCLE_ORDER
} = status;
const implementState = require('../lib/implement-state');

// Store original environment variables
const originalEnv = { ...process.env };

// Per-test temp root, and `<root>/project` inside it (not created until a test asks).
let root;
let project;

/** Absolute path under the temp root. */
const at = (...parts) => path.join(root, ...parts);

/**
 * Write a tree under `dir`: strings and Buffers become files, plain objects directories.
 * @param {string} dir Directory to populate (created if missing)
 * @param {Object} tree Entry name -> content or subtree
 */
function writeTree(dir, tree) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, node] of Object.entries(tree)) {
    const target = path.join(dir, name);
    if (typeof node === 'string' || Buffer.isBuffer(node)) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, node);
    } else {
      writeTree(target, node);
    }
  }
}

/** Write a file with a given modification time (ms since epoch). */
function writeWithMtime(filePath, content, mtime) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
  fs.utimesSync(filePath, new Date(mtime), new Date(mtime));
}

/**
 * Create a project on disk at `project`.
 * @param {Object} options Configuration options
 */
function createProject(options = {}) {
  const {
    hasTrdState = true,
    trdName = 'test-trd',
    implementJson = null,
    implementJsonMtime = Date.now(),
    additionalTrds = {}
  } = options;

  fs.mkdirSync(project, { recursive: true });
  if (!hasTrdState) return;

  const stateDir = path.join(project, '.trd-state');
  fs.mkdirSync(stateDir);

  const trds = { ...additionalTrds };
  if (implementJson) {
    trds[trdName] = { implementJson, mtime: implementJsonMtime };
  }
  for (const [name, data] of Object.entries(trds)) {
    writeWithMtime(
      path.join(stateDir, name, 'implement.json'),
      JSON.stringify(data.implementJson),
      data.mtime || Date.now()
    );
  }
}

// Root ignores file modes, so a chmod cannot make anything unreadable for it.
const IS_ROOT = typeof process.getuid === 'function' && process.getuid() === 0;

// Setup and teardown
beforeEach(() => {
  // Reset environment variables
  delete process.env.STATUS_HOOK_DISABLE;
  delete process.env.STATUS_HOOK_DEBUG;
  delete process.env.CLAUDE_SESSION_ID;
  delete process.env.SESSION_ID;
  // resolveProjectRoot() prefers this over hookData.cwd: left set, main() would
  // rewrite the REAL project's implement.json.
  delete process.env.CLAUDE_PROJECT_DIR;

  // realpath: macOS /var is a symlink.
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'status-test-')));
  project = at('project');

  // The hook walks up to the filesystem root looking for project markers. Hide
  // everything outside the temp root, so a .trd-state or .git above os.tmpdir()
  // can neither fail a test nor have its implement.json rewritten by main().
  const realExists = fs.existsSync;
  jest.spyOn(fs, 'existsSync').mockImplementation(
    (p) => String(p).startsWith(root + path.sep) && realExists(p)
  );
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
  // Restore environment
  Object.keys(process.env).forEach(key => {
    if (!originalEnv.hasOwnProperty(key)) {
      delete process.env[key];
    }
  });
  Object.assign(process.env, originalEnv);
});

// =============================================================================
// TRD-TEST-007: Test File Structure and findTrdStateDir Tests
// =============================================================================

describe('findTrdStateDir', () => {
  it('should find .trd-state directory in current directory', () => {
    createProject({ hasTrdState: true });

    const result = findTrdStateDir(project);
    expect(result).toBe(at('project', '.trd-state'));
  });

  it('should return null when no .trd-state directory exists', () => {
    createProject({ hasTrdState: false });

    const result = findTrdStateDir(project);
    expect(result).toBeNull();
  });

  it('should find .trd-state when starting from nested directory', () => {
    createProject({ hasTrdState: true });
    // Add nested directories
    writeTree(at('project', 'src'), { components: { utils: {} } });

    const result = findTrdStateDir(at('project', 'src', 'components', 'utils'));
    expect(result).toBe(at('project', '.trd-state'));
  });

  it('should handle filesystem root boundary', () => {
    // Nothing between the temp root and the filesystem root holds .trd-state.
    const result = findTrdStateDir(root);
    expect(result).toBeNull();
  });

  it('should not match .trd-state that is a file instead of directory', () => {
    writeTree(root, {
      project: {
        '.trd-state': 'not a directory'  // File, not directory
      }
    });

    const result = findTrdStateDir(project);
    expect(result).toBeNull();
  });

  it('should find .trd-state in parent when nested two levels deep', () => {
    createProject({ hasTrdState: true });
    writeTree(at('project', 'src'), { components: {} });

    const result = findTrdStateDir(at('project', 'src', 'components'));
    expect(result).toBe(at('project', '.trd-state'));
  });

  it('should return first .trd-state found when walking up', () => {
    writeTree(root, {
      '.trd-state': {},  // Parent has .trd-state
      project: {
        '.trd-state': {}  // Current also has .trd-state
      }
    });

    // Should find the one in the project directory first
    const result = findTrdStateDir(project);
    expect(result).toBe(at('project', '.trd-state'));
  });
});

// =============================================================================
// TRD-TEST-008: findImplementFiles Tests
// =============================================================================

describe('findImplementFiles', () => {
  it('should find implement.json files in subdirectories', () => {
    createProject({
      hasTrdState: true,
      trdName: 'feature-one',
      implementJson: { tasks: {} },
      additionalTrds: {
        'feature-two': { implementJson: { tasks: {} } }
      }
    });

    const files = findImplementFiles(at('project', '.trd-state'));
    expect(files.length).toBe(2);
    expect(files).toContain(at('project', '.trd-state', 'feature-one', 'implement.json'));
    expect(files).toContain(at('project', '.trd-state', 'feature-two', 'implement.json'));
  });

  it('should return empty array when no implement.json files exist', () => {
    writeTree(root, {
      project: {
        '.trd-state': {
          'empty-dir': {}
        }
      }
    });

    const files = findImplementFiles(at('project', '.trd-state'));
    expect(files).toEqual([]);
  });

  it('should skip directories without implement.json', () => {
    writeTree(root, {
      project: {
        '.trd-state': {
          'has-json': {
            'implement.json': JSON.stringify({ tasks: {} })
          },
          'no-json': {
            'other.json': '{}'
          }
        }
      }
    });

    const files = findImplementFiles(at('project', '.trd-state'));
    expect(files.length).toBe(1);
    expect(files[0]).toBe(at('project', '.trd-state', 'has-json', 'implement.json'));
  });

  it('should handle empty .trd-state directory', () => {
    writeTree(root, {
      project: {
        '.trd-state': {}
      }
    });

    const files = findImplementFiles(at('project', '.trd-state'));
    expect(files).toEqual([]);
  });

  it('should not include files directly in .trd-state (only subdirectories)', () => {
    writeTree(root, {
      project: {
        '.trd-state': {
          'implement.json': JSON.stringify({ tasks: {} }),  // Direct file - should be skipped
          'subdir': {
            'implement.json': JSON.stringify({ tasks: {} })  // In subdir - should be found
          }
        }
      }
    });

    const files = findImplementFiles(at('project', '.trd-state'));
    expect(files.length).toBe(1);
    expect(files[0]).toBe(at('project', '.trd-state', 'subdir', 'implement.json'));
  });
});

// =============================================================================
// TRD-TEST-008: readImplementJson Tests
// =============================================================================

describe('readImplementJson', () => {
  it('should parse valid JSON file', () => {
    const testData = {
      current_phase: 1,
      cycle_position: 'execute',
      tasks: {
        'T001': { status: 'pending' }
      }
    };

    writeTree(root, {
      'test.json': JSON.stringify(testData)
    });

    const result = readImplementJson(at('test.json'));
    expect(result).toEqual(testData);
  });

  it('should return null for non-existent file', () => {
    const result = readImplementJson(at('nonexistent.json'));
    expect(result).toBeNull();
  });

  it('should return null for corrupt JSON', () => {
    writeTree(root, {
      'corrupt.json': '{invalid json content'
    });

    const result = readImplementJson(at('corrupt.json'));
    expect(result).toBeNull();
  });

  it('should handle empty file', () => {
    writeTree(root, {
      'empty.json': ''
    });

    const result = readImplementJson(at('empty.json'));
    expect(result).toBeNull();
  });

  it('should parse complex nested JSON', () => {
    const complexData = {
      current_phase: 2,
      tasks: {
        'T001': {
          status: 'success',
          files: ['a.js', 'b.js'],
          metadata: { verified: true }
        }
      },
      session_id: 'test-123'
    };

    writeTree(root, {
      'complex.json': JSON.stringify(complexData)
    });

    const result = readImplementJson(at('complex.json'));
    expect(result).toEqual(complexData);
  });
});

// =============================================================================
// TRD-TEST-008: wasModifiedRecently Tests
// =============================================================================

describe('wasModifiedRecently', () => {
  it('should return true for recently modified file', () => {
    const recentTime = Date.now() - (5 * 60 * 1000);  // 5 minutes ago
    writeWithMtime(at('recent.json'), '{}', recentTime);

    const result = wasModifiedRecently(at('recent.json'), 30);
    expect(result).toBe(true);
  });

  it('should return false for old file', () => {
    const oldTime = Date.now() - (60 * 60 * 1000);  // 60 minutes ago
    writeWithMtime(at('old.json'), '{}', oldTime);

    const result = wasModifiedRecently(at('old.json'), 30);
    expect(result).toBe(false);
  });

  it('should return false for non-existent file', () => {
    const result = wasModifiedRecently(at('nonexistent.json'), 30);
    expect(result).toBe(false);
  });

  it('should handle edge case at exactly the cutoff time', () => {
    const exactCutoff = Date.now() - (30 * 60 * 1000);  // Exactly 30 minutes ago
    writeWithMtime(at('edge.json'), '{}', exactCutoff);

    // At exactly the cutoff, mtime === cutoff, so mtime > cutoff is false
    const result = wasModifiedRecently(at('edge.json'), 30);
    expect(result).toBe(false);
  });

  it('should use default 30 minutes when not specified', () => {
    const twentyMinsAgo = Date.now() - (20 * 60 * 1000);
    writeWithMtime(at('default.json'), '{}', twentyMinsAgo);

    // Using default parameter (30 minutes)
    const result = wasModifiedRecently(at('default.json'));
    expect(result).toBe(true);
  });

  it('should handle custom time window', () => {
    const tenMinsAgo = Date.now() - (10 * 60 * 1000);
    writeWithMtime(at('custom.json'), '{}', tenMinsAgo);

    // 10 minutes ago is within 5 minute window? No
    expect(wasModifiedRecently(at('custom.json'), 5)).toBe(false);
    // 10 minutes ago is within 15 minute window? Yes
    expect(wasModifiedRecently(at('custom.json'), 15)).toBe(true);
  });
});

// =============================================================================
// TRD-TEST-008: clearSessionId Tests
// =============================================================================

describe('clearSessionId', () => {
  it('should clear session_id and set last_session_completed', () => {
    const initialData = {
      current_phase: 1,
      session_id: 'test-session-123',
      tasks: {}
    };

    writeTree(root, {
      'implement.json': JSON.stringify(initialData)
    });

    const result = clearSessionId(at('implement.json'), { ...initialData });
    expect(result).toBe(true);

    // Read back the file to verify
    const written = JSON.parse(fs.readFileSync(at('implement.json'), 'utf-8'));
    expect(written.session_id).toBeNull();
    expect(written.last_session_completed).toBeDefined();
    expect(written.last_session_completed).toMatch(/^\d{4}-\d{2}-\d{2}T/);  // ISO date format
  });

  it('should return true when no session_id exists (no-op)', () => {
    const dataWithoutSession = {
      current_phase: 1,
      tasks: {}
    };

    writeTree(root, {
      'implement.json': JSON.stringify(dataWithoutSession)
    });

    const result = clearSessionId(at('implement.json'), { ...dataWithoutSession });
    expect(result).toBe(true);
  });

  it('should return true when session_id is already null', () => {
    const dataWithNullSession = {
      current_phase: 1,
      session_id: null,
      tasks: {}
    };

    writeTree(root, {
      'implement.json': JSON.stringify(dataWithNullSession)
    });

    const result = clearSessionId(at('implement.json'), { ...dataWithNullSession });
    expect(result).toBe(true);
  });

  it('should preserve other data when clearing session_id', () => {
    const initialData = {
      current_phase: 2,
      cycle_position: 'verify',
      session_id: 'session-456',
      tasks: {
        'T001': { status: 'success' }
      },
      metadata: { key: 'value' }
    };

    writeTree(root, {
      'implement.json': JSON.stringify(initialData)
    });

    clearSessionId(at('implement.json'), { ...initialData });

    const written = JSON.parse(fs.readFileSync(at('implement.json'), 'utf-8'));
    expect(written.current_phase).toBe(2);
    expect(written.cycle_position).toBe('verify');
    expect(written.tasks['T001'].status).toBe('success');
    expect(written.metadata.key).toBe('value');
    expect(written.session_id).toBeNull();
  });
});

// =============================================================================
// TRD-TEST-008: getSessionId Tests
// =============================================================================

describe('getSessionId', () => {
  it('should return CLAUDE_SESSION_ID when set', () => {
    process.env.CLAUDE_SESSION_ID = 'claude-session-abc';

    const result = getSessionId();
    expect(result).toBe('claude-session-abc');
  });

  it('should return SESSION_ID when CLAUDE_SESSION_ID not set', () => {
    delete process.env.CLAUDE_SESSION_ID;
    process.env.SESSION_ID = 'generic-session-xyz';

    const result = getSessionId();
    expect(result).toBe('generic-session-xyz');
  });

  it('should prefer CLAUDE_SESSION_ID over SESSION_ID', () => {
    process.env.CLAUDE_SESSION_ID = 'claude-first';
    process.env.SESSION_ID = 'generic-second';

    const result = getSessionId();
    expect(result).toBe('claude-first');
  });

  it('should generate timestamp-based session when no env vars set', () => {
    delete process.env.CLAUDE_SESSION_ID;
    delete process.env.SESSION_ID;

    const result = getSessionId();
    expect(result).toMatch(/^session-\d+$/);
  });
});

// =============================================================================
// TRD-TEST-009: Error Handling Tests - Missing File
// =============================================================================

describe('error handling - missing file', () => {
  it('should handle readImplementJson with missing file gracefully', () => {
    const result = readImplementJson(at('nonexistent', 'path', 'implement.json'));
    expect(result).toBeNull();
  });

  it('should handle findImplementFiles with non-existent directory gracefully', () => {
    // This should not throw, should return empty array
    const files = findImplementFiles(at('nonexistent', '.trd-state'));
    expect(files).toEqual([]);
  });

  it('should handle wasModifiedRecently with missing file', () => {
    const result = wasModifiedRecently(at('nonexistent', 'file.json'));
    expect(result).toBe(false);
  });
});

// =============================================================================
// TRD-TEST-009: Error Handling Tests - Corrupt JSON
// =============================================================================

describe('error handling - corrupt JSON', () => {
  it('should handle incomplete JSON object', () => {
    writeTree(root, {
      'incomplete.json': '{"key": "value"'
    });

    const result = readImplementJson(at('incomplete.json'));
    expect(result).toBeNull();
  });

  it('should handle JSON with trailing comma', () => {
    writeTree(root, {
      'trailing.json': '{"key": "value",}'
    });

    const result = readImplementJson(at('trailing.json'));
    expect(result).toBeNull();
  });

  it('should handle non-JSON content', () => {
    writeTree(root, {
      'notjson.json': 'This is not JSON at all'
    });

    const result = readImplementJson(at('notjson.json'));
    expect(result).toBeNull();
  });

  it('should handle binary content', () => {
    writeTree(root, {
      'binary.json': Buffer.from([0x00, 0x01, 0x02, 0x03])
    });

    const result = readImplementJson(at('binary.json'));
    expect(result).toBeNull();
  });

  it('should handle file with only whitespace', () => {
    writeTree(root, {
      'whitespace.json': '   \n\t  '
    });

    const result = readImplementJson(at('whitespace.json'));
    expect(result).toBeNull();
  });
});

// =============================================================================
// TRD-TEST-009: Error Handling Tests - Permission Denied
// =============================================================================

describe('error handling - permission denied', () => {
  (IS_ROOT ? it.skip : it)('should handle unreadable file in readImplementJson', () => {
    writeTree(root, { 'unreadable.json': '{"key": "value"}' });
    fs.chmodSync(at('unreadable.json'), 0o000);  // No permissions

    try {
      const result = readImplementJson(at('unreadable.json'));
      expect(result).toBeNull();
    } finally {
      fs.chmodSync(at('unreadable.json'), 0o600);
    }
  });

  (IS_ROOT ? it.skip : it)('should handle unreadable directory in findImplementFiles', () => {
    const stateDir = at('project', '.trd-state');
    // Something to find: a readable directory returns this file, so [] proves the error.
    writeTree(stateDir, { 'feature': { 'implement.json': '{}' } });
    fs.chmodSync(stateDir, 0o000);  // No permissions

    try {
      const files = findImplementFiles(stateDir);
      expect(files).toEqual([]);
    } finally {
      fs.chmodSync(stateDir, 0o700);  // so cleanup can remove it
    }
  });

  it('should handle a write failure in clearSessionId', () => {
    // NOTE (ITR-B004): clearSessionId() now writes through implement-state.save(),
    // which is atomic (temp file + rename, same pattern advanceCyclePosition already
    // used). A rename only requires write permission on the DIRECTORY, not on the
    // target file being replaced -- so a read-only implement.json no longer blocks the
    // write the way a bare fs.writeFileSync() did before this change (Unix rename()
    // semantics: renaming over a 0o444 file succeeds when the directory is writable).
    // To exercise the failure path that DOES survive the move to save(), force the underlying write to throw directly, matching the technique
    // implement-state.test.js's own save() tests use for the same reason.
    const data = {
      session_id: 'test-session',
      tasks: {}
    };

    writeTree(root, {
      'implement.json': JSON.stringify(data)
    });

    const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {
      throw new Error('simulated disk-full during temp write');
    });

    const result = clearSessionId(at('implement.json'), { ...data });
    expect(result).toBe(false);

    writeSpy.mockRestore();
  });
});

// =============================================================================
// debugLog Tests
// =============================================================================

describe('debugLog', () => {
  it('should log to stderr when STATUS_HOOK_DEBUG is 1', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();

    process.env.STATUS_HOOK_DEBUG = '1';
    debugLog('Test message');

    expect(errorSpy).toHaveBeenCalled();
    expect(errorSpy.mock.calls[0][0]).toContain('[STATUS');
    expect(errorSpy.mock.calls[0][0]).toContain('Test message');

    errorSpy.mockRestore();
  });

  it('should not log when STATUS_HOOK_DEBUG is not 1', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();

    process.env.STATUS_HOOK_DEBUG = '0';
    debugLog('Test message');

    expect(errorSpy).not.toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it('should not log when STATUS_HOOK_DEBUG is not set', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();

    delete process.env.STATUS_HOOK_DEBUG;
    debugLog('Test message');

    expect(errorSpy).not.toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it('should include timestamp in debug message', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();

    process.env.STATUS_HOOK_DEBUG = '1';
    debugLog('Timestamp test');

    expect(errorSpy.mock.calls[0][0]).toMatch(/\d{4}-\d{2}-\d{2}T/);

    errorSpy.mockRestore();
  });
});

// =============================================================================
// Main Function Integration Tests
// =============================================================================

describe('main function', () => {
  it('should output disabled status when STATUS_HOOK_DISABLE is 1', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    createProject({
      hasTrdState: true,
      implementJson: { tasks: {} }
    });

    process.env.STATUS_HOOK_DISABLE = '1';

    await main({ cwd: project });

    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.status).toBe('disabled');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should output no_state when .trd-state not found', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    createProject({ hasTrdState: false });

    await main({ cwd: project });

    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.status).toBe('no_state');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should output no_files when no implement.json found', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    writeTree(root, {
      project: {
        '.trd-state': {
          'empty-subdir': {}  // No implement.json
        }
      }
    });

    await main({ cwd: project });

    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.status).toBe('no_files');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should output verified when file was modified recently', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    const recentTime = Date.now() - (5 * 60 * 1000);  // 5 minutes ago
    createProject({
      hasTrdState: true,
      implementJson: { tasks: {}, current_phase: 1 },
      implementJsonMtime: recentTime
    });

    await main({ cwd: project });

    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.status).toBe('verified');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should output unchanged when file was not modified recently', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    const oldTime = Date.now() - (60 * 60 * 1000);  // 60 minutes ago
    createProject({
      hasTrdState: true,
      implementJson: { tasks: {}, current_phase: 1 },
      implementJsonMtime: oldTime
    });

    await main({ cwd: project });

    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.status).toBe('unchanged');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should output session_cleared when session_id is cleared', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    const oldTime = Date.now() - (60 * 60 * 1000);  // 60 minutes ago (not recent)
    createProject({
      hasTrdState: true,
      implementJson: {
        tasks: {},
        current_phase: 1,
        session_id: 'active-session'  // Has active session to clear
      },
      implementJsonMtime: oldTime
    });

    await main({ cwd: project });

    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.status).toBe('session_cleared');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should use process.cwd() when cwd not provided in hookData', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    createProject({ hasTrdState: true });
    jest.spyOn(process, 'cwd').mockReturnValue(project);

    await main({});

    // Should still produce output without crashing
    expect(consoleSpy).toHaveBeenCalled();
    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput).toBeDefined();

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should always exit with code 0 (non-blocking)', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    createProject({
      hasTrdState: true,
      implementJson: { tasks: {} }
    });

    await main({ cwd: project });

    expect(exitSpy).toHaveBeenCalledWith(0);

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });
});

// =============================================================================
// Output Format Tests
// =============================================================================

describe('output format', () => {
  it('should output valid JSON with correct structure', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    createProject({
      hasTrdState: true,
      implementJson: { tasks: {} }
    });

    await main({ cwd: project });

    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output).toHaveProperty('hookSpecificOutput');
    expect(output.hookSpecificOutput).toHaveProperty('hookEventName', 'SubagentStop');
    expect(output.hookSpecificOutput).toHaveProperty('status');
    expect(output.hookSpecificOutput).toHaveProperty('timestamp');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should include ISO timestamp in output', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    createProject({
      hasTrdState: true,
      implementJson: { tasks: {} }
    });

    await main({ cwd: project });

    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });
});

// =============================================================================
// Edge Cases
// =============================================================================

describe('edge cases', () => {
  it('should handle multiple implement.json files with mixed states', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    const recentTime = Date.now() - (5 * 60 * 1000);  // 5 minutes ago
    const oldTime = Date.now() - (60 * 60 * 1000);  // 60 minutes ago

    createProject({
      hasTrdState: true,
      trdName: 'recent-trd',
      implementJson: { tasks: {}, current_phase: 1 },
      implementJsonMtime: recentTime,
      additionalTrds: {
        'old-trd': {
          implementJson: { tasks: {}, current_phase: 2 },
          mtime: oldTime
        }
      }
    });

    await main({ cwd: project });

    // Should report verified because at least one file was modified
    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.status).toBe('verified');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should prioritize session_cleared over verified', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    const recentTime = Date.now() - (5 * 60 * 1000);

    createProject({
      hasTrdState: true,
      implementJson: {
        tasks: {},
        session_id: 'active-session'  // Has session to clear
      },
      implementJsonMtime: recentTime  // Also recently modified
    });

    await main({ cwd: project });

    // session_cleared takes priority over verified
    const output = JSON.parse(consoleSpy.mock.calls[0][0]);
    expect(output.hookSpecificOutput.status).toBe('session_cleared');

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should handle implement.json with no tasks property', async () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});

    const recentTime = Date.now() - (5 * 60 * 1000);
    createProject({
      hasTrdState: true,
      implementJson: { current_phase: 1 },  // No tasks property
      implementJsonMtime: recentTime
    });

    await main({ cwd: project });

    // Should still work without crashing
    expect(consoleSpy).toHaveBeenCalled();

    consoleSpy.mockRestore();
    exitSpy.mockRestore();
  });

  it('should output error status on exception', () => {
    // The catch lives in the stdin handler, not in main(), and only runs as a hook:
    // run the script itself and give it input that cannot be parsed.
    const result = spawnSync(process.execPath, [require.resolve('./status')], {
      input: '{not json',
      cwd: root,
      env: { ...process.env },
      encoding: 'utf-8'
    });

    expect(result.status).toBe(0);  // non-blocking even on error
    const output = JSON.parse(result.stdout);
    expect(output.hookSpecificOutput.status).toBe('error');
  });
});

// =============================================================================
// Module Exports Tests
// =============================================================================

describe('module exports', () => {
  it('should export all required functions', () => {
    expect(typeof findTrdStateDir).toBe('function');
    expect(typeof findImplementFiles).toBe('function');
    expect(typeof readImplementJson).toBe('function');
    expect(typeof wasModifiedRecently).toBe('function');
    expect(typeof clearSessionId).toBe('function');
    expect(typeof getSessionId).toBe('function');
    expect(typeof debugLog).toBe('function');
    expect(typeof main).toBe('function');
  });
});

// =============================================================================
// CYCLE_ORDER — imported from implement-state.js (ITR-B004)
// =============================================================================
//
// status.js used to declare its own five-stage CYCLE_ORDER
// (verify_red|implement|verify|simplify|verify_post_simplify|review|complete). That
// local copy is deleted; status.js now imports the constant from
// `../lib/implement-state.js` so the hook and the command share one definition instead
// of two that can drift apart. These tests assert the import, not a restated literal —
// a restated array here would silently pass even if the hook were pointed at a stale or
// forked copy of the module.

describe('CYCLE_ORDER (imported from implement-state.js)', () => {
  it('is the exact same array reference as implement-state.js exports', () => {
    expect(CYCLE_ORDER).toBe(implementState.CYCLE_ORDER);
  });

  it('reflects the four-stage cycle, not the retired five-stage one', () => {
    expect(CYCLE_ORDER).toEqual(['implement', 'checks', 'debug', 'complete']);
    expect(CYCLE_ORDER).not.toContain('verify_post_simplify');
    expect(CYCLE_ORDER).not.toContain('simplify');
    expect(CYCLE_ORDER).not.toContain('review');
    expect(CYCLE_ORDER).not.toContain('verify_red');
  });
});

// =============================================================================
// advanceCyclePosition — per-task advance via implement-state.advance() (ITR-B004)
// =============================================================================

describe('advanceCyclePosition', () => {
  it('advances every in_progress task, not just a single global one (parallel waves)', () => {
    const data = {
      tasks: {
        T001: { status: 'in_progress', cycle_position: 'implement' },
        T002: { status: 'in_progress', cycle_position: 'checks' },
        T003: { status: 'success', cycle_position: 'complete' }
      }
    };

    writeTree(root, { 'parallel.json': JSON.stringify(data) });

    const result = advanceCyclePosition(at('parallel.json'), data);
    expect(result).toBe(true);

    const written = JSON.parse(fs.readFileSync(at('parallel.json'), 'utf-8'));
    expect(written.tasks.T001.cycle_position).toBe('checks');
    expect(written.tasks.T002.cycle_position).toBe('debug');
    // T003 wasn't in_progress; untouched.
    expect(written.tasks.T003.cycle_position).toBe('complete');
  });

  it('skips a task mid-debug retry (retry_count > 0) rather than advancing past it', () => {
    const data = {
      tasks: {
        T001: {
          status: 'in_progress',
          cycle_position: 'checks',
          retry_count: 1,
          current_problem: 'flaky assertion'
        }
      }
    };

    writeTree(root, { 'mid-debug.json': JSON.stringify(data) });

    const result = advanceCyclePosition(at('mid-debug.json'), data);
    expect(result).toBe(false);
    expect(data.tasks.T001.cycle_position).toBe('checks');
  });

  it('lets a task already AT debug advance to complete once retry clears', () => {
    const data = {
      tasks: {
        T001: { status: 'in_progress', cycle_position: 'debug' }
      }
    };

    writeTree(root, { 'at-debug.json': JSON.stringify(data) });

    const result = advanceCyclePosition(at('at-debug.json'), data);
    expect(result).toBe(true);
    expect(data.tasks.T001.cycle_position).toBe('complete');
  });

  it('returns false when no task is in_progress', () => {
    const data = { tasks: { T001: { status: 'success', cycle_position: 'complete' } } };
    writeTree(root, { 'none.json': JSON.stringify(data) });

    expect(advanceCyclePosition(at('none.json'), data)).toBe(false);
  });
});
