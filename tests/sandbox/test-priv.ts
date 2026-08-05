import { createEd25519PeerId, createFromProtobuf, exportToProtobuf } from '@libp2p/peer-id-factory';
import { createFromPrivKey } from '@libp2p/peer-id-factory';

async function test() {
  const peerId = await createEd25519PeerId();
  console.log('Original PeerId:', peerId.toString());
  console.log('Has private key:', !!peerId.privateKey);

  const bytes = exportToProtobuf(peerId);
  const loaded = await createFromProtobuf(bytes);
  console.log('Loaded PeerId:', loaded.toString());
  console.log('Loaded has private key:', !!loaded.privateKey);

  if (peerId.privateKey) {
    console.log('It has a private key. length:', peerId.privateKey.length);
  }
}

test();
