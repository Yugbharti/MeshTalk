import Database from 'better-sqlite3';
import { dirname } from 'path';
import { promises as fs } from 'fs';

let db: Database.Database | null = null;

export interface ChatMessage {
  id: number;
  peer_id: string;
  direction: 'sent' | 'received';
  content: string;
  timestamp: number;
  status: 'delivered' | 'pending';
}

export interface GroupMessage {
  id: number;
  topic: string;
  sender_peer_id: string;
  content: string;
  timestamp: number;
}

/**
 * Initializes the SQLite database for storing messages.
 * @param dbPath Path to the database file
 */
export async function initDB(dbPath: string) {
  // Ensure the directory exists
  await fs.mkdir(dirname(dbPath), { recursive: true });

  db = new Database(dbPath);
  
  // Create messages table
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      peer_id TEXT NOT NULL,
      direction TEXT NOT NULL,
      content TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      status TEXT NOT NULL
    )
  `);

  // Optional: create index for faster queries by peer
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_messages_peer_id 
    ON messages (peer_id)
  `);
  
  // Optional: create index for finding pending messages
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_messages_status 
    ON messages (status) 
    WHERE status = 'pending'
  `);

  // Create group_messages table
  db.exec(`
    CREATE TABLE IF NOT EXISTS group_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic TEXT NOT NULL,
      sender_peer_id TEXT NOT NULL,
      content TEXT NOT NULL,
      timestamp INTEGER NOT NULL
    )
  `);

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_group_messages_topic
    ON group_messages (topic)
  `);
}

/**
 * Saves a new message to the database.
 * @param peerId The remote peer ID
 * @param direction 'sent' or 'received'
 * @param content The decrypted message text
 * @param status 'delivered' or 'pending'
 * @returns The new message record
 */
export function saveMessage(peerId: string, direction: 'sent' | 'received', content: string, status: 'delivered' | 'pending' = 'delivered'): ChatMessage {
  if (!db) throw new Error('Database not initialized');
  
  const timestamp = Date.now();
  const stmt = db.prepare(`
    INSERT INTO messages (peer_id, direction, content, timestamp, status)
    VALUES (?, ?, ?, ?, ?)
  `);
  
  const info = stmt.run(peerId, direction, content, timestamp, status);
  
  return {
    id: info.lastInsertRowid as number,
    peer_id: peerId,
    direction,
    content,
    timestamp,
    status
  };
}

/**
 * Retrieves the chat history for a specific peer.
 * @param peerId The remote peer ID
 * @param limit Maximum number of messages to return
 * @returns Array of chat messages
 */
export function getMessagesForPeer(peerId: string, limit: number = 50): ChatMessage[] {
  if (!db) throw new Error('Database not initialized');
  
  const stmt = db.prepare(`
    SELECT * FROM messages
    WHERE peer_id = ?
    ORDER BY timestamp ASC
    LIMIT ?
  `);
  
  return stmt.all(peerId, limit) as ChatMessage[];
}

/**
 * Retrieves all pending messages that haven't been delivered yet.
 * @returns Array of pending chat messages
 */
export function getPendingMessages(): ChatMessage[] {
  if (!db) throw new Error('Database not initialized');
  
  const stmt = db.prepare(`
    SELECT * FROM messages
    WHERE status = 'pending'
    ORDER BY timestamp ASC
  `);
  
  return stmt.all() as ChatMessage[];
}

/**
 * Marks a specific message as delivered.
 * @param id The message ID
 */
export function markDelivered(id: number) {
  if (!db) throw new Error('Database not initialized');
  
  const stmt = db.prepare(`
    UPDATE messages
    SET status = 'delivered'
    WHERE id = ?
  `);
  
  stmt.run(id);
}

/**
 * Saves a new group message to the database.
 * @param topic The group chat topic
 * @param senderPeerId The peer ID of the sender
 * @param content The message text
 * @returns The new message record
 */
export function saveGroupMessage(topic: string, senderPeerId: string, content: string): GroupMessage {
  if (!db) throw new Error('Database not initialized');
  
  const timestamp = Date.now();
  const stmt = db.prepare(`
    INSERT INTO group_messages (topic, sender_peer_id, content, timestamp)
    VALUES (?, ?, ?, ?)
  `);
  
  const info = stmt.run(topic, senderPeerId, content, timestamp);
  
  return {
    id: info.lastInsertRowid as number,
    topic,
    sender_peer_id: senderPeerId,
    content,
    timestamp
  };
}

/**
 * Retrieves the chat history for a specific group topic.
 * @param topic The group topic
 * @param limit Maximum number of messages to return
 * @returns Array of group messages
 */
export function getGroupMessages(topic: string, limit: number = 50): GroupMessage[] {
  if (!db) throw new Error('Database not initialized');
  
  const stmt = db.prepare(`
    SELECT * FROM group_messages
    WHERE topic = ?
    ORDER BY timestamp ASC
    LIMIT ?
  `);
  
  return stmt.all(topic, limit) as GroupMessage[];
}
