import { db } from '../db/client.js';
import { imports, suppliers, approvals, executions, executionEvents, auditEvents, agentProfiles, modelConfigs, modelProviders, promptVersions, contextProfiles, contextProfileFiles, files, tools, schedules, events, evaluations } from '../db/schema.js';
import { desc, eq, inArray, like, and, or } from 'drizzle-orm';
import { chatCompletion, estimateTokens } from './aiProvider.js';
import { extractText } from './documents.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const now = () => new Date().toISOString();

async function logEvent(executionId, level, message, data = null) {
  db.insert(executionEvents).values({ executionId, level, message, data: data ? JSON.stringify(data) : null, createdAt: now() }).run();
}

async function audit(actor, action, entityType, entityId, details = null) {
  db.insert(auditEvents).values({ actor, action, entityType, entityId: entityId != null ? String(entityId) : null, details: details ? JSON.stringify(details) : null, createdAt: now() }).run();
}

function parseJson(s, fallback) {
  try { return JSON.parse(s); } catch { return fallback; }
}

export async function getAgentProfile(id) {
  return db.select().from(agentProfiles).where(eq(agentProfiles.id, id)).get() ?? null;
}

export async function getContextFiles(contextProfileId) {
  if (!contextProfileId) return [];
  const rows = db.select().from(contextProfileFiles).where(eq(contextProfileFiles.contextProfileId, contextProfileId)).all();
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.fileId);
  return db.select().from(files).where(inArray(files.id, ids)).all();
}

export async function loadExecutionContext(execution) {
  const profile = getAgentProfile(execution.agentProfileId);
  const version = execution.promptVersionId ? db.select().from(promptVersions).where(eq(promptVersions.id, execution.promptVersionId)).get() : null;
  const config = execution.modelConfigId ? db.select().from(modelConfigs).where(eq(modelConfigs.id, execution.modelConfigId)).get() : null;
  const provider = execution.providerId ? db.select().from(modelProviders).where(eq(modelProviders.id, execution.providerId)).get() : null;
  const ctxProfile = profile?.contextProfileId ? db.select().from(contextProfiles).where(eq(contextProfiles.id, profile.contextProfileId)).get() : null;
  const ctxFiles = await getContextFiles(profile?.contextProfileId);
  return { profile, version, config, provider, ctxProfile, ctxFiles };
}

export function buildMessages({ version, input, ctxProfile, ctxFiles, documentTexts }) {
  const systemParts = [];
  if (version?.systemInstructions) systemParts.push(version.systemInstructions);
  if (ctxProfile?.businessInstructions) systemParts.push(`Business context:\n${ctxProfile.businessInstructions}`);
  if (ctxProfile?.operationalRules) systemParts.push(`Operational rules:\n${ctxProfile.operationalRules}`);
  if (ctxProfile?.documentDefinitions) systemParts.push(`Document definitions:\n${ctxProfile.documentDefinitions}`);
  const system = systemParts.join('\n\n') || 'You are a helpful assistant.';

  const userParts = [];
  if (version?.developerInstructions) userParts.push(`Developer instructions:\n${version.developerInstructions}`);
  const template = version?.userTemplate || '{{input}}';
  let rendered = template
    .replace(/\{\{input\}\}/g, input ?? '')
    .replace(/\{\{reference\}\}/g, input?.reference ?? '')
    .replace(/\{\{documents\}\}/g, documentTexts.join('\n\n') || '')
    .replace(/\{\{suppliers\}\}/g, documentTexts.join('\n\n'));
  if (input?.task) rendered += `\n\nTask: ${input.task}`;
  userParts.push(rendered);
  if (version?.outputFormat) userParts.push(`Output format:\n${version.outputFormat}`);
  if (version?.constraints) userParts.push(`Constraints:\n${version.constraints}`);
  if (version?.acceptanceCriteria) userParts.push(`Acceptance criteria:\n${version.acceptanceCriteria}`);

  const examples = parseJson(version?.fewShotExamples, []);
  if (Array.isArray(examples) && examples.length > 0) {
    userParts.push(`Examples:\n${examples.map((e) => `- ${JSON.stringify(e)}`).join('\n')}`);
  }

  return [
    { role: 'system', content: system },
    { role: 'user', content: userParts.join('\n\n') },
  ];
}

