/**
 * Phase 2: Peer Discovery (Internet-wide)
 * 
 * This script tests the Kademlia DHT. It creates two nodes with mDNS strictly
 * disabled, meaning they can only find each other by querying the global DHT
 * via the public IPFS bootstrap nodes.
 */

import { createNode } from '../src/core/node.js';

async function main() {
  console.log('Starting Phase 2 - DHT Discovery Test...\n');
  console.log('Connecting to public IPFS bootstrap nodes... This may take a moment.\n');

  // Create two nodes with mDNS disabled
  const node1 = await createNode({ identityPath: './.meshtalk/node1-id.bin', enableMDNS: false });
  const node2 = await createNode({ identityPath: './.meshtalk/node2-id.bin', enableMDNS: false });

  await node1.start();
  console.log(`Node 1 started with Peer ID: ${node1.peerId.toString()}`);
  
  await node2.start();
  console.log(`Node 2 started with Peer ID: ${node2.peerId.toString()}`);

  // Listen for connections to verify success
  node2.addEventListener('peer:connect', (evt) => {
    if (evt.detail.toString() === node1.peerId.toString()) {
      console.log(`[Node 2] Successfully received connection from Node 1: ${evt.detail.toString()}`);
    }
  });

  console.log('\nWaiting 15 seconds for nodes to connect to bootstrap peers and join the DHT...');
  await new Promise(resolve => setTimeout(resolve, 15000));

  console.log(`\n[Node 1] Attempting to find and connect to Node 2 (${node2.peerId.toString()}) via DHT...`);
  
  try {
    // In libp2p, dial() will automatically use the DHT (peerRouting) to find the peer if it doesn't 
    // know its address, provided the DHT is enabled and healthy.
    await node1.dial(node2.peerId);
    console.log(`[Node 1] Successfully connected to Node 2 via DHT!`);
  } catch (err) {
    console.error(`[Node 1] Failed to find or connect to Node 2 via DHT:`, err);
  }

  console.log('\nStopping nodes...');
  await node1.stop();
  await node2.stop();
  console.log('Test finished.');
}

main().catch(err => {
  console.error('An error occurred:', err);
  process.exit(1);
});
