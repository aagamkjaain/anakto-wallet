// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract DeadMansSwitchWallet {
    address public owner;
    address[] public nominees;
    uint256 public inactivityPeriod;
    uint256 public lastActivity;
    mapping(address => bool) public isNominee;

    uint256 private locked = 1;

    event NomineesUpdated(address[] nominees);
    event FundsTransferred(address[] nominees, uint256 amountPerNominee);
    event ActivityUpdated(uint256 timestamp);
    event OwnerWithdrawn(address indexed owner, uint256 amount);

    constructor() {
        owner = msg.sender;
        inactivityPeriod = 6 * 30 * 24 * 60 * 60; // Default: 6 months in seconds
        lastActivity = block.timestamp;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner can call this");
        _;
    }

    modifier nonReentrant() {
        require(locked == 1, "ReentrancyGuard: reentrant call");
        locked = 2;
        _;
        locked = 1;
    }

    function setNomineesAndPeriod(address[] memory _nominees, uint256 _inactivityPeriod) external onlyOwner {
        require(_nominees.length >= 1 && _nominees.length <= 5, "Nominees must be 1-5");
        require(_inactivityPeriod > 0, "Inactivity period must be positive");

        for (uint256 i = 0; i < _nominees.length; i++) {
            require(_nominees[i] != address(0), "Invalid nominee address");
            for (uint256 j = i + 1; j < _nominees.length; j++) {
                require(_nominees[i] != _nominees[j], "Duplicate nominee address");
            }
        }

        for (uint256 i = 0; i < nominees.length; i++) {
            isNominee[nominees[i]] = false;
        }

        nominees = _nominees;
        inactivityPeriod = _inactivityPeriod;

        for (uint256 i = 0; i < _nominees.length; i++) {
            isNominee[_nominees[i]] = true;
        }

        emit NomineesUpdated(_nominees);
        updateActivity();
    }

    function updateActivity() public onlyOwner {
        lastActivity = block.timestamp;
        emit ActivityUpdated(lastActivity);
    }

    function withdraw(uint256 amount) external onlyOwner nonReentrant {
        require(amount > 0, "Amount must be positive");
        require(address(this).balance >= amount, "Insufficient contract balance");

        updateActivity();

        (bool success, ) = payable(owner).call{value: amount}("");
        require(success, "Withdrawal failed");

        emit OwnerWithdrawn(owner, amount);
    }

    function checkAndTransfer() external nonReentrant {
        require(nominees.length > 0, "No nominees configured");
        require(block.timestamp >= lastActivity + inactivityPeriod, "User still active");

        uint256 totalBalance = address(this).balance;
        require(totalBalance > 0, "No funds to transfer");

        uint256 count = nominees.length;
        uint256 amountPerNominee = totalBalance / count;
        uint256 remainder = totalBalance % count;

        for (uint256 i = 0; i < count; i++) {
            uint256 payout = amountPerNominee + (i == count - 1 ? remainder : 0);
            (bool success, ) = payable(nominees[i]).call{value: payout}("");
            require(success, "Transfer to nominee failed");
        }

        emit FundsTransferred(nominees, amountPerNominee);
    }

    receive() external payable {}

    function getNominees() external view returns (address[] memory) {
        return nominees;
    }

    function getInactivityPeriod() external view returns (uint256) {
        return inactivityPeriod;
    }
}