export async function executeAgent({ agentProfileId, input = {}, promptVersionId, modelConfigId, providerId, contextFileIds = [], experimentVariant = null, actor = 'user' }) {
  const profile = await getAgentProfile(agentProfileId);
  if (!profile) throw new Error('Agent profile not found');

  const versionId = promptVersionId || profile.promptVersionId;
  const version = versionId ? db.select().from(promptVersions).where(eq(promptVersions.id, versionId)).get() : null;
  const config = modelConfigId ? db.select().from(modelConfigs).where(eq(modelConfigs.id, modelConfigId)).get() : (profile.modelConfigId ? db.select().from(modelConfigs).where(eq(modelConfigs.id, profile.modelConfigId)).get() : null);
  const provider = providerId ? db.select().from(modelProviders).where(eq(modelProviders.id, providerId)).get() : (config ? db.select().from(modelProviders).where(eq(modelProviders.id, config.providerId)).get() : null);

  if (!version) throw new Error('Prompt version not found');
  if (!config) throw new Error('Model config not found');
  if (!provider) throw new Error('Model provider not found');

  let ctxFiles = [];
  if (contextFileIds.length > 0) {
    ctxFiles = db.select().from(files).where(inArray(files.id, contextFileIds)).all();
  } else if (profile.contextProfileId) {
    ctxFiles = await getContextFiles(profile.contextProfileId);
  }

  const documentTexts = [];
  for (const f of ctxFiles) {
    try {
      const fullPath = f.storagePath.startsWith('/') ? f.storagePath : path.resolve(__dirname, '../../../data', f.storagePath);
      const text = await extractText(fullPath, f.mimeType);
      documentTexts.push(`### ${f.name}\n${text.slice(0, 12000)}`);
    } catch (err) {
      documentTexts.push(`### ${f.name}\n[error: ${err.message}]`);
    }
  }

  const messages = buildMessages({ version, input, ctxProfile: null, ctxFiles, documentTexts });

  const exec = db.insert(executions).values({
    agentProfileId: profile.id,
    promptId: version.promptId,
    promptVersionId: version.id,
    modelConfigId: config.id,
    providerId: provider.id,
    model: config.model,
    status: 'running',
    inputSummary: JSON.stringify({ ...input, contextFileNames: ctxFiles.map((f) => f.name) }),
    contextFileIds: JSON.stringify(ctxFiles.map((f) => f.id)),
    tokenEstimate: estimateTokens(messages.map((m) => m.content).join('\n')),
    createdAt: now(),
  }).run().lastInsertRowid;

  const executionId = Number(exec);
  await logEvent(executionId, 'info', 'Execution started', { model: config.model, promptVersion: version.version, contextFiles: ctxFiles.map((f) => f.name) });
  await audit(actor, 'execution.started', 'execution', executionId, { agentProfileId: profile.id });

  const started = Date.now();
  try {
    let result;
    const messagesToSend = experimentVariant?.systemPrompt
      ? [{ role: 'system', content: experimentVariant.systemPrompt }, ...messages.slice(1)]
      : messages;

    if (!provider.apiKey) {
      // Simulation fallback: produce a clearly-labelled response when no provider key is configured.
      const simulated = buildSimulatedResult({ profile, version, input, ctxFiles, documentTexts, messagesToSend });
      result = { text: simulated.text, usage: null, raw: null, simulated: true };
      await logEvent(executionId, 'warn', 'Provider API key not configured; used simulation fallback', { model: config.model });
    } else {
      result = await chatCompletion({
        provider,
        model: config.model,
        messages: messagesToSend,
        temperature: config.temperature,
        maxOutputTokens: config.maxOutputTokens,
        topP: config.topP,
        timeoutMs: config.timeoutMs,
        retryCount: config.retryCount,
      });
    }

    // Handle tool calls if the provider supports them
    let finalText = result.text;
    let toolTraces = [];
    if (!result.simulated && result.raw?.choices?.[0]?.message?.tool_calls?.length) {
      // Simple tool loop: execute tools and append results
      const toolDefs = db.select().from(tools).where(eq(tools.enabled, 1)).all();
      const toolMap = Object.fromEntries(toolDefs.map((t) => [t.name, t]));
      const toolMessages = [...messagesToSend];
      let assistantMsg = result.raw.choices[0].message;
      for (const tc of assistantMsg.tool_calls ?? []) {
        const name = tc.function.name;
        let args = {};
        try { args = JSON.parse(tc.function.arguments || '{}'); } catch {}
        const output = await runTool(name, args, input);
        toolMessages.push({ role: 'assistant', content: '', tool_calls: [tc] });
        toolMessages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(output) });
        toolTraces.push({ name, args, output });
      }
      const followUp = await chatCompletion({
        provider,
        model: config.model,
        messages: toolMessages,
        temperature: config.temperature,
        maxOutputTokens: config.maxOutputTokens,
        topP: config.topP,
        timeoutMs: config.timeoutMs,
        retryCount: 0,
      });
      finalText = followUp.text;
    }

    const latency = Date.now() - started;
    db.update(executions).set({
      status: 'succeeded',
      outputText: finalText,
      outputJson: parseJson(finalText, null) && isJson(finalText) ? finalText : null,
      latencyMs: latency,
      completedAt: now(),
      errorCode: null,
      errorMessage: null,
    }).where(eq(executions.id, executionId)).run();

    await logEvent(executionId, 'info', 'Execution completed', { latencyMs: latency, toolCalls: toolTraces.length });
    await audit(actor, 'execution.completed', 'execution', executionId, { latencyMs: latency, model: config.model });
    return { id: executionId, status: 'succeeded', output: finalText, latencyMs: latency, toolTraces };
  } catch (err) {
    const latency = Date.now() - started;
    db.update(executions).set({
      status: 'failed',
      errorCode: err.code || 'AI_ERROR',
      errorMessage: err.message,
      latencyMs: latency,
      completedAt: now(),
    }).where(eq(executions.id, executionId)).run();

    await logEvent(executionId, 'error', 'Execution failed', { message: err.message });
    await audit(actor, 'execution.failed', 'execution', executionId, { message: err.message });
    throw err;
  }
}

