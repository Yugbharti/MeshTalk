import { createNode } from '../src/core/node.js';
import { setupChatListener, sendMessage } from '../src/messaging/direct.js';

async function main() {
  console.log('Starting Phase 3 - Direct Messaging Test...\n');

  // We'll enable mDNS here just to make local discovery faster for the test,
  // since we already proved DHT works in Phase 2.
  const node1 = await createNode({ identityPath: './.meshtalk/node1-id.bin', enableMDNS: true });
  const node2 = await createNode({ identityPath: './.meshtalk/node2-id.bin', enableMDNS: true });

  // Setup listeners on both nodes so they can receive messages
  setupChatListener(node1);
  setupChatListener(node2);

  await node1.start();
  await node2.start();

  console.log('Nodes started.');
  console.log(`Node 1: ${node1.peerId.toString()}`);
  console.log(`Node 2: ${node2.peerId.toString()}`);

  console.log('\nWaiting a moment for peers to discover each other...');
  await new Promise(resolve => setTimeout(resolve, 3000));

  console.log(`\n[Node 1] Attempting to send messages to Node 2...`);
  
  try {
    await sendMessage(node1, node2.peerId, "Hello Node 2! This is my first message.");
    
    // Wait a brief moment to let the message arrive and get logged
    await new Promise(resolve => setTimeout(resolve, 500));
    
    await sendMessage(node1, node2.peerId, "And here is a second message to test stream framing.");
    
    // Wait a brief moment to let the message arrive
    await new Promise(resolve => setTimeout(resolve, 500));

    console.log(`\n[Node 2] Now replying back to Node 1...`);
    await sendMessage(node2, node1.peerId, "Message received loud and clear, Node 1!");
    
  } catch (err) {
    console.error(`Failed to send message:`, err);
  }

  // Give some time for the last message to be printed by the event loop
  await new Promise(resolve => setTimeout(resolve, 2000));

  console.log('\nStopping nodes...');
  await node1.stop();
  await node2.stop();
  console.log('Test finished.');
}

main().catch(err => {
  console.error('An error occurred:', err);
  process.exit(1);
});
