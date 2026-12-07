// Confere que js/access-code.js é idêntico ao femik-site/form/code.js.
// Uso: node docs/testes/access-code.test.mjs /caminho/para/femik-site/form/code.js
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { FemikCode as crm } from '../../js/access-code.js';

const sitePath = process.argv[2];
const ctx = { window: {}, crypto: globalThis.crypto, Uint32Array };
vm.runInNewContext(readFileSync(sitePath, 'utf8'), ctx);
const site = ctx.window.FemikCode;
let n = 0;
for (let i = 0; i < 20000; i++) {
  const a = crm.generate(), b = site.generate();
  if (!site.isValid(a) || !crm.isValid(b)) throw new Error(`divergência: ${a} / ${b}`);
  const junk = Math.random().toString(36).slice(2, 10);
  if (site.isValid(junk) !== crm.isValid(junk) || site.format(junk) !== crm.format(junk)) throw new Error(`divergência: ${junk}`);
  n += 2;
}
console.log(`OK: ${n} códigos conferidos nos dois sentidos`);
