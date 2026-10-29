// Keep the public integration request contract tied to the running FastAPI app.
// Only the supported backend metadata endpoint is published. The app's internal
// staff, billing, operator and widget transport endpoints are not a public API.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const endpoint = '/integrations/v1/customers/{external_id}/metadata';
const sourceUrl = process.env.DESKHOOT_OPENAPI_URL || 'http://localhost:5090/api/openapi.json';
const destination = fileURLToPath(new URL('../api-reference/openapi.json', import.meta.url));
const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(15000) });
if (!response.ok) throw new Error(`OpenAPI source returned HTTP ${response.status}`);
const source = await response.json();
const operation = structuredClone(source.paths?.[endpoint]?.patch);
if (!operation) throw new Error(`Missing supported operation: PATCH ${endpoint}`);

const schemas = {};
function collectRefs(value) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.$ref === 'string') {
    const prefix = '#/components/schemas/';
    if (!value.$ref.startsWith(prefix)) throw new Error(`Unexpected reference: ${value.$ref}`);
    const name = value.$ref.slice(prefix.length);
    if (!schemas[name]) {
      const schema = source.components?.schemas?.[name];
      if (!schema) throw new Error(`Missing schema: ${name}`);
      schemas[name] = structuredClone(schema);
      collectRefs(schema);
    }
  }
  Object.values(value).forEach(collectRefs);
}
collectRefs(operation.requestBody);

// FastAPI cannot infer these custom headers/auth or the untyped response. These
// annotations come from api/widget.py, domains/metadata.py and core/main errors.
operation.tags = ['Customer context'];
operation.summary = 'Update trusted customer context';
operation.description = 'Update trusted customer and/or active support-session metadata from your backend. The customer must already exist in this project after verified identification. Each supplied scope requires its matching write permission. Patches use independent trusted-namespace versions; browser-reported versions do not apply. Both scopes are committed atomically. This endpoint does not create customers, read metadata, or send messages.';
operation.security = [{ integrationKey: [] }];
operation.parameters[0].description = 'Your server-owned external customer ID, matching the verified proof subject. Use a stable ID without slashes; percent-encoding a slash cannot make it match this route.';
operation.parameters[0].example = 'customer_1042';
operation.parameters.push({ name: 'X-DeskHoot-Project', in: 'header', required: true, description: 'The public widget project ID. It must belong to the same project as the integration key.', schema: { type: 'string' } });
operation.requestBody.content['application/json'].examples = {
  customer: { summary: 'Customer context', value: { customer: { set: { plan: 'pro', locale: 'en' }, expected_version: 0 } } },
  session: { summary: 'Active issue context', value: { session_id: '00000000-0000-4000-8000-000000000001', session: { set: { order_reference: 'ORD-1042' }, expected_version: 0 } } }
};

schemas.ContextInput.description = 'Supply customer and/or session patches. session_id is required for a session patch and must be the current active session of this customer. Unknown fields are rejected.';
schemas.ContextInput.properties.session_id.description = 'The customer’s current active support-session UUID; required when writing session context.';
schemas.MetadataPatch.description = 'A top-level patch. Null is a value; remove deletes a key. A key cannot appear in both set and remove. The merged document is limited to 16 KB, 100 keys, nesting depth 5, arrays of 100 items, strings of 4096 characters, and keys of 1–64 characters. Reserved ownership/security keys are rejected.';
schemas.MetadataPatch.properties.expected_version.description = 'The current trusted version for this scope; 0 before its first trusted write. Successful writes increment it by one. A stale version returns metadata_version_conflict. Defaults to 0; provide it explicitly for subsequent writes.';
schemas.MetadataPatch.properties.set.description = 'Top-level keys to add or replace. Nested objects replace the value of that key rather than deep-merging.';
schemas.MetadataPatch.properties.remove.description = 'Top-level keys to delete.';
schemas.MetadataScopeResult = {
  type: 'object', required: ['version', 'data', 'provenance'], properties: {
    version: { type: 'integer', minimum: 1, description: 'The new trusted version. Save it for your next write.' },
    data: { type: 'object', additionalProperties: true, description: 'The resulting trusted metadata document.' },
    provenance: { type: 'object', additionalProperties: { type: 'object', properties: { source: { type: 'string', const: 'backend' }, updated_at: { type: 'string', format: 'date-time' } } }, description: 'Source and update time for each remaining metadata key.' }
  }
};
schemas.MetadataResult = { type: 'object', properties: { customer: { $ref: '#/components/schemas/MetadataScopeResult' }, session: { $ref: '#/components/schemas/MetadataScopeResult' } }, description: 'Only patched scopes are returned. Customer and session versions are independent.' };
schemas.ApiError = { type: 'object', required: ['error'], properties: { error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string' }, message: { type: 'string' }, request_id: { type: ['string', 'null'] }, field_errors: { type: 'object', additionalProperties: { type: 'string' } } } } } };
const jsonSchema = name => ({ 'application/json': { schema: { $ref: `#/components/schemas/${name}` } } });
operation.responses = {
  '200': { description: 'Trusted metadata updated.', content: jsonSchema('MetadataResult') },
  '401': { description: 'Missing or invalid integration credentials.', content: jsonSchema('ApiError') },
  '402': { description: 'A usable project subscription is required.', content: jsonSchema('ApiError') },
  '403': { description: 'The integration key lacks the requested metadata scope.', content: jsonSchema('ApiError') },
  '404': { description: 'Customer or active session not found in this project.', content: jsonSchema('ApiError') },
  '409': { description: 'Metadata version conflict or resolved session.', content: jsonSchema('ApiError') },
  '422': { description: 'Invalid patch fields or exceeded metadata limits.', content: jsonSchema('ApiError') },
  '429': { description: 'Rate limit exceeded: 120 requests per minute per integration key.', headers: { 'Retry-After': { description: 'Delay in seconds; the current API returns 300.', schema: { type: 'integer', example: 300 } } }, content: jsonSchema('ApiError') },
  '503': { description: 'A required service is unavailable.', content: jsonSchema('ApiError') }
};
const customerResponseExample = {
  customer: {
    version: 1,
    data: { plan: 'pro', locale: 'en' },
    provenance: {
      plan: { source: 'backend', updated_at: '2026-10-06T12:00:00Z' },
      locale: { source: 'backend', updated_at: '2026-10-06T12:00:00Z' }
    }
  }
};
operation.responses['200'].content['application/json'].examples = {
  customer: { summary: 'First trusted customer write', value: customerResponseExample }
};
const document = {
  openapi: '3.1.0',
  info: { title: 'DeskHoot backend integrations', version: '1.0.0', description: 'The supported server-to-server metadata integration. Use the Browser SDK for widget identity and lifecycle. The request schema is synchronized from FastAPI; explicit authentication, response and error annotations are verified against the implementation.' },
  // No invented production hostname. Mintlify renders this as a reference with
  // copyable examples; the integrator supplies their reachable API origin.
  paths: { [endpoint]: { patch: operation } },
  components: { securitySchemes: { integrationKey: { type: 'http', scheme: 'bearer', description: 'A project-scoped backend integration key. Never use a signing key here.' } }, schemas }
};
const output = JSON.stringify(document, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (await readFile(destination, 'utf8') !== output) throw new Error('Public API schema has drifted. Run npm run sync:api and review the diff.');
  console.log('Public request contract matches the running API.');
} else {
  await writeFile(destination, output);
  console.log('Updated the public backend integration schema (1 endpoint).');
}
