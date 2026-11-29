// Prints the agent prompt for a seed given as a share token: `npx tsx scripts/prompt.ts <token>`.
import { decodeShare, toAgentPrompt } from '../src/color/export.js';
import { buildPalette } from '../src/color/palette.js';

const token = process.argv[2] ?? '';
const shared = decodeShare(token);
if (!shared) throw new Error('Not a share token');
process.stdout.write(toAgentPrompt(buildPalette(shared.seed), `https://palette-for-agents.vercel.app/#p=${token}`));
