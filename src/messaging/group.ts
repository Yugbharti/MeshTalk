import type { Libp2p } from 'libp2p';
import { fromString, toString } from 'uint8arrays';
import { saveGroupMessage } from '../db/sqlite.js';

/**
 * Subscribes the node to a specific group chat (pubsub topic)
 * and listens for incoming messages on that topic.
 */
export function joinGroup(node: Libp2p, topic: string) {
  // We typecast pubsub as `any` because the default Libp2p type doesn't strictly infer the gossipsub instance
  const pubsub = node.services.pubsub as any;
  
  if (!pubsub) {
    throw new Error('Pubsub service is not available on this node');
  }

  // Subscribe to the topic
  pubsub.subscribe(topic);

  // Listen for pubsub messages
  pubsub.addEventListener('message', (evt: any) => {
    const msg = evt.detail;
    
    // Only process messages for the topic we care about
    if (msg.topic === topic) {
      const text = toString(msg.data);
      const senderStr = msg.from.toString();

      // Skip processing if we sent this message (pubsub can echo your own messages)
      if (senderStr === node.peerId.toString()) {
        return;
      }

      // Save to local database
      saveGroupMessage(topic, senderStr, text);
      
      console.log(`\n[Group: ${topic}] ${senderStr.slice(0, 8)}...: ${text}`);
    }
  });

  console.log(`[Group] Subscribed to ${topic}`);
}

/**
 * Publishes a message to all peers subscribed to the topic.
 */
export async function sendGroupMessage(node: Libp2p, topic: string, text: string) {
  const pubsub = node.services.pubsub as any;
  
  if (!pubsub) {
    throw new Error('Pubsub service is not available on this node');
  }

  const payload = fromString(text);
  
  // Broadcast to all subscribed peers
  try {
    await pubsub.publish(topic, payload);
  } catch (err: any) {
    // Gossipsub might throw if no one else is in the topic yet
    if (err.message && err.message.includes('NoPeersSubscribedToTopic')) {
      console.warn(`[Group: ${topic}] (Note: No other peers are currently in this group to receive the message)`);
    } else {
      throw err;
    }
  }
  
  // Save our own sent message to local history
  saveGroupMessage(topic, node.peerId.toString(), text);
  
  console.log(`[Group: ${topic}] You: ${text}`);
}
