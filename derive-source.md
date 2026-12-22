## Reproduction

### Steps
Run plain `/implement-trd` headless on a fixture TRD; list the `contracts/` files the lead read, in order.

### Actual
3 of 14 runs in the 4.17.20 comparison ran a step (verification, or a checkpoint commit) without reading its file. Root cause [read]: the core says to open a file "only when its step first starts" but nothing marks where a step starts, and hand-offs in the step files name a step number, never the file.

### Expected
All 14 default-path files read, each before its step's first action.

