import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

import { runFbrAtlSync } from "../lib/services/atl-sync";

async function main() {
  const force = process.argv.includes("--force");
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const maxRecords = limitArg ? Number(limitArg.split("=")[1]) : undefined;

  console.log("Starting official FBR Active Taxpayers List (ATL) synchronization...");
  const result = await runFbrAtlSync({
    triggeredBy: "cli",
    force,
    maxRecords: maxRecords && Number.isFinite(maxRecords) ? maxRecords : undefined,
    onProgress: (msg) => console.log(" ", msg),
  });

  console.log("\nATL Sync Result:", JSON.stringify(result, null, 2));
  process.exit(result.ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
