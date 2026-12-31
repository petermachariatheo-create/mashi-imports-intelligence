import { sqliteTable, integer, real, text, primaryKey } from 'drizzle-orm/sqlite-core';

// ─── Business reference data ────────────────────────────────────────────────
export const suppliers = sqliteTable('suppliers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  country: text('country').notNull(),
  rating: real('rating').notNull().default(0),
  leadTimeDays: integer('lead_time_days').notNull().default(0),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
});

export const imports = sqliteTable('imports', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  reference: text('reference').notNull().unique(),
  supplierId: integer('supplier_id').references(() => suppliers.id),
  status: text('status').notNull().default('draft'),
  origin: text('origin').notNull(),
  destination: text('destination').notNull(),
  incoterm: text('incoterm').notNull().default('FOB'),
  goodsDescription: text('goods_description').notNull(),
  declaredValueCents: integer('declared_value_cents').notNull().default(0),
  currency: text('currency').notNull().default('USD'),
  weightKg: real('weight_kg').notNull().default(0),
  etd: text('etd'),
  eta: text('eta'),
  issue: text('issue'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const approvals = sqliteTable('approvals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  importId: integer('import_id').references(() => imports.id),
  title: text('title').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending'),
  createdAt: text('created_at').notNull(),
  decidedAt: text('decided_at'),
  decidedBy: text('decided_by'),
});

// ─── Files ──────────────────────────────────────────────────────────────────
export const folders = sqliteTable('folders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  parentId: integer('parent_id').references(() => folders.id),
  createdAt: text('created_at').notNull(),
});

export const files = sqliteTable('files', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  originalName: text('original_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storagePath: text('storage_path').notNull(),
  folderId: integer('folder_id').references(() => folders.id),
  classification: text('classification').notNull().default('reference'),
  tags: text('tags').notNull().default('[]'),
  version: integer('version').notNull().default(1),
  checksum: text('checksum'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const fileVersions = sqliteTable('file_versions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fileId: integer('file_id').references(() => files.id, { onDelete: 'cascade' }).notNull(),
  version: integer('version').notNull(),
  storagePath: text('storage_path').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  createdAt: text('created_at').notNull(),
});

// ─── Agent configuration ────────────────────────────────────────────────────
export const prompts = sqliteTable('prompts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const promptVersions = sqliteTable('prompt_versions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  promptId: integer('prompt_id').references(() => prompts.id, { onDelete: 'cascade' }).notNull(),
  version: integer('version').notNull(),
  systemInstructions: text('system_instructions').notNull().default(''),
  developerInstructions: text('developer_instructions').notNull().default(''),
  userTemplate: text('user_template').notNull().default(''),
  fewShotExamples: text('few_shot_examples').notNull().default('[]'),
  outputFormat: text('output_format').notNull().default(''),
  constraints: text('constraints').notNull().default(''),
  acceptanceCriteria: text('acceptance_criteria').notNull().default(''),
  status: text('status').notNull().default('draft'),
  note: text('note'),
  createdAt: text('created_at').notNull(),
  createdBy: text('created_by').notNull().default('user'),
});

export const modelProviders = sqliteTable('model_providers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  providerType: text('provider_type').notNull().default('openai_compatible'),
  baseUrl: text('base_url').notNull(),
  apiKey: text('api_key').notNull().default(''),
  defaultModel: text('default_model'),
  isActive: integer('is_active').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const modelConfigs = sqliteTable('model_configs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  providerId: integer('provider_id').references(() => modelProviders.id, { onDelete: 'cascade' }).notNull(),
  name: text('name').notNull(),
  model: text('model').notNull(),
  temperature: real('temperature').notNull().default(0.2),
  maxOutputTokens: integer('max_output_tokens').notNull().default(2000),
  topP: real('top_p').notNull().default(1),
  timeoutMs: integer('timeout_ms').notNull().default(60000),
  retryCount: integer('retry_count').notNull().default(2),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const contextProfiles = sqliteTable('context_profiles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  description: text('description'),
  businessInstructions: text('business_instructions').notNull().default(''),
  operationalRules: text('operational_rules').notNull().default(''),
  documentDefinitions: text('document_definitions').notNull().default(''),
  evaluationCriteria: text('evaluation_criteria').notNull().default(''),
  examples: text('examples').notNull().default('[]'),
  status: text('status').notNull().default('active'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const contextProfileFiles = sqliteTable('context_profile_files', {
  contextProfileId: integer('context_profile_id').references(() => contextProfiles.id, { onDelete: 'cascade' }).notNull(),
  fileId: integer('file_id').references(() => files.id, { onDelete: 'cascade' }).notNull(),
  addedAt: text('added_at').notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.contextProfileId, t.fileId] }),
}));

export const agentProfiles = sqliteTable('agent_profiles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  purpose: text('purpose').notNull(),
  responsibilities: text('responsibilities').notNull().default(''),
  promptId: integer('prompt_id').references(() => prompts.id),
  promptVersionId: integer('prompt_version_id').references(() => promptVersions.id),
  modelConfigId: integer('model_config_id').references(() => modelConfigs.id),
  contextProfileId: integer('context_profile_id').references(() => contextProfiles.id),
  toolIds: text('tool_ids').notNull().default('[]'),
  enabled: integer('enabled').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ─── Tools & executions ─────────────────────────────────────────────────────
export const tools = sqliteTable('tools', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique(),
  description: text('description').notNull(),
  category: text('category').notNull().default('utility'),
  inputSchema: text('input_schema').notNull().default('{}'),
  enabled: integer('enabled').notNull().default(1),
  createdAt: text('created_at').notNull(),
});

export const executions = sqliteTable('executions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  agentProfileId: integer('agent_profile_id').references(() => agentProfiles.id),
  promptId: integer('prompt_id').references(() => prompts.id),
  promptVersionId: integer('prompt_version_id').references(() => promptVersions.id),
  modelConfigId: integer('model_config_id').references(() => modelConfigs.id),
  providerId: integer('provider_id').references(() => modelProviders.id),
  model: text('model').notNull(),
  status: text('status').notNull().default('queued'),
  inputSummary: text('input_summary').notNull().default('{}'),
  outputText: text('output_text'),
  outputJson: text('output_json'),
  contextFileIds: text('context_file_ids').notNull().default('[]'),
  tokenEstimate: integer('token_estimate'),
  latencyMs: integer('latency_ms'),
  errorCode: text('error_code'),
  errorMessage: text('error_message'),
  createdAt: text('created_at').notNull(),
  completedAt: text('completed_at'),
});

