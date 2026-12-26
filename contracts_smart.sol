// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title DeadMansSwitchWallet
 * @notice Non-custodial, pull-based inheritance vault with an explicit state machine:
 *         ACTIVE -> WARNING -> GRACE_PERIOD -> CLAIMABLE -> COMPLETED.
 *
 * @dev Assumptions & Limitations:
 *  1. Inactivity != Confirmed Death: Prolonged on-chain inactivity is only a heuristic.
 *     The WARNING and GRACE_PERIOD phases give the owner ample opportunity to prove
 *     wallet control and cancel/reset the switch before any funds become claimable.
 *  2. Timestamp Reliance: Phase transitions depend on `block.timestamp`, which can vary
 *     slightly (~15s on Ethereum L1) due to validator/sequencer clock drift. Inactivity
 *     and grace periods should therefore be configured on the scale of days/months.
 *  3. Pull-Based Claims: Beneficiaries must each call `claimShare()` once the contract
 *     reaches CLAIMABLE. This prevents a single reverting nominee contract from blocking
 *     other beneficiaries (DoS) and ensures no beneficiary can claim more than their share.
 *  4. ETH-Only Vault: This contract manages native ETH (`receive()`). ERC-20/ERC-721
 *     assets sent to the contract address are not automatically distributed.
 *  5. No Trusted Intermediaries: State transitions and payouts are governed solely by
 *     on-chain timestamps, owner signatures, and nominee addresses.
 *  6. Single-Owner Model: Only the deployer (`owner`) can configure nominees, pause,
 *     withdraw while active, or reset the switch. Loss of the owner's private key
 *     cannot be recovered by anyone other than triggering the configured switch.
 */
contract DeadMansSwitchWallet {
    enum InheritanceState {
        ACTIVE,
        WARNING,
        GRACE_PERIOD,
        CLAIMABLE,
        COMPLETED
    }

    uint256 public constant MAX_NOMINEES = 5;
    uint256 public constant DEFAULT_INACTIVITY_PERIOD = 180 days;
    uint256 public constant DEFAULT_GRACE_PERIOD = 14 days;
    uint256 public constant WARNING_PERCENT = 80; // Warning begins at 80% of inactivityPeriod

    address public owner;
    address[] public nominees;
    mapping(address => bool) public isNominee;

    uint256 public inactivityPeriod;
    uint256 public gracePeriod;
    uint256 public lastActivity;
    bool public paused;

    // Pull-based distribution & round snapshot state
    uint256 public currentRound;
    bool public distributionInitiated;
    bool public claimsCompleted;
    uint256 public snapshotBalance;
    uint256 public snapshotNomineeCount;
    uint256 public claimedCount;
    mapping(uint256 => mapping(address => bool)) public hasClaimed;
    mapping(uint256 => mapping(address => uint256)) public failedWithdrawals;

    uint256 private locked = 1;

    event NomineesUpdated(
        address[] nominees,
        uint256 inactivityPeriod,
        uint256 gracePeriod
    );
    event ActivityUpdated(uint256 timestamp);
    event InheritanceCancelled(address indexed owner, uint256 timestamp);
    event DistributionInitiated(
        uint256 indexed round,
        uint256 totalBalance,
        uint256 nomineeCount
    );
    event ShareClaimed(
        uint256 indexed round,
        address indexed nominee,
        uint256 amount
    );
    event WithdrawalFailed(
        uint256 indexed round,
        address indexed nominee,
        uint256 amount
    );
    event DistributionCompleted(uint256 indexed round);
    event OwnerWithdrawn(address indexed owner, uint256 amount);
    event Deposited(address indexed sender, uint256 amount);
    event Paused(address indexed account);
    event Unpaused(address indexed account);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner can call this");
        _;
    }

    modifier onlyNominee() {
        require(isNominee[msg.sender], "Caller is not a nominee");
        _;
    }

    modifier nonReentrant() {
        require(locked == 1, "ReentrancyGuard: reentrant call");
        locked = 2;
        _;
        locked = 1;
    }

    modifier whenNotPaused() {
        require(!paused, "Contract is paused");
        _;
    }

    constructor() {
        owner = msg.sender;
        inactivityPeriod = DEFAULT_INACTIVITY_PERIOD;
        gracePeriod = DEFAULT_GRACE_PERIOD;
        lastActivity = block.timestamp;
        currentRound = 1;
    }

    /**
     * @notice Configure 1-5 unique nominees and inactivity duration (preserves current gracePeriod).
     */
    function setNomineesAndPeriod(
        address[] calldata _nominees,
        uint256 _inactivityPeriod
    ) external onlyOwner {
        _configureNomineesAndPeriods(_nominees, _inactivityPeriod, gracePeriod);
    }

    /**
     * @notice Configure 1-5 unique nominees, inactivity duration, and grace period.
     */
    function setNomineesAndPeriods(
        address[] calldata _nominees,
        uint256 _inactivityPeriod,
        uint256 _gracePeriod
    ) external onlyOwner {
        _configureNomineesAndPeriods(_nominees, _inactivityPeriod, _gracePeriod);
    }

    function _configureNomineesAndPeriods(
        address[] calldata _nominees,
        uint256 _inactivityPeriod,
        uint256 _gracePeriod
    ) internal {
        require(!distributionInitiated || claimsCompleted, "Active distribution in progress");
        require(
            _nominees.length >= 1 && _nominees.length <= MAX_NOMINEES,
            "Nominees must be 1-5"
        );
        require(_inactivityPeriod > 0, "Inactivity period must be positive");
        require(_gracePeriod > 0, "Grace period must be positive");

        for (uint256 i = 0; i < _nominees.length; i++) {
            address nominee = _nominees[i];
            require(nominee != address(0), "Invalid zero nominee address");
            require(nominee != owner, "Owner cannot be a nominee");
            for (uint256 j = i + 1; j < _nominees.length; j++) {
                require(nominee != _nominees[j], "Duplicate nominee address");
            }
        }

        // Clear previous nominee mappings
        for (uint256 i = 0; i < nominees.length; i++) {
            isNominee[nominees[i]] = false;
        }

        delete nominees;
        for (uint256 i = 0; i < _nominees.length; i++) {
            nominees.push(_nominees[i]);
            isNominee[_nominees[i]] = true;
        }

        inactivityPeriod = _inactivityPeriod;
        gracePeriod = _gracePeriod;

        if (claimsCompleted) {
            currentRound += 1;
            distributionInitiated = false;
            claimsCompleted = false;
            snapshotBalance = 0;
            snapshotNomineeCount = 0;
            claimedCount = 0;
        }

        lastActivity = block.timestamp;

        emit NomineesUpdated(nominees, _inactivityPeriod, _gracePeriod);
        emit ActivityUpdated(lastActivity);
    }

    /**
     * @notice Prove wallet control and reset the inactivity timer.
     *         Allowed in ACTIVE, WARNING, GRACE_PERIOD, or CLAIMABLE (before first claim).
     */
    function updateActivity() public onlyOwner {
        require(!distributionInitiated || claimsCompleted, "Distribution already started");
        if (claimsCompleted) {
            currentRound += 1;
            distributionInitiated = false;
            claimsCompleted = false;
            snapshotBalance = 0;
            snapshotNomineeCount = 0;
            claimedCount = 0;
        }
        lastActivity = block.timestamp;
        emit ActivityUpdated(lastActivity);
    }

    /**
     * @notice Explicit alias for owner to cancel an impending inheritance switch.
     */
    function cancelInheritance() external onlyOwner {
        updateActivity();
        emit InheritanceCancelled(owner, block.timestamp);
    }

    /**
     * @notice Owner withdrawal of ETH while distribution has not started.
     */
    function withdraw(uint256 amount) external onlyOwner nonReentrant whenNotPaused {
        require(!distributionInitiated || claimsCompleted, "Distribution already started");
        require(amount > 0, "Amount must be positive");
        require(address(this).balance >= amount, "Insufficient contract balance");

        // Effects
        lastActivity = block.timestamp;
        emit ActivityUpdated(lastActivity);
        emit OwnerWithdrawn(owner, amount);

        // Interaction
        (bool success, ) = payable(owner).call{value: amount}("");
        require(success, "Owner withdrawal failed");
    }

    /**
     * @notice Emergency pause/unpause controlled strictly by owner.
     */
    function pause() external onlyOwner {
        require(!paused, "Already paused");
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        require(paused, "Not paused");
        paused = false;
        emit Unpaused(msg.sender);
    }

    /**
     * @notice Pull-based beneficiary withdrawal once state reaches CLAIMABLE.
     *         Each nominee can claim their allocated share at most once per round.
     */
    function claimShare() external onlyNominee nonReentrant whenNotPaused {
        InheritanceState state = getInheritanceState();
        require(state == InheritanceState.CLAIMABLE, "Inheritance is not claimable");
        require(!hasClaimed[currentRound][msg.sender], "Share already claimed");

        // Initialize snapshot on the first claim of the round
        if (!distributionInitiated) {
            uint256 totalBal = address(this).balance;
            require(totalBal > 0, "No funds to distribute");
            require(nominees.length > 0, "No nominees configured");

            distributionInitiated = true;
            snapshotBalance = totalBal;
            snapshotNomineeCount = nominees.length;

            emit DistributionInitiated(currentRound, totalBal, nominees.length);
        }

        uint256 payout = _calculateNomineeShare(msg.sender);
        require(payout > 0, "Allocated share is zero");

        // Effects before interaction (CEI)
        hasClaimed[currentRound][msg.sender] = true;
        claimedCount += 1;
        if (claimedCount == snapshotNomineeCount) {
            claimsCompleted = true;
        }

        // Interaction (never assume external call succeeds)
        (bool success, ) = payable(msg.sender).call{value: payout}("");
        if (!success) {
            // Record failed withdrawal so the nominee can retry via retryFailedWithdrawal()
            // without blocking other nominees or corrupting round accounting.
            failedWithdrawals[currentRound][msg.sender] += payout;
            emit WithdrawalFailed(currentRound, msg.sender, payout);
        } else {
            emit ShareClaimed(currentRound, msg.sender, payout);
        }

        if (claimsCompleted) {
            emit DistributionCompleted(currentRound);
        }
    }

    /**
     * @notice Retry a previously failed pull-based withdrawal for a specific round.
     */
    function retryFailedWithdrawal(uint256 round) external nonReentrant whenNotPaused {
        uint256 amount = failedWithdrawals[round][msg.sender];
        require(amount > 0, "No failed withdrawal to retry");

        // Effects before interaction
        failedWithdrawals[round][msg.sender] = 0;

        // Interaction
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Retry withdrawal failed");

        emit ShareClaimed(round, msg.sender, amount);
    }

    /**
     * @notice Compute the current state in the inheritance state machine:
     *         ACTIVE -> WARNING -> GRACE_PERIOD -> CLAIMABLE -> COMPLETED
     */
    function getInheritanceState() public view returns (InheritanceState) {
        if (claimsCompleted) {
            return InheritanceState.COMPLETED;
        }
        if (distributionInitiated) {
            return InheritanceState.CLAIMABLE;
        }
        if (nominees.length == 0) {
            return InheritanceState.ACTIVE;
        }

        uint256 elapsed = block.timestamp - lastActivity;
        uint256 warningStart = (inactivityPeriod * WARNING_PERCENT) / 100;

        if (elapsed < warningStart) {
            return InheritanceState.ACTIVE;
        }
        if (elapsed < inactivityPeriod) {
            return InheritanceState.WARNING;
        }
        if (elapsed < inactivityPeriod + gracePeriod) {
            return InheritanceState.GRACE_PERIOD;
        }
        return InheritanceState.CLAIMABLE;
    }

    function _calculateNomineeShare(address nominee) internal view returns (uint256) {
        uint256 baseShare = snapshotBalance / snapshotNomineeCount;
        uint256 remainder = snapshotBalance % snapshotNomineeCount;
        // First nominee receives any integer-division dust so zero wei is trapped.
        if (nominees.length > 0 && nominee == nominees[0]) {
            return baseShare + remainder;
        }
        return baseShare;
    }

    receive() external payable {
        emit Deposited(msg.sender, msg.value);
    }

    function getNominees() external view returns (address[] memory) {
        return nominees;
    }

    function getInactivityPeriod() external view returns (uint256) {
        return inactivityPeriod;
    }

    function getGracePeriod() external view returns (uint256) {
        return gracePeriod;
    }
}
