/**
 * Validation script for the gTFA historical token account workaround.
 *
 * Proves that the workaround finds transaction signatures that the standard
 * tokenAccounts filter misses for pre-slot-111,491,819 activity.
 */

import "dotenv/config";
import { getCompleteHistory, fetchAllSignatures } from "./workaround.js";

const TEST_ADDRESS = "8LjefjtZKSkwfSxvMG6LSDyKkYF3iDbpX1gSabcnacB8";
const MISSING_TX = "2ZVoxeoNBLizgLF2jJRhEeHAYoZiFVPJ5wyCyEvdTegihPTdXihsR8puNUgLSn8bMJ1E1AH6qUkUrmPNHdLejQTh";

async function main() {
  const apiKey = process.env.HELIUS_API_KEY;
  if (!apiKey) {
    console.error("HELIUS_API_KEY not set. Copy .env.example to .env and add your key.");
    process.exit(1);
  }

  console.log("=== gTFA Historical Token Account Workaround Validation ===\n");

  // Step 1: Show that the standard tokenAccounts: "all" query misses the transaction
  console.log("--- Step 1: Standard gTFA with tokenAccounts: 'all' ---");
  const standardResults = await fetchAllSignatures(TEST_ADDRESS, apiKey, { tokenAccounts: "all" });
  const standardSignatures = new Set(standardResults.map((tx) => tx.signature));
  const foundInStandard = standardSignatures.has(MISSING_TX);

  console.log(`Standard query returned ${standardResults.length} transactions.`);
  console.log(`Missing tx found in standard results: ${foundInStandard}\n`);

  // Step 2: Run the workaround
  console.log("--- Step 2: Workaround (discover historical accounts + parallel query) ---");
  const workaroundResults = await getCompleteHistory(TEST_ADDRESS, apiKey);
  const workaroundSignatures = new Set(workaroundResults.map((tx) => tx.signature));
  const foundInWorkaround = workaroundSignatures.has(MISSING_TX);

  console.log(`Workaround returned ${workaroundResults.length} transactions.`);
  console.log(`Missing tx found in workaround results: ${foundInWorkaround}\n`);

  // Step 3: Report
  console.log("=== Results ===");
  const extraTxCount = workaroundResults.length - standardResults.length;
  console.log(`Extra transactions found by workaround: ${extraTxCount}`);

  if (!foundInStandard && foundInWorkaround) {
    console.log("\nPASS: The workaround correctly finds the missing transaction that tokenAccounts filter misses.");
    process.exit(0);
  } else if (foundInStandard) {
    console.log("\nNOTE: The transaction was found in standard results too. The limitation may have been fixed.");
    process.exit(0);
  } else {
    console.error("\nFAIL: The workaround did not find the missing transaction.");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
