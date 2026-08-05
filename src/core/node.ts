import { createLibp2p } from 'libp2p';
import { tcp } from '@libp2p/tcp';
import { noise } from '@libp2p/noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { mdns } from '@libp2p/mdns';
import { kadDHT } from '@libp2p/kad-dht';
import { identify } from '@libp2p/identify';
import { ping } from '@libp2p/ping';
import { bootstrap } from '@libp2p/bootstrap';
import { circuitRelayTransport, circuitRelayServer } from '@libp2p/circuit-relay-v2';
import { dcutr } from '@libp2p/dcutr';
import { autoNAT } from '@libp2p/autonat';
import { gossipsub } from '@chainsafe/libp2p-gossipsub';
import { getIdentity } from './identity.js';

export interface NodeOptions {
  identityPath: string;
  enableMDNS?: boolean;
  isRelay?: boolean;
}

// Well-known public IPFS bootstrap nodes to help us join the global DHT
const PUBLIC_BOOTSTRAP_NODES = [
  '/dnsaddr/bootstrap.libp2p.io/p2p/QmNnooDu7bfjPFoTZYxMNLWUQJyrVwtbZg5gBMjTezGAJN',
  '/dnsaddr/bootstrap.libp2p.io/p2p/QmQCU2EcMqAqQPR2i9bChDtGNJchTbq5TbXJJ16u19uLTa',
  '/dnsaddr/bootstrap.libp2p.io/p2p/QmbLHAnMoJPWSCR5Zhtx6BHJX9KiKNN6tpvbUcqanj75Nb',
  '/dnsaddr/bootstrap.libp2p.io/p2p/QmcZf59bWwK5XFi76CZX8cbJ4BhTzzA3gU1ZjYZcYW3dwt'
];

/**
 * Creates a fully configured libp2p node for the MeshTalk network.
 */
export async function createNode(opts: NodeOptions) {
  const privateKey = await getIdentity(opts.identityPath);

  const peerDiscovery: any[] = [
    bootstrap({
      list: PUBLIC_BOOTSTRAP_NODES
    })
  ];

  // We can disable mDNS for tests where we want to strictly prove DHT routing works
  if (opts.enableMDNS !== false) {
    peerDiscovery.push(mdns({ interval: 1000 }));
  }

  const node = await createLibp2p({
    privateKey,
    addresses: {
      // Listen on all IPv4 interfaces on a random port
      listen: ['/ip4/0.0.0.0/tcp/0']
    },
    connectionManager: {
      // Keep a minimum number of connections open and proactively dial peers if we drop below this
      minConnections: 1,
      maxConnections: 50
    },
    transports: [
      tcp(),
      // circuitRelayTransport allows this node to establish connections via a relay node
      // and punch holes through NATs
      circuitRelayTransport({
        reservationConcurrency: 1
      })
    ],
    connectionEncrypters: [
      noise()
    ],
    streamMuxers: [
      yamux()
    ],
    peerDiscovery,
    services: {
      // The identify protocol is required by the DHT to exchange multiaddrs
      identify: identify(),
      // The ping protocol is required by the DHT for liveness checks
      ping: ping(),
      // Enable Kademlia DHT for global peer discovery
      dht: kadDHT(),
      // autoNAT helps the node determine if it is publicly dialable
      autonat: autoNAT(),
      // dcutr handles upgrading relayed connections into direct connections (hole punching)
      dcutr: dcutr(),
      // gossipsub for pub/sub messaging
      pubsub: gossipsub({ allowPublishToZeroPeers: true }),
      // Conditionally act as a relay server for other nodes if configured to do so
      ...(opts.isRelay ? { relay: circuitRelayServer() } : {})
    }
  });

  // Attach the private key to the node so we can use it for E2E encryption
  (node as any).privateKey = privateKey;

  return node;
}
