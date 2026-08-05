import { createNode } from './node.js';

async function test() {
  const node1 = await createNode({ identityPath: './.meshtalk/node1-id.bin', enableMDNS: true });
  const node2 = await createNode({ identityPath: './.meshtalk/node2-id.bin', enableMDNS: true });
  
  node2.handle('/test', ({ stream }) => {
     console.log('Incoming stream keys:', Object.keys(stream));
     console.log('Incoming stream typeof sink:', typeof (stream as any).sink);
     console.log('Incoming stream typeof write:', typeof (stream as any).write);
     console.log('Incoming stream typeof [Symbol.asyncIterator]:', typeof stream[Symbol.asyncIterator]);
  });
  
  await node1.start(); 
  await node2.start();

  await new Promise(r => setTimeout(r, 1000));
  const stream = await node1.dialProtocol(node2.peerId, '/test');
  
  console.log('Outgoing stream keys:', Object.keys(stream));
  console.log('Outgoing stream typeof sink:', typeof (stream as any).sink);
  console.log('Outgoing stream typeof write:', typeof (stream as any).write);
  console.log('Outgoing stream typeof send:', typeof (stream as any).send);
  console.log('Outgoing stream typeof [Symbol.asyncIterator]:', typeof stream[Symbol.asyncIterator]);
  console.log('Outgoing stream prototype methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(stream)));
  
  await new Promise(r => setTimeout(r, 1000)); // wait for incoming
  process.exit(0);
}

test();
