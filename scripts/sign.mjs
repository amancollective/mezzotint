// Signs an image link so it works without an API key.
//   MEZZOTINT_SIGNING_SECRET=... node scripts/sign.mjs "https://your-server/v1/images/spring-sale.png?title=Linen%20shirt"
import { signUrl } from '../src/sign.js';

const [url] = process.argv.slice(2);
const secret = process.env.MEZZOTINT_SIGNING_SECRET;
if (!url || !secret) {
  console.error('Usage: MEZZOTINT_SIGNING_SECRET=your-secret node scripts/sign.mjs "<image link>"');
  process.exit(1);
}
try {
  console.log(signUrl(url, secret));
} catch {
  console.error('That doesn\'t look like a full link. Start it with https://');
  process.exit(1);
}
