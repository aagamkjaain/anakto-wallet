# Implementation Plan — Anakto Wallet

This plan addresses the security vulnerabilities, bugs, partial implementations, and code duplication identified in [PROJECT_AUDIT.md](./PROJECT_AUDIT.md) without breaking existing functionality.

---

## Phase 2 — Secrets & Configuration Hygiene (Priority: Immediate)
1. **Remove Exposed Secrets:**
   - Delete or untrack `anakto-wallet/env` (never commit plaintext keys/URIs).
   - Add `.env.example` documenting `NEXT_PUBLIC_CONTRACT_ADDRESS` and any optional server-side variables.
   - Update `.gitignore` to ignore `wallet.db`, `wallet.db-*`, and `env` if needed.
2. **Externalize Contract Configuration:**
   - Read `contractAddress` in `src/context/Web3Context.js` from `process.env.NEXT_PUBLIC_CONTRACT_ADDRESS` with the existing address as a fallback for local dev.

---

## Phase 3 — Database & API Hardening
1. **Shared SQLite Helper (`src/lib/db.js`):**
   - Extract duplicated `sqlite3.Database` initialization and `CREATE TABLE IF NOT EXISTS limits` logic into a shared helper with guaranteed `db.close()` in `finally` blocks.
2. **Server-Side Input Validation:**
   - Validate Ethereum address format (`^0x[a-fA-F0-9]{40}$`), numeric finiteness, non-negativity, and `lowerLimit < upperLimit` in `POST /api/setlimits`.
3. **Wallet Signature Authentication (Optional / Recommended):**
   - Require an EIP-191 `personal_sign` signature (with timestamp/nonce) on `POST /api/setlimits` so only the address owner can modify spending limits.

---

## Phase 4 — Smart Contract Improvements (`contracts_smart.sol`)
1. **Fix `checkAndTransfer()`:**
   - Guard against `nominees.length == 0` (`require(nominees.length > 0, "No nominees configured")`).
   - Replace `.transfer()` with `.call{value: ...}("")` and a reentrancy guard (`nonReentrant`) so smart-contract-wallet nominees do not revert.
   - Send any division remainder to the last nominee (or owner) so no wei is permanently locked.
2. **Validate Nominees:**
   - Reject `address(0)` and duplicate addresses in `setNomineesAndPeriod()`.
3. **Add Owner Withdrawal:**
   - Add `withdraw(uint256 amount)` (`onlyOwner`) so the owner can reclaim deposited ETH while active, which also calls `updateActivity()`.
4. **Sync Frontend ABI:**
   - Update `contractABI` in `src/context/Web3Context.js` to include `checkAndTransfer`, `withdraw`, `isNominee`, and `NomineesUpdated`.

---

## Phase 5 — Frontend Functionality & Bug Fixes
1. **Enforce Spending Limits in `SendTab.js`:**
   - Check `limits.lowerLimit` and `limits.upperLimit` against the entered ETH amount:
     - Warn when exceeding `lowerLimit`.
     - Block or require explicit confirmation when exceeding `upperLimit`.
   - Validate recipient addresses with `web3.utils.isAddress()` before calling `sendEth()`.
2. **Nominee Claim Flow (`BeneficiaryTab.js` / `DashboardTab.js`):**
   - Expose a `claimInheritance()` action calling `checkAndTransfer()` when `isTriggered` is true and the connected account is a nominee.
3. **Fix Display & Explorer Bugs:**
   - Format `DashboardTab.js` inactivity limit accurately for sub-month durations (days/hours when `< 30` days).
   - Map `ReceiveTab.js` block explorer link dynamically by `chainId` (Mainnet, Sepolia, zkSync Era, zkSync Sepolia).
   - Extract shared `ConnectPrompt` and `StatusAlert` UI components to remove duplication across tabs.

---

## Phase 6 — Verification
1. Run `npm run lint` and `npm run build` in `anakto-wallet/` to verify zero lint/build errors.
2. Add unit tests for `/api/getlimits`, `/api/setlimits`, and limit-checking logic.
3. Test smart contract functions in a local Hardhat/Foundry or Remix environment before redeploying.
