const { z } = require('zod');

const OUTCOMES = ['accepted', 'modified', 'rejected'];
const VERIFICATION_REQUIRED_MSG =
  'At least one verification step is required when outcome is accepted or modified';

const taskField = z.string().trim().min(3).max(120);
const toolField = z.string().trim().toLowerCase().min(1).max(40);
const promptField = z.string().trim().min(1).max(2000);
const outputSummaryField = z.string().trim().min(1).max(2000);
const verificationStepsField = z.array(z.string().trim().min(1).max(200)).max(10);
const bugsFoundField = z.number().int().min(0).max(100);
const outcomeField = z.enum(OUTCOMES);
const tagsField = z
  .array(z.string().trim().toLowerCase().min(1).max(30))
  .max(8)
  .transform((arr) => [...new Set(arr)]);

const createEntrySchema = z
  .object({
    task: taskField,
    tool: toolField,
    prompt: promptField,
    outputSummary: outputSummaryField,
    verificationSteps: verificationStepsField.default([]),
    bugsFound: bugsFoundField.default(0),
    outcome: outcomeField,
    tags: tagsField.default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      (data.outcome === 'accepted' || data.outcome === 'modified') &&
      data.verificationSteps.length === 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['verificationSteps'],
        message: VERIFICATION_REQUIRED_MSG,
      });
    }
  });

const updateEntrySchema = z
  .object({
    task: taskField.optional(),
    tool: toolField.optional(),
    prompt: promptField.optional(),
    outputSummary: outputSummaryField.optional(),
    verificationSteps: verificationStepsField.optional(),
    bugsFound: bugsFoundField.optional(),
    outcome: outcomeField.optional(),
    tags: tagsField.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: 'At least one field must be provided for update',
      });
      return;
    }

    if (
      (data.outcome === 'accepted' || data.outcome === 'modified') &&
      data.verificationSteps !== undefined &&
      data.verificationSteps.length === 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['verificationSteps'],
        message: VERIFICATION_REQUIRED_MSG,
      });
    }
  });

const listEntriesQuerySchema = z
  .object({
    outcome: outcomeField.optional(),
    tool: toolField.optional(),
    tag: z.string().trim().toLowerCase().min(1).max(30).optional(),
    q: z.string().trim().min(1).max(200).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50, 'Limit must be at most 50').default(10),
  })
  .strict();

module.exports = {
  createEntrySchema,
  updateEntrySchema,
  listEntriesQuerySchema,
};
