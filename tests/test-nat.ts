import { createNode } from '../src/core/node.js';
import { setupChatListener, sendMessage } from '../src/messaging/direct.js';
import { multiaddr } from '@multiformats/multiaddr';

async function main() {
  console.log('Starting Phase 4 - NAT Traversal Test...\n');

  // Node 1 will act as a relay server
  const relayNode = await createNode({ identityPath: './.meshtalk/relay-id.bin', enableMDNS: false, isRelay: true });
  await relayNode.start();
  
  // Get the relay's local listening multiaddr
  const relayAddrs = relayNode.getMultiaddrs().filter(a => a.toString().includes('/127.0.0.1/'));
  if (relayAddrs.length === 0) {
    throw new Error('Relay node has no local IPv4 addresses');
  }
  const relayAddr = relayAddrs[0];
  console.log(`Relay Node started with ID: ${relayNode.peerId.toString()}`);
  console.log(`Relay Address: ${relayAddr.toString()}\n`);

  // Node 2 (Client A)
  const nodeA = await createNode({ identityPath: './.meshtalk/nodeA-id.bin', enableMDNS: false });
  setupChatListener(nodeA);
  await nodeA.start();
  console.log(`Node A started: ${nodeA.peerId.toString()}`);

  // Node 3 (Client B)
  const nodeB = await createNode({ identityPath: './.meshtalk/nodeB-id.bin', enableMDNS: false });
  setupChatListener(nodeB);
  await nodeB.start();
  console.log(`Node B started: ${nodeB.peerId.toString()}\n`);

  // We will wait for Node A to successfully reserve a slot on the relay
  const nodeAReserved = new Promise<void>((resolve) => {
    relayNode.services.relay.addEventListener('relay:reservation', (event: any) => {
      console.log(`Relay reserved slot for: ${event.detail.addr.toString()}`);
      resolve();
    });
  });

  // Both clients dial the relay to establish a connection to the network
  console.log('Clients dialing the relay node...');
  await nodeA.dial(relayAddr);
  
  // Wait for Node A to get a reservation
  console.log('Waiting for Node A to reserve a slot on the relay...');
  await nodeAReserved;

  await nodeB.dial(relayAddr);

  // Construct a circuit relay address for Node A via the Relay Node
  const nodeARelayAddr = multiaddr(`${relayAddr.toString()}/p2p-circuit/p2p/${nodeA.peerId.toString()}`);
  console.log(`\nNode B will attempt to reach Node A via Relay: ${nodeARelayAddr.toString()}`);

  // Node B dials Node A using the relay address
  const connection = await nodeB.dial(nodeARelayAddr);
  console.log('Node B successfully dialed Node A via relay!');
  
  // We send a message over this connection
  await sendMessage(nodeB, nodeA.peerId, 'Hello Node A, I reached you through the relay!');

  // Now we wait for dcutr (Direct Connection Upgrade through Relay) to attempt a hole punch.
  // We can listen for new connections on Node B to see if a direct connection is established.
  console.log('\nWaiting for DCUTR to upgrade the relayed connection to a direct connection...');
  
  // Wait a few seconds for hole punching to negotiate
  await new Promise(resolve => setTimeout(resolve, 5000));

  // Check the active connections between Node B and Node A
  const connectionsToA = nodeB.getConnections(nodeA.peerId);
  let hasDirect = false;
  for (const conn of connectionsToA) {
    const isRelayed = conn.remoteAddr.toString().includes('/p2p-circuit');
    console.log(`- Connection to Node A: ${conn.remoteAddr.toString()} (Relayed: ${isRelayed})`);
    if (!isRelayed) {
      hasDirect = true;
    }
  }

  if (hasDirect) {
    console.log('\n✅ SUCCESS: A direct connection was established (hole punch succeeded)!');
  } else {
    console.log('\n⚠️ NOTE: Only the relayed connection exists. In a real NAT environment, hole punching might have failed or is still negotiating.');
  }

  console.log('\nStopping nodes...');
  await relayNode.stop();
  await nodeA.stop();
  await nodeB.stop();
  console.log('Test finished.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
