require("dotenv").config();
const { JsonRpcProvider, Contract, getAddress, id } = require("ethers");
const axios = require("axios");
const fs = require("fs");

// =========================
// CONFIG
// =========================
const RPC_URL = process.env.RPC_URL || "https://api.avax.network/ext/bc/C/rpc";
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK;
const IFTTT_KEY = process.env.IFTTT_KEY;
const IFTTT_EVENT = process.env.IFTTT_EVENT || "token_launched";
const TARGET_SYMBOLS = (process.env.TARGET_SYMBOLS || "").toUpperCase().split(",").map(s => s.trim()).filter(Boolean);
const SEEN_FILE = process.env.SEEN_FILE || "seen_contracts.json";
const SCANNER_WEBHOOK_URL = process.env.SCANNER_WEBHOOK_URL; // optional dashboard endpoint
const SCANNER_SECRET = process.env.SCANNER_SECRET;

if (!DISCORD_WEBHOOK && !IFTTT_KEY && !SCANNER_WEBHOOK_URL) {
  console.error("ERROR: Set at least one of DISCORD_WEBHOOK, IFTTT_KEY, or SCANNER_WEBHOOK_URL in .env");
  process.exit(1);
}
if (TARGET_SYMBOLS.length === 0) { console.error("ERROR: TARGET_SYMBOLS not set in .env"); process.exit(1); }

// =========================
// PERSISTENCE
// =========================
function loadSeen() {
  try { return new Set(JSON.parse(fs.readFileSync(SEEN_FILE, "utf8"))); }
  catch { return new Set(); }
}

function saveSeen(set) {
  fs.writeFileSync(SEEN_FILE, JSON.stringify([...set]), "utf8");
}

const seenContracts = loadSeen();

// =========================
// DISCORD ALERT
// =========================
async function sendDiscordAlert({ symbol, address, source, blockNumber, txHash, liquidity }) {
  if (!DISCORD_WEBHOOK) return;

  const liquidityLine = liquidity != null
    ? `\n💧 **Initial Liquidity:** $${liquidity.toLocaleString()}`
    : "";

  const embed = {
    title: `🚨 TOKEN DETECTED — ${symbol}`,
    color: 0xff4444,
    fields: [
      { name: "Address", value: `\`${address}\``, inline: false },
      { name: "Detection", value: source, inline: true },
      { name: "Block", value: String(blockNumber), inline: true },
      { name: "Tx", value: txHash ? `\`${txHash.slice(0, 20)}...\`` : "—", inline: true },
    ],
    description: liquidityLine,
    timestamp: new Date().toISOString(),
  };

  try {
    await axios.post(DISCORD_WEBHOOK, { embeds: [embed] });
    console.log(`[DISCORD SENT] ${symbol} | ${address}`);
  } catch (err) {
    console.error("[DISCORD ERROR]", err.message);
  }
}

// =========================
// IFTTT ALERT
// =========================
async function sendIFTTTAlert({ symbol, address, liquidity }) {
  if (!IFTTT_KEY) return;

  const url = `https://maker.ifttt.com/trigger/${IFTTT_EVENT}/with/key/${IFTTT_KEY}`;
  const payload = {
    value1: address,
    value2: symbol,
    value3: liquidity != null ? `$${liquidity.toLocaleString()} liquidity` : "liquidity unknown",
  };

  try {
    await axios.post(url, payload);
    console.log(`[IFTTT SENT] ${symbol} | ${address}`);
  } catch (err) {
    console.error("[IFTTT ERROR]", err.message);
  }
}

// =========================
// DASHBOARD WEBHOOK
// =========================
async function sendDashboardAlert({ symbol, address, source, blockNumber, txHash, liquidity, watchlisted = false }) {
  if (!SCANNER_WEBHOOK_URL) return;

  const payload = {
    symbol,
    address,
    chain: "avalanche",
    source,
    block_number: blockNumber ?? null,
    tx_hash: txHash ?? null,
    liquidity_usd: liquidity ?? null,
    watchlisted,
  };

  const headers = SCANNER_SECRET ? { "x-scanner-secret": SCANNER_SECRET } : {};

  try {
    await axios.post(SCANNER_WEBHOOK_URL, payload, { headers, timeout: 5000 });
    console.log(`[DASHBOARD SENT] ${symbol} | ${address}`);
  } catch (err) {
    console.error("[DASHBOARD ERROR]", err.message);
  }
}

// =========================
// SEND ALL ALERTS
// =========================
async function sendAlerts(params) {
  await Promise.all([
    sendDiscordAlert(params),
    sendIFTTTAlert(params),
    sendDashboardAlert(params),
  ]);
}

