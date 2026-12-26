// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IDeadMansSwitchWallet {
    function claimShare() external;
    function retryFailedWithdrawal(uint256 round) external;
}

contract ReentrancyAttacker {
    IDeadMansSwitchWallet public target;
    uint256 public attackCount;
    bool public reentryAttempted;
    bool public reentrySucceeded;

    constructor(address _target) {
        target = IDeadMansSwitchWallet(_target);
    }

    function attack() external {
        target.claimShare();
    }

    receive() external payable {
        if (!reentryAttempted) {
            reentryAttempted = true;
            attackCount += 1;
            try target.claimShare() {
                reentrySucceeded = true;
            } catch {
                reentrySucceeded = false;
            }
        }
    }
}

contract RejectingNominee {
    IDeadMansSwitchWallet public target;
    bool public rejectEth = true;

    constructor(address _target) {
        target = IDeadMansSwitchWallet(_target);
    }

    function setRejectEth(bool _reject) external {
        rejectEth = _reject;
    }

    function claim() external {
        target.claimShare();
    }

    function retry(uint256 round) external {
        target.retryFailedWithdrawal(round);
    }

    receive() external payable {
        if (rejectEth) {
            revert("ETH rejected by nominee");
        }
    }
}
