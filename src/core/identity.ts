import { generateKeyPair, privateKeyFromProtobuf, privateKeyToProtobuf } from '@libp2p/crypto/keys';
import type { PrivateKey } from '@libp2p/interface';
import { promises as fs } from 'fs';
import { dirname } from 'path';

/**
 * Gets the persistent identity (Private Key) for a node.
 * 
 * If a file exists at `storagePath`, it reads the bytes and reconstructs the Private Key.
 * If the file does not exist, it generates a new Ed25519 Private Key, saves the bytes to the file,
 * and then returns the new Private Key.
 * 
 * @param storagePath The path to the file where the identity is stored.
 * @returns A promise resolving to the PrivateKey.
 */
export async function getIdentity(storagePath: string): Promise<PrivateKey> {
  try {
    // Attempt to read the existing identity file
    const bytes = await fs.readFile(storagePath);
    
    // Reconstruct the Private Key from the stored bytes
    const privateKey = privateKeyFromProtobuf(bytes);
    console.log(`Loaded existing identity from ${storagePath}`);
    return privateKey;
  } catch (err: any) {
    // If the error is anything other than 'file not found', throw it
    if (err.code !== 'ENOENT') {
      console.error(`Error loading identity from ${storagePath}:`, err);
      throw err;
    }

    console.log(`No existing identity found at ${storagePath}, generating a new one...`);
    // File not found: Generate a fresh cryptographic identity
    const newPrivateKey = await generateKeyPair('Ed25519');

    // Serialize it to protobuf bytes so we can save it to disk
    const bytes = privateKeyToProtobuf(newPrivateKey);

    // Make sure the directory exists before writing
    await fs.mkdir(dirname(storagePath), { recursive: true });

    // Save the bytes to the requested file
    await fs.writeFile(storagePath, bytes);

    return newPrivateKey;
  }
}
