export interface XrplPaymentQuery {
  destination: string;
  ledgerIndexMin: number;
  ledgerIndexMax: number;
}

export interface XrplMemo {
  memoData: string | null;
  memoType: string | null;
  memoFormat: string | null;
}

export interface XrplPayment {
  hash: string;
  ledgerIndex: number;
  destination: string;
  amountDrops: bigint;
  deliveredAmountDrops: bigint | null;
  transactionResult: string | null;
  validated: boolean;
  memos: XrplMemo[];
}

export interface XrplPaymentProvider {
  listPayments(query: XrplPaymentQuery): Promise<XrplPayment[]>;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid XRPL JSON object");
  }
  return value as JsonObject;
}

function optionalObject(value: unknown): JsonObject | null {
  if (value === undefined || value === null) {
    return null;
  }
  return object(value);
}

function stringValue(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`Invalid XRPL ${field}`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  return value === undefined || value === null ? null : stringValue(value, "string field");
}

function integerValue(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`Invalid XRPL ${field}`);
  }
  return value;
}

function drops(value: unknown, field: string): bigint {
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new Error(`Invalid XRP ${field}`);
  }
  return BigInt(value);
}

function parseMemos(value: unknown): XrplMemo[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error("Invalid XRPL Memos field");
  }

  return value.map((entry) => {
    const memo = optionalObject(object(entry).Memo);
    return {
      memoData: memo ? optionalString(memo.MemoData) : null,
      memoType: memo ? optionalString(memo.MemoType) : null,
      memoFormat: memo ? optionalString(memo.MemoFormat) : null,
    };
  });
}

function parsePayment(entry: unknown, responseValidated: boolean, destination: string): XrplPayment | null {
  const record = object(entry);
  const transaction = optionalObject(record.tx_json) ?? optionalObject(record.tx);
  if (!transaction || transaction.TransactionType !== "Payment" || transaction.Destination !== destination) {
    return null;
  }

  const amount = transaction.Amount ?? transaction.DeliverMax;
  if (typeof amount !== "string") {
    return null;
  }

  const metadata = optionalObject(record.meta);
  const deliveredAmount = metadata?.delivered_amount;
  const validated = record.validated === true && responseValidated;

  return {
    hash: stringValue(record.hash, "transaction hash"),
    ledgerIndex: integerValue(record.ledger_index, "ledger index"),
    destination,
    amountDrops: drops(amount, "amount"),
    deliveredAmountDrops: typeof deliveredAmount === "string" && /^\d+$/.test(deliveredAmount)
      ? BigInt(deliveredAmount)
      : null,
    transactionResult: metadata ? optionalString(metadata.TransactionResult) : null,
    validated,
    memos: parseMemos(transaction.Memos),
  };
}

export class XrplJsonRpcPaymentProvider implements XrplPaymentProvider {
  private readonly fetcher: Fetcher;

  constructor(
    private readonly endpoint: string,
    fetcher: Fetcher = fetch,
  ) {
    this.fetcher = fetcher;
  }

  async listPayments(query: XrplPaymentQuery): Promise<XrplPayment[]> {
    this.validateQuery(query);

    const payments: XrplPayment[] = [];
    let marker: unknown;
    let previousMarker: string | undefined;

    do {
      const params: JsonObject = {
        account: query.destination,
        ledger_index_min: query.ledgerIndexMin,
        ledger_index_max: query.ledgerIndexMax,
        binary: false,
        forward: true,
        limit: 200,
        api_version: 2,
      };
      if (marker !== undefined) {
        params.marker = marker;
      }

      const result = await this.request(params);
      const responseValidated = result.validated === true;
      const transactions = result.transactions;
      if (!Array.isArray(transactions)) {
        throw new Error("Invalid XRPL account_tx transactions response");
      }

      for (const transaction of transactions) {
        const payment = parsePayment(transaction, responseValidated, query.destination);
        if (payment) {
          payments.push(payment);
        }
      }

      marker = result.marker;
      if (marker !== undefined) {
        const serializedMarker = JSON.stringify(marker);
        if (serializedMarker === previousMarker) {
          throw new Error("XRPL account_tx pagination marker did not advance");
        }
        previousMarker = serializedMarker;
      }
    } while (marker !== undefined);

    return payments;
  }

  private validateQuery(query: XrplPaymentQuery): void {
    if (!query.destination || query.ledgerIndexMin < -1 || query.ledgerIndexMax < -1) {
      throw new Error("Invalid XRPL payment query");
    }
    if (query.ledgerIndexMin !== -1 && query.ledgerIndexMax !== -1 && query.ledgerIndexMin > query.ledgerIndexMax) {
      throw new Error("XRPL ledgerIndexMin must be less than or equal to ledgerIndexMax");
    }
  }

  private async request(params: JsonObject): Promise<JsonObject> {
    const response = await this.fetcher(this.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "rhyvoq-account-tx",
        method: "account_tx",
        params: [params],
      }),
    });
    if (!response.ok) {
      throw new Error(`XRPL RPC HTTP error ${response.status}`);
    }

    const payload = object(await response.json());
    if (payload.error) {
      const error = optionalObject(payload.error);
      throw new Error(`XRPL RPC error: ${error?.error ?? "unknown error"}`);
    }

    const result = optionalObject(payload.result);
    if (!result) {
      throw new Error("XRPL RPC response has no result");
    }
    if (result.status === "error" || result.error !== undefined) {
      throw new Error(`XRPL RPC error: ${String(result.error ?? result.error_message ?? "unknown error")}`);
    }
    return result;
  }
}
