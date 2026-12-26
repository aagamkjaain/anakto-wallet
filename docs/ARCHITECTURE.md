# Architecture — Anakto Wallet

## 1. High-Level System Overview

Anakto Wallet is a hybrid Web3 + local-persistence application composed of three layers:

1. **Client UI (Next.js App Router + React 19):** Single-page tabbed dashboard (`src/app/page.js`) wrapped in `Web3Provider` (`src/context/Web3Context.js`).
2. **Blockchain Layer (Web3.js + Solidity):** Direct browser-provider (`window.ethereum`) interaction with Ethereum/zkSync-compatible networks and the `DeadMansSwitchWallet` smart contract (`contracts_smart.sol`).
3. **Local API & Persistence Layer (Next.js Route Handlers + SQLite):** REST endpoints (`/api/getlimits`, `/api/setlimits`) backed by `wallet.db` in the project root.

```
+-------------------------------------------------------------+
|                   Browser (Next.js Client)                  |
|  page.js -> DashboardTab / SendTab / ReceiveTab /           |
|             LimitsTab / BeneficiaryTab / AboutTab           |
|                         |                                   |
|                   Web3Context.js                            |
+------------+------------------------------------+-----------+
             |                                    |
   window.ethereum (Web3.js)              fetch('/api/*')
             |                                    |
             v                                    v
+-------------------------+        +--------------------------+
|  EVM / zkSync Network   |        |  Next.js Route Handlers  |
|  DeadMansSwitchWallet   |        |  /api/getlimits (GET)    |
|  (contracts_smart.sol)  |        |  /api/setlimits (POST)   |
+-------------------------+        +-------------+------------+
                                                 |
                                                 v
                                   +--------------------------+
                                   |   SQLite (wallet.db)     |
                                   |   tables: users, limits  |
                                   +--------------------------+
```

---

## 2. Frontend Architecture

### `src/app/layout.js` & `src/app/page.js`
- `RootLayout` wraps the application in `<Web3Provider>`.
- `Home` (`page.js`) manages:
  - Sidebar navigation (`dashboard`, `deposit`, `receive`, `setlimit`, `beneficiary`, `aboutus`).
  - Header bar displaying connected network badge, truncated wallet address, or "Connect Wallet" button.
  - Soft logout state (`isLoggedOut`), which calls `disconnectWallet()` and clears `localStorage.wallet_connected`.

### `src/context/Web3Context.js`
Centralizes all blockchain and database state:
- **State:** `account`, `balance`, `contractBalance`, `network`, `loading`, `nominees`, `inactivityPeriod`, `lastActivity`, `contractOwner`, `limits`, `error`.
- **Lifecycle:**
  - Auto-reconnects on mount if `localStorage.getItem('wallet_connected') === 'true'`.
  - Subscribes to `accountsChanged` (refreshes data or disconnects) and `chainChanged` (reloads page).
- **Actions:**
  - `connectWallet()` — Requests accounts via `eth_requestAccounts`, initializes `Web3` and `Contract`, fetches on-chain data and DB limits.
  - `setNomineesOnChain(nominees, seconds)` — Calls `setNomineesAndPeriod` on-chain.
  - `updateActivityOnChain()` — Calls `updateActivity` on-chain to reset the Dead Man's Switch timer.
  - `setLimitsInDb(lower, upper)` — `POST /api/setlimits`.
  - `sendEth(to, amount, toContract)` — Sends ETH via `web3Instance.eth.sendTransaction`.

---

## 3. Smart Contract Architecture (`contracts_smart.sol`)

`DeadMansSwitchWallet` is a single-owner inheritance vault:
- **State Variables:**
  - `owner` (`address`) — Set to `msg.sender` in constructor.
  - `nominees` (`address[]`) — 1 to 5 beneficiary addresses.
  - `isNominee` (`mapping(address => bool)`) — Lookup map for nominee status.
  - `inactivityPeriod` (`uint256`) — Threshold in seconds (default: `15,552,000` s / 6 months).
  - `lastActivity` (`uint256`) — Timestamp of last owner check-in.
- **Functions:**
  - `setNomineesAndPeriod(address[] _nominees, uint256 _inactivityPeriod)` (`onlyOwner`) — Replaces nominees, updates period, and refreshes `lastActivity`.
  - `updateActivity()` (`onlyOwner`) — Updates `lastActivity = block.timestamp`.
  - `checkAndTransfer()` (`external`) — Verifies `block.timestamp >= lastActivity + inactivityPeriod` and `address(this).balance > 0`, then splits the contract balance equally among `nominees`.
  - `receive()` (`external payable`) — Accepts ETH deposits.

---

## 4. API & Database Architecture

### SQLite Schema (`wallet.db`)
- **`users`** (existing table in `wallet.db`, currently unused by Next.js routes):
  ```sql
  CREATE TABLE users (
      address TEXT PRIMARY KEY,
      lastLogin INTEGER
  );
  ```
- **`limits`** (created on demand by API routes):
  ```sql
  CREATE TABLE IF NOT EXISTS limits (
      address TEXT PRIMARY KEY,
      lower_limit REAL,
      upper_limit REAL
  );
  ```

### API Endpoints
- **`GET /api/getlimits?address=0x...`** (`src/app/api/getlimits/route.js`):
  - Queries `limits` for `address.toLowerCase()` and returns `{ lowerLimit, upperLimit }` (or `null` values if not found).
- **`POST /api/setlimits`** (`src/app/api/setlimits/route.js`):
  - Accepts `{ address, lowerLimit, upperLimit }` JSON and executes `INSERT OR REPLACE INTO limits`.
