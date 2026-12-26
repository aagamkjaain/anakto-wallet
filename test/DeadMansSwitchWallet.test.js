const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("DeadMansSwitchWallet", function () {
  const INACTIVITY = 100 * 24 * 60 * 60; // 100 days
  const GRACE = 14 * 24 * 60 * 60; // 14 days
  const STATE = {
    ACTIVE: 0n,
    WARNING: 1n,
    GRACE_PERIOD: 2n,
    CLAIMABLE: 3n,
    COMPLETED: 4n,
  };

  async function deployFixture() {
    const [owner, nominee1, nominee2, nominee3, nominee4, nominee5, nominee6, outsider] =
      await ethers.getSigners();

    const Factory = await ethers.getContractFactory("DeadMansSwitchWallet");
    const wallet = await Factory.deploy();
    await wallet.waitForDeployment();

    return {
      wallet,
      owner,
      nominee1,
      nominee2,
      nominee3,
      nominee4,
      nominee5,
      nominee6,
      outsider,
    };
  }

  describe("1. Contract Deployment & Defaults", function () {
    it("sets owner, default periods, round 1, unpaused, and ACTIVE state", async function () {
      const { wallet, owner } = await deployFixture();

      expect(await wallet.owner()).to.equal(owner.address);
      expect(await wallet.getInactivityPeriod()).to.equal(180n * 24n * 60n * 60n);
      expect(await wallet.getGracePeriod()).to.equal(14n * 24n * 60n * 60n);
      expect(await wallet.currentRound()).to.equal(1n);
      expect(await wallet.paused()).to.equal(false);
      expect(await wallet.getInheritanceState()).to.equal(STATE.ACTIVE);
      expect(await wallet.getNominees()).to.deep.equal([]);
    });

    it("accepts ETH deposits via receive() and emits Deposited", async function () {
      const { wallet, owner } = await deployFixture();
      const amount = ethers.parseEther("2.5");

      await expect(owner.sendTransaction({ to: await wallet.getAddress(), value: amount }))
        .to.emit(wallet, "Deposited")
        .withArgs(owner.address, amount);

      expect(await ethers.provider.getBalance(await wallet.getAddress())).to.equal(amount);
    });
  });

  describe("2. Nominee Registration & Validation", function () {
    it("allows owner to register 1 to 5 nominees and clears old nominees on update", async function () {
      const { wallet, nominee1, nominee2, nominee3, nominee4, nominee5 } = await deployFixture();

      await expect(
        wallet.setNomineesAndPeriods(
          [nominee1.address, nominee2.address, nominee3.address, nominee4.address, nominee5.address],
          INACTIVITY,
          GRACE
        )
      ).to.emit(wallet, "NomineesUpdated");

      expect(await wallet.isNominee(nominee1.address)).to.equal(true);
      expect(await wallet.isNominee(nominee5.address)).to.equal(true);
      expect((await wallet.getNominees()).length).to.equal(5);

      // Update to just nominee2 via 2-arg setNomineesAndPeriod
      await wallet.setNomineesAndPeriod([nominee2.address], INACTIVITY);
      expect(await wallet.isNominee(nominee1.address)).to.equal(false);
      expect(await wallet.isNominee(nominee2.address)).to.equal(true);
      expect(await wallet.getNominees()).to.deep.equal([nominee2.address]);
    });

    it("rejects empty nominee list and >5 nominees (maximum nominee count)", async function () {
      const { wallet, nominee1, nominee2, nominee3, nominee4, nominee5, nominee6 } =
        await deployFixture();

      await expect(wallet.setNomineesAndPeriod([], INACTIVITY)).to.be.revertedWith(
        "Nominees must be 1-5"
      );

      await expect(
        wallet.setNomineesAndPeriod(
          [
            nominee1.address,
            nominee2.address,
            nominee3.address,
            nominee4.address,
            nominee5.address,
            nominee6.address,
          ],
          INACTIVITY
        )
      ).to.be.revertedWith("Nominees must be 1-5");
    });

    it("rejects zero address and owner address as nominee", async function () {
      const { wallet, owner, nominee1 } = await deployFixture();

      await expect(
        wallet.setNomineesAndPeriod([ethers.ZeroAddress], INACTIVITY)
      ).to.be.revertedWith("Invalid zero nominee address");

      await expect(
        wallet.setNomineesAndPeriod([nominee1.address, owner.address], INACTIVITY)
      ).to.be.revertedWith("Owner cannot be a nominee");
    });

    it("rejects duplicate nominees", async function () {
      const { wallet, nominee1, nominee2 } = await deployFixture();

      await expect(
        wallet.setNomineesAndPeriod([nominee1.address, nominee2.address, nominee1.address], INACTIVITY)
      ).to.be.revertedWith("Duplicate nominee address");
    });

    it("rejects zero inactivity period or zero grace period", async function () {
      const { wallet, nominee1 } = await deployFixture();

      await expect(wallet.setNomineesAndPeriods([nominee1.address], 0, GRACE)).to.be.revertedWith(
        "Inactivity period must be positive"
      );
      await expect(
        wallet.setNomineesAndPeriods([nominee1.address], INACTIVITY, 0)
      ).to.be.revertedWith("Grace period must be positive");
    });
  });

  describe("3. Inheritance State Machine, Inactivity & Grace Period", function () {
    it("transitions ACTIVE -> WARNING -> GRACE_PERIOD -> CLAIMABLE over time", async function () {
      const { wallet, nominee1 } = await deployFixture();
      await wallet.setNomineesAndPeriods([nominee1.address], INACTIVITY, GRACE);

      expect(await wallet.getInheritanceState()).to.equal(STATE.ACTIVE);

      // 80% of 100 days = 80 days -> WARNING
      await time.increase(80 * 24 * 60 * 60);
      expect(await wallet.getInheritanceState()).to.equal(STATE.WARNING);

      // 100 days elapsed -> GRACE_PERIOD
      await time.increase(20 * 24 * 60 * 60);
      expect(await wallet.getInheritanceState()).to.equal(STATE.GRACE_PERIOD);

      // 100 + 14 days elapsed -> CLAIMABLE
      await time.increase(14 * 24 * 60 * 60);
      expect(await wallet.getInheritanceState()).to.equal(STATE.CLAIMABLE);
    });

    it("prevents beneficiary claims in ACTIVE, WARNING, and GRACE_PERIOD", async function () {
      const { wallet, owner, nominee1 } = await deployFixture();
      await wallet.setNomineesAndPeriods([nominee1.address], INACTIVITY, GRACE);
      await owner.sendTransaction({ to: await wallet.getAddress(), value: ethers.parseEther("1") });

      await expect(wallet.connect(nominee1).claimShare()).to.be.revertedWith(
        "Inheritance is not claimable"
      );

      await time.increase(85 * 24 * 60 * 60); // WARNING
      await expect(wallet.connect(nominee1).claimShare()).to.be.revertedWith(
        "Inheritance is not claimable"
      );

      await time.increase(20 * 24 * 60 * 60); // GRACE_PERIOD (105 days)
      await expect(wallet.connect(nominee1).claimShare()).to.be.revertedWith(
        "Inheritance is not claimable"
      );
    });
  });

  describe("4. Owner Permissions, Cancellation & Withdrawals", function () {
    it("allows owner to cancel/reset from WARNING, GRACE_PERIOD, and CLAIMABLE before first claim", async function () {
      const { wallet, nominee1 } = await deployFixture();
      await wallet.setNomineesAndPeriods([nominee1.address], INACTIVITY, GRACE);

      // Move to WARNING and reset via updateActivity
      await time.increase(85 * 24 * 60 * 60);
      expect(await wallet.getInheritanceState()).to.equal(STATE.WARNING);
      await expect(wallet.updateActivity()).to.emit(wallet, "ActivityUpdated");
      expect(await wallet.getInheritanceState()).to.equal(STATE.ACTIVE);

      // Move past GRACE_PERIOD into CLAIMABLE and cancel via cancelInheritance
      await time.increase(INACTIVITY + GRACE + 10);
      expect(await wallet.getInheritanceState()).to.equal(STATE.CLAIMABLE);
      await expect(wallet.cancelInheritance()).to.emit(wallet, "InheritanceCancelled");
      expect(await wallet.getInheritanceState()).to.equal(STATE.ACTIVE);
    });

    it("allows owner to withdraw ETH while active and resets activity timer", async function () {
      const { wallet, owner, nominee1 } = await deployFixture();
      await wallet.setNomineesAndPeriods([nominee1.address], INACTIVITY, GRACE);
      await owner.sendTransaction({ to: await wallet.getAddress(), value: ethers.parseEther("3") });

      await time.increase(85 * 24 * 60 * 60); // WARNING
      await expect(wallet.withdraw(ethers.parseEther("1")))
        .to.emit(wallet, "OwnerWithdrawn")
        .withArgs(owner.address, ethers.parseEther("1"));

      expect(await ethers.provider.getBalance(await wallet.getAddress())).to.equal(
        ethers.parseEther("2")
      );
      expect(await wallet.getInheritanceState()).to.equal(STATE.ACTIVE);

      await expect(wallet.withdraw(0)).to.be.revertedWith("Amount must be positive");
      await expect(wallet.withdraw(ethers.parseEther("5"))).to.be.revertedWith(
        "Insufficient contract balance"
      );
    });

    it("enforces emergency pause and unpause", async function () {
      const { wallet, owner, nominee1 } = await deployFixture();
      await wallet.setNomineesAndPeriods([nominee1.address], INACTIVITY, GRACE);
      await owner.sendTransaction({ to: await wallet.getAddress(), value: ethers.parseEther("1") });

      await expect(wallet.pause()).to.emit(wallet, "Paused").withArgs(owner.address);
      await expect(wallet.pause()).to.be.revertedWith("Already paused");
      await expect(wallet.withdraw(ethers.parseEther("0.5"))).to.be.revertedWith(
        "Contract is paused"
      );

      await time.increase(INACTIVITY + GRACE + 1);
      await expect(wallet.connect(nominee1).claimShare()).to.be.revertedWith("Contract is paused");

      await expect(wallet.unpause()).to.emit(wallet, "Unpaused").withArgs(owner.address);
      await expect(wallet.unpause()).to.be.revertedWith("Not paused");

      await expect(wallet.connect(nominee1).claimShare()).to.emit(wallet, "ShareClaimed");
    });

    it("blocks unauthorized calls from non-owners and non-nominees", async function () {
      const { wallet, nominee1, outsider } = await deployFixture();
      await wallet.setNomineesAndPeriods([nominee1.address], INACTIVITY, GRACE);

      await expect(
        wallet.connect(outsider).setNomineesAndPeriod([outsider.address], INACTIVITY)
      ).to.be.revertedWith("Only owner can call this");
      await expect(
        wallet.connect(outsider).setNomineesAndPeriods([outsider.address], INACTIVITY, GRACE)
      ).to.be.revertedWith("Only owner can call this");
      await expect(wallet.connect(outsider).updateActivity()).to.be.revertedWith(
        "Only owner can call this"
      );
      await expect(wallet.connect(outsider).cancelInheritance()).to.be.revertedWith(
        "Only owner can call this"
      );
      await expect(wallet.connect(outsider).withdraw(1)).to.be.revertedWith(
        "Only owner can call this"
      );
      await expect(wallet.connect(outsider).pause()).to.be.revertedWith(
        "Only owner can call this"
      );
      await expect(wallet.connect(outsider).unpause()).to.be.revertedWith(
        "Only owner can call this"
      );

      await time.increase(INACTIVITY + GRACE + 1);
      await expect(wallet.connect(outsider).claimShare()).to.be.revertedWith(
        "Caller is not a nominee"
      );
    });
  });

  describe("5. Pull-Based Beneficiary Claims, Multiple Nominees & Edge Cases", function () {
    it("reverts when contract has zero balance", async function () {
      const { wallet, nominee1 } = await deployFixture();
      await wallet.setNomineesAndPeriods([nominee1.address], INACTIVITY, GRACE);
      await time.increase(INACTIVITY + GRACE + 1);

      await expect(wallet.connect(nominee1).claimShare()).to.be.revertedWith(
        "No funds to distribute"
      );
    });

    it("distributes shares across multiple beneficiaries, handles dust wei, and transitions to COMPLETED", async function () {
      const { wallet, owner, nominee1, nominee2, nominee3 } = await deployFixture();
      await wallet.setNomineesAndPeriods(
        [nominee1.address, nominee2.address, nominee3.address],
        INACTIVITY,
        GRACE
      );

      // Deposit 10 wei so 10 / 3 = 3 wei each, remainder 1 wei to nominee1
      const totalDeposit = 10n;
      await owner.sendTransaction({ to: await wallet.getAddress(), value: totalDeposit });

      await time.increase(INACTIVITY + GRACE + 1);

      await expect(wallet.connect(nominee1).claimShare())
        .to.emit(wallet, "DistributionInitiated")
        .withArgs(1n, totalDeposit, 3n)
        .and.to.emit(wallet, "ShareClaimed")
        .withArgs(1n, nominee1.address, 4n);

      // Once distribution has started, owner cannot cancel or withdraw
      await expect(wallet.updateActivity()).to.be.revertedWith("Distribution already started");
      await expect(wallet.withdraw(1n)).to.be.revertedWith("Distribution already started");
      await expect(
        wallet.setNomineesAndPeriod([nominee1.address], INACTIVITY)
      ).to.be.revertedWith("Active distribution in progress");

      await expect(wallet.connect(nominee2).claimShare())
        .to.emit(wallet, "ShareClaimed")
        .withArgs(1n, nominee2.address, 3n);

      await expect(wallet.connect(nominee3).claimShare())
        .to.emit(wallet, "ShareClaimed")
        .withArgs(1n, nominee3.address, 3n)
        .and.to.emit(wallet, "DistributionCompleted")
        .withArgs(1n);

      expect(await wallet.getInheritanceState()).to.equal(STATE.COMPLETED);
      expect(await ethers.provider.getBalance(await wallet.getAddress())).to.equal(0n);

      // Owner can reset for a new round after COMPLETED
      await wallet.updateActivity();
      expect(await wallet.currentRound()).to.equal(2n);
      expect(await wallet.getInheritanceState()).to.equal(STATE.ACTIVE);
    });

    it("prevents repeated claims by the same beneficiary", async function () {
      const { wallet, owner, nominee1, nominee2 } = await deployFixture();
      await wallet.setNomineesAndPeriods([nominee1.address, nominee2.address], INACTIVITY, GRACE);
      await owner.sendTransaction({ to: await wallet.getAddress(), value: ethers.parseEther("2") });

      await time.increase(INACTIVITY + GRACE + 1);

      await wallet.connect(nominee1).claimShare();
      await expect(wallet.connect(nominee1).claimShare()).to.be.revertedWith(
        "Share already claimed"
      );
    });

    it("handles failed withdrawals safely without blocking other nominees and allows retry", async function () {
      const { wallet, owner, nominee1 } = await deployFixture();
      const RejectFactory = await ethers.getContractFactory("RejectingNominee");
      const rejectingNominee = await RejectFactory.deploy(await wallet.getAddress());
      await rejectingNominee.waitForDeployment();

      const rejectAddr = await rejectingNominee.getAddress();
      await wallet.setNomineesAndPeriods([nominee1.address, rejectAddr], INACTIVITY, GRACE);
      await owner.sendTransaction({ to: await wallet.getAddress(), value: ethers.parseEther("2") });

      await time.increase(INACTIVITY + GRACE + 1);

      // RejectingNominee fails to receive ETH, emits WithdrawalFailed, records 1 ETH
      await expect(rejectingNominee.claim())
        .to.emit(wallet, "WithdrawalFailed")
        .withArgs(1n, rejectAddr, ethers.parseEther("1"));

      expect(await wallet.failedWithdrawals(1n, rejectAddr)).to.equal(ethers.parseEther("1"));

      // Other nominee can still claim their 1 ETH share unaffected
      await expect(wallet.connect(nominee1).claimShare())
        .to.emit(wallet, "ShareClaimed")
        .withArgs(1n, nominee1.address, ethers.parseEther("1"))
        .and.to.emit(wallet, "DistributionCompleted")
        .withArgs(1n);

      // RejectingNominee enables ETH acceptance and retries successfully
      await rejectingNominee.setRejectEth(false);
      await expect(rejectingNominee.retry(1n))
        .to.emit(wallet, "ShareClaimed")
        .withArgs(1n, rejectAddr, ethers.parseEther("1"));

      expect(await ethers.provider.getBalance(rejectAddr)).to.equal(ethers.parseEther("1"));
      expect(await wallet.failedWithdrawals(1n, rejectAddr)).to.equal(0n);

      // Retrying again reverts
      await expect(rejectingNominee.retry(1n)).to.be.revertedWith(
        "No failed withdrawal to retry"
      );
    });

    it("blocks reentrancy attack attempts on claimShare()", async function () {
      const { wallet, owner, nominee1 } = await deployFixture();
      const AttackerFactory = await ethers.getContractFactory("ReentrancyAttacker");
      const attacker = await AttackerFactory.deploy(await wallet.getAddress());
      await attacker.waitForDeployment();

      const attackerAddr = await attacker.getAddress();
      await wallet.setNomineesAndPeriods([nominee1.address, attackerAddr], INACTIVITY, GRACE);
      await owner.sendTransaction({ to: await wallet.getAddress(), value: ethers.parseEther("2") });

      await time.increase(INACTIVITY + GRACE + 1);

      await attacker.attack();

      // Attacker attempted reentry inside receive(), and it failed
      expect(await attacker.reentryAttempted()).to.equal(true);
      expect(await attacker.reentrySucceeded()).to.equal(false);

      // Attacker only received their 1 ETH share (not 2 ETH), and nominee1 still gets 1 ETH
      expect(await ethers.provider.getBalance(attackerAddr)).to.equal(ethers.parseEther("1"));
      await expect(wallet.connect(nominee1).claimShare())
        .to.emit(wallet, "ShareClaimed")
        .withArgs(1n, nominee1.address, ethers.parseEther("1"));
      expect(await ethers.provider.getBalance(await wallet.getAddress())).to.equal(0n);
    });
  });
});