export const executionEvents = sqliteTable('execution_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  executionId: integer('execution_id').references(() => executions.id, { onDelete: 'cascade' }).notNull(),
  level: text('level').notNull().default('info'),
  message: text('message').notNull(),
  data: text('data'),
  createdAt: text('created_at').notNull(),
});

export const auditEvents = sqliteTable('audit_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  actor: text('actor').notNull().default('system'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: text('details'),
  createdAt: text('created_at').notNull(),
});

export const evaluations = sqliteTable('evaluations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  executionId: integer('execution_id').references(() => executions.id, { onDelete: 'cascade' }).notNull(),
  criteria: text('criteria').notNull().default('[]'),
  scores: text('scores').notNull().default('{}'),
  overallScore: real('overall_score'),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
});

export const schedules = sqliteTable('schedules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  agentProfileId: integer('agent_profile_id').references(() => agentProfiles.id),
  name: text('name').notNull(),
  cron: text('cron').notNull(),
  enabled: integer('enabled').notNull().default(1),
  lastRunAt: text('last_run_at'),
  nextRunAt: text('next_run_at'),
  createdAt: text('created_at').notNull(),
});

export const events = sqliteTable('events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  type: text('type').notNull(),
  payload: text('payload').notNull().default('{}'),
  source: text('source').notNull().default('manual'),
  processed: integer('processed').notNull().default(0),
  createdAt: text('created_at').notNull(),
});

export const outputs = sqliteTable('outputs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  executionId: integer('execution_id').references(() => executions.id, { onDelete: 'cascade' }).notNull(),
  name: text('name').notNull(),
  contentType: text('content_type').notNull(),
  body: text('body').notNull(),
  createdAt: text('created_at').notNull(),
});

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const experiments = sqliteTable('experiments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  description: text('description'),
  basePromptVersionId: integer('base_prompt_version_id').references(() => promptVersions.id),
  variantConfig: text('variant_config').notNull().default('{}'),
  status: text('status').notNull().default('running'),
  createdAt: text('created_at').notNull(),
});