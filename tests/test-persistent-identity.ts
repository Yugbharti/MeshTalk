/**
 * Phase 1: Identity & Keys
 * 
 * This script creates two separate libp2p nodes, but instead of letting libp2p
 * generate a random identity each time, it explicitly generates or loads a
 * persistent cryptographic identity from disk for each node.
 */

import { createLibp2p } from 'libp2p';
import { tcp } from '@libp2p/tcp';
import { noise } from '@libp2p/noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { mdns } from '@libp2p/mdns';
import { getIdentity } from '../src/core/identity.js';

async function createNode(identityPath: string) {
  // Load or generate the persistent identity
  const privateKey = await getIdentity(identityPath);

  const node = await createLibp2p({
    // Pass the explicitly loaded privateKey
    privateKey,
    addresses: {
      listen: ['/ip4/127.0.0.1/tcp/0']
    },
    transports: [
      tcp()
    ],
    connectionEncrypters: [
      noise()
    ],
    streamMuxers: [
      yamux()
    ],
    peerDiscovery: [
      mdns({
        interval: 1000
      })
    ]
  });

  return node;
}

async function main() {
  console.log('Starting Phase 1 - Persistent Identity Test...\n');

  // We provide distinct file paths so each node has its own identity
  const node1 = await createNode('./.meshtalk/node1-id.bin');
  const node2 = await createNode('./.meshtalk/node2-id.bin');

  node1.addEventListener('peer:discovery', async (evt) => {
    const peerInfo = evt.detail;
    
    if (peerInfo.id.toString() === node2.peerId.toString()) {
      console.log(`[Node 1] Discovered peer via mDNS: ${peerInfo.id.toString()}`);
      
      try {
        await node1.dial(peerInfo.id);
        console.log(`[Node 1] Successfully connected to peer: ${peerInfo.id.toString()}`);
      } catch (err) {
        console.error(`[Node 1] Failed to connect to peer ${peerInfo.id.toString()}:`, err);
      }
    }
  });

  node2.addEventListener('peer:connect', (evt) => {
    if (evt.detail.toString() === node1.peerId.toString()) {
      console.log(`[Node 2] Received connection from peer: ${evt.detail.toString()}`);
    }
  });

  await node1.start();
  console.log(`Node 1 started with Peer ID: ${node1.peerId.toString()}`);
  
  await node2.start();
  console.log(`Node 2 started with Peer ID: ${node2.peerId.toString()}`);

  console.log('\nWaiting for peers to discover each other...');
  
  await new Promise(resolve => setTimeout(resolve, 5000));
  
  console.log('\nStopping nodes...');
  await node1.stop();
  await node2.stop();
  console.log('Test finished.');
}

main().catch(err => {
  console.error('An error occurred:', err);
  process.exit(1);
});
