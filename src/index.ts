import inquirer from 'inquirer';
import { createNode } from './core/node.js';
import { setupChatListener, sendMessage } from './messaging/direct.js';
import { joinGroup, sendGroupMessage } from './messaging/group.js';
import { initDB, getMessagesForPeer, getGroupMessages } from './db/sqlite.js';
import { startOfflineMessageQueue } from './messaging/offline.js';
import { peerIdFromString } from '@libp2p/peer-id';
import path from 'path';
import type { Libp2p } from 'libp2p';

async function main() {
  console.log('=============================================');
  console.log('              MeshTalk CLI                   ');
  console.log('=============================================\n');

  // Allow overriding the storage directory so we can run multiple instances on the same computer
  const baseDir = process.env.MESHTALK_DIR || './.meshtalk';
  
  // 1. Initialize Database
  const dbPath = path.resolve(`${baseDir}/chat.db`);
  await initDB(dbPath);

  // 2. Initialize Node
  console.log('Starting P2P Node...');
  const identityPath = `${baseDir}/cli-id.bin`;
  
  // Enable mDNS for local discovery, and connect to DHT for internet discovery
  const node = await createNode({ identityPath, enableMDNS: true });
  
  // Auto-connect to peers we discover so Group Chats (Gossipsub) can form a mesh automatically
  node.addEventListener('peer:discovery', async (evt) => {
    const peerInfo = evt.detail;
    try {
      await node.dial(peerInfo.id);
    } catch (err) {
      // Ignore dialing errors (e.g. if already connected or unreachable)
    }
  });
  
  // 3. Setup Listeners
  setupChatListener(node);
  startOfflineMessageQueue(node, 5000);

  await node.start();

  console.log('\nNode started successfully!');
  console.log(`Your Peer ID is: ${node.peerId.toString()}`);
  console.log('Share this ID with friends so they can message you.\n');

  // 4. Main Menu Loop
  await mainMenu(node);
}

async function mainMenu(node: Libp2p) {
  while (true) {
    const { action } = await inquirer.prompt([
      {
        type: 'select',
        name: 'action',
        message: 'What would you like to do?',
        choices: [
          '1. Send Direct Message',
          '2. View Direct Message History',
          '3. Join Group Chat',
          '4. Send Group Message',
          '5. View Group Message History',
          '6. View My Peer ID',
          '7. Exit'
        ]
      }
    ]);

    try {
      if (action.startsWith('1')) {
        await handleSendDirectMessage(node);
      } else if (action.startsWith('2')) {
        await handleViewDirectHistory();
      } else if (action.startsWith('3')) {
        await handleJoinGroup(node);
      } else if (action.startsWith('4')) {
        await handleSendGroupMessage(node);
      } else if (action.startsWith('5')) {
        await handleViewGroupHistory(node);
      } else if (action.startsWith('6')) {
        console.log(`\nYour Peer ID: ${node.peerId.toString()}\n`);
      } else if (action.startsWith('7')) {
        console.log('Shutting down...');
        await node.stop();
        process.exit(0);
      }
    } catch (err: any) {
      console.error(`\nError: ${err.message}\n`);
    }
  }
}

async function handleSendDirectMessage(node: Libp2p) {
  const { peerIdStr, message } = await inquirer.prompt([
    { type: 'input', name: 'peerIdStr', message: 'Enter recipient Peer ID:' },
    { type: 'input', name: 'message', message: 'Enter your message:' }
  ]);

  if (!peerIdStr || !message) return;

  try {
    const targetId = peerIdFromString(peerIdStr.trim());
    console.log('Sending...');
    await sendMessage(node, targetId, message);
    console.log('\n'); // Add some spacing after sending
  } catch (err: any) {
    throw new Error('Invalid Peer ID format. Please ensure you copied it exactly.');
  }
}

async function handleViewDirectHistory() {
  const { peerIdStr } = await inquirer.prompt([
    { type: 'input', name: 'peerIdStr', message: 'Enter Peer ID to view history:' }
  ]);
  
  if (!peerIdStr) return;
  const cleanId = peerIdStr.trim();
  
  const msgs = getMessagesForPeer(cleanId);
  console.log(`\n--- Chat History with ${cleanId.slice(0, 8)}... ---`);
  
  if (msgs.length === 0) {
    console.log('No messages found.');
  }

  for (const msg of msgs) {
    const time = new Date(msg.timestamp).toLocaleTimeString();
    const prefix = msg.direction === 'sent' ? `[You - ${msg.status}]` : `[Them]`;
    console.log(`(${time}) ${prefix}: ${msg.content}`);
  }
  console.log('------------------------------------\n');
}

async function handleJoinGroup(node: Libp2p) {
  const { topic } = await inquirer.prompt([
    { type: 'input', name: 'topic', message: 'Enter group topic name (e.g. meshtalk:general):', default: 'meshtalk:general' }
  ]);
  
  if (!topic) return;
  joinGroup(node, topic);
  console.log('\n');
}

async function handleSendGroupMessage(node: Libp2p) {
  const { topic, message } = await inquirer.prompt([
    { type: 'input', name: 'topic', message: 'Enter group topic name:', default: 'meshtalk:general' },
    { type: 'input', name: 'message', message: 'Enter your message:' }
  ]);

  if (!topic || !message) return;
  
  console.log('Sending...');
  await sendGroupMessage(node, topic, message);
  console.log('\n');
}

async function handleViewGroupHistory(node: Libp2p) {
  const { topic } = await inquirer.prompt([
    { type: 'input', name: 'topic', message: 'Enter group topic name:', default: 'meshtalk:general' }
  ]);
  
  if (!topic) return;
  
  const msgs = getGroupMessages(topic);
  console.log(`\n--- Group Chat History: ${topic} ---`);
  
  if (msgs.length === 0) {
    console.log('No messages found.');
  }

  for (const msg of msgs) {
    const time = new Date(msg.timestamp).toLocaleTimeString();
    const sender = msg.sender_peer_id === node.peerId.toString() ? 'You' : msg.sender_peer_id.slice(0, 8) + '...';
    console.log(`(${time}) [${sender}]: ${msg.content}`);
  }
  console.log('------------------------------------\n');
}

// Start the CLI
main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
