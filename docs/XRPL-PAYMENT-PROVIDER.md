# XRPL payment provider

Task 13 adds an HTTP JSON-RPC provider around XRPL `account_tx`.

The provider queries a destination account over a requested ledger range, follows response markers, filters to incoming `Payment` transactions, preserves the transaction result and validated flag, converts direct XRP amounts from drops to `bigint`, and retains memo fields for the payment-reference matcher.

It does not decide whether a payment matches a redemption. That comparison belongs to Task 14.

The request and response shape follows the official [`account_tx` method](https://xrpl.org/docs/references/http-websocket-apis/public-api-methods/account-methods/account_tx). XRPL’s transaction docs define `Amount` as the direct XRP amount and `Memos.MemoData` as hex-encoded memo data.