// =========================
// DEXSCREENER LIQUIDITY CHECK
// =========================
async function getLiquidity(address) {
  try {
    const res = await axios.get(`https://api.dexscreener.com/latest/dex/tokens/${address}`, { timeout: 5000 });
    const pairs = res.data?.pairs;
    if (!pairs || pairs.length === 0) return null;
    const usd = pairs[0]?.liquidity?.usd;
    return usd ? Math.round(usd) : null;
  } catch {
    return null;
  }
}

// =========================
// SYMBOL DETECTION
// =========================
const SYMBOL_ABI = ["function symbol() view returns (string)"];
const SYMBOL_VARIANTS = ["symbol", "SYMBOL", "getSymbol", "tokenSymbol", "_symbol", "TOKEN_SYMBOL"];

async function getTokenSymbol(contract) {
  for (const variant of SYMBOL_VARIANTS) {
    try {
      if (typeof contract[variant] !== "function") continue;
      const sym = await contract[variant]();
      if (sym && typeof sym === "string" && sym.trim() !== "") return sym.trim().toUpperCase();
    } catch {}
  }
  return null;
}

// =========================
// PROXY DETECTION (EIP-1967)
// =========================
const EIP1967_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";

async function resolveAddress(provider, address) {
  try {
    const raw = await provider.getStorage(address, EIP1967_SLOT);
    if (!raw || raw === "0x" + "0".repeat(64)) return address;
    const impl = getAddress("0x" + raw.slice(26));
    console.log(`[PROXY] ${address} → ${impl}`);
    return impl;
  } catch {
    return address;
  }
}

// =========================
// CHECK CONTRACT
// =========================
async function checkContract(provider, address, source, blockNumber, txHash) {
  if (seenContracts.has(address)) return;

  const resolved = await resolveAddress(provider, address);
  const contract = new Contract(resolved, SYMBOL_ABI, provider);
  const symbol = await getTokenSymbol(contract);

  if (!symbol) { console.log(`[SKIP] No symbol — ${address}`); return; }

  console.log(`[FOUND] ${symbol} | ${address} | ${source}`);

  const watchlisted = TARGET_SYMBOLS.includes(symbol);

  seenContracts.add(address);
  saveSeen(seenContracts);

  const liquidity = await getLiquidity(address);

  // Always post to dashboard — feed shows all deployments
  await sendDashboardAlert({ symbol, address, source, blockNumber, txHash, liquidity, watchlisted });

  // Discord + IFTTT only for watchlisted symbols
  if (watchlisted) {
    await Promise.all([
      sendDiscordAlert({ symbol, address, source, blockNumber, txHash, liquidity }),
      sendIFTTTAlert({ symbol, address, liquidity }),
    ]);
  }
}

// =========================
// BLOCK SCANNER
// =========================
const TRANSFER_TOPIC = id("Transfer(address,address,uint256)");
const ZERO_TOPIC = "0x" + "0".repeat(64);

const provider = new JsonRpcProvider(RPC_URL);

provider.on("block", async (blockNumber) => {
  console.log(`\n[BLOCK] ${blockNumber}`);

  try {
    const block = await provider.getBlock(blockNumber, true);
    if (!block?.transactions) return;

    // --- Contract creations ---
    for (const tx of block.transactions) {
      try {
        if (tx.to === null) {
          const receipt = await provider.getTransactionReceipt(tx.hash);
          if (receipt?.contractAddress) {
            console.log(`[NEW CONTRACT] ${receipt.contractAddress}`);
            await checkContract(provider, receipt.contractAddress, "Deploy", blockNumber, tx.hash);
          }
        }
      } catch (err) {
        console.error(`[TX ERROR] ${err.message}`);
      }
    }

    // --- Mint events (Transfer from zero address) ---
    try {
      const logs = await provider.getLogs({
        fromBlock: blockNumber,
        toBlock: blockNumber,
        topics: [TRANSFER_TOPIC, ZERO_TOPIC],
      });

      for (const log of logs) {
        try {
          console.log(`[MINT EVENT] ${log.address}`);
          await checkContract(provider, log.address, "Mint", blockNumber, log.transactionHash);
        } catch (err) {
          console.error(`[MINT ERROR] ${err.message}`);
        }
      }
    } catch (err) {
      console.error(`[LOG SCAN ERROR] ${err.message}`);
    }

  } catch (err) {
    console.error(`[BLOCK ERROR] ${err.message}`);
  }
});

console.log("=== AVAX TOKEN SCANNER STARTED ===");
console.log(`Watching for: ${TARGET_SYMBOLS.join(", ")}`);
console.log(`RPC: ${RPC_URL}`);
if (SCANNER_WEBHOOK_URL) console.log(`Dashboard webhook: ${SCANNER_WEBHOOK_URL}`);
