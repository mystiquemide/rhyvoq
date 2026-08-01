# XRPL payment matching

Task 14 adds the payment matcher on top of the XRPL provider.

A payment matches only when it has the expected destination, falls within the requested ledger range, is validated, has `tesSUCCESS`, delivers the expected XRP amount in drops, and has exactly one memo whose 32-byte `MemoData` equals the redemption payment reference.

The matcher returns explicit statuses for no payment, wrong destination, out-of-range, unvalidated, failed, wrong amount, and wrong reference. It uses `delivered_amount` when XRPL provides it, which avoids treating a partial payment's requested amount as the amount actually received.
