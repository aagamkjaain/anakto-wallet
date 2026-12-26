# Project Audit — Anakto Wallet

**Audit Date:** 2026-12-26  
**Repository Root:** `anakto-wallet/`  
**Scope:** Complete inspection of project structure, `package.json`, Solidity smart contract, Web3 context/wallet connection, Next.js API routes, SQLite database schema, UI components, and legacy files.

---

## 1. Repository Structure Overview

- `src/app/` — Next.js App Router entry (`layout.js`, `page.js`, `globals.css`, `page.module.css`) and API routes (`api/getlimits/route.js`, `api/setlimits/route.js`).
- `src/context/Web3Context.js` — Client-side Web3 provider wrapping `window.ethereum` via `web3` v4.
- `src/components/` — Tabbed UI views: `DashboardTab.js`, `SendTab.js`, `ReceiveTab.js`, `LimitsTab.js`, `BeneficiaryTab.js`, `AboutTab.js`.
- `contracts_smart.sol` — Solidity `DeadMansSwitchWallet` smart contract (`^0.8.0`).
- `wallet.db` — Local SQLite database file in the repo root.
- `env` — Plaintext environment file (unignored by `.gitignore`).
- `legacy-vanilla/` — Prior Express.js + static HTML implementation (`server.js`, `index.html`, `aboutus.html`, `logout.html`, `package.json`).
- `public/` — Static images, icons, fonts, and default `create-next-app` SVGs.

---

## 2. Dependency & Configuration Audit (`package.json`)

| Package | Version | Purpose | Notes |
| --- | --- | --- | --- |
| `next` | `16.2.10` | App framework & API routes | Uses App Router (`src/app/`) |
| `react` / `react-dom` | `19.2.4` | UI library | Client components (`"use client"`) |
| `web3` | `^4.16.0` | Ethereum JSON-RPC / Contract calls | Used in `Web3Context.js` and `BeneficiaryTab.js` |
| `sqlite3` | `^6.0.1` | Local SQLite persistence | Used in `api/getlimits` and `api/setlimits` |
| `lucide-react` | `^1.23.0` | UI icons | Used across all components |
| `qrcode.react` | `^4.2.0` | QR code generation | Used in `ReceiveTab.js` |

**Observations:**
- `package.json` `"name"` is still `"temp-next-app"`.
- `README.md` is the default `create-next-app` boilerplate.
- No automated test runner (Jest, Vitest, Playwright, Hardhat, or Foundry) is configured.

---

## 3. Security Vulnerabilities

### Critical
1. **Exposed Secrets in `anakto-wallet/env`:**
   - The file is named `env` (without a leading dot), so `.gitignore`'s `.env*` rule does **not** ignore it.
   - It contains a plaintext `PRIVATE_KEY`, `INFURA_URL` API key, and `MONGO_URI` with embedded credentials (`mongodb+srv://anish:anish@...`).
   - **Action:** Remove `env` from version control, rotate the exposed Infura key, private key, and MongoDB password, and use `.env.local` (gitignored) with `.env.example` for documentation.

### High
2. **Unauthenticated & Unverified API Routes (`/api/getlimits`, `/api/setlimits`):**
   - `POST /api/setlimits` accepts `{ address, lowerLimit, upperLimit }` and updates `wallet.db` without verifying that the caller owns `address` (no EIP-191 signature / SIWE check). Any client can read or overwrite any address's spending limits.
3. **Spending Limits Are Not Enforced:**
   - `LimitsTab.js` saves `lowerLimit` and `upperLimit` to SQLite, and `Web3Context.js` loads them into state, **but `SendTab.js` and `sendEth()` never check or enforce these limits** before sending ETH.
   - `contracts_smart.sol` has no concept of spending limits; enforcement is neither on-chain nor in the frontend transaction flow.

### Medium — Smart Contract (`contracts_smart.sol`)
4. **DoS Risk via `.transfer()` in `checkAndTransfer()`:**
   - `payable(nominees[i]).transfer(amountPerNominee)` forwards only 2300 gas. If any nominee is a smart contract wallet (e.g., zkSync AA account, Gnosis Safe, or contract with a non-trivial `receive()`), `.transfer()` will revert and block *all* nominees from claiming funds.
5. **Division-by-Zero Panic if Called Uninitialized:**
   - `nominees` starts empty in `constructor()`. Calling `checkAndTransfer()` before `setNomineesAndPeriod()` executes `address(this).balance / nominees.length`, triggering a division-by-zero panic.
6. **No `address(0)` or Duplicate Nominee Validation:**
   - `setNomineesAndPeriod()` does not reject `address(0)` (which burns funds) or duplicate addresses in `_nominees` (which skews equal distribution and leaves stale `isNominee` state if partially overwritten).
7. **No Owner Withdrawal Function:**
   - Once ETH is deposited into `DeadMansSwitchWallet` (via `receive()`), there is no `withdraw()` function for the `owner` to reclaim their own funds while active.
8. **Integer Division Dust:**
   - `address(this).balance / nominees.length` leaves remainder wei locked in the contract.

---

## 4. Bugs & Partial Implementations

1. **Missing `checkAndTransfer` in ABI & UI:**
   - `Web3Context.js` omits `checkAndTransfer()` from `contractABI`, and there is no UI for a nominee to trigger inheritance payout when the inactivity timer expires.
2. **Hardcoded Contract Address:**
   - `contractAddress` in `Web3Context.js` is hardcoded to `"0xDA0bab807633f07f013f94DD0E6A4F96F8742B53"` (a Remix VM default address) rather than reading from `process.env.NEXT_PUBLIC_CONTRACT_ADDRESS`.
3. **SQLite Schema Drift & Connection Handling:**
   - `wallet.db` currently contains only a `users (address TEXT PRIMARY KEY, lastLogin INTEGER)` table from an earlier prototype; the `limits` table is created lazily on the first API call.
   - `wallet.db` is not listed in `.gitignore`.
   - In `getlimits/route.js` and `setlimits/route.js`, `db.close()` is skipped if the `Promise` rejects, risking leaked file descriptors.
   - `POST /api/setlimits` does not validate `address` format, numeric types, or `lowerLimit < upperLimit` server-side.
4. **Frontend Validation & UX Bugs:**
   - `SendTab.js` does not validate `recipient` with `web3.utils.isAddress()` before calling `sendEth()`.
   - `DashboardTab.js` rounds inactivity limit to `Math.round(inactivityPeriod / (30 * 24 * 3600))` months, which displays `0 Months` for sub-15-day periods (even though `BeneficiaryTab.js` slider allows `0.1` months).
   - `ReceiveTab.js` hardcodes `https://etherscan.io/address/${account}` regardless of the active network (e.g., Sepolia or zkSync Era) and relies on `@metamask/receive-snap` which most users do not have installed.
   - `AboutTab.js` has placeholder `"#"` URLs for all team social links.

---

## 5. Duplicated & Unnecessary Code

- **SQLite Boilerplate:** `sqlite3.Database` connection setup and `CREATE TABLE IF NOT EXISTS limits` are duplicated across `src/app/api/getlimits/route.js` and `src/app/api/setlimits/route.js`.
- **Legacy Directory:** `legacy-vanilla/` duplicates the app in Express + static HTML and is unused by the Next.js runtime.
- **Unused Template Assets:** `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg`, and `src/app/page.module.css` are leftover `create-next-app` files.
- **Repeated UI Patterns:** The "Please connect your MetaMask wallet..." empty-state panel and status alert banner styles are copy-pasted across `SendTab.js`, `ReceiveTab.js`, `LimitsTab.js`, and `BeneficiaryTab.js`.
