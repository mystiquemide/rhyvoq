# FXRP redemption default transaction

Task 8 adds a transaction builder for `redemptionPaymentDefault`.

The builder accepts the typed `ReferencedPaymentNonexistence` proof returned by the FDC flow, including the Merkle proof and response data, and encodes the nested proof tuple required by the Asset Manager. It returns only:

- the verified Coston2 Asset Manager address
- ABI calldata
- zero native value

It does not estimate gas, sign, broadcast, or claim that a default succeeded. Those operations belong to the later execution service.

For FXRP, the builder rejects proofs that enable source-address checks or use a non-zero source-address root. Flare's redemption-default guide specifies both values for XRP payment non-existence proofs.

The test suite decodes the generated calldata and checks the function name, request ID, proof fields, target address, and zero value.
