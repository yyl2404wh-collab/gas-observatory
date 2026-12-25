import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.GAS_TEST_DIR = mkdtempSync(join(tmpdir(), 'gas-test-'));
export async function login(p, name = 'admin') {
  const accounts = Object.fromEntries(
    readFileSync(join(process.env.GAS_TEST_DIR, 'accounts.txt'), 'utf8')
      .split('\n')
      .map((s) => s.split(' ')),
  );
  await p.getByPlaceholder('账号').fill(name);
  await p.getByPlaceholder('请输入密码').fill(accounts[name]);
  await p.locator('form button').click();
  await p.locator('.cards b').first().waitFor();
}
