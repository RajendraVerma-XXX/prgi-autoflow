const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const issues = [];
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

for (const [name, command] of Object.entries(packageJson.scripts || {})) {
  const patterns = [
    /(?:^|\s)node\s+(Scripts\/[^\s]+)/g,
    /(?:^|\s)tsx\s+(Scripts\/[^\s]+)/g,
    /playwright test\s+(src\/[^\s]+)/g,
  ];
  for (const pattern of patterns) {
    for (const match of command.matchAll(pattern)) {
      const target = match[1];
      if (!fs.existsSync(path.join(root, target))) issues.push(`package script '${name}' references missing file '${target}'`);
    }
  }
}

const workflowSource = fs.readFileSync(path.join(root, 'src/config/workflows.ts'), 'utf8');
for (const match of workflowSource.matchAll(/spec:\s*"([^"]+)"/g)) {
  if (!fs.existsSync(path.join(root, match[1]))) issues.push(`workflow spec is missing: ${match[1]}`);
}

const chain = ['signup', 'publisher-profile', 'registration-part-a', 'registration-part-b'];
const chainSource = workflowSource;
const expectedDependencies = [
  ['publisher-profile', 'signup'],
  ['registration-part-a', 'publisher-profile'],
  ['registration-part-b', 'registration-part-a'],
  ['new-edition', 'registration-part-b'],
  ['new-edition-printer', 'new-edition'],
  ['new-edition-printer-approval-owner-esign', 'new-edition-printer'],
  ['revise-registration', 'registration-part-b'],
  ['regularity', 'registration-part-b'],
  ['help-desk', 'registration-part-b'],
  ['help-desk-gr', 'help-desk'],
  ['owner-transfer-request', 'registration-part-b'],
  ['ceasing-request', 'registration-part-b'],
  ['new-edition-registration', 'registration-part-b'],
  ['printer-publisher-submit', 'printer-keeper'],
  ['printer-publisher-dm-approval', 'printer-publisher-submit'],
  ['submit-sa', 'printer-keeper'],
];
for (const [workflow, dependency] of expectedDependencies) {
  const block = chainSource.match(new RegExp(`['"]?${workflow}['"]?:\\s*\\{[^}]*\\}`, 's'))?.[0] || '';
  if (!block.includes(`"${dependency}"`)) issues.push(`${workflow} must depend on ${dependency}`);
}

for (const env of ['uat', 'mou']) {
  const envPath = path.join(root, `.env.${env}`);
  if (!fs.existsSync(envPath)) {
    issues.push(`missing environment file .env.${env}`);
    continue;
  }
  const text = fs.readFileSync(envPath, 'utf8');
  for (const key of ['BASE_URL', 'PUBLISHER_PROFILE_UPLOAD_FILE', 'PART_A_ID_PROOF_FILE', 'PART_A_ADDRESS_PROOF_FILE', 'PART_A_APPLICANT_IMAGE_FILE', 'PART_A_AFFIDAVIT_FILE', 'PART_B_AFFIDAVIT_FILE', 'PUBLISHER_PROFILE_IMAGE_FILE', 'PUBLISHER_PROFILE_AADHAAR_FILE']) {
    if (!new RegExp(`^${key}=.+$`, 'm').test(text)) issues.push(`.env.${env} is missing ${key}`);
  }
}


for (const dataFile of fs.readdirSync(path.join(root, 'test-data')).filter((name) => name.endsWith('.ts'))) {
  const filePath = path.join(root, 'test-data', dataFile);
  const source = fs.readFileSync(filePath, 'utf8');
  for (const match of source.matchAll(/["'](test-data\/(?:assets\/)?[^"']+\.(?:pdf|png|jpe?g|xlsx|json))["']/gi)) {
    if (!fs.existsSync(path.join(root, match[1]))) issues.push(`${path.relative(root, filePath)} references missing data asset '${match[1]}'`);
  }
}

const requiredAssets = [
  ['test-data/assets/sample-doc.png', 'png'],
  ['test-data/assets/sample-doc.pdf', 'pdf'],
  ['test-data/assets/test-only-applicant-image.png', 'png'],
  ['test-data/assets/sample-affidavit.pdf', 'pdf'],
  ['test-data/assets/sample-affidavit-copy.pdf', 'pdf'],
  ['test-data/assets/test-only-owner-profile.pdf', 'pdf'],
  ['test-data/assets/test-only-id-proof.pdf', 'pdf'],
  ['test-data/assets/test-only-address-proof.pdf', 'pdf'],
];
for (const [relative, type] of requiredAssets) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) { issues.push(`missing required test asset ${relative}`); continue; }
  const bytes = fs.readFileSync(file);
  if (bytes.length < 1024) issues.push(`test asset is too small: ${relative}`);
  if (type === 'pdf' && (bytes.subarray(0, 5).toString('ascii') !== '%PDF-' || !bytes.includes(Buffer.from('%%EOF')))) issues.push(`invalid PDF signature: ${relative}`);
  if (type === 'png' && !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) issues.push(`invalid PNG signature: ${relative}`);
  if (!bytes.toString('latin1').includes('TEST ONLY')) issues.push(`test fixture lacks TEST ONLY watermark: ${relative}`);
}

for (const file of ['Scripts/run-registration-chain.cjs', 'Scripts/set-publisher-credentials.ts', 'Scripts/validate-prgi-registration-chain.cjs']) {
  if (!fs.existsSync(path.join(root, file))) issues.push(`missing required runner/validator ${file}`);
}

if (issues.length) {
  process.stderr.write(`[PRGI-PROJECT-VALIDATION] FAILED (${issues.length} issue(s))\n${issues.map((issue) => `- ${issue}`).join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`[PRGI-PROJECT-VALIDATION] PASS | workflow specs, package script targets, chain dependencies, environment configuration and ${requiredAssets.length} watermarked test assets verified\n`);
}
