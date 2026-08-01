import { describe, expect, it } from "vitest";
import { XrplJsonRpcPaymentProvider } from "../src/providers/xrpl.js";

function response(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("XRPL account_tx payment provider", () => {
  it("queries the ledger range, follows markers, and extracts incoming XRP payments", async () => {
    const requests: Array<Record<string, unknown>> = [];
    const provider = new XrplJsonRpcPaymentProvider("https://xrpl.example/rpc", async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { params: Array<Record<string, unknown>> };
      requests.push(body.params[0]);
      if (requests.length === 1) {
        return response({
          result: {
            validated: true,
            transactions: [
              {
                hash: "A".repeat(64),
                ledger_index: 100,
                validated: true,
                tx_json: {
                  TransactionType: "Payment",
                  Destination: "rDestination",
                  Amount: "1000000",
                  Memos: [{ Memo: { MemoData: "4644", MemoType: "524546" } }],
                },
                meta: { TransactionResult: "tesSUCCESS", delivered_amount: "1000000" },
              },
              {
                hash: "B".repeat(64),
                ledger_index: 101,
                validated: true,
                tx_json: {
                  TransactionType: "Payment",
                  Destination: "rOtherDestination",
                  Amount: "2000000",
                },
                meta: { TransactionResult: "tesSUCCESS" },
              },
            ],
            marker: { ledger: 100, seq: 1 },
          },
        });
      }
      return response({
        result: {
          validated: true,
          transactions: [{
            hash: "C".repeat(64),
            ledger_index: 102,
            validated: true,
            tx_json: {
              TransactionType: "Payment",
              Destination: "rDestination",
              Amount: "3000000",
            },
            meta: { TransactionResult: "tecNO_DST" },
          }],
        },
      });
    });

    const payments = await provider.listPayments({
      destination: "rDestination",
      ledgerIndexMin: 100,
      ledgerIndexMax: 102,
    });

    expect(requests).toHaveLength(2);
    expect(requests[0]).toMatchObject({
      account: "rDestination",
      ledger_index_min: 100,
      ledger_index_max: 102,
      binary: false,
      forward: true,
    });
    expect(requests[1].marker).toEqual({ ledger: 100, seq: 1 });
    expect(payments).toEqual([
      {
        hash: "A".repeat(64),
        ledgerIndex: 100,
        destination: "rDestination",
        amountDrops: 1_000_000n,
        deliveredAmountDrops: 1_000_000n,
        transactionResult: "tesSUCCESS",
        validated: true,
        memos: [{ memoData: "4644", memoType: "524546", memoFormat: null }],
      },
      {
        hash: "C".repeat(64),
        ledgerIndex: 102,
        destination: "rDestination",
        amountDrops: 3_000_000n,
        deliveredAmountDrops: null,
        transactionResult: "tecNO_DST",
        validated: true,
        memos: [],
      },
    ]);
  });

  it("rejects invalid ranges and RPC errors", async () => {
    const provider = new XrplJsonRpcPaymentProvider("https://xrpl.example/rpc", async () => response({
      error: { error: "invalidParams" },
    }));

    await expect(provider.listPayments({
      destination: "rDestination",
      ledgerIndexMin: 10,
      ledgerIndexMax: 1,
    })).rejects.toThrow("less than or equal");
    await expect(provider.listPayments({
      destination: "rDestination",
      ledgerIndexMin: 1,
      ledgerIndexMax: 10,
    })).rejects.toThrow("invalidParams");

    const nestedError = new XrplJsonRpcPaymentProvider("https://xrpl.example/rpc", async () => response({
      result: {
        status: "error",
        error: "actNotFound",
        error_message: "Account not found",
      },
    }));
    await expect(nestedError.listPayments({
      destination: "rDestination",
      ledgerIndexMin: 1,
      ledgerIndexMax: 10,
    })).rejects.toThrow("actNotFound");
  });
});
