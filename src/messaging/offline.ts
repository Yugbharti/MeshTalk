import type { Libp2p } from 'libp2p';
import { getPendingMessages, markDelivered } from '../db/sqlite.js';
import { sendMessage } from './direct.js';
import { peerIdFromString } from '@libp2p/peer-id';

/**
 * Starts a background loop to periodically retry sending pending messages.
 * We also attempt to send pending messages whenever a peer connects.
 * 
 * @param node The libp2p node
 * @param intervalMs How often to retry pending messages (default: 10000ms)
 */
export function startOfflineMessageQueue(node: Libp2p, intervalMs: number = 10000) {
  // Option 1: Listen for new connections
  node.addEventListener('peer:connect', (evt) => {
    const peerId = evt.detail;
    retryPendingMessagesForPeer(node, peerId.toString());
  });

  // Option 2: Periodic background retry (catches peers we might already be connected to
  // but couldn't send to previously for some reason)
  setInterval(() => {
    retryAllPendingMessages(node);
  }, intervalMs);
}

/**
 * Retries all pending messages in the database.
 */
async function retryAllPendingMessages(node: Libp2p) {
  const pending = getPendingMessages();
  if (pending.length === 0) return;

  console.log(`[OfflineQueue] Found ${pending.length} pending messages to retry...`);
  
  // Group by peer
  const byPeer: Record<string, typeof pending> = {};
  for (const msg of pending) {
    if (!byPeer[msg.peer_id]) {
      byPeer[msg.peer_id] = [];
    }
    byPeer[msg.peer_id].push(msg);
  }

  for (const [peerIdStr, messages] of Object.entries(byPeer)) {
    await retryPendingMessagesForPeer(node, peerIdStr, messages);
  }
}

/**
 * Retries pending messages for a specific peer.
 */
async function retryPendingMessagesForPeer(node: Libp2p, peerIdStr: string, knownMessages?: any[]) {
  // If we weren't passed messages, we can fetch all pending and filter
  const pending = knownMessages || getPendingMessages().filter(m => m.peer_id === peerIdStr);
  
  if (pending.length === 0) return;

  console.log(`[OfflineQueue] Retrying ${pending.length} messages for ${peerIdStr}...`);
  
  try {
    const targetPeerId = peerIdFromString(peerIdStr);
    
    // Sort by timestamp just in case
    pending.sort((a, b) => a.timestamp - b.timestamp);

    for (const msg of pending) {
      // NOTE: `sendMessage` will save ANOTHER 'delivered'/'pending' record,
      // but our `sendMessage` creates a NEW record. To avoid duplicating messages
      // in the DB, we should actually have a `sendExistingMessage` or just handle it here.
      // Since this is a simple implementation, we can just use the core protocol logic directly
      // or modify `sendMessage` to not save if it's a retry.
      
      // Let's modify the behavior: we just dial and send directly so we don't create duplicate DB records.
      // Or simply: we can just call `sendMessage` and DELETE the old pending message.
      
      // For simplicity: we will use a special flag or just do the sending logic manually here
      // to avoid circular logic. We'll just call `sendMessage` and then delete the old one.
      
      // Wait, let's just do it cleanly:
      await sendRaw(node, targetPeerId, msg.content);
      markDelivered(msg.id);
      console.log(`[OfflineQueue] Successfully delivered pending message to ${peerIdStr}`);
    }
  } catch (err) {
    console.log(`[OfflineQueue] Peer ${peerIdStr} still unreachable. Will retry later.`);
  }
}

/**
 * Helper to just send the payload over the stream without re-saving to DB.
 */
import { CHAT_PROTOCOL } from './direct.js';
import { encryptMessage } from '../crypto/e2e.js';
import { fromString } from 'uint8arrays';
import { encode } from 'it-length-prefixed';
import type { PeerId } from '@libp2p/interface';

async function sendRaw(node: Libp2p, targetPeerId: PeerId, text: string) {
  const remotePubKeyBytes = targetPeerId.publicKey;
  if (!remotePubKeyBytes) {
    throw new Error('Target peer public key not available');
  }
  const myPrivate = (node as any).privateKey;

  const payload = encryptMessage(text, remotePubKeyBytes, myPrivate);
  const encodedMsg = fromString(payload);
  const encodedIterable = encode([encodedMsg]);

  const stream = await node.dialProtocol(targetPeerId, CHAT_PROTOCOL);
  for await (const chunk of encodedIterable) {
    stream.send(chunk);
  }
}