function isJson(str) {
  try { JSON.parse(str); return true; } catch { return false; }
}

function buildSimulatedResult({ profile, version, input, ctxFiles, documentTexts }) {
  const docs = documentTexts.length ? documentTexts.join('\n\n') : '(no documents attached)';
  const ref = input?.reference || input?.task || 'this request';
  const text = `SIMULATED RESPONSE (no provider API key configured)\n\nAgent: ${profile.name}\nPrompt: ${version?.userTemplate ? 'using supplied template' : 'default template'}\nInput reference: ${ref}\n\nDocuments provided:\n${docs.slice(0, 2000)}\n\nRecommended action:\nReview the referenced import ${ref}, verify documentation completeness, and escalate any customs or weight discrepancy to a human approver before further movement. This output is generated by the platform's simulation fallback and is not from a live model.`;

  // Also try to return JSON-ish structure when the prompt asks for JSON.
  if (/json/i.test(version?.outputFormat || '')) {
    const obj = {
      status: 'simulated',
      reference: ref,
      missingDocuments: ['Certificate of origin'],
      risks: ['Documentation gap', 'Potential customs delay'],
      summary: 'Simulation fallback: documents reviewed, action recommended.',
    };
    return { text: JSON.stringify(obj, null, 2), simulated: true };
  }
  return { text, simulated: true };
}

async function runTool(name, args, input) {
  switch (name) {
    case 'search_imports': {
      const conditions = [];
      if (args.query) conditions.push(or(like(imports.reference, `%${args.query}%`), like(imports.goodsDescription, `%${args.query}%`)));
      if (args.status) conditions.push(eq(imports.status, args.status));
      const rows = db.select().from(imports).where(conditions.length ? and(...conditions) : undefined).limit(50).all();
      return rows.map((r) => ({ id: r.id, reference: r.reference, status: r.status, goodsDescription: r.goodsDescription, declaredValueCents: r.declaredValueCents, issue: r.issue }));
    }
    case 'get_import': {
      const row = args.id ? db.select().from(imports).where(eq(imports.id, args.id)).get() : args.reference ? db.select().from(imports).where(eq(imports.reference, args.reference)).get() : null;
      if (!row) return { error: 'Import not found' };
      const supplier = row.supplierId ? db.select().from(suppliers).where(eq(suppliers.id, row.supplierId)).get() : null;
      return { ...row, supplier };
    }
    case 'list_suppliers': {
      return db.select().from(suppliers).all().map((s) => ({ id: s.id, name: s.name, country: s.country, rating: s.rating, leadTimeDays: s.leadTimeDays }));
    }
    case 'calculate_landed_cost': {
      const value = args.valueCents ?? 0;
      const freight = args.freightCents ?? 0;
      const insurance = args.insuranceCents ?? 0;
      const dutyRate = args.dutyRate ?? 0;
      const duty = Math.round(value * dutyRate);
      const total = value + freight + insurance + duty;
      return { goodsValueCents: value, freightCents: freight, insuranceCents: insurance, dutyCents: duty, landedCostCents: total, landedCost: (total / 100).toFixed(2) };
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

export async function listExecutions(limit = 50) {
  return db.select().from(executions).orderBy(desc(executions.createdAt)).limit(limit).all();
}

export async function getExecution(id) {
  const exec = db.select().from(executions).where(eq(executions.id, id)).get();
  if (!exec) return null;
  const events = db.select().from(executionEvents).where(eq(executionEvents.executionId, id)).all();
  const evts = events.map((e) => ({ ...e, data: e.data ? JSON.parse(e.data) : null }));
  return { ...exec, events: evts };
}

export async function createEvaluation(executionId, criteria, scores, notes) {
  const allCriteria = criteria && criteria.length ? criteria : ['Accuracy', 'Completeness', 'Compliance', 'Actionability'];
  const scoreValues = Object.values(scores || {}).filter((v) => typeof v === 'number');
  const overall = scoreValues.length ? scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length : null;
  return db.insert(evaluations).values({
    executionId,
    criteria: JSON.stringify(allCriteria),
    scores: JSON.stringify(scores || {}),
    overallScore: overall,
    notes: notes || null,
    createdAt: now(),
  }).run().lastInsertRowid;
}

export async function listEvaluations() {
  return db.select().from(evaluations).orderBy(desc(evaluations.createdAt)).all();
}

export async function listAuditEvents(limit = 200) {
  return db.select().from(auditEvents).orderBy(desc(auditEvents.createdAt)).limit(limit).all();
}

export async function createEvent(type, payload, source = 'manual') {
  return db.insert(events).values({ type, payload: JSON.stringify(payload), source, createdAt: now() }).run().lastInsertRowid;
}

export async function listSchedules() {
  return db.select().from(schedules).orderBy(desc(schedules.createdAt)).all();
}