import { createNode } from '../src/core/node.js';
import { setupChatListener, sendMessage } from '../src/messaging/direct.js';
import { initDB, getMessagesForPeer } from '../src/db/sqlite.js';
import { startOfflineMessageQueue } from '../src/messaging/offline.js';
import fs from 'fs/promises';
import path from 'path';

async function test() {
  console.log('Starting Phase 6 - Offline Messages Test...\n');

  // Let's create a specific DB for node1 to avoid conflicts
  const dbPath = path.resolve('./.meshtalk/chat-test-node1.db');
  
  // Clean up any old test DB
  try { await fs.unlink(dbPath); } catch (e) {}

  // Initialize the database for node1
  await initDB(dbPath);

  // Start Node 1
  const node1 = await createNode({ identityPath: './.meshtalk/node1-id.bin', enableMDNS: true });
  setupChatListener(node1);
  startOfflineMessageQueue(node1, 2000); // retry every 2s
  await node1.start();
  
  // We will NOT start Node 2 yet!
  // Instead, we just get Node 2's identity to have a valid PeerId to send to
  const node2Temp = await createNode({ identityPath: './.meshtalk/node2-id.bin' });
  const node2Id = node2Temp.peerId;
  // We don't start node2Temp, we just needed its PeerId.

  console.log('Node 2 is currently OFFLINE.');
  console.log('Sending message from Node 1 to Node 2...\n');
  
  // This should fail to dial and queue the message in the DB
  await sendMessage(node1, node2Id, 'Are you there? (queued)');

  // Let's verify the DB has it as pending
  const msgs = getMessagesForPeer(node2Id.toString());
  console.log(`\nDB Check: found ${msgs.length} messages for Node 2.`);
  console.log(`Message status is: ${msgs[0]?.status}\n`);

  console.log('Now starting Node 2...');
  
  const node2 = await createNode({ identityPath: './.meshtalk/node2-id.bin', enableMDNS: true });
  setupChatListener(node2);
  await node2.start();

  // Wait for discovery and retry loop to deliver the message
  console.log('Waiting for background retry loop to deliver the message (approx 5-8 seconds)...');
  await new Promise(r => setTimeout(r, 8000));

  // Check the DB again
  const msgsAfter = getMessagesForPeer(node2Id.toString());
  console.log(`\nDB Check After Retry: Message status is: ${msgsAfter[0]?.status}`);

  if (msgsAfter[0]?.status === 'delivered') {
    console.log('\n✅ SUCCESS: Offline message was delivered upon reconnect!');
  } else {
    console.log('\n❌ FAILED: Message is still pending.');
  }

  await node1.stop();
  await node2.stop();
  process.exit(0);
}

test().catch(console.error);
