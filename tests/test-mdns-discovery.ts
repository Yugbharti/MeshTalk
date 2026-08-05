/**
 * Phase 0: Setup & Foundations
 * 
 * This script creates two separate libp2p nodes and configures them with:
 * - TCP transport
 * - Noise encryption (for secure communication)
 * - Yamux multiplexing (to allow multiple streams over one connection)
 * - mDNS for local peer discovery
 * 
 * It then starts both nodes and logs a message when they discover and connect to each other.
 */

import { createLibp2p } from 'libp2p';
import { tcp } from '@libp2p/tcp';
import { noise } from '@libp2p/noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { mdns } from '@libp2p/mdns';

async function createNode() {
  const node = await createLibp2p({
    addresses: {
      // Listen on local loopback interface on a random port for testing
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
        // The interval in ms to broadcast discovery packets
        interval: 1000
      })
    ]
  });

  return node;
}

async function main() {
  console.log('Starting Phase 0 - Peer Discovery Test...\n');

  const node1 = await createNode();
  const node2 = await createNode();

  // Listen for the 'peer:discovery' event on node1
  node1.addEventListener('peer:discovery', async (evt) => {
    const peerInfo = evt.detail;
    
    // We only want to connect to node2, just in case there are other peers on the network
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

  // Listen for connections on node2 just to log when someone connects
  node2.addEventListener('peer:connect', (evt) => {
    // evt.detail is the PeerId of the connecting peer
    if (evt.detail.toString() === node1.peerId.toString()) {
      console.log(`[Node 2] Received connection from peer: ${evt.detail.toString()}`);
    }
  });

  await node1.start();
  console.log(`Node 1 started with Peer ID: ${node1.peerId.toString()}`);
  
  await node2.start();
  console.log(`Node 2 started with Peer ID: ${node2.peerId.toString()}`);

  console.log('\nWaiting for peers to discover each other on the local network (mDNS)...');
  
  // Keep the process alive for a few seconds to let mDNS do its thing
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
