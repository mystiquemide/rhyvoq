# Redemption event ingestion

Task 11 connects the typed Asset Manager reader to SQLite.

For each `RedemptionRequested` event, the ingestor creates one `DISCOVERED` incident containing the request ID, agent vault, redeemer, XRP destination, payment reference, amount, dual deadlines, and source transaction hash.

The incident identity is `(chainId, assetManagerAddress, redemptionRequestId)`. Duplicate logs and repeated block scans return the existing incident and do not create another record.
