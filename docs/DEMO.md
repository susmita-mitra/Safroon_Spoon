# Demo

The demo uses **synthetic** data only (fictional kitchens and accounts, `is_demo = true`, labelled "Sample").

| Account | How | What it can do |
|---|---|---|
| Demo customer | `/demo` → "Try as a customer" | browse, order (simulated payment or cash), message, review, request refunds, use the assistant |
| Demo chef | `/demo` → "Try as a home chef" | manage the sample kitchen "Ruma's Kitchen": orders, menu, pricing, marketing studio, assistant |

Setup: see docs/OPERATIONS.md §2.

**Not included (on purpose):** a demo admin and a demo caterer. An admin account sees platform-wide data, so a
"sanitized admin demo" would need a separate demo database; a caterer demo needs a sample catering business in the
seed. Both are refinement candidates.

Demo accounts are shared by everyone who uses `/demo`; reset their activity with `npm run db:demo -- --reset`.
