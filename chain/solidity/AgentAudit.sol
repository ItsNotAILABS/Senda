// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// Stores the published ML-DSA-65 key and a checkpoint every 100 audit entries.
/// The lattice signature is verified by the client that holds the public key.
/// This contract does not verify ML-DSA.
contract AgentAudit {
    address public publisher;
    bytes public publicKey;

    mapping(uint256 => bytes32) public checkpoints;
    mapping(uint256 => bytes) public signatures;

    error NotPublisher();
    error NotCentury();
    error Empty();

    constructor() {
        publisher = msg.sender;
    }

    function publishKey(bytes calldata key) external {
        if (msg.sender != publisher) revert NotPublisher();
        if (key.length == 0) revert Empty();
        publicKey = key;
    }

    function checkpoint(uint256 index, bytes32 entryHash, bytes calldata signature) external {
        if (msg.sender != publisher) revert NotPublisher();
        if (index == 0 || index % 100 != 0) revert NotCentury();
        if (signature.length == 0 || entryHash == bytes32(0)) revert Empty();
        checkpoints[index] = entryHash;
        signatures[index] = signature;
    }
}
