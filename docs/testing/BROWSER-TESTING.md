# Browser Testing

## Record System IndexedDB integration test

The manual browser harness is available at `tests/browser/record-system.html`.

1. Serve the repository root over HTTP(S) (ES modules and IndexedDB should not be tested from a `file://` URL).
2. Open `/tests/browser/record-system.html` in a modern browser.
3. Select **テストを実行** and confirm all checks pass.
4. The harness creates a uniquely named temporary database and deletes it after the run. It does not open or modify the application's production database.

The checks cover record creation and persistence, version increments, stale-write rejection, archive, trash, restore, and history entries. This is a manual browser integration test; it is not yet part of the GitHub Actions CI pipeline.


## Core Services browser integration test

The cross-service harness is available at `tests/browser/core-system.html`.

1. Serve the repository root over HTTP(S).
2. Open `/tests/browser/core-system.html`.
3. Select **テストを実行** and confirm all checks pass.

This harness uses a separate temporary IndexedDB database. It verifies record creation, relation persistence and lookup from both endpoints, relation updates and stale-version conflicts, HISTORY filtering and relation event logging, unlink behavior without deleting endpoint records, rejection of links to trashed records, and the append-only HistoryRepository API. The harness is manual and is not a substitute for running it in an actual browser.
