import { pipe } from 'it-pipe';
import { encode, decode } from 'it-length-prefixed';
import { fromString, toString } from 'uint8arrays';
import type { Libp2p } from 'libp2p';
import type { PeerId } from '@libp2p/interface';
import { encryptMessage, decryptMessage } from '../crypto/e2e.js';
import { saveMessage } from '../db/sqlite.js';

// The protocol identifier that our app will use to send and receive messages
export const CHAT_PROTOCOL = '/meshtalk/1.0.0';

export function setupChatListener(node: Libp2p) {
  node.handle(CHAT_PROTOCOL, async (stream, connection) => {
    try {
      // Decode the length-prefixed stream
      const decodedSource = decode(stream);
      
      // Process each message
      for await (const msg of decodedSource) {
        const jsonStr = toString(msg.subarray());
        try {
          const remotePubKeyBytes = connection.remotePeer.publicKey;
          if (!remotePubKeyBytes) {
            console.error('[Chat] Cannot decrypt: remote peer public key is missing.');
            continue;
          }
          const myPrivate = (node as any).privateKey;

          const decryptedText = decryptMessage(jsonStr, remotePubKeyBytes, myPrivate);
          if (decryptedText) {
             saveMessage(connection.remotePeer.toString(), 'received', decryptedText, 'delivered');
             console.log(`[Chat] Encrypted message from ${connection.remotePeer.toString()}: ${decryptedText}`);
          } else {
             console.error(`[Chat] Failed to decrypt message from ${connection.remotePeer.toString()}`);
          }
        } catch (err) {
          console.error('[Chat] Failed to parse/decrypt incoming message:', err);
        }
      }
    } catch (err) {
      console.error('[Chat] Stream error:', err);
    }
  });
}

/**
 * Opens a stream to a peer and sends a text message.
 */
export async function sendMessage(node: Libp2p, targetPeerId: PeerId, text: string) {
  const remotePubKeyBytes = targetPeerId.publicKey;
  if (!remotePubKeyBytes) {
    throw new Error('Target peer public key not available to encrypt message');
  }
  const myPrivate = (node as any).privateKey;
  const payload = encryptMessage(text, remotePubKeyBytes, myPrivate);
  const encodedMsg = fromString(payload);
  const encodedIterable = encode([encodedMsg]);

  try {
    const stream = await node.dialProtocol(targetPeerId, CHAT_PROTOCOL);
    
    // Send chunks over the stream
    for await (const chunk of encodedIterable) {
      stream.send(chunk);
    }
    
    saveMessage(targetPeerId.toString(), 'sent', text, 'delivered');
    console.log(`[Chat] Sent message to ${targetPeerId.toString()}: ${text}`);
  } catch (err: any) {
    // If we can't dial the peer, queue it
    saveMessage(targetPeerId.toString(), 'sent', text, 'pending');
    console.log(`[Chat] Peer offline or unreachable. Queued message for ${targetPeerId.toString()}`);
  }
}
