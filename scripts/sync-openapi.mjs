// Keep the public integration request contract tied to the running FastAPI app.
// Only the supported backend customer endpoints are published. The app's internal
// staff, billing, operator and widget transport endpoints are not a public API.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const endpoint = '/integrations/v1/customers/{external_id}/metadata';
const customerEndpoint = '/integrations/v1/customers/{external_id}';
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
operation.description = 'Update trusted customer and/or active support-session metadata from your backend. The customer must already exist in this project. Each supplied scope requires its matching write permission. Patches use independent trusted-namespace versions; browser-reported versions do not apply. Both scopes are committed atomically. This endpoint does not create customers, read metadata, or send messages.';
operation.security = [{ integrationKey: [] }];
operation.parameters[0].description = 'Your own user ID for this customer, the same one you send when signing them in. Use a stable ID without slashes; percent-encoding a slash cannot make it match this route.';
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

// The customer details are parsed by hand in domains/customer_profile.py so one bad field can be
// dropped and reported, so FastAPI only sees an open object. These fields are copied from there.
const customerParameters = () => [
  { name: 'external_id', in: 'path', required: true, description: 'Your own user ID for this customer, the same one you send when signing them in. Use a stable ID without slashes; percent-encoding a slash cannot make it match this route.', schema: { type: 'string', minLength: 1, maxLength: 256 }, example: 'customer_1042' },
  { name: 'X-DeskHoot-Project', in: 'header', required: true, description: 'The public widget project ID. It must belong to the same project as the integration key.', schema: { type: 'string' } }
];
const nullableText = (maxLength, description) => ({ type: ['string', 'null'], maxLength, description });
schemas.CustomerDetails = {
  type: 'object',
  description: 'Every field is optional. A field you leave out keeps its value and null clears it. Any other field becomes trusted customer metadata, up to 50 fields, with keys of up to 40 letters, numbers, or underscores and values of up to 1 KB. The whole body can be up to 16 KB.',
  additionalProperties: true,
  properties: {
    id: { type: ['string', 'integer'], description: 'Optional. If sent, it must match the ID in the URL.' },
    name: nullableText(100, 'The name your team sees.'),
    email: { type: ['string', 'null'], format: 'email', description: 'A new address starts unverified unless email_verified is true.' },
    email_verified: { type: 'boolean', description: 'Whether you have confirmed the customer owns this address.' },
    phone: nullableText(40, 'Phone number.'),
    avatar: { type: ['string', 'null'], format: 'uri', maxLength: 2048, description: 'An https image URL.' },
    billing_id: nullableText(256, 'Their ID in your payment provider. Shows your user ID if not set. stripe_customer_id also works.'),
    plan: nullableText(100, 'Any plan name you use.'),
    company: { type: ['object', 'null'], properties: { id: nullableText(256, 'Your ID for the company.'), name: nullableText(256, 'Company name.') }, additionalProperties: false, description: 'The company they belong to.' },
    signed_up_at: { type: ['string', 'integer', 'null'], description: 'An ISO 8601 date or Unix timestamp.' },
    locale: nullableText(35, 'A language tag like en-GB.'),
    timezone: nullableText(64, 'A time zone like Asia/Kolkata.')
  }
};
schemas.CustomerSaved = {
  type: 'object',
  required: ['id', 'ignored'],
  properties: {
    id: { type: 'string', description: 'The customer ID you sent.' },
    ignored: { type: 'array', description: 'Fields that were dropped. Everything else was saved.', items: { type: 'object', required: ['key', 'reason'], properties: { key: { type: 'string' }, reason: { type: 'string' } } } }
  }
};
schemas.CustomerDeletion = {
  type: 'object',
  required: ['status', 'recovery_days'],
  properties: {
    status: { type: 'string', const: 'deletion_scheduled' },
    recovery_days: { type: 'integer', description: 'Days the project owner can restore this customer before they are erased.' }
  }
};
const rateLimited = perMinute => ({ description: `Rate limit exceeded: ${perMinute} requests per minute per integration key.`, headers: { 'Retry-After': { description: 'Delay in seconds; the current API returns 300.', schema: { type: 'integer', example: 300 } } }, content: jsonSchema('ApiError') });
const unauthorized = { description: 'Missing or invalid integration credentials.', content: jsonSchema('ApiError') };
const unavailable = { description: 'A required service is unavailable.', content: jsonSchema('ApiError') };

const saveOperation = source.paths?.[customerEndpoint]?.put;
if (!saveOperation) throw new Error(`Missing supported operation: PUT ${customerEndpoint}`);
const saveCustomer = {
  operationId: saveOperation.operationId,
  tags: ['Customers'],
  summary: 'Create or update a customer',
  description: 'Create a customer or update their details from your backend. Requires the customers:write scope. Takes the same fields as the signed user. A field that cannot be used is dropped and listed under ignored, and the rest are saved. The response never includes customer data.',
  security: [{ integrationKey: [] }],
  parameters: customerParameters(),
  requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/CustomerDetails' }, examples: { upgrade: { summary: 'A plan change', value: { plan: 'Enterprise', billing_id: 'cus_123', seats: 40 } } } } } },
  responses: {
    '200': { description: 'Customer created or updated.', content: { 'application/json': { schema: { $ref: '#/components/schemas/CustomerSaved' }, examples: { saved: { summary: 'One field dropped', value: { id: 'customer_1042', ignored: [{ key: 'password', reason: 'looks like a credential or card detail, so it was not stored' }] } } } } } },
    '401': unauthorized,
    '402': { description: 'A usable project subscription is required.', content: jsonSchema('ApiError') },
    '403': { description: 'The integration key lacks the customers:write scope.', content: jsonSchema('ApiError') },
    '409': { description: 'This customer is deleted. Restore them to update them.', content: jsonSchema('ApiError') },
    '422': { description: 'The ID is invalid or differs from the URL, or the details are over 16 KB.', content: jsonSchema('ApiError') },
    '429': rateLimited(600),
    '503': unavailable
  }
};
const deleteOperation = source.paths?.[customerEndpoint]?.delete;
if (!deleteOperation) throw new Error(`Missing supported operation: DELETE ${customerEndpoint}`);
const deleteCustomer = {
  operationId: deleteOperation.operationId,
  tags: ['Customers'],
  summary: 'Delete a customer',
  description: 'Delete a customer, the same way as in the dashboard. Requires the customers:delete scope. Their conversations close and their widget sessions end now, and everything is erased when the recovery period ends. Repeating the call is safe, and it works without an active subscription.',
  security: [{ integrationKey: [] }],
  parameters: customerParameters(),
  responses: {
    '200': { description: 'The customer is deleted and scheduled for erasure.', content: { 'application/json': { schema: { $ref: '#/components/schemas/CustomerDeletion' }, examples: { deleted: { summary: 'Default recovery period', value: { status: 'deletion_scheduled', recovery_days: 30 } } } } } },
    '401': unauthorized,
    '403': { description: 'The integration key lacks the customers:delete scope.', content: jsonSchema('ApiError') },
    '404': { description: 'No customer has this ID, or they have already been erased.', content: jsonSchema('ApiError') },
    '429': rateLimited(60),
    '503': unavailable
  }
};

const document = {
  openapi: '3.1.0',
  info: { title: 'DeskHoot backend integrations', version: '1.0.0', description: 'The supported server-to-server customer integration. Use the Browser SDK for widget identity and lifecycle. The metadata request schema is synchronized from FastAPI; explicit authentication, customer detail, response and error annotations are verified against the implementation.' },
  // No invented production hostname. Mintlify renders this as a reference with
  // copyable examples; the integrator supplies their reachable API origin.
  paths: { [customerEndpoint]: { put: saveCustomer, delete: deleteCustomer }, [endpoint]: { patch: operation } },
  components: { securitySchemes: { integrationKey: { type: 'http', scheme: 'bearer', description: 'A project-scoped backend integration key. Never use a signing key here.' } }, schemas }
};
const output = JSON.stringify(document, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (await readFile(destination, 'utf8') !== output) throw new Error('Public API schema has drifted. Run npm run sync:api and review the diff.');
  console.log('Public request contract matches the running API.');
} else {
  await writeFile(destination, output);
  console.log('Updated the public backend integration schema (3 endpoints).');
}
