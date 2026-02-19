/**
 * Workaround for gTFA tokenAccounts filter limitation before slot 111,491,819.
 *
 * The `owner` field in token balance metadata was not available before this slot,
 * so gTFA cannot determine token account ownership for early transactions. This
 * module discovers historical token accounts by parsing initializeAccount
 * instructions, then queries gTFA in parallel for the original address plus all
 * discovered token accounts.
 */

const OWNER_CUTOFF_SLOT = 111_491_819;

interface GtfaSignatureResult {
  signature: string;
  slot: number;
  blockTime: number | null;
  err: unknown;
  memo: string | null;
  confirmationStatus: string;
}

interface GtfaResponse {
  jsonrpc: string;
  id: string | number;
  result?: {
    data: any[];
    paginationToken: string | null;
  };
  error?: { code: number; message: string };
}

async function rpcCall(apiKey: string, method: string, params: unknown[]): Promise<any> {
  const response = await fetch(`https://mainnet.helius-rpc.com/?api-key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: "workaround", method, params }),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }
  const json = await response.json() as GtfaResponse;
  if (json.error) {
    throw new Error(`RPC error ${json.error.code}: ${json.error.message}`);
  }
  return json.result;
}

/**
 * Discover token accounts owned by `address` that were active before the
 * owner-field cutoff slot. We fetch full parsed transactions before the cutoff
 * and look for initializeAccount instructions where the owner matches.
 */
export async function discoverHistoricalTokenAccounts(
  address: string,
  apiKey: string
): Promise<string[]> {
  const tokenAccounts = new Set<string>();
  let paginationToken: string | null = null;

  console.log(`Discovering historical token accounts for ${address} (before slot ${OWNER_CUTOFF_SLOT})...`);

  do {
    const result = await rpcCall(apiKey, "getTransactionsForAddress", [
      address,
      {
        transactionDetails: "full",
        encoding: "jsonParsed",
        maxSupportedTransactionVersion: 0,
        sortOrder: "asc",
        limit: 100,
        filters: { slot: { lt: OWNER_CUTOFF_SLOT } },
        ...(paginationToken && { paginationToken }),
      },
    ]);

    if (!result?.data?.length) break;

    for (const entry of result.data) {
      const tx = entry.transaction;
      const meta = entry.meta;
      if (!tx || !meta) continue;

      // Check parsed instructions for initializeAccount where owner matches
      const allInstructions = [
        ...(tx.message?.instructions ?? []),
        ...(meta.innerInstructions ?? []).flatMap((inner: any) => inner.instructions ?? []),
      ];

      for (const ix of allInstructions) {
        // Check AToken program's "create" instruction — the source/wallet is the owner
        if (ix.program === "spl-associated-token-account") {
          const parsed = ix.parsed;
          if (parsed?.type === "create" && parsed.info?.wallet === address && parsed.info?.account) {
            tokenAccounts.add(parsed.info.account);
          }
          continue;
        }

        // Match on the program name from jsonParsed encoding (handles both
        // the original Token Program and Token-2022)
        if (ix.program !== "spl-token" && ix.program !== "spl-token-2022") continue;

        const parsed = ix.parsed;
        if (!parsed) continue;

        const type = parsed.type;
        if (
          type === "initializeAccount" ||
          type === "initializeAccount2" ||
          type === "initializeAccount3"
        ) {
          const info = parsed.info;
          if (info?.owner === address && info?.account) {
            tokenAccounts.add(info.account);
          }
        }

        // Also catch transfers where our address is the authority (source owner)
        // — the source token account is ours
        if (type === "transfer" || type === "transferChecked") {
          const info = parsed.info;
          if (info?.authority === address && info?.source) {
            tokenAccounts.add(info.source);
          }
        }
      }

      // Also check preTokenBalances/postTokenBalances for owner matches
      // (these may have owner for some transactions near the cutoff)
      for (const balances of [meta.preTokenBalances ?? [], meta.postTokenBalances ?? []]) {
        for (const bal of balances) {
          if (bal.owner === address) {
            const accountIndex = bal.accountIndex;
            const accountKeys = tx.message?.accountKeys;
            if (accountKeys && accountKeys[accountIndex]) {
              const key =
                typeof accountKeys[accountIndex] === "string"
                  ? accountKeys[accountIndex]
                  : accountKeys[accountIndex].pubkey;
              if (key && key !== address) {
                tokenAccounts.add(key);
              }
            }
          }
        }
      }
    }

    paginationToken = result.paginationToken;
    console.log(`  Scanned ${result.data.length} transactions, found ${tokenAccounts.size} token accounts so far...`);
  } while (paginationToken);

  console.log(`Discovered ${tokenAccounts.size} historical token accounts.`);
  return Array.from(tokenAccounts);
}

/**
 * Fetch all transaction signatures for an address using gTFA with pagination.
 */
export async function fetchAllSignatures(
  address: string,
  apiKey: string,
  filters?: Record<string, unknown>
): Promise<GtfaSignatureResult[]> {
  const allSignatures: GtfaSignatureResult[] = [];
  let paginationToken: string | null = null;

  do {
    const result = await rpcCall(apiKey, "getTransactionsForAddress", [
      address,
      {
        transactionDetails: "signatures",
        sortOrder: "asc",
        limit: 1000,
        ...(filters && { filters }),
        ...(paginationToken && { paginationToken }),
      },
    ]);

    if (!result?.data?.length) break;

    allSignatures.push(...result.data);
    paginationToken = result.paginationToken;
  } while (paginationToken);

  return allSignatures;
}

/**
 * Get complete transaction history for an address, including historical token
 * accounts that gTFA's tokenAccounts filter misses before slot 111,491,819.
 */
export async function getCompleteHistory(
  address: string,
  apiKey: string
): Promise<GtfaSignatureResult[]> {
  // Step 1: Discover historical token accounts
  const historicalAccounts = await discoverHistoricalTokenAccounts(address, apiKey);

  if (historicalAccounts.length === 0) {
    console.log("No historical token accounts found. Using standard gTFA with tokenAccounts filter.");
    return fetchAllSignatures(address, apiKey, { tokenAccounts: "all" });
  }

  // Step 2: Query gTFA in parallel:
  //   - Main address with tokenAccounts: "all" (catches post-cutoff token activity)
  //   - Each historical token account individually (catches pre-cutoff activity)
  console.log(`\nQuerying gTFA for main address + ${historicalAccounts.length} historical token accounts in parallel...`);

  const results = await Promise.all([
    fetchAllSignatures(address, apiKey, { tokenAccounts: "all" }),
    ...historicalAccounts.map((addr) => fetchAllSignatures(addr, apiKey)),
  ]);

  // Step 3: Merge and deduplicate by signature
  const seen = new Set<string>();
  const merged: GtfaSignatureResult[] = [];

  for (const batch of results) {
    for (const tx of batch) {
      if (!seen.has(tx.signature)) {
        seen.add(tx.signature);
        merged.push(tx);
      }
    }
  }

  merged.sort((a, b) => a.slot - b.slot);

  console.log(`Complete history: ${merged.length} unique transactions (main address + ${historicalAccounts.length} historical token accounts).`);
  return merged;
}
