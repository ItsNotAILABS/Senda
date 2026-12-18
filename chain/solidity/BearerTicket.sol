// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// A bearer ticket. The first claim takes it. The fee account is paid in the same funding call.
contract BearerTicket {
    uint256 public constant FEE_BPS = 10;
    address public immutable feeTo;

    struct Ticket {
        address token;
        uint256 amount;
        address claimer;
        uint64 claimedAt;
        bool open;
    }

    mapping(bytes32 => Ticket) public tickets;

    error Empty();
    error Already();
    error Taken();

    event Funded(bytes32 indexed id, address indexed token, uint256 ticket, uint256 fee);
    event Claimed(bytes32 indexed id, address indexed claimer, uint256 amount);

    constructor(address fee) {
        if (fee == address(0)) revert Empty();
        feeTo = fee;
    }

    function fund(bytes32 id, address token, uint256 raw) external {
        if (id == bytes32(0) || token == address(0) || raw == 0) revert Empty();
        Ticket storage row = tickets[id];
        if (row.open || row.claimer != address(0)) revert Already();
        // Integer 10 bps. 9_999 atoms charges 9, not zero. Under 1_000 the fee floors to 0.
        uint256 fee = (raw * FEE_BPS) / 10_000;
        uint256 keep = raw - fee;
        if (keep == 0) revert Empty();
        if (!IERC20(token).transferFrom(msg.sender, address(this), keep)) revert Empty();
        if (fee > 0 && !IERC20(token).transferFrom(msg.sender, feeTo, fee)) revert Empty();
        row.token = token;
        row.amount = keep;
        row.open = true;
        emit Funded(id, token, keep, fee);
    }

    function claim(bytes32 id) external {
        Ticket storage row = tickets[id];
        if (!row.open) revert Taken();
        uint256 amount = row.amount;
        address token = row.token;
        row.open = false;
        row.amount = 0;
        row.claimer = msg.sender;
        row.claimedAt = uint64(block.timestamp);
        if (!IERC20(token).transfer(msg.sender, amount)) revert Empty();
        emit Claimed(id, msg.sender, amount);
    }
}
