---
name: nijitool-card-effects
description: Register and verify battle effects for NIJITOOL cards using the local card input tool. Use for the NIJITOOL battle review queue, an explicit list of cards, or a preserved request containing card IDs and revisions.
---

# NIJITOOL card effect registration

- Work in the NIJITOOL repository. Read `docs/対戦/カード効果仕様.md`, `docs/対戦/対戦ルール.md` and the relevant code in `src/lib/battle/`. The local editor's integration is in `tools/card-input/server/apiPlugin.ts`.
- Read the current queue with GET `http://localhost:5174/api/battle-review`. Each item contains `code`, `id`, `revision` and `reason`. If the user supplies a different local origin, verify that it belongs to this project's input tool. Start the local tool if needed. Use the current queue when no IDs are given. For an explicit snapshot, work only on matching IDs and revisions. An empty queue requires no changes.
- Read the relevant card definitions from `private-data/products/<code>/cards.json` locally. Compare the actual trigger, choices, conditions, costs, order and limits with existing definitions before reusing them. Use `ruling` with a concrete note when the rule is ambiguous. If a required operation is outside the engine and implementing it exceeds the requested scope, use `missing` and explain what is needed. If extending the engine, update the editor as needed and test the behavior independently with fictional cards.
- Verify each proposed definition and exercise its meaningful paths. Submit verified results in one PUT to the same local endpoint as `[{code,id,revision,battle}]`, using the revision read before reviewing each card. Report per-card failures and any unresolved rulings. Leave changed revisions for a fresh review. Keep real card text and images in the local private data. Publishing or re-encrypting the public bundle is a separate task.
