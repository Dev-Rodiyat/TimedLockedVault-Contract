import { anyValue } from "@nomicfoundation/hardhat-chai-matchers/withArgs";
import {
  time,
  loadFixture,
} from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { expect } from "chai";
import hre from "hardhat";
import { TimedLockedVault } from "../typechain-types";

describe("TimedLockedVault", function () {
  async function deployVaultFixture() {
    const ONE_GWEI = 1_000_000_000;

    const depositAmount = ONE_GWEI;
    const futureUnlockTime = (await time.latest()) + 3600; // 1 hour

    const [owner, otherAccount] = await hre.ethers.getSigners();

    const Vault = await hre.ethers.getContractFactory("TimedLockedVault");
    const vault = (await Vault.deploy()) as TimedLockedVault;

    return {
      vault,
      depositAmount,
      futureUnlockTime,
      owner,
      otherAccount,
    };
  }

  describe("Deposit", function () {
    it("Should store deposit and unlockTime correctly", async function () {
      const { vault, owner, depositAmount, futureUnlockTime } =
        await loadFixture(deployVaultFixture);

      await vault.deposit(futureUnlockTime, { value: depositAmount });

      const [amount, unlockTime] = await vault.getUserVault(owner.address);

      expect(amount).to.equal(depositAmount);
      expect(unlockTime).to.equal(futureUnlockTime);
    });

    it("Should revert if deposit amount is zero", async function () {
      const { vault, futureUnlockTime } = await loadFixture(deployVaultFixture);

      await expect(
        vault.deposit(futureUnlockTime, { value: 0 })
      ).to.be.revertedWith("Deposit must be greater than zero");
    });

    it("Should revert if unlock time is not in the future", async function () {
      const { vault } = await loadFixture(deployVaultFixture);

      const now = await time.latest();

      await expect(
        vault.deposit(now, { value: 1 })
      ).to.be.revertedWith("Unlock time must be in the future");
    });

    it("Should emit Deposit event", async function () {
      const { vault, owner, depositAmount, futureUnlockTime } =
        await loadFixture(deployVaultFixture);

      await expect(
        vault.deposit(futureUnlockTime, { value: depositAmount })
      )
        .to.emit(vault, "Deposit")
        .withArgs(owner.address, depositAmount, futureUnlockTime);
    });
  });

  describe("Withdrawals", function () {
    async function depositBeforeWithdraw() {
      const fixture = await loadFixture(deployVaultFixture);

      await fixture.vault.deposit(fixture.futureUnlockTime, {
        value: fixture.depositAmount,
      });

      return fixture;
    }

    describe("Validations", function () {
      it("Should revert if user withdraws before unlockTime", async function () {
        const { vault } = await depositBeforeWithdraw();

        await expect(vault.withdraw()).to.be.revertedWith(
          "Funds are still locked"
        );
      });

      it("Should revert if user has no funds", async function () {
        const { vault, otherAccount } = await loadFixture(deployVaultFixture);

        await expect(
          vault.connect(otherAccount).withdraw()
        ).to.be.revertedWith("No funds to withdraw");
      });

      it("Should allow withdrawal after unlockTime", async function () {
        const { vault, futureUnlockTime } = await depositBeforeWithdraw();

        await time.increaseTo(futureUnlockTime);

        await expect(vault.withdraw()).not.to.be.reverted;
      });
    });

    describe("Events", function () {
      it("Should emit Withdrawal event", async function () {
        const { vault, depositAmount, futureUnlockTime } =
          await depositBeforeWithdraw();

        await time.increaseTo(futureUnlockTime);

        await expect(vault.withdraw())
          .to.emit(vault, "Withdrawal")
          .withArgs(anyValue, depositAmount, anyValue);
      });
    });

    describe("Transfers", function () {
      it("Should transfer the locked amount back to user", async function () {
        const { vault, owner, depositAmount, futureUnlockTime } =
          await depositBeforeWithdraw();

        await time.increaseTo(futureUnlockTime);

        await expect(vault.withdraw()).to.changeEtherBalances(
          [owner, vault],
          [depositAmount, -depositAmount]
        );
      });

      it("Should reset vault struct after withdrawal", async function () {
        const { vault, owner, futureUnlockTime } =
          await depositBeforeWithdraw();

        await time.increaseTo(futureUnlockTime);
        await vault.withdraw();

        const [amount, unlockTime] = await vault.getUserVault(owner.address);

        expect(amount).to.equal(0);
        expect(unlockTime).to.equal(0);
      });
    });
  });
});
