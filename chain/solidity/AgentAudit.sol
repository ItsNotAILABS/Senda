// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// SENDA-BILL-1 anchor.
/// The SHA-512 of an audit entry is 64 bytes. A checkpoint is every 100th entry.
/// ML-DSA-65 is checked by whoever holds the published key. This contract stores it.
contract AgentAudit {
    string public constant SCHEMA = "SENDA-BILL-1";

    address public publisher;
    bytes public publicKey;

    mapping(uint256 => bytes) public checkpoints;
    mapping(uint256 => bytes) public signatures;

    error NotPublisher();
    error NotCentury();
    error Empty();
    error Exists();

    event KeyPublished(uint256 length);
    event CheckpointStored(uint256 indexed index, bytes32 head);

    constructor() {
        publisher = msg.sender;
    }

    function publishKey(bytes calldata key) external {
        if (msg.sender != publisher) revert NotPublisher();
        if (key.length != 1952) revert Empty();
        publicKey = key;
        emit KeyPublished(key.length);
    }

    function checkpoint(uint256 index, bytes calldata entryHash, bytes calldata signature) external {
        if (msg.sender != publisher) revert NotPublisher();
        if (index == 0 || index % 100 != 0) revert NotCentury();
        if (entryHash.length != 64 || signature.length != 3309) revert Empty();
        if (checkpoints[index].length != 0) revert Exists();
        checkpoints[index] = entryHash;
        signatures[index] = signature;
        bytes32 head;
        assembly {
            head := calldataload(entryHash.offset)
        }
        emit CheckpointStored(index, head);
    }
}
