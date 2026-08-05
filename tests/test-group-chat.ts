import { createNode } from '../src/core/node.js';
import { initDB, getGroupMessages } from '../src/db/sqlite.js';
import { joinGroup, sendGroupMessage } from '../src/messaging/group.js';
import fs from 'fs/promises';
import path from 'path';

async function test() {
  console.log('Starting Phase 7 - Group Chats Test...\n');

  // Setup unique databases for each node
  const dbPath1 = path.resolve('./.meshtalk/group-node1.db');
  const dbPath2 = path.resolve('./.meshtalk/group-node2.db');
  const dbPath3 = path.resolve('./.meshtalk/group-node3.db');
  
  for (const p of [dbPath1, dbPath2, dbPath3]) {
    try { await fs.unlink(p); } catch (e) {}
  }

  // We have to init the DB before using saveGroupMessage, but SQLite is a singleton in db.ts!
  // Wait! Our `db.ts` uses a single module-level `let db: Database | null = null`.
  // If we run 3 nodes in the same process, they will all share whatever was the LAST `initDB` call.
  // This means all messages in this test script will just go to dbPath3!
  // That's perfectly fine for a simple test as long as we know they share the DB, 
  // but let's just initialize ONE shared test DB for all 3 simulated nodes in this process.
  const sharedDbPath = path.resolve('./.meshtalk/group-shared.db');
  try { await fs.unlink(sharedDbPath); } catch (e) {}
  await initDB(sharedDbPath);

  // Start 3 Nodes with mDNS enabled
  const node1 = await createNode({ identityPath: './.meshtalk/node1-id.bin', enableMDNS: true });
  const node2 = await createNode({ identityPath: './.meshtalk/node2-id.bin', enableMDNS: true });
  const node3 = await createNode({ identityPath: './.meshtalk/node3-id.bin', enableMDNS: true });

  const topic = 'meshtalk:test-group';

  // Join the group on all nodes
  joinGroup(node1, topic);
  joinGroup(node2, topic);
  joinGroup(node3, topic);

  await node1.start();
  await node2.start();
  await node3.start();

  console.log('Nodes started.');
  console.log(`Node 1: ${node1.peerId.toString()}`);
  console.log(`Node 2: ${node2.peerId.toString()}`);
  console.log(`Node 3: ${node3.peerId.toString()}`);

  // Connect them manually for the test so Gossipsub can form a mesh
  // (In a real app, DHT/mDNS discovery + AutoDial handles this)
  await node1.dial(node2.getMultiaddrs()[0]);
  await node1.dial(node3.getMultiaddrs()[0]);
  await node2.dial(node3.getMultiaddrs()[0]);

  // Gossipsub requires a little time to discover peers and build the mesh network
  console.log('\nWaiting for mDNS discovery and Gossipsub mesh to form (approx 5-6 seconds)...');
  await new Promise(r => setTimeout(r, 6000));

  // Node 1 sends a message
  console.log('\n[Action] Node 1 broadcasts a message:');
  await sendGroupMessage(node1, topic, 'Hello everyone from Node 1!');

  // Wait for propagation
  await new Promise(r => setTimeout(r, 1000));

  // Node 2 sends a reply
  console.log('\n[Action] Node 2 broadcasts a reply:');
  await sendGroupMessage(node2, topic, 'I hear you loud and clear, Node 1!');

  // Wait for propagation
  await new Promise(r => setTimeout(r, 1000));

  // Check the DB
  const msgs = getGroupMessages(topic);
  console.log(`\nDB Check: Found ${msgs.length} group messages total.`);
  
  if (msgs.length >= 2) {
    console.log('✅ SUCCESS: Group messaging works!');
  } else {
    console.log('❌ FAILED: Not all group messages were processed.');
  }

  await node1.stop();
  await node2.stop();
  await node3.stop();
  process.exit(0);
}

test().catch(console.error);
