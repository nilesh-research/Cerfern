import {
  applicationSubmission,
  changePasswordInput,
  invoiceCreateInput,
  invoiceProfileInput,
  invoiceUpdateInput,
  leadSubmission,
  loginInput,
  PAGE_SCHEMAS,
  RESOURCE_KEYS,
  RESOURCES,
  siteSettingsInput,
} from '@cerfern/shared';
import { z } from 'zod';

const schema = (s: z.ZodType) => z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' });
const json = (s: z.ZodType) => ({ content: { 'application/json': { schema: schema(s) } } });

/** OpenAPI 3.1 document generated from the shared zod schemas (served only outside production). */
export function buildOpenApi(): Record<string, unknown> {
  const paths: Record<string, unknown> = {
    '/api/v1/auth/login': {
      post: {
        tags: ['auth'],
        requestBody: json(loginInput),
        responses: { 200: { description: 'Signed in' }, 401: { description: 'Invalid credentials / TOTP required' } },
      },
    },
    '/api/v1/auth/password': {
      post: { tags: ['auth'], requestBody: json(changePasswordInput), responses: { 200: { description: 'Password changed' } } },
    },
    '/api/v1/public/leads': {
      post: { tags: ['public'], requestBody: json(leadSubmission), responses: { 201: { description: 'Lead stored' } } },
    },
    '/api/v1/public/applications': {
      post: {
        tags: ['public'],
        requestBody: { content: { 'multipart/form-data': { schema: schema(applicationSubmission) } } },
        responses: { 201: { description: 'Application stored' } },
      },
    },
    '/api/v1/admin/settings': {
      put: { tags: ['admin'], requestBody: json(siteSettingsInput), responses: { 200: { description: 'Saved' } } },
    },
  };
  const inv = { tags: ['admin:invoices'] };
  paths['/api/v1/admin/invoices'] = {
    get: { ...inv, responses: { 200: { description: 'Paginated list (admin only)' } } },
    post: { ...inv, requestBody: json(invoiceCreateInput), responses: { 201: { description: 'Created with the next number' } } },
  };
  paths['/api/v1/admin/invoices/{id}'] = {
    get: { ...inv, responses: { 200: { description: 'Record with document' } } },
    put: { ...inv, requestBody: json(invoiceUpdateInput), responses: { 200: { description: 'Updated' } } },
    delete: { ...inv, responses: { 204: { description: 'Deleted' } } },
  };
  paths['/api/v1/admin/invoices/{id}/convert'] = { post: { ...inv, responses: { 201: { description: 'Quotation → invoice' } } } };
  paths['/api/v1/admin/invoices/profile'] = {
    put: { ...inv, requestBody: json(invoiceProfileInput), responses: { 200: { description: 'Saved' } } },
  };
  for (const [k, s] of Object.entries(PAGE_SCHEMAS))
    paths[`/api/v1/admin/pages/${k}`] = {
      put: { tags: ['admin:pages'], requestBody: json(s), responses: { 200: { description: 'Saved' } } },
    };
  for (const k of RESOURCE_KEYS) {
    const list = {
      tags: [`admin:${k}`],
      parameters: ['page', 'limit', 'sort', 'q'].map((n) => ({ name: n, in: 'query', schema: { type: 'string' } })),
      responses: { 200: { description: 'Paginated list' } },
    };
    paths[`/api/v1/admin/${k}`] = {
      get: list,
      post: { tags: [`admin:${k}`], requestBody: json(RESOURCES[k].schema), responses: { 201: { description: 'Created' } } },
    };
    paths[`/api/v1/admin/${k}/{id}`] = {
      put: { tags: [`admin:${k}`], requestBody: json(RESOURCES[k].schema), responses: { 200: { description: 'Updated' } } },
      delete: { tags: [`admin:${k}`], responses: { 204: { description: 'Deleted (admin only)' } } },
    };
  }
  return { openapi: '3.1.0', info: { title: 'Cerfern API', version: '1.0.0' }, servers: [{ url: '/' }], paths };
}
