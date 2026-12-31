import { db } from '../db/client.js';
import { suppliers, imports, approvals, agentProfiles, prompts, promptVersions, modelProviders, modelConfigs, contextProfiles, contextProfileFiles, files, folders, tools, executions, evaluations, schedules, events, auditEvents, appSettings, outputs, experiments } from '../db/schema.js';
import { desc, eq, like, and, or, sql, inArray } from 'drizzle-orm';
import { executeAgent, getExecution, listExecutions, listAuditEvents, createEvaluation, listEvaluations, createEvent } from '../modules/runtime.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { extractText, isSupported } from '../modules/documents.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../../../data');
const filesDir = path.join(dataDir, 'files');
fs.mkdirSync(filesDir, { recursive: true });

const now = () => new Date().toISOString();
const parseJson = (s, fb) => { try { return JSON.parse(s); } catch { return fb; } };
const audit = (actor, action, entityType, entityId, details) => db.insert(auditEvents).values({ actor, action, entityType, entityId: entityId != null ? String(entityId) : null, details: details ? JSON.stringify(details) : null, createdAt: now() }).run();

export function registerRoutes(app) {
  // ── Health ─────────────────────────────────────────────────────────────────
  app.get('/api/health', async () => ({ ok: true, ts: now() }));

  // ── Command Centre / Dashboard ─────────────────────────────────────────────
  app.get('/api/dashboard', async () => {
    const allImports = db.select().from(imports).all();
    const pendingApprovals = db.select().from(approvals).where(eq(approvals.status, 'pending')).all();
    const recentExecutions = db.select().from(executions).orderBy(desc(executions.createdAt)).limit(20).all();
    const activeImports = allImports.filter((i) => ['in_transit', 'customs_hold', 'issue'].includes(i.status));
    const issues = allImports.filter((i) => i.issue);
    const byStatus = allImports.reduce((acc, i) => { acc[i.status] = (acc[i.status] || 0) + 1; return acc; }, {});
    const execByStatus = recentExecutions.reduce((acc, e) => { acc[e.status] = (acc[e.status] || 0) + 1; return acc; }, {});
    const failedExecutions = db.select().from(executions).where(eq(executions.status, 'failed')).all();
    return {
      totals: {
        imports: allImports.length,
        activeImports: activeImports.length,
        pendingApprovals: pendingApprovals.length,
        executions: db.select().from(executions).all().length,
        failedExecutions: failedExecutions.length,
        files: db.select().from(files).all().length,
        suppliers: db.select().from(suppliers).all().length,
      },
      byStatus,
      execByStatus,
      recentExecutions: recentExecutions.map((e) => ({ ...e, inputSummary: parseJson(e.inputSummary, {}) })),
      pendingApprovals,
      issues,
      recentExecutionsAll: recentExecutions,
    };
  });

  // ── Suppliers ──────────────────────────────────────────────────────────────
  app.get('/api/suppliers', async () => db.select().from(suppliers).all());
  app.post('/api/suppliers', async (req) => {
    const b = req.body;
    const id = db.insert(suppliers).values({ ...b, createdAt: now(), updatedAt: now() }).run().lastInsertRowid;
    audit('user', 'supplier.create', 'supplier', id, b);
    return db.select().from(suppliers).where(eq(suppliers.id, Number(id))).get();
  });
  app.patch('/api/suppliers/:id', async (req) => {
    const id = Number(req.params.id);
    db.update(suppliers).set({ ...req.body, updatedAt: now() }).where(eq(suppliers.id, id)).run();
    audit('user', 'supplier.update', 'supplier', id, req.body);
    return db.select().from(suppliers).where(eq(suppliers.id, id)).get();
  });
  app.delete('/api/suppliers/:id', async (req) => {
    const id = Number(req.params.id);
    db.delete(suppliers).where(eq(suppliers.id, id)).run();
    audit('user', 'supplier.delete', 'supplier', id);
    return { ok: true };
  });

  // ── Imports ────────────────────────────────────────────────────────────────
  app.get('/api/imports', async (req) => {
    const { status, supplierId } = req.query;
    let rows = db.select().from(imports).orderBy(desc(imports.createdAt)).all();
    if (status) rows = rows.filter((i) => i.status === status);
    if (supplierId) rows = rows.filter((i) => String(i.supplierId) === String(supplierId));
    return rows.map((i) => ({ ...i, supplier: i.supplierId ? db.select().from(suppliers).where(eq(suppliers.id, i.supplierId)).get() : null }));
  });
  app.get('/api/imports/:id', async (req) => {
    const id = Number(req.params.id);
    const row = db.select().from(imports).where(eq(imports.id, id)).get();
    if (!row) return { error: 'Not found' };
    const supplier = row.supplierId ? db.select().from(suppliers).where(eq(suppliers.id, row.supplierId)).get() : null;
    const approvalsFor = db.select().from(approvals).where(eq(approvals.importId, id)).all();
    const execs = db.select().from(executions).where(eq(executions.agentProfileId, 1)).all();
    return { ...row, supplier, approvals: approvalsFor };
  });
  app.post('/api/imports', async (req) => {
    const b = req.body;
    const id = db.insert(imports).values({ ...b, createdAt: now(), updatedAt: now() }).run().lastInsertRowid;
    audit('user', 'import.create', 'import', id, { reference: b.reference });
    return db.select().from(imports).where(eq(imports.id, Number(id))).get();
  });
  app.patch('/api/imports/:id', async (req) => {
    const id = Number(req.params.id);
    db.update(imports).set({ ...req.body, updatedAt: now() }).where(eq(imports.id, id)).run();
    audit('user', 'import.update', 'import', id, req.body);
    return db.select().from(imports).where(eq(imports.id, id)).get();
  });
  app.delete('/api/imports/:id', async (req) => {
    const id = Number(req.params.id);
    db.delete(imports).where(eq(imports.id, id)).run();
    audit('user', 'import.delete', 'import', id);
    return { ok: true };
  });

  // ── Approvals ──────────────────────────────────────────────────────────────
  app.get('/api/approvals', async () => db.select().from(approvals).orderBy(desc(approvals.createdAt)).all());
  app.post('/api/approvals/:id/decide', async (req) => {
    const id = Number(req.params.id);
    const { status, decidedBy } = req.body;
    db.update(approvals).set({ status, decidedAt: now(), decidedBy: decidedBy || 'user' }).where(eq(approvals.id, id)).run();
    audit('user', 'approval.decide', 'approval', id, { status });
    return db.select().from(approvals).where(eq(approvals.id, id)).get();
  });

  // ── Agent profiles ─────────────────────────────────────────────────────────
  app.get('/api/agent-profiles', async () => {
    return db.select().from(agentProfiles).orderBy(desc(agentProfiles.createdAt)).all().map((p) => ({
      ...p,
      toolIds: parseJson(p.toolIds, []),
      prompt: p.promptId ? db.select().from(prompts).where(eq(prompts.id, p.promptId)).get() : null,
      modelConfig: p.modelConfigId ? db.select().from(modelConfigs).where(eq(modelConfigs.id, p.modelConfigId)).get() : null,
      contextProfile: p.contextProfileId ? db.select().from(contextProfiles).where(eq(contextProfiles.id, p.contextProfileId)).get() : null,
      tools: parseJson(p.toolIds, []).map((id) => db.select().from(tools).where(eq(tools.id, Number(id))).get()).filter(Boolean),
    }));
  });
  app.post('/api/agent-profiles', async (req) => {
    const b = req.body;
    const id = db.insert(agentProfiles).values({ ...b, toolIds: JSON.stringify(b.toolIds || []), createdAt: now(), updatedAt: now() }).run().lastInsertRowid;
    audit('user', 'agent_profile.create', 'agent_profile', id, { name: b.name });
    return db.select().from(agentProfiles).where(eq(agentProfiles.id, Number(id))).get();
  });
  app.patch('/api/agent-profiles/:id', async (req) => {
    const id = Number(req.params.id);
    const b = { ...req.body };
    if (b.toolIds) b.toolIds = JSON.stringify(b.toolIds);
    db.update(agentProfiles).set({ ...b, updatedAt: now() }).where(eq(agentProfiles.id, id)).run();
    audit('user', 'agent_profile.update', 'agent_profile', id, b);
    return db.select().from(agentProfiles).where(eq(agentProfiles.id, id)).get();
  });
  app.delete('/api/agent-profiles/:id', async (req) => {
    const id = Number(req.params.id);
    db.delete(agentProfiles).where(eq(agentProfiles.id, id)).run();
    audit('user', 'agent_profile.delete', 'agent_profile', id);
    return { ok: true };
  });
  app.post('/api/agent-profiles/:id/run', async (req) => {
    const profile = db.select().from(agentProfiles).where(eq(agentProfiles.id, Number(req.params.id))).get();
    if (!profile) return { error: 'Agent profile not found' };
    try {
      const result = await executeAgent({ agentProfileId: profile.id, input: req.body.input || {}, actor: 'user' });
      return result;
    } catch (err) {
      return { error: err.message };
    }
  });

  // ── Prompts ────────────────────────────────────────────────────────────────
  app.get('/api/prompts', async () => {
    return db.select().from(prompts).orderBy(desc(prompts.createdAt)).all().map((p) => ({
      ...p,
      versions: db.select().from(promptVersions).where(eq(promptVersions.promptId, p.id)).all(),
    }));
  });
  app.post('/api/prompts', async (req) => {
    const b = req.body;
    const id = db.insert(prompts).values({ name: b.name, description: b.description || '', createdAt: now(), updatedAt: now() }).run().lastInsertRowid;
    // create initial version
    const vId = db.insert(promptVersions).values({
      promptId: Number(id),
      version: 1,
      systemInstructions: b.systemInstructions || '',
      developerInstructions: b.developerInstructions || '',
      userTemplate: b.userTemplate || '',
      fewShotExamples: JSON.stringify(b.fewShotExamples || []),
      outputFormat: b.outputFormat || '',
      constraints: b.constraints || '',
      acceptanceCriteria: b.acceptanceCriteria || '',
      status: 'draft',
      createdAt: now(),
    }).run().lastInsertRowid;
    audit('user', 'prompt.create', 'prompt', id, { name: b.name });
    return db.select().from(prompts).where(eq(prompts.id, Number(id))).get();
  });
  app.get('/api/prompts/:id', async (req) => {
    const id = Number(req.params.id);
    const p = db.select().from(prompts).where(eq(prompts.id, id)).get();
    if (!p) return { error: 'Not found' };
    return { ...p, versions: db.select().from(promptVersions).where(eq(promptVersions.promptId, id)).all() };
  });
  app.patch('/api/prompts/:id', async (req) => {
    const id = Number(req.params.id);
    db.update(prompts).set({ ...req.body, updatedAt: now() }).where(eq(prompts.id, id)).run();
    audit('user', 'prompt.update', 'prompt', id, req.body);
    return db.select().from(prompts).where(eq(prompts.id, id)).get();
  });
  app.delete('/api/prompts/:id', async (req) => {
    const id = Number(req.params.id);
    db.delete(prompts).where(eq(prompts.id, id)).run();
    audit('user', 'prompt.delete', 'prompt', id);
    return { ok: true };
  });
  app.post('/api/prompts/:id/versions', async (req) => {
    const promptId = Number(req.params.id);
    const prompt = db.select().from(prompts).where(eq(prompts.id, promptId)).get();
    if (!prompt) return { error: 'Not found' };
    const maxV = db.select().from(promptVersions).where(eq(promptVersions.promptId, promptId)).all().reduce((m, v) => Math.max(m, v.version), 0);
    const b = req.body;
    const id = db.insert(promptVersions).values({
      promptId,
      version: maxV + 1,
      systemInstructions: b.systemInstructions ?? '',
      developerInstructions: b.developerInstructions ?? '',
      userTemplate: b.userTemplate ?? '',
      fewShotExamples: JSON.stringify(b.fewShotExamples ?? []),
      outputFormat: b.outputFormat ?? '',
      constraints: b.constraints ?? '',
      acceptanceCriteria: b.acceptanceCriteria ?? '',
      status: b.status ?? 'draft',
      note: b.note ?? null,
      createdAt: now(),
      createdBy: 'user',
    }).run().lastInsertRowid;
    audit('user', 'prompt_version.create', 'prompt_version', id, { promptId, version: maxV + 1 });
    return db.select().from(promptVersions).where(eq(promptVersions.id, Number(id))).get();
  });
  app.patch('/api/prompt-versions/:id', async (req) => {
    const id = Number(req.params.id);
    db.update(promptVersions).set({ ...req.body }).where(eq(promptVersions.id, id)).run();
    audit('user', 'prompt_version.update', 'prompt_version', id, req.body);
    return db.select().from(promptVersions).where(eq(promptVersions.id, id)).get();
  });
  app.post('/api/prompt-versions/:id/publish', async (req) => {
    const id = Number(req.params.id);
    const v = db.select().from(promptVersions).where(eq(promptVersions.id, id)).get();
    if (!v) return { error: 'Not found' };
    // archive other published versions of same prompt
    db.update(promptVersions).set({ status: 'archived' }).where(and(eq(promptVersions.promptId, v.promptId), eq(promptVersions.status, 'published'))).run();
    db.update(promptVersions).set({ status: 'published' }).where(eq(promptVersions.id, id)).run();
    // update agent profiles pointing to this prompt to use new version
    db.update(agentProfiles).set({ promptVersionId: id, promptId: v.promptId, updatedAt: now() }).where(eq(agentProfiles.promptId, v.promptId)).run();
    audit('user', 'prompt_version.publish', 'prompt_version', id, { version: v.version });
    return db.select().from(promptVersions).where(eq(promptVersions.id, id)).get();
  });
  app.post('/api/prompt-versions/:id/duplicate', async (req) => {
    const v = db.select().from(promptVersions).where(eq(promptVersions.id, Number(req.params.id))).get();
    if (!v) return { error: 'Not found' };
    const maxV = db.select().from(promptVersions).where(eq(promptVersions.promptId, v.promptId)).all().reduce((m, x) => Math.max(m, x.version), 0);
    const id = db.insert(promptVersions).values({ ...v, id: undefined, version: maxV + 1, status: 'draft', createdAt: now(), note: 'Duplicated' }).run().lastInsertRowid;
    return db.select().from(promptVersions).where(eq(promptVersions.id, Number(id))).get();
  });
  app.post('/api/prompt-versions/:id/rollback', async (req) => {
    const v = db.select().from(promptVersions).where(eq(promptVersions.id, Number(req.params.id))).get();
    if (!v) return { error: 'Not found' };
    // create a new version copying the target
    const maxV = db.select().from(promptVersions).where(eq(promptVersions.promptId, v.promptId)).all().reduce((m, x) => Math.max(m, x.version), 0);
    const id = db.insert(promptVersions).values({
      promptId: v.promptId,
      version: maxV + 1,
      systemInstructions: v.systemInstructions,
      developerInstructions: v.developerInstructions,
      userTemplate: v.userTemplate,
      fewShotExamples: v.fewShotExamples,
      outputFormat: v.outputFormat,
      constraints: v.constraints,
      acceptanceCriteria: v.acceptanceCriteria,
      status: 'draft',
      note: `Rollback to version ${v.version}`,
      createdAt: now(),
    }).run().lastInsertRowid;
    return db.select().from(promptVersions).where(eq(promptVersions.id, Number(id))).get();
  });

  // ── Test prompt / execution ────────────────────────────────────────────────
  app.post('/api/executions', async (req) => {
    const { agentProfileId, input = {}, promptVersionId, modelConfigId, contextFileIds } = req.body;
    try {
      const result = await executeAgent({ agentProfileId, input, promptVersionId, modelConfigId, contextFileIds, actor: 'user' });
      return result;
    } catch (err) {
      return { error: err.message };
    }
  });

  // ── Model providers & configs ──────────────────────────────────────────────
  app.get('/api/providers', async () => {
    return db.select().from(modelProviders).all().map((p) => ({ ...p, apiKey: p.apiKey ? '****' : '' }));
  });
  app.post('/api/providers', async (req) => {
    const b = req.body;
    const id = db.insert(modelProviders).values({ ...b, createdAt: now(), updatedAt: now() }).run().lastInsertRowid;
    audit('user', 'provider.create', 'model_provider', id, { name: b.name });
    return db.select().from(modelProviders).where(eq(modelProviders.id, Number(id))).get();
  });
  app.patch('/api/providers/:id', async (req) => {
    const id = Number(req.params.id);
    const b = { ...req.body };
    if (b.apiKey && b.apiKey.length <= 8) delete b.apiKey; // prevent overwriting with masked value
    db.update(modelProviders).set({ ...b, updatedAt: now() }).where(eq(modelProviders.id, id)).run();
    audit('user', 'provider.update', 'model_provider', id, { name: b.name });
    return db.select().from(modelProviders).where(eq(modelProviders.id, id)).get();
  });
  app.delete('/api/providers/:id', async (req) => {
    const id = Number(req.params.id);
    db.delete(modelProviders).where(eq(modelProviders.id, id)).run();
    audit('user', 'provider.delete', 'model_provider', id);
    return { ok: true };
  });
  app.post('/api/providers/:id/test', async (req) => {
    const p = db.select().from(modelProviders).where(eq(modelProviders.id, Number(req.params.id))).get();
    if (!p) return { ok: false, error: 'Provider not found' };
    if (!p.apiKey) return { ok: false, error: 'API key is not configured' };
    try {
      const { listModels } = await import('../modules/aiProvider.js');
      const models = await listModels(p);
      return { ok: true, modelCount: models.length, sample: models.slice(0, 10) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  app.get('/api/providers/:id/models', async (req) => {
    const p = db.select().from(modelProviders).where(eq(modelProviders.id, Number(req.params.id))).get();
    if (!p) return { error: 'Not found' };
    if (!p.apiKey) return { models: [], error: 'API key is not configured' };
    try {
      const { listModels } = await import('../modules/aiProvider.js');
      return { models: await listModels(p) };
    } catch (err) {
      return { models: [], error: err.message };
    }
  });
  app.get('/api/model-configs', async () => db.select().from(modelConfigs).orderBy(desc(modelConfigs.createdAt)).all());
  app.post('/api/model-configs', async (req) => {
    const b = req.body;
    const id = db.insert(modelConfigs).values({ ...b, createdAt: now(), updatedAt: now() }).run().lastInsertRowid;
    audit('user', 'model_config.create', 'model_config', id, { name: b.name });
    return db.select().from(modelConfigs).where(eq(modelConfigs.id, Number(id))).get();
  });
  app.patch('/api/model-configs/:id', async (req) => {
    const id = Number(req.params.id);
    db.update(modelConfigs).set({ ...req.body, updatedAt: now() }).where(eq(modelConfigs.id, id)).run();
    return db.select().from(modelConfigs).where(eq(modelConfigs.id, id)).get();
  });
  app.delete('/api/model-configs/:id', async (req) => {
    const id = Number(req.params.id);
    db.delete(modelConfigs).where(eq(modelConfigs.id, id)).run();
    return { ok: true };
  });

  // ── Context profiles ───────────────────────────────────────────────────────
  app.get('/api/context-profiles', async () => {
    return db.select().from(contextProfiles).orderBy(desc(contextProfiles.createdAt)).all().map((p) => ({
      ...p,
      files: db.select().from(contextProfileFiles).where(eq(contextProfileFiles.contextProfileId, p.id)).all().map((r) => {
        const f = db.select().from(files).where(eq(files.id, r.fileId)).get();
        return f ? { ...f, sizeBytes: f.sizeBytes } : null;
      }).filter(Boolean),
    }));
  });
  app.post('/api/context-profiles', async (req) => {
    const b = req.body;
    const id = db.insert(contextProfiles).values({ ...b, examples: JSON.stringify(b.examples || []), createdAt: now(), updatedAt: now() }).run().lastInsertRowid;
    audit('user', 'context_profile.create', 'context_profile', id, { name: b.name });
    return db.select().from(contextProfiles).where(eq(contextProfiles.id, Number(id))).get();
  });
  app.patch('/api/context-profiles/:id', async (req) => {
    const id = Number(req.params.id);
    const b = { ...req.body };
    if (b.examples) b.examples = JSON.stringify(b.examples);
    db.update(contextProfiles).set({ ...b, updatedAt: now() }).where(eq(contextProfiles.id, id)).run();
    audit('user', 'context_profile.update', 'context_profile', id, { name: b.name });
    return db.select().from(contextProfiles).where(eq(contextProfiles.id, id)).get();
  });
  app.delete('/api/context-profiles/:id', async (req) => {
    const id = Number(req.params.id);
    db.delete(contextProfiles).where(eq(contextProfiles.id, id)).run();
    return { ok: true };
  });
  app.post('/api/context-profiles/:id/files', async (req) => {
    const id = Number(req.params.id);
    const { fileId } = req.body;
    try {
      db.insert(contextProfileFiles).values({ contextProfileId: id, fileId: Number(fileId), addedAt: now() }).run();
      return { ok: true };
    } catch (e) {
      return { error: 'File already attached or not found' };
    }
  });
  app.delete('/api/context-profiles/:id/files/:fileId', async (req) => {
    db.delete(contextProfileFiles).where(and(eq(contextProfileFiles.contextProfileId, Number(req.params.id)), eq(contextProfileFiles.fileId, Number(req.params.fileId)))).run();
    return { ok: true };
  });

  // ── Files ──────────────────────────────────────────────────────────────────
  app.get('/api/files', async (req) => {
    const { q, classification, folderId, tag } = req.query;
    let rows = db.select().from(files).orderBy(desc(files.createdAt)).all();
    if (classification) rows = rows.filter((f) => f.classification === classification);
    if (folderId === 'none') rows = rows.filter((f) => f.folderId == null);
    else if (folderId) rows = rows.filter((f) => String(f.folderId) === String(folderId));
    if (tag) {
      rows = rows.filter((f) => parseJson(f.tags, []).includes(tag));
    }
    if (q) {
      const needle = `%${q}%`;
      rows = rows.filter((f) => f.name.includes(q) || f.originalName.includes(q) || f.tags.includes(q));
    }
    return rows;
  });
  app.post('/api/files', async (req) => {
    // multipart upload handled separately; this is for metadata placeholder
    return { error: 'Use multipart upload endpoint' };
  });
  app.get('/api/files/:id', async (req) => {
    const id = Number(req.params.id);
    const f = db.select().from(files).where(eq(files.id, id)).get();
    if (!f) return { error: 'Not found' };
    const versions = db.select().from(schema.fileVersions).where(eq(schema.fileVersions.fileId, id)).all();
    return { ...f, tags: parseJson(f.tags, []), versions };
  });
  app.get('/api/files/:id/download', async (req, reply) => {
    const f = db.select().from(files).where(eq(files.id, Number(req.params.id))).get();
    if (!f) return { error: 'Not found' };
    const full = f.storagePath.startsWith('/') ? f.storagePath : path.resolve(__dirname, '../../../data', f.storagePath);
    if (!fs.existsSync(full)) return { error: 'File missing on disk' };
    reply.header('Content-Disposition', `attachment; filename="${f.originalName}"`);
    reply.type(f.mimeType || 'application/octet-stream');
    return reply.send(fs.createReadStream(full));
  });
  app.get('/api/files/:id/preview', async (req) => {
    const f = db.select().from(files).where(eq(files.id, Number(req.params.id))).get();
    if (!f) return { error: 'Not found' };
    const full = f.storagePath.startsWith('/') ? f.storagePath : path.resolve(__dirname, '../../../data', f.storagePath);
    try {
      const text = await extractText(full, f.mimeType);
      return { name: f.name, mimeType: f.mimeType, text: text.slice(0, 20000), truncated: text.length > 20000 };
    } catch (err) {
      return { error: err.message };
    }
  });
  app.patch('/api/files/:id', async (req) => {
    const id = Number(req.params.id);
    const b = { ...req.body };
    if (b.tags) b.tags = JSON.stringify(b.tags);
    db.update(files).set({ ...b, updatedAt: now() }).where(eq(files.id, id)).run();
    audit('user', 'file.update', 'file', id, b);
    return db.select().from(files).where(eq(files.id, id)).get();
  });
  app.delete('/api/files/:id', async (req) => {
    const id = Number(req.params.id);
    const f = db.select().from(files).where(eq(files.id, id)).get();
    if (f) {
      const full = f.storagePath.startsWith('/') ? f.storagePath : path.resolve(__dirname, '../../../data', f.storagePath);
      if (fs.existsSync(full)) fs.unlinkSync(full);
      db.delete(files).where(eq(files.id, id)).run();
      audit('user', 'file.delete', 'file', id, { name: f.name });
    }
    return { ok: true };
  });
  app.post('/api/files/upload', async (req, reply) => {
    const data = await req.file();
    if (!data) return { error: 'No file uploaded' };
    const filename = `${Date.now()}-${crypto.randomUUID()}${path.extname(data.filename)}`;
    const dest = path.join(filesDir, filename);
    if (typeof data.pipe === 'function') {
      await pipeline(data, fs.createWriteStream(dest));
    } else if (data.file) {
      // Fastify v5 file object: write via its file stream
      await pipeline(data.file, fs.createWriteStream(dest));
    } else {
      // Fallback: some versions expose a buffer-like value
      fs.writeFileSync(dest, data);
    }
    const stat = fs.statSync(dest);
    const id = db.insert(files).values({
      name: data.filename,
      originalName: data.filename,
      mimeType: data.mimetype,
      sizeBytes: stat.size,
      storagePath: path.join('files', filename),
      classification: req.body?.classification || 'reference',
      tags: JSON.stringify(req.body?.tags ? (Array.isArray(req.body.tags) ? req.body.tags : [req.body.tags]) : []),
      version: 1,
      createdAt: now(),
      updatedAt: now(),
    }).run().lastInsertRowid;
    audit('user', 'file.upload', 'file', id, { name: data.filename, size: stat.size });
    return db.select().from(files).where(eq(files.id, Number(id))).get();
  });
  app.post('/api/files/:id/versions', async (req) => {
    const id = Number(req.params.id);
    const f = db.select().from(files).where(eq(files.id, id)).get();
    if (!f) return { error: 'Not found' };
    const data = await req.file();
    if (!data) return { error: 'No file uploaded' };
    const filename = `${Date.now()}-${crypto.randomUUID()}${path.extname(data.filename)}`;
    const dest = path.join(filesDir, filename);
    if (typeof data.pipe === 'function') {
      await pipeline(data, fs.createWriteStream(dest));
    } else if (data.file) {
      await pipeline(data.file, fs.createWriteStream(dest));
    } else {
      fs.writeFileSync(dest, data);
    }
    const stat = fs.statSync(dest);
    db.insert(schema.fileVersions).values({
      fileId: id,
      version: f.version + 1,
      storagePath: path.join('files', filename),
      sizeBytes: stat.size,
      createdAt: now(),
    }).run();
    db.update(files).set({ version: f.version + 1, storagePath: path.join('files', filename), originalName: data.filename, mimeType: data.mimetype, sizeBytes: stat.size, updatedAt: now() }).where(eq(files.id, id)).run();
    return db.select().from(files).where(eq(files.id, id)).get();
  });
  app.get('/api/folders', async () => db.select().from(folders).all());
  app.post('/api/folders', async (req) => {
    const id = db.insert(folders).values({ name: req.body.name, parentId: req.body.parentId ?? null, createdAt: now() }).run().lastInsertRowid;
    return db.select().from(folders).where(eq(folders.id, Number(id))).get();
  });
  app.patch('/api/folders/:id', async (req) => {
    db.update(folders).set({ ...req.body }).where(eq(folders.id, Number(req.params.id))).run();
    return db.select().from(folders).where(eq(folders.id, Number(req.params.id))).get();
  });
  app.delete('/api/folders/:id', async (req) => {
    db.delete(folders).where(eq(folders.id, Number(req.params.id))).run();
    return { ok: true };
  });

  // ── Tools ──────────────────────────────────────────────────────────────────
  app.get('/api/tools', async () => db.select().from(tools).all());
  app.post('/api/tools', async (req) => {
    const b = req.body;
    const id = db.insert(tools).values({ ...b, inputSchema: JSON.stringify(b.inputSchema || {}), createdAt: now() }).run().lastInsertRowid;
    return db.select().from(tools).where(eq(tools.id, Number(id))).get();
  });
  app.patch('/api/tools/:id', async (req) => {
    const id = Number(req.params.id);
    const b = { ...req.body };
    if (b.inputSchema) b.inputSchema = JSON.stringify(b.inputSchema);
    db.update(tools).set(b).where(eq(tools.id, id)).run();
    return db.select().from(tools).where(eq(tools.id, id)).get();
  });
  app.delete('/api/tools/:id', async (req) => {
    db.delete(tools).where(eq(tools.id, Number(req.params.id))).run();
    return { ok: true };
  });

  // ── Schedules & events ─────────────────────────────────────────────────────
  app.get('/api/schedules', async () => db.select().from(schedules).orderBy(desc(schedules.createdAt)).all());
  app.post('/api/schedules', async (req) => {
    const b = req.body;
    const id = db.insert(schedules).values({ ...b, enabled: b.enabled ? 1 : 0, createdAt: now() }).run().lastInsertRowid;
    audit('user', 'schedule.create', 'schedule', id, { name: b.name, cron: b.cron });
    return db.select().from(schedules).where(eq(schedules.id, Number(id))).get();
  });
  app.patch('/api/schedules/:id', async (req) => {
    const id = Number(req.params.id);
    const b = { ...req.body };
    if (b.enabled !== undefined) b.enabled = b.enabled ? 1 : 0;
    db.update(schedules).set(b).where(eq(schedules.id, id)).run();
    return db.select().from(schedules).where(eq(schedules.id, id)).get();
  });
  app.delete('/api/schedules/:id', async (req) => {
    db.delete(schedules).where(eq(schedules.id, Number(req.params.id))).run();
    return { ok: true };
  });
  app.post('/api/schedules/:id/run', async (req) => {
    const s = db.select().from(schedules).where(eq(schedules.id, Number(req.params.id))).get();
    if (!s) return { error: 'Not found' };
    try {
      const result = await executeAgent({ agentProfileId: s.agentProfileId, input: req.body?.input || { source: 'schedule' }, actor: 'scheduler' });
      db.update(schedules).set({ lastRunAt: now() }).where(eq(schedules.id, s.id)).run();
      return result;
    } catch (err) {
      return { error: err.message };
    }
  });
  app.get('/api/events', async () => db.select().from(events).orderBy(desc(events.createdAt)).all());
  app.post('/api/events', async (req) => {
    const { type, payload, source } = req.body;
    const id = createEvent(type, payload || {}, source || 'manual');
    audit('user', 'event.create', 'event', id, { type });
    return { id: Number(id), type };
  });
  app.post('/api/events/:id/process', async (req) => {
    const e = db.select().from(events).where(eq(events.id, Number(req.params.id))).get();
    if (!e) return { error: 'Not found' };
    const payload = parseJson(e.payload, {});
    const profileId = payload.agentProfileId;
    if (profileId) {
      try {
        const result = await executeAgent({ agentProfileId: Number(profileId), input: payload, actor: 'event' });
        db.update(events).set({ processed: 1 }).where(eq(events.id, e.id)).run();
        return { ok: true, result };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }
    return { ok: false, error: 'Event has no agentProfileId' };
  });

  // ── Executions & observability ─────────────────────────────────────────────
  app.get('/api/executions', async (req) => {
    const { limit = 50, status, agentProfileId } = req.query;
    let rows = await listExecutions(Number(limit));
    if (status) rows = rows.filter((e) => e.status === status);
    if (agentProfileId) rows = rows.filter((e) => String(e.agentProfileId) === String(agentProfileId));
    return rows.map((e) => ({ ...e, inputSummary: parseJson(e.inputSummary, {}), contextFileIds: parseJson(e.contextFileIds, []) }));
  });
  app.get('/api/executions/:id', async (req) => {
    return getExecution(Number(req.params.id));
  });
  app.get('/api/evaluations', async () => (await listEvaluations()).map((e) => ({ ...e, criteria: parseJson(e.criteria, []), scores: parseJson(e.scores, {}) })));
  app.post('/api/evaluations', async (req) => {
    const { executionId, criteria, scores, notes } = req.body;
    const id = createEvaluation(Number(executionId), criteria, scores, notes);
    audit('user', 'evaluation.create', 'evaluation', id, { executionId });
    return { id: Number(id) };
  });
  app.get('/api/audit', async (req) => {
    const { limit = 200, action, entityType } = req.query;
    let rows = await listAuditEvents(Number(limit));
    if (action) rows = rows.filter((e) => e.action === action);
    if (entityType) rows = rows.filter((e) => e.entityType === entityType);
    return rows.map((e) => ({ ...e, details: e.details ? JSON.parse(e.details) : null }));
  });

  // ── Experiments ────────────────────────────────────────────────────────────
  app.get('/api/experiments', async () => db.select().from(experiments).orderBy(desc(experiments.createdAt)).all());
  app.post('/api/experiments', async (req) => {
    const b = req.body;
    const id = db.insert(experiments).values({ ...b, variantConfig: JSON.stringify(b.variantConfig || {}), createdAt: now() }).run().lastInsertRowid;
    audit('user', 'experiment.create', 'experiment', id, { name: b.name });
    return db.select().from(experiments).where(eq(experiments.id, Number(id))).get();
  });
  app.delete('/api/experiments/:id', async (req) => {
    db.delete(experiments).where(eq(experiments.id, Number(req.params.id))).run();
    audit('user', 'experiment.delete', 'experiment', req.params.id);
    return { ok: true };
  });

  // ── Settings ───────────────────────────────────────────────────────────────
  app.get('/api/settings', async () => {
    const rows = db.select().from(appSettings).all();
    const out = {};
    rows.forEach((r) => { out[r.key] = parseJson(r.value, null); });
    return out;
  });
  app.patch('/api/settings', async (req) => {
    for (const [key, value] of Object.entries(req.body)) {
      const existing = db.select().from(appSettings).where(eq(appSettings.key, key)).get();
      if (existing) db.update(appSettings).set({ value: JSON.stringify(value), updatedAt: now() }).where(eq(appSettings.key, key)).run();
      else db.insert(appSettings).values({ key, value: JSON.stringify(value), updatedAt: now() }).run();
    }
    audit('user', 'settings.update', 'settings', null, req.body);
    return { ok: true };
  });

  // ── Outputs ────────────────────────────────────────────────────────────────
  app.get('/api/executions/:id/outputs', async (req) => {
    return db.select().from(outputs).where(eq(outputs.executionId, Number(req.params.id))).all();
  });
}

import { pipeline } from 'node:stream/promises';
import * as schema from '../db/schema.js';