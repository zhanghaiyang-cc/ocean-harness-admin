import type { ApiDocsBundle, ApiOperation } from "../api/types";

export interface SchemaRow {
  name: string;
  type: string;
  required: boolean;
  description: string;
  example: string;
}

export interface ParamRow extends SchemaRow {
  location: string;
}

type Schema = Record<string, any>;

export function methodColor(method: string): string {
  switch (method.toUpperCase()) {
    case "POST":
      return "blue";
    case "GET":
      return "green";
    case "PUT":
    case "PATCH":
      return "orange";
    case "DELETE":
      return "red";
    case "WS":
      return "purple";
    default:
      return "default";
  }
}

export function resolveRef(openapi: Schema, schema?: Schema): Schema {
  if (!schema) return {};
  if (schema.$ref) {
    const name = String(schema.$ref).split("/").pop() || "";
    return openapi?.components?.schemas?.[name] || schema;
  }
  if (Array.isArray(schema.allOf)) {
    return schema.allOf.reduce(
      (acc: Schema, item: Schema) => {
        const resolved = resolveRef(openapi, item);
        return {
          ...acc,
          ...resolved,
          properties: { ...(acc.properties || {}), ...(resolved.properties || {}) },
          required: [...(acc.required || []), ...(resolved.required || [])],
        };
      },
      {},
    );
  }
  const variants = schema.anyOf || schema.oneOf;
  if (Array.isArray(variants)) {
    const first =
      variants.find((item: Schema) => resolveRef(openapi, item).type !== "null") || variants[0];
    return resolveRef(openapi, first);
  }
  return schema;
}

export function typeLabel(openapi: Schema, schema?: Schema): string {
  if (!schema) return "-";
  if (schema.$ref) return String(schema.$ref).split("/").pop() || "object";
  if (schema.type === "array") return `array<${typeLabel(openapi, schema.items)}>`;
  if (schema.anyOf) return schema.anyOf.map((item: Schema) => typeLabel(openapi, item)).join(" | ");
  if (schema.oneOf) return schema.oneOf.map((item: Schema) => typeLabel(openapi, item)).join(" | ");
  if (schema.enum) return `enum(${schema.enum.join(", ")})`;
  return schema.type || "object";
}

export function sampleFromSchema(openapi: Schema, schema?: Schema, depth = 0): any {
  if (!schema || depth > 3) return null;
  const resolved = resolveRef(openapi, schema);
  if (resolved.example !== undefined) return resolved.example;
  if (resolved.default !== undefined) return resolved.default;
  if (resolved.enum?.length) return resolved.enum[0];
  switch (resolved.type) {
    case "object": {
      const result: Record<string, any> = {};
      for (const [key, raw] of Object.entries(resolved.properties || {})) {
        result[key] = sampleFromSchema(openapi, raw as Schema, depth + 1);
      }
      return result;
    }
    case "array":
      return [sampleFromSchema(openapi, resolved.items, depth + 1)];
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return false;
    case "string":
      return resolved.format === "date-time" ? "2026-11-02T14:39:00" : "string";
    default:
      return null;
  }
}

function exampleText(raw: Schema, resolved: Schema): string {
  const value =
    raw?.example ?? raw?.default ?? resolved?.example ?? resolved?.default ?? sampleFromSchema({}, resolved);
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}

export function schemaRows(
  openapi: Schema,
  schema?: Schema,
  prefix = "",
  depth = 0,
): SchemaRow[] {
  if (!schema || depth > 4) return [];
  const resolved = resolveRef(openapi, schema);
  if (resolved.type === "array") {
    return schemaRows(openapi, resolved.items, prefix ? `${prefix}[]` : "[]", depth + 1);
  }
  const properties = resolved.properties || {};
  const required = new Set<string>(resolved.required || []);
  const rows: SchemaRow[] = [];
  for (const [key, raw] of Object.entries(properties)) {
    const prop = resolveRef(openapi, raw as Schema);
    const name = prefix ? `${prefix}.${key}` : key;
    rows.push({
      name,
      type: typeLabel(openapi, raw as Schema),
      required: required.has(key),
      description: (raw as Schema).description || prop.description || "",
      example: exampleText(raw as Schema, prop),
    });
    const nested = prop.type === "array" ? resolveRef(openapi, prop.items) : prop;
    if (nested?.properties && depth < 3) {
      rows.push(
        ...schemaRows(
          openapi,
          nested,
          prop.type === "array" ? `${name}[]` : name,
          depth + 1,
        ),
      );
    }
  }
  return rows;
}

