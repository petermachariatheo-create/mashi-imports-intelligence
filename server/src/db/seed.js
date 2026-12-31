import { db, client } from './client.js';
import { initDb } from './init.js';
import { suppliers, imports, approvals, prompts, promptVersions, modelProviders, modelConfigs, contextProfiles, contextProfileFiles, agentProfiles, tools, schedules, executions, files } from './schema.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const now = new Date().toISOString();
const filesDir = path.resolve('./data/files');
fs.mkdirSync(filesDir, { recursive: true });

function count(table) {
  return db.select().from(table).then?.() ?? null;
}

async function seed() {
  initDb();

  const supplierCount = db.select().from(suppliers).all().length;
  if (supplierCount > 0) {
    console.log('Seed data already present, skipping.');
    return;
  }

  console.log('Seeding fictional MashiImports demonstration data...');

  const supplierRows = [
    { name: 'Nordic Textiles AB', country: 'Sweden', rating: 4.6, leadTimeDays: 35, notes: 'High-quality linen and wool. Strict QC.' },
    { name: 'Bento Components Ltd.', country: 'Portugal', rating: 4.2, leadTimeDays: 28, notes: 'Electronic components. Reliable shipping.' },
    { name: 'Aurora Furniture Co.', country: 'Vietnam', rating: 3.9, leadTimeDays: 45, notes: 'Furniture. Occasional packaging issues.' },
    { name: 'Cascade Foods SA', country: 'Chile', rating: 4.8, leadTimeDays: 21, notes: 'Food products. Cold chain required.' },
    { name: 'Meridian Tools LLC', country: 'USA', rating: 4.4, leadTimeDays: 14, notes: 'Hand tools. Domestic warehouse.' },
  ];
  for (const s of supplierRows) {
    db.insert(suppliers).values({ ...s, createdAt: now }).run();
  }

  const sup = db.select().from(suppliers).all();
  const supById = Object.fromEntries(sup.map((s) => [s.id, s]));

  const importRows = [
    { reference: 'MSH-2026-001', supplierId: sup[0].id, status: 'in_transit', origin: 'Helsinki, FI', destination: 'Los Angeles, US', incoterm: 'CIF', goodsDescription: 'Linen bed sheets (1,200 sets)', declaredValueCents: 48000000, currency: 'USD', weightKg: 4200, eta: '2026-12-28', issue: null },
    { reference: 'MSH-2026-002', supplierId: sup[1].id, status: 'customs_hold', origin: 'Porto, PT', destination: 'New York, US', incoterm: 'FOB', goodsDescription: 'Microcontrollers (25,000 units)', declaredValueCents: 125000000, currency: 'USD', weightKg: 680, eta: '2026-12-20', issue: 'Customs documentation incomplete — certificate of origin missing' },
    { reference: 'MSH-2026-003', supplierId: sup[2].id, status: 'issue', origin: 'Hai Phong, VN', destination: 'Miami, US', incoterm: 'FOB', goodsDescription: 'Oak dining tables (180 units)', declaredValueCents: 96000000, currency: 'USD', weightKg: 3100, eta: '2027-01-05', issue: 'Weight discrepancy: manifest 3,100kg vs carrier 2,740kg' },
    { reference: 'MSH-2026-004', supplierId: sup[3].id, status: 'cleared', origin: 'San Antonio, CL', destination: 'Chicago, US', incoterm: 'CIF', goodsDescription: 'Cold-chain berries (4,000 cartons)', declaredValueCents: 32000000, currency: 'USD', weightKg: 22000, eta: '2026-12-15', issue: null },
    { reference: 'MSH-2026-005', supplierId: sup[4].id, status: 'in_transit', origin: 'Seattle, US', destination: 'Austin, US', incoterm: 'DDP', goodsDescription: 'Precision hand tools (8,500 units)', declaredValueCents: 17500000, currency: 'USD', weightKg: 950, eta: '2026-12-18', issue: null },
    { reference: 'MSH-2026-006', supplierId: sup[0].id, status: 'draft', origin: 'Tallinn, EE', destination: 'Newark, US', incoterm: 'FOB', goodsDescription: 'Wool blankets (600 sets)', declaredValueCents: 27000000, currency: 'USD', weightKg: 1800, eta: null, issue: null },
  ];
  for (const r of importRows) {
    db.insert(imports).values({ ...r, createdAt: now, updatedAt: now }).run();
  }

  db.insert(approvals).values({
    importId: 2,
    title: 'Approve customs documentation exception',
    reason: 'Certificate of origin missing for MSH-2026-002. Agent recommends requesting a duplicate from Bento Components before releasing the hold.',
    status: 'pending',
    createdAt: now,
  }).run();

  db.insert(approvals).values({
    importId: 3,
    title: 'Investigate weight discrepancy on MSH-2026-003',
    reason: 'Manifest vs carrier weight differ by 360kg. Agent recommends a carrier survey and supplier confirmation before premium freight quotes.',
    status: 'pending',
    createdAt: now,
  }).run();

  // ── Prompts ───────────────────────────────────────────────────────────────
  const p1 = db.insert(prompts).values({
    name: 'Import Document Triage',
    description: 'Classify and summarise inbound shipment documents and flag gaps.',
    createdAt: now,
    updatedAt: now,
  }).run().lastInsertRowid;

  db.insert(promptVersions).values({
    promptId: Number(p1),
    version: 1,
    systemInstructions: 'You are an import operations document analyst. Be precise and factual.',
    userTemplate: 'Triage the following documents for {{reference}}.\n\n{{documents}}',
    outputFormat: 'JSON with fields: classification, missingDocuments, risks, summary.',
    constraints: 'Do not invent data. Mark unknown fields as unknown.',
    acceptanceCriteria: 'All document gaps identified; JSON valid.',
    status: 'published',
    createdAt: now,
  }).run();

  const p2 = db.insert(prompts).values({
    name: 'Supplier Comparison',
    description: 'Compare suppliers on cost, lead time, and quality signals.',
    createdAt: now,
    updatedAt: now,
  }).run().lastInsertRowid;

  db.insert(promptVersions).values({
    promptId: Number(p2),
    version: 1,
    systemInstructions: 'You are a procurement analyst. Compare suppliers using only provided data.',
    userTemplate: 'Compare these suppliers for {{commodity}}.\n\n{{suppliers}}',
    outputFormat: 'Markdown table with a recommendation and rationale.',
    constraints: 'Quantify trade-offs. Flag data gaps.',
    acceptanceCriteria: 'Recommendation is justified by the supplied data.',
    status: 'published',
    createdAt: now,
  }).run();

  // ── Providers ──────────────────────────────────────────────────────────────
  const providerId = db.insert(modelProviders).values({
    name: 'OpenRouter',
    providerType: 'openai_compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY || '',
    defaultModel: 'nvidia/nemotron-3.5-lightning:free',
    isActive: 1,
    createdAt: now,
    updatedAt: now,
  }).run().lastInsertRowid;

  const mcId = db.insert(modelConfigs).values({
    providerId: Number(providerId),
    name: 'Nemotron Free (default)',
    model: 'nvidia/nemotron-3.5-lightning:free',
    temperature: 0.2,
    maxOutputTokens: 2000,
    topP: 1,
    timeoutMs: 60000,
    retryCount: 2,
    createdAt: now,
    updatedAt: now,
  }).run().lastInsertRowid;

  // ── Context profile ────────────────────────────────────────────────────────
  const cpId = db.insert(contextProfiles).values({
    name: 'Import Operations Standard',
    description: 'Core rules and definitions used by import agents.',
    businessInstructions: 'MashiImports coordinates international freight. Prioritise compliance, cost control, and auditability.',
    operationalRules: 'Never release a customs hold without approval. Flag any discrepancy above 5% in declared value or 2% in weight.',
    documentDefinitions: 'Commercial invoice, packing list, bill of lading, certificate of origin, customs declaration.',
    evaluationCriteria: 'Accuracy, completeness, compliance with rules, actionability.',
    examples: JSON.stringify([]),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  }).run().lastInsertRowid;

  // ── Agent profiles ─────────────────────────────────────────────────────────
  const ap1 = db.insert(agentProfiles).values({
    name: 'Import Monitor',
    purpose: 'Monitor import shipments and surface operational risks.',
    responsibilities: 'Triage documents, detect discrepancies, recommend actions, prepare approvals.',
    promptId: Number(p1),
    promptVersionId: 1,
    modelConfigId: Number(mcId),
    contextProfileId: Number(cpId),
    toolIds: JSON.stringify([]),
    enabled: 1,
    createdAt: now,
    updatedAt: now,
  }).run().lastInsertRowid;

  // ── Tools ──────────────────────────────────────────────────────────────────
  const toolDefs = [
    { name: 'search_imports', description: 'Search imports by reference, status, or supplier.', inputSchema: JSON.stringify({ type: 'object', properties: { query: { type: 'string' }, status: { type: 'string' } }, required: [] }), category: 'operations' },
    { name: 'get_import', description: 'Get full details for one import by reference or id.', inputSchema: JSON.stringify({ type: 'object', properties: { reference: { type: 'string' }, id: { type: 'number' } }, required: [] }), category: 'operations' },
    { name: 'list_suppliers', description: 'List suppliers with ratings and lead times.', inputSchema: JSON.stringify({ type: 'object', properties: {}, required: [] }), category: 'reference' },
    { name: 'calculate_landed_cost', description: 'Estimate landed cost from value, freight, insurance, and duty rate.', inputSchema: JSON.stringify({ type: 'object', properties: { valueCents: { type: 'number' }, freightCents: { type: 'number' }, insuranceCents: { type: 'number' }, dutyRate: { type: 'number' } }, required: ['valueCents'] }), category: 'finance' },
  ];
  for (const t of toolDefs) {
    db.insert(tools).values({ ...t, createdAt: now }).run();
  }

  // ── Schedules ──────────────────────────────────────────────────────────────
  db.insert(schedules).values({
    agentProfileId: Number(ap1),
    name: 'Nightly import sweep',
    cron: '0 6 * * *',
    enabled: 0,
    createdAt: now,
  }).run();

  // ── Seed files (fictional demonstration documents) ────────────────────────
  const seedFiles = [
    { name: 'msh-2026-002-commercial-invoice.txt', originalName: 'msh-2026-002-commercial-invoice.txt', mimeType: 'text/plain', classification: 'transaction_input', content: 'COMMERCIAL INVOICE\nInvoice: INV-2026-118\nSupplier: Bento Components Ltd. (PT)\nReference: MSH-2026-002\nGoods: Microcontrollers, 25,000 units\nUnit price: USD 4.80\nTotal: USD 120,000.00\nIncoterm: FOB Porto\nNote: Certificate of origin not included.\n' },
    { name: 'msh-2026-002-packing-list.txt', originalName: 'msh-2026-002-packing-list.txt', mimeType: 'text/plain', classification: 'transaction_input', content: 'PACKING LIST\nReference: MSH-2026-002\nItems: 250 pallets x 100 units\nGross weight: 680 kg\nDimensions: 120 pallets\nConsignee: MashiImports NY\n' },
    { name: 'supplier-scorecard.csv', originalName: 'supplier-scorecard.csv', mimeType: 'text/csv', classification: 'reference', content: 'name,country,rating,lead_time_days,notes\nNordic Textiles AB,Sweden,4.6,35,High-quality linen and wool. Strict QC.\nBento Components Ltd.,Portugal,4.2,28,Electronic components. Reliable shipping.\nAurora Furniture Co.,Vietnam,3.9,45,Furniture. Occasional packaging issues.\nCascade Foods SA,Chile,4.8,21,Food products. Cold chain required.\nMeridian Tools LLC,USA,4.4,14,Hand tools. Domestic warehouse.\n' },
    { name: 'import-playbook.md', originalName: 'import-playbook.md', mimeType: 'text/markdown', classification: 'reference', content: '# Import Operations Playbook\n\n1. Validate commercial invoice against purchase order.\n2. Confirm certificate of origin before customs filing.\n3. Reconcile weights: investigate variance > 2%.\n4. Flag declared value variance > 5% for review.\n5. Escalate customs holds to a human approver.\n' },
  ];

  for (const f of seedFiles) {
    const filename = `seed-${crypto.randomUUID()}${path.extname(f.name)}`;
    fs.writeFileSync(path.join(filesDir, filename), f.content);
    db.insert(files).values({
      name: f.name,
      originalName: f.originalName,
      mimeType: f.mimeType,
      sizeBytes: Buffer.byteLength(f.content),
      storagePath: path.join('files', filename),
      classification: f.classification,
      tags: JSON.stringify(['seed']),
      version: 1,
      createdAt: now,
      updatedAt: now,
    }).run();
  }

  // Attach reference files to context profile
  const allFiles = db.select().from(files).all();
  for (const f of allFiles) {
    if (f.classification === 'reference') {
      db.insert(contextProfileFiles).values({ contextProfileId: Number(cpId), fileId: f.id, addedAt: now }).run();
    }
  }

  // ── One historical execution ───────────────────────────────────────────────
  db.insert(executions).values({
      agentProfileId: Number(ap1),
      promptId: Number(p1),
      promptVersionId: 1,
      modelConfigId: Number(mcId),
      providerId: Number(providerId),
    model: 'nvidia/nemotron-3.5-lightning:free',
      status: 'succeeded',
      inputSummary: JSON.stringify({ reference: 'MSH-2026-002' }),
      outputText: 'Document triage for MSH-2026-002: commercial invoice and packing list received. Certificate of origin missing. Recommend requesting a duplicate from the supplier before customs filing.',
      contextFileIds: JSON.stringify([]),
      tokenEstimate: 420,
      latencyMs: 8400,
      createdAt: now,
      completedAt: now,
    }).run();

  console.log('Seed complete.');
}

export { seed };