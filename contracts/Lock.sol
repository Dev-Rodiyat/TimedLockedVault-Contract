// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

contract TimedLockedVault {

    struct Vault {
        uint amount;
        uint unlockTime;
    }

    mapping(address => Vault) private vaults;

    event Deposit(address indexed user, uint amount, uint unlockTime);
    event Withdrawal(address indexed user, uint amount, uint when);

    function deposit(uint _unlockTime) external payable {
        require(msg.sender != address(0), "Invalid address");
        require(msg.value > 0, "Deposit must be greater than zero");
        require(_unlockTime > block.timestamp, "Unlock time must be in the future");

        Vault storage _vault = vaults[msg.sender];

        _vault.amount += msg.value;
        _vault.unlockTime = _unlockTime;

        emit Deposit(msg.sender, msg.value, _unlockTime);
    }

    function withdraw() external {
        Vault storage _vault = vaults[msg.sender];

        require(_vault.amount > 0, "No funds to withdraw");
        require(block.timestamp >= _vault.unlockTime, "Funds are still locked");

        uint amount = _vault.amount;

        _vault.amount = 0;
        _vault.unlockTime = 0;

        (bool sent, ) = payable(msg.sender).call{value: amount}("");

        require(sent, "Failed to send ether");

        emit Withdrawal(msg.sender, amount, block.timestamp);
    }

    function getUserVault(address _user) external view returns (uint amount, uint unlockTime) {
        Vault memory _vault = vaults[_user];
        return (_vault.amount, _vault.unlockTime);
    }
}
