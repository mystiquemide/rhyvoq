# Redemption deadline classification

Task 12 adds a deterministic deadline classifier for the XRP payment window.

The request is `ELIGIBLE_FOR_PROOF` only when the current underlying block is strictly greater than `lastUnderlyingBlock` and the current underlying timestamp is strictly greater than `lastUnderlyingTimestamp`. Equality at either boundary remains `PAYMENT_WINDOW_OPEN`. If only one condition has passed, the request also remains open. Reversed or negative values return `INVALID_DATA`.
