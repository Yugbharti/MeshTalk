import { generateKeyPair, privateKeyToProtobuf } from '@libp2p/crypto/keys';
import ed2curve from 'ed2curve';
import nacl from 'tweetnacl';

async function main() {
  const key = await generateKeyPair('Ed25519');
  
  const sender = await generateKeyPair('Ed25519');
  const recipient = await generateKeyPair('Ed25519');
  
  // Convert Ed25519 to Curve25519
  const senderSecret = ed2curve.convertSecretKey((sender as any).raw);
  const recipientSecret = ed2curve.convertSecretKey((recipient as any).raw);
  const senderPublic = ed2curve.convertPublicKey((sender.publicKey as any).raw);
  const recipientPublic = ed2curve.convertPublicKey((recipient.publicKey as any).raw);

  if (!senderSecret || !recipientSecret || !senderPublic || !recipientPublic) {
    throw new Error('Conversion failed');
  }

  // Generate a random nonce
  const nonce = nacl.randomBytes(nacl.box.nonceLength);

  // Encrypt
  const message = Buffer.from('Hello End-to-End Encryption!', 'utf-8');
  const encrypted = nacl.box(message, nonce, recipientPublic, senderSecret);

  // Decrypt
  const decrypted = nacl.box.open(encrypted, nonce, senderPublic, recipientSecret);

  if (decrypted) {
    console.log('Decryption successful:', Buffer.from(decrypted).toString('utf-8'));
  } else {
    console.error('Decryption failed');
  }
}
main();
