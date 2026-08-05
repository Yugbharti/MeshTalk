import { pipe } from 'it-pipe';
import { encode, decode } from 'it-length-prefixed';
import { fromString } from 'uint8arrays';

async function test() {
  const msg = fromString('hello');
  
  const encoded = [];
  await pipe(
    [msg],
    (source) => encode(source),
    async (source) => {
      for await (const chunk of source) {
        encoded.push(chunk);
      }
    }
  );
  console.log('Encoded:', encoded);

  const decoded = [];
  await pipe(
    encoded,
    (source) => decode(source),
    async (source) => {
      for await (const chunk of source) {
        decoded.push(chunk);
      }
    }
  );
  console.log('Decoded:', decoded);
}

test();
