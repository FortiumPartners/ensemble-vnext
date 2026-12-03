// Load-time stub only: trd-cli.js -> beads-label.js -> toolchain/config.js requires ajv at module load; req-status/verify never call it.
module.exports = class Ajv { constructor() {} compile() { const f = () => true; f.errors = null; return f; } addFormat() { return this; } addSchema() { return this; } };
