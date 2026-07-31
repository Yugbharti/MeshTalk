# P2P Chat — Decentralized Peer-to-Peer Messaging

A messaging app with **no central server**. There are no accounts to register, no
company database storing your messages, and no single point of failure. Every user
runs a small program (a "node") that talks directly to other users' nodes.

---

## 1. What It Is

P2P Chat lets two people message each other directly, computer-to-computer, using
a decentralized network built on **libp2p** (the same peer-to-peer networking
toolkit used by IPFS and Ethereum).

Instead of a phone number or an email-style account, each user has a **Peer ID** —
a unique identifier generated from their own cryptographic keypair the first time
they run the app. That Peer ID is their permanent address on the network.

There's no company in the middle that can read your messages, ban your account,
or go offline and take the whole app down with it.

---

## 2. How It Achieves This

Three problems have to be solved for P2P messaging to work without a server, and
here's how each one is handled:

| Problem | How it's solved |
|---|---|
| **"Who am I?"** (identity) | Each user generates a permanent public/private keypair on first run. The public key (or a hash of it) *is* their Peer ID — no account creation needed. |
| **"How do I find you?"** (discovery) | A handful of public **bootstrap nodes** help a new peer join a distributed hash table (DHT). Once joined, peers can look each other up by Peer ID without needing those bootstrap nodes again. On a local network, peers also find each other automatically via mDNS. |
| **"How do I reach you if we're both behind routers?"** (connectivity) | libp2p handles NAT traversal automatically — it tries direct connections first, and falls back to relay/hole-punching techniques if a direct path isn't possible. |

Once two peers are connected:
- The connection itself is encrypted in transit (via the Noise protocol).
- Each message is *also* individually encrypted with the recipient's public key
  before being sent, so only they can decrypt and read it — even the relay
  (if one was used) only ever sees encrypted bytes.
- Messages are stored locally on each user's device (SQLite), not on any server.

---

## 3. System Architecture

```mermaid
graph TB
    subgraph "Peer A's Device"
        A_UI["CLI / UI"]
        A_ID["Identity & Keypair<br/>(local file)"]
        A_LIBP2P["libp2p Node"]
        A_DB["Local SQLite<br/>(message history)"]
        A_UI --> A_LIBP2P
        A_ID --> A_LIBP2P
        A_LIBP2P --> A_DB
    end

    subgraph "Peer B's Device"
        B_UI["CLI / UI"]
        B_ID["Identity & Keypair<br/>(local file)"]
        B_LIBP2P["libp2p Node"]
        B_DB["Local SQLite<br/>(message history)"]
        B_UI --> B_LIBP2P
        B_ID --> B_LIBP2P
        B_LIBP2P --> B_DB
    end

    subgraph "Decentralized Network Layer"
        DHT["Kademlia DHT<br/>(peer lookup)"]
        BOOT["Bootstrap Nodes<br/>(join network only —<br/>never see messages)"]
        RELAY["Relay Nodes<br/>(fallback connectivity only —<br/>see encrypted bytes only)"]
    end

    A_LIBP2P <--> DHT
    B_LIBP2P <--> DHT
    A_LIBP2P -.-> BOOT
    B_LIBP2P -.-> BOOT
    A_LIBP2P <-.->|"if direct connection fails"| RELAY
    RELAY <-.-> B_LIBP2P
    A_LIBP2P ===|"direct encrypted connection<br/>(preferred path)"| B_LIBP2P
```

**Key point:** Bootstrap and relay nodes are infrastructure helpers only. They
either help peers *find* each other or help route *encrypted* traffic — neither
one stores accounts or can read message content.

---

## 4. Sequence Diagram — First Contact & Message Exchange

This shows the full flow from Peer A starting the app for the first time, to
successfully sending an encrypted message to Peer B.

```mermaid
sequenceDiagram
    participant A as Peer A (Node)
    participant Boot as Bootstrap Node
    participant DHT as DHT Network
    participant B as Peer B (Node)

    Note over A: First run: generate keypair & Peer ID
    A->>Boot: Connect to join the network
    Boot-->>A: Return a list of known peers
    A->>DHT: Announce "I'm Peer A, here's how to reach me"
    A->>DHT: Look up "Peer B"
    DHT-->>A: Return Peer B's known network addresses

    Note over A,B: Peer A now attempts a direct connection
    A->>B: Connection attempt (direct)
    alt Direct connection succeeds
        B-->>A: Connection accepted (Noise encryption handshake)
    else Direct connection blocked (NAT/firewall)
        A->>DHT: Request relay assistance
        DHT-->>A: Provide relay node address
        A->>B: Connect via relay (hole-punching attempt in parallel)
        B-->>A: Connection accepted (Noise encryption handshake)
    end

    Note over A: Encrypt message using Peer B's public key
    A->>B: Send encrypted message
    Note over B: Decrypt message using own private key
    B-->>A: Delivery acknowledgment
    Note over A,B: Both peers save the message to their own local SQLite store
```

---

## 5. Tech Stack

- **Runtime:** Node.js (JavaScript/TypeScript)
- **P2P networking:** [libp2p](https://libp2p.io)
- **Peer discovery:** Kademlia DHT + mDNS (local network)
- **Transport encryption:** Noise protocol
- **Message-level encryption:** libsodium (public-key `box` encryption)
- **NAT traversal:** libp2p relay + hole punching
- **Group messaging:** libp2p gossipsub (pubsub)
- **Local storage:** SQLite

---

## 6. Project Status & Roadmap

This project is being built in phases, from basic peer connection up to group
chats and a packaged app. See [`agent.md`](./agent.md) for the full phase-by-phase
implementation plan and coding conventions used in this repository.

| Phase | Status |
|---|---|
| 0 — Setup & Foundations | ⬜ Not started |
| 1 — Identity & Keys | ⬜ Not started |
| 2 — Peer Discovery | ⬜ Not started |
| 3 — Direct Messaging (1:1) | ⬜ Not started |
| 4 — NAT Traversal & Reliability | ⬜ Not started |
| 5 — Message-Level Encryption | ⬜ Not started |
| 6 — Offline Messages & Persistence | ⬜ Not started |
| 7 — Group Chats | ⬜ Not started |
| 8 — CLI / UI | ⬜ Not started |
| 9 — Testing & Hardening | ⬜ Not started |
| 10 — Polish & Packaging | ⬜ Not started |

---

## 7. Security Notes

- Your private key never leaves your device — it's generated and stored locally.
- Bootstrap nodes only help you *join* the network; they don't relay or store messages.
- Relay nodes (used only when a direct connection isn't possible) only ever see
  encrypted message content, never the plaintext.
- Message history lives only on the sender's and recipient's own devices.

---

## 8. Getting Started

> Setup instructions will be filled in once Phase 0 is implemented.

```bash
git clone <repo-url>
cd p2p-chat
npm install
npm start
```
