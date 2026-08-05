import ed2curve from 'ed2curve';
import nacl from 'tweetnacl';
import type { PrivateKey, PublicKey } from '@libp2p/interface';

/**
 * Encrypts a message payload using libsodium's box (Curve25519-XSalsa20-Poly1305).
 * Converts the libp2p Ed25519 keys to Curve25519 keys for the encryption.
 * 
 * @param payload The raw string to encrypt
 * @param recipientPublicBytes The recipient's raw Ed25519 Public Key bytes
 * @param senderPrivate The sender's Ed25519 Private Key
 * @returns A JSON string containing the base64-encoded nonce and ciphertext
 */
export function encryptMessage(payload: string, recipientPublicBytes: Uint8Array, senderPrivate: PrivateKey): string {
    const senderSecretCurve = ed2curve.convertSecretKey((senderPrivate as any).raw);
    const recipientPublicCurve = ed2curve.convertPublicKey(recipientPublicBytes);
    
    if (!senderSecretCurve || !recipientPublicCurve) {
        throw new Error('Key conversion to Curve25519 failed');
    }

    const messageBuffer = Buffer.from(payload, 'utf-8');
    const nonce = nacl.randomBytes(nacl.box.nonceLength);
    const encrypted = nacl.box(messageBuffer, nonce, recipientPublicCurve, senderSecretCurve);

    // Return the nonce and ciphertext together as a JSON string
    return JSON.stringify({
        n: Buffer.from(nonce).toString('base64'),
        c: Buffer.from(encrypted).toString('base64')
    });
}

/**
 * Decrypts a message payload encrypted with `encryptMessage`.
 * 
 * @param encryptedPayload JSON string containing nonce `n` and ciphertext `c`
 * @param senderPublicBytes The sender's raw Ed25519 Public Key bytes
 * @param recipientPrivate The recipient's Ed25519 Private Key
 * @returns The decrypted string, or null if decryption fails
 */
export function decryptMessage(encryptedPayload: string, senderPublicBytes: Uint8Array, recipientPrivate: PrivateKey): string | null {
    let parsed: { n: string, c: string };
    try {
        parsed = JSON.parse(encryptedPayload);
    } catch (e) {
        throw new Error('Invalid encrypted payload format');
    }

    const nonce = Buffer.from(parsed.n, 'base64');
    const ciphertext = Buffer.from(parsed.c, 'base64');

    const senderPublicCurve = ed2curve.convertPublicKey(senderPublicBytes);
    const recipientSecretCurve = ed2curve.convertSecretKey((recipientPrivate as any).raw);

    if (!senderPublicCurve || !recipientSecretCurve) {
        throw new Error('Key conversion to Curve25519 failed');
    }

    const decrypted = nacl.box.open(ciphertext, nonce, senderPublicCurve, recipientSecretCurve);
    if (!decrypted) {
        return null; // Decryption failed (e.g. wrong key, tampered message)
    }

    return Buffer.from(decrypted).toString('utf-8');
}
