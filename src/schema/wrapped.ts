import { z } from "zod";

export const SCHEMA_VERSION = "1.0.0";

const confidence = z.enum(["high", "estimated", "unknown", "qualitative"]);

const statValue = z.object({
  value: z.union([z.string(), z.number()]),
  confidence,
});

const platformId = z.enum([
  "chatgpt",
  "claude",
  "claude-code",
  "codex",
  "gemini",
  "cursor",
  "copilot",
  "universal",
]);

const dataCoverageSchema = z.object({
  overallConfidence: z.enum(["high", "medium", "low"]),
  coveragePercentOfYear: z.number().min(0).max(100).optional(),
  dateRangeCovered: z
    .object({ start: z.string(), end: z.string() })
    .optional(),
  limitations: z.array(z.string()).default([]),
});

const topicSchema = z.object({
  label: z.string().max(80),
  weight: z.number().min(0).max(1).optional(),
  confidence,
});

const projectSchema = z.object({
  name: z.string().max(120),
  summary: z.string().max(400).optional(),
  status: z.enum(["started", "completed", "ongoing"]).optional(),
});

const codingProfileSchema = z.object({
  isCodingUser: z.boolean(),
  languages: z
    .array(z.object({ name: z.string().max(40), share: z.number().min(0).max(1) }))
    .max(20)
    .default([]),
  codingVsNonCodingShare: z.number().min(0).max(1).optional(),
});

const roastProfileSchema = z.object({
  available: z.boolean(),
  slop: z
    .object({
      generatedVolumeEstimate: z.string().max(200).optional(),
      keptOrShippedShare: z.number().min(0).max(1).optional(),
      confidence,
    })
    .optional(),
  spend: z
    .object({
      creditsOrCostEstimate: z.string().max(100).nullable().optional(),
      confidence,
    })
    .optional(),
  projects: z
    .object({
      shipped: z.number().int().min(0).default(0),
      abandoned: z.number().int().min(0).default(0),
      ongoing: z.number().int().min(0).default(0),
      abandonedExamples: z.array(z.string().max(120)).max(10).default([]),
    })
    .optional(),
  roastLines: z.array(z.string().max(280)).max(12).default([]),
});

const insightsSchema = z.object({
  personalityArchetype: z
    .object({
      label: z.string().max(60),
      description: z.string().max(400),
      confidence,
    })
    .optional(),
  biggestIdeas: z.array(z.string().max(200)).max(10).default([]),
  skillsLearned: z.array(z.string().max(120)).max(10).default([]),
  unexpectedDiscoveries: z.array(z.string().max(200)).max(10).default([]),
  funnyPatterns: z.array(z.string().max(200)).max(10).default([]),
});

const shareableHighlightSchema = z.object({
  type: z.enum(["stat", "quote", "archetype", "roast"]),
  headline: z.string().max(120),
  subtext: z.string().max(200).optional(),
});

export const wrappedSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  meta: z.object({
    year: z.number().int().min(2020).max(2100),
    generatedAt: z.string(),
    platform: platformId,
    platformDetails: z
      .object({
        accessMethod: z.enum([
          "chat-search",
          "memory",
          "local-log-read",
          "manual-user-input",
        ]),
        notes: z.string().max(500).optional(),
      })
      .optional(),
  }),
  dataCoverage: dataCoverageSchema,
  stats: z
    .object({
      totalConversations: statValue.optional(),
      activeMonths: z
        .array(
          z.object({
            month: z.string(),
            conversationCount: z.number().optional(),
            confidence,
          }),
        )
        .max(12)
        .default([]),
      modelsUsed: z
        .array(
          z.object({
            name: z.string().max(60),
            share: z.number().min(0).max(1).optional(),
            confidence,
          }),
        )
        .max(20)
        .default([]),
    })
    .optional(),
  topics: z.array(topicSchema).max(30).default([]),
  projects: z.array(projectSchema).max(50).default([]),
  codingProfile: codingProfileSchema.optional(),
  roastProfile: roastProfileSchema.optional(),
  insights: insightsSchema.optional(),
  yearOverYear: z
    .object({ available: z.boolean(), previousYear: z.unknown().optional() })
    .optional(),
  shareableHighlights: z.array(shareableHighlightSchema).max(10).default([]),
});

export type Wrapped = z.infer<typeof wrappedSchema>;

export type WrappedValidationResult =
  | { ok: true; data: Wrapped }
  | { ok: false; errors: string[] };

export function parseWrapped(raw: string): WrappedValidationResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, errors: ["That's not valid JSON. Make sure you copied the whole fenced code block the AI gave you, with nothing added before or after it."] };
  }

  if (
    typeof json === "object" &&
    json !== null &&
    "schemaVersion" in json &&
    (json as { schemaVersion?: unknown }).schemaVersion !== SCHEMA_VERSION
  ) {
    return {
      ok: false,
      errors: [
        `This JSON was built for schema version "${String((json as { schemaVersion?: unknown }).schemaVersion)}", but this site expects "${SCHEMA_VERSION}". The AI tool's prompt may be out of date — try copying the prompt again from this site.`,
      ],
    };
  }

  const result = wrappedSchema.safeParse(json);
  if (!result.success) {
    const errors = result.error.issues.map(
      (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`,
    );
    return { ok: false, errors };
  }
  return { ok: true, data: result.data };
}
