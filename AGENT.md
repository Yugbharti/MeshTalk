# agent.md — Decentralized P2P Messaging App

This file is the guide for anyone (human or AI coding agent) working on this project.
It explains what we're building, how, in what order, and how the code should be written.

---

## 1. Project Overview

A decentralized, peer-to-peer messaging app. No central server owns user accounts or
message history. Peers connect directly to each other over the internet or local
network, discover each other through a distributed hash table (DHT), and exchange
encrypted messages.

**Core principle:** keep every phase as simple as possible. Prefer using an existing,
well-tested library over writing custom networking/crypto code. Complexity is the enemy
here — readability and "it works and I understand why" matter more than cleverness.

---

## 2. Tech Stack

| Concern                  | Choice                                                                   |
| ------------------------ | ------------------------------------------------------------------------ |
| Language                 | Node.js (JavaScript, or TypeScript if the agent prefers stronger typing) |
| P2P networking           | [libp2p](https://libp2p.io)                                              |
| Peer discovery           | Kademlia DHT (internet) + mDNS (local network) — both built into libp2p  |
| Transport encryption     | Noise protocol (built into libp2p)                                       |
| Message-level encryption | libsodium `box` (public-key encryption per message)                      |
| NAT traversal            | libp2p relay + hole punching (built-in)                                  |
| Group messaging          | libp2p gossipsub (pubsub)                                                |
| Local storage            | SQLite (via `better-sqlite3` or similar simple wrapper)                  |
| Interface                | Start with a terminal CLI; optional web/Electron UI later                |

Do not introduce a central server for message routing or account storage. Bootstrap
nodes are allowed ONLY to help new peers find the DHT initially — they must never store
or relay message content.

---

## 3. Coding Conventions (IMPORTANT — follow strictly)

- **Write code in plain, readable language.** Prefer clarity over compactness. If a
  clever one-liner is less readable than 3 simple lines, use the 3 simple lines.
- **Comments must be written in plain human language**, explaining the _why_, not just
  the _what_. Example:
  ```js
  // We wait a moment before retrying the connection, because the peer might just be
  // reconnecting to their network and immediate retries would likely fail too.
  await sleep(2000);
  ```
- Avoid unexplained jargon or acronyms in comments — spell things out (e.g. write
  "Distributed Hash Table (DHT)" the first time it's used in a file).
- Use descriptive variable and function names (`sendMessageToPeer`, not `sendMsg` or `sm`).
- Keep functions small and focused on one task.
- Every module/file should start with a short comment block explaining what the file
  does and how it fits into the overall project.
- Prefer explicit code over "magic" abstractions — someone new to the codebase should
  be able to read top-to-bottom and understand the flow without needing outside docs.
- Write tests in plain language too — test names should read like a sentence describing
  the expected behavior (e.g. `it('should queue a message when the peer is offline')`).

---

## 4. Phase-by-Phase Implementation Plan

Work through phases **in order**. Do not start a phase until the previous one is
working and tested manually.

### Phase 0 — Setup & Foundations

- Initialize Node.js project, add ESLint + Prettier for consistent style
- Install libp2p core + these modules: `@libp2p/tcp`, `@libp2p/noise`,
  `@libp2p/mplex`, `@libp2p/kad-dht`, `@libp2p/mdns`
- Write a minimal script: two local peers find each other via mDNS and log "connected"

### Phase 1 — Identity & Keys

- Generate a persistent cryptographic keypair per user on first run
- Save the identity to disk (this becomes the user's permanent Peer ID / address)
- Load the existing identity on subsequent runs instead of generating a new one

### Phase 2 — Peer Discovery (Internet-wide)

- Enable Kademlia DHT so peers can find each other beyond the local network
- Add a small list of public bootstrap nodes purely for initial introductions
- Test: two peers on different networks (e.g. different Wi-Fi/mobile data) find each other

### Phase 3 — Direct Messaging (1-to-1)

- Define a custom libp2p protocol, e.g. `/p2p-chat/1.0.0`
- Implement sending and receiving plain text messages over a direct stream
- Add simple message framing (e.g. length-prefixed JSON) so messages don't run together

### Phase 4 — NAT Traversal & Connection Reliability

- Enable libp2p relay + hole punching for peers behind routers/firewalls
- Add reconnect logic for dropped connections

### Phase 5 — Message-Level End-to-End Encryption

- Encrypt each message's content with the recipient's public key before sending
  (using libsodium), even though the transport is already encrypted
- This ensures only the intended recipient can read the message content

### Phase 6 — Offline Messages & Local Persistence

- Store sent and received messages locally using SQLite
- Queue messages for offline peers and retry delivery once they reconnect

### Phase 7 — Group Chats (Optional / Advanced)

- Use gossipsub: each group is a "topic" that members subscribe/publish to

### Phase 8 — CLI / Basic Interface

- Build a simple command-line interface:
  - `add-contact <peerId>`
  - `send <peerId> <message>`
  - `list-messages`
- Optional: wrap in a simple web or Electron UI later

### Phase 9 — Testing & Hardening

- Unit tests for: message framing, encryption/decryption, identity save/load
- Manual test across two real machines on different networks
- Basic security review: key storage safety, replay-attack protection, tamper detection

### Phase 10 — Polish & Packaging

- Package as an npm CLI tool (or Electron app if a UI was built)
- Write a clear README with setup and usage instructions

---

## 5. Definition of Done (per phase)

A phase is complete only when:

1. The feature works in a manual test with at least two separate peers
2. Code has readable comments explaining any non-obvious logic
3. No leftover TODOs without an explanation of why they're deferred
4. Basic tests exist for the new functionality (from Phase 9 onward, but earlier phases
   should still have at least a manual test script)
