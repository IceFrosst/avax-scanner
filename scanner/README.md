# Avalanche Token Scanner

Real-time token launch detector for the Avalanche C-Chain. Monitors every new block using two parallel detection paths, resolves proxy contracts, enriches alerts with live liquidity data, and fires a Discord notification the moment a watched symbol deploys.

## How It Works

### Detection Pipeline

Every new block triggers two scans in parallel:

**1. Contract Creation Scan**
Iterates every transaction in the block. A transaction with `to === null` is a contract deployment. The scanner fetches the receipt, extracts the new contract address, and attempts to read its token symbol.

**2. Mint Event Scan**
Fetches all `Transfer(address,address,uint256)` logs in the block where the sender is the zero address (`0x000...000`). A transfer from zero is a mint — the first mint almost always happens in the deployment transaction, giving a second detection path that catches tokens the creation scan might miss.

### Proxy Resolution (EIP-1967)

Many tokens deploy as upgradeable proxies — the deployment address holds no logic itself and its `symbol()` call would fail. The scanner reads the EIP-1967 implementation slot:

```
0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc
```

If a non-zero address is stored there, the scanner queries `symbol()` on the implementation contract instead, then alerts on the proxy address (the one users interact with).

### Symbol Matching

The scanner tries multiple symbol method names (`symbol`, `SYMBOL`, `getSymbol`, `tokenSymbol`, `_symbol`, `TOKEN_SYMBOL`) to handle non-standard ERC-20 implementations. Matching is case-insensitive and checked against the full `TARGET_SYMBOLS` watchlist.

### Liquidity Enrichment

On a match, the scanner immediately queries DexScreener for the contract address. If a liquidity pool has already been created (common for tokens that deploy + add liquidity in the same block), the initial USD liquidity is included in the Discord alert.

### Deduplication

Seen contract addresses are written to `seen_contracts.json` after every match. On restart, the file is loaded so previously alerted tokens don't fire again.

## Alert Format

Discord rich embed containing:
- Token symbol
- Contract address
- Detection source (Deploy / Mint / Proxy)
- Block number
- Transaction hash
- Initial liquidity (if available on DexScreener)

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env`:

```env
RPC_URL=https://api.avax.network/ext/bc/C/rpc
DISCORD_WEBHOOK=https://discord.com/api/webhooks/...
TARGET_SYMBOLS=WOOF,PEPE,TEST
```

```bash
npm start
```

## Configuration

| Variable | Description | Default |
|---|---|---|
| `RPC_URL` | Avalanche C-Chain RPC endpoint | Public Avax RPC |
| `DISCORD_WEBHOOK` | Discord webhook URL for alerts | Required |
| `TARGET_SYMBOLS` | Comma-separated symbols to watch | Required |
| `SEEN_FILE` | Path to deduplication state file | `seen_contracts.json` |

## Notes

- The public `api.avax.network` RPC is rate-limited. For high-volume use, switch to a dedicated RPC (Ankr, Infura, or self-hosted).
- Avalanche produces blocks every ~2 seconds. On busy blocks, processing may lag slightly behind real-time.
- A deploying token may trigger both the creation scan and the mint scan — Discord embeds are deduplicated by contract address.
