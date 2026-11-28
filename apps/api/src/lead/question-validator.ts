import { UnprocessableEntityException } from '@nestjs/common';
import * as crypto from 'crypto';
import { z, ZodTypeAny } from 'zod';

export interface QuestionFieldShowWhen {
  field: string;
  equals: string | number | boolean;
}

export interface QuestionFieldSchema {
  name: string;
  label?: string;
  type: 'text' | 'select' | 'number' | 'boolean';
  required?: boolean;
  options?: string[];
  /** When set, field is only shown/required if answers[field] === equals (Req 7.2). */
  showWhen?: QuestionFieldShowWhen;
  /** Optional per-field estimate used by clients for progress ETA (seconds). */
  estimatedSeconds?: number;
}

export interface QuestionSchemaDefinition {
  version?: number;
  fields?: QuestionFieldSchema[];
  /** Baseline estimated minutes for the full questionnaire (Req 7.3). */
  estimatedMinutes?: number;
  allowPhotos?: boolean;
  allowVideo?: boolean;
  beforeAfterMediaRequiresPermission?: boolean;
  /** Nested subcategory schemas (cleaning: house_cleaning / ac_service / water_purifier). */
  subcategories?: Record<
    string,
    {
      label?: string;
      fields: QuestionFieldSchema[];
      estimatedMinutes?: number;
    }
  >;
}

export function isQuestionFieldVisible(
  field: QuestionFieldSchema,
  answers: Record<string, unknown>,
): boolean {
  if (!field.showWhen) {
    return true;
  }
  return answers[field.showWhen.field] === field.showWhen.equals;
}

function buildFieldZodSchema(field: QuestionFieldSchema): ZodTypeAny {
  let schema: ZodTypeAny;

  switch (field.type) {
    case 'number':
      schema = z.number();
      break;
    case 'boolean':
      schema = z.boolean();
      break;
    case 'select':
      if (field.options && field.options.length > 0) {
        schema = z.enum(field.options as [string, ...string[]]);
      } else {
        schema = z.string().min(1);
      }
      break;
    case 'text':
    default:
      schema = field.required ? z.string().min(1) : z.string();
      break;
  }

  return field.required ? schema : schema.optional();
}

export function resolveQuestionFields(
  questionSchema: QuestionSchemaDefinition | Record<string, unknown>,
  answers: Record<string, unknown>,
): QuestionFieldSchema[] {
  const schema = questionSchema as QuestionSchemaDefinition;
  const baseFields = Array.isArray(schema.fields) ? schema.fields : [];
  const subcategories = schema.subcategories;
  if (!subcategories || typeof subcategories !== 'object') {
    return baseFields;
  }

  const selected =
    typeof answers.subcategory === 'string' ? answers.subcategory : undefined;
  const nested = selected ? subcategories[selected] : undefined;
  const nestedFields = nested?.fields ?? [];
  // Base fields (incl. subcategory selector) + selected subcategory fields.
  const byName = new Map<string, QuestionFieldSchema>();
  for (const field of [...baseFields, ...nestedFields]) {
    byName.set(field.name, field);
  }
  return Array.from(byName.values());
}

/**
 * Validate lead questionnaire answers against a category's dynamic question_schema using Zod.
 * Throws 422 INVALID_ANSWER on validation failure (Req 7.2).
 */
export function validateAnswersAgainstSchema(
  answers: Record<string, unknown>,
  questionSchema: QuestionSchemaDefinition | Record<string, unknown>,
): Record<string, unknown> {
  const schema = questionSchema as QuestionSchemaDefinition;
  if (schema.subcategories && typeof answers.subcategory === 'string') {
    if (!schema.subcategories[answers.subcategory]) {
      throw new UnprocessableEntityException({
        code: 'INVALID_ANSWER',
        message: `Unknown subcategory '${answers.subcategory}'`,
        correlationId: crypto.randomUUID(),
      });
    }
  }

  const fields = resolveQuestionFields(questionSchema, answers);

  const shape: Record<string, ZodTypeAny> = {};
  for (const field of fields) {
    if (!isQuestionFieldVisible(field, answers)) {
      shape[field.name] = z.any().optional();
      continue;
    }
    shape[field.name] = buildFieldZodSchema(field);
  }

  const zodSchema = z.object(shape).passthrough();
  const parsed = zodSchema.safeParse(answers);

  if (!parsed.success) {
    throw new UnprocessableEntityException({
      code: 'INVALID_ANSWER',
      message: 'Lead questionnaire answers failed schema validation',
      correlationId: crypto.randomUUID(),
      errors: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  return parsed.data;
}