export function openapiOperation(bundle: ApiDocsBundle, op: ApiOperation): Schema {
  return bundle.openapi?.paths?.[op.path]?.[op.method.toLowerCase()] || {};
}

export function paramRows(bundle: ApiDocsBundle, operation: Schema): ParamRow[] {
  return (operation.parameters || []).map((param: Schema) => ({
    name: param.name,
    location: param.in,
    type: typeLabel(bundle.openapi, param.schema),
    required: Boolean(param.required),
    description: param.description || "",
    example: exampleText(param.schema || {}, resolveRef(bundle.openapi, param.schema)),
  }));
}

export function requestBodySchema(operation: Schema): Schema | undefined {
  return operation?.requestBody?.content?.["application/json"]?.schema;
}

export function responseSchema(operation: Schema): Schema | undefined {
  return operation?.responses?.["200"]?.content?.["application/json"]?.schema;
}

export function errorResponses(operation: Schema): { status: string; description: string }[] {
  return Object.entries(operation?.responses || {})
    .filter(([status]) => Number(status) >= 400)
    .map(([status, value]: [string, any]) => ({
      status,
      description: value?.description || "",
    }))
    .sort((left, right) => Number(left.status) - Number(right.status));
}

export function displayBase(bundle: ApiDocsBundle): string {
  const base = (bundle.baseUrl || bundle.basePath || "").replace(/\/+$/, "");
  if (!base.startsWith("http")) {
    return `${window.location.origin}${base}`;
  }
  const prefix = (bundle.basePath || "").replace(/\/+$/, "");
  return prefix && !base.endsWith(prefix) ? `${base}${prefix}` : base;
}

// OpenAPI paths already carry the /open/v1 prefix, so a base that includes it
// must be trimmed before joining, otherwise the URL duplicates the prefix.
function requestOrigin(bundle: ApiDocsBundle): string {
  const base = (bundle.baseUrl || "").replace(/\/+$/, "");
  if (!base.startsWith("http")) return window.location.origin;
  const prefix = (bundle.basePath || "").replace(/\/+$/, "");
  if (prefix && base.endsWith(prefix)) return base.slice(0, base.length - prefix.length);
  return base;
}

export function curlExample(bundle: ApiDocsBundle, op: ApiOperation, operation: Schema): string {
  let path = op.path;
  const params = operation.parameters || [];
  for (const param of params) {
    if (param.in === "path") {
      const value = sampleFromSchema(bundle.openapi, param.schema) ?? param.name;
      path = path.replace(`{${param.name}}`, String(value));
    }
  }
  const query = params
    .filter((param: Schema) => param.in === "query")
    .map(
      (param: Schema) =>
        `${param.name}=${sampleFromSchema(bundle.openapi, param.schema) ?? ""}`,
    )
    .join("&");
  const url = `${requestOrigin(bundle)}${path}${query ? `?${query}` : ""}`;
  const authHeader =
    op.authScheme === "none"
      ? null
      : op.authScheme === "bearer"
        ? `  -H 'Authorization: Bearer $OH_API_KEY'`
        : `  -H 'X-API-Key: $OH_API_KEY'`;
  const lines = [`curl -X ${op.method} '${url}'`];
  if (authHeader) lines.push(authHeader);
  const body = requestBodySchema(operation);
  if (body) {
    lines.push(`  -H 'Content-Type: application/json'`);
    lines.push(`  -d '${JSON.stringify(sampleFromSchema(bundle.openapi, body))}'`);
  }
  return lines.join(" \\\n");
}

export function jsonText(value: unknown): string {
  return JSON.stringify(value ?? null, null, 2);
}