import { generateObject, generateText, ToolLoopAgent, stepCountIs } from "ai";
import type { ToolSet } from "ai";
import { google, createGoogleGenerativeAI } from "@ai-sdk/google";
import { z } from "zod";

export type AgentExecutionMode = "auto" | "google" | "heuristic";

export type AgentRuntimeConfig = {
  mode: AgentExecutionMode;
  modelId: string;
};

export type AgentStepTrace = {
  agentStep: string;
  model: string;
  mode: AgentExecutionMode;
  googleEnabled: boolean;
  summary: string;
  counts?: Record<string, number | string | boolean>;
};

export function hasGoogleApiKey(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(
    env.GEMINI_API_KEY?.trim() ||
    env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  );
}

export function getAgentRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env
): AgentRuntimeConfig {
  const rawMode = env.AML_DD_AGENT_MODE;
  const mode: AgentExecutionMode =
    rawMode === "google" || rawMode === "heuristic"
      ? rawMode
      : "auto";

  return {
    mode,
    modelId: env.AML_DD_AGENT_MODEL ?? "gemini-3-flash-preview"
  };
}

export function getReasoningModelId(env: NodeJS.ProcessEnv = process.env): string {
  return env.AML_DD_AGENT_REASONING_MODEL ?? "gemini-3.1-pro-preview";
}

export function shouldUseGoogle(
  config = getAgentRuntimeConfig(),
  env: NodeJS.ProcessEnv = process.env
) {
  if (config.mode === "google") {
    return hasGoogleApiKey(env);
  }

  if (config.mode === "heuristic") {
    return false;
  }

  return hasGoogleApiKey(env);
}

export function getGoogleProvider(env: NodeJS.ProcessEnv = process.env) {
  const apiKey =
    env.GEMINI_API_KEY?.trim() || env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();

  if (apiKey) {
    return createGoogleGenerativeAI({ apiKey });
  }

  return google;
}

export function buildAgentStepTrace(input: {
  step: string;
  lane?: "fast" | "reasoning";
  summary: string;
  counts?: Record<string, number | string | boolean>;
  env?: NodeJS.ProcessEnv;
}): AgentStepTrace {
  const config = getAgentRuntimeConfig(input.env);
  const googleEnabled = shouldUseGoogle(config, input.env);

  return {
    agentStep: input.step,
    model:
      input.lane === "reasoning"
        ? getReasoningModelId(input.env)
        : config.modelId,
    mode: config.mode,
    googleEnabled,
    summary: input.summary,
    ...(input.counts ? { counts: input.counts } : {})
  };
}

export async function generateStructuredObjectWithFallback<TSchema extends z.ZodTypeAny>(input: {
  system: string;
  prompt: string;
  schema: TSchema;
  fallback: () => Promise<z.infer<TSchema>> | z.infer<TSchema>;
  env?: NodeJS.ProcessEnv;
}): Promise<z.infer<TSchema>> {
  const config = getAgentRuntimeConfig(input.env);
  if (!shouldUseGoogle(config, input.env)) {
    return input.fallback();
  }

  try {
    const provider = getGoogleProvider(input.env);
    const result = await generateObject({
      model: provider(config.modelId),
      schema: input.schema,
      system: input.system,
      prompt: input.prompt
    });

    return result.object as z.infer<TSchema>;
  } catch {
    return input.fallback();
  }
}

/** Reasoning agents — always uses Pro model, no heuristic fallback. */
export async function generateStructuredObjectWithReasoning<TSchema extends z.ZodTypeAny>(input: {
  system: string;
  prompt: string;
  schema: TSchema;
  fallback?: () => Promise<z.infer<TSchema>> | z.infer<TSchema>;
  env?: NodeJS.ProcessEnv;
}): Promise<z.infer<TSchema>> {
  const config = getAgentRuntimeConfig(input.env);
  if (!shouldUseGoogle(config, input.env)) {
    if (input.fallback) {
      return input.fallback();
    }
    throw new Error(
      "Gemini reasoning is unavailable because no Google Generative AI API key is configured."
    );
  }

  const provider = getGoogleProvider(input.env);
  const modelId = getReasoningModelId(input.env);
  const result = await generateObject({
    model: provider(modelId),
    schema: input.schema,
    system: input.system,
    prompt: input.prompt
  });
  return result.object as z.infer<TSchema>;
}

/** Prose output for NarrativeAgent — uses Pro model, returns raw text. */
export async function generateTextWithReasoning(input: {
  system: string;
  prompt: string;
  fallback?: () => Promise<string> | string;
  env?: NodeJS.ProcessEnv;
}): Promise<string> {
  const config = getAgentRuntimeConfig(input.env);
  if (!shouldUseGoogle(config, input.env)) {
    if (input.fallback) {
      return input.fallback();
    }
    throw new Error(
      "Gemini reasoning is unavailable because no Google Generative AI API key is configured."
    );
  }

  const provider = getGoogleProvider(input.env);
  const modelId = getReasoningModelId(input.env);
  const result = await generateText({
    model: provider(modelId),
    system: input.system,
    prompt: input.prompt
  });
  return result.text;
}

/** Creates a ToolLoopAgent using the Pro reasoning model. */
export function createInvestigationAgent<TOOLS extends ToolSet>(input: {
  system: string;
  tools: TOOLS;
  maxSteps?: number;
  env?: NodeJS.ProcessEnv;
}): ToolLoopAgent<never, TOOLS> {
  const config = getAgentRuntimeConfig(input.env);
  if (!shouldUseGoogle(config, input.env)) {
    throw new Error(
      "Gemini investigation orchestration is unavailable because no Google Generative AI API key is configured."
    );
  }

  const provider = getGoogleProvider(input.env);
  const modelId = getReasoningModelId(input.env);
  return new ToolLoopAgent({
    model: provider(modelId),
    instructions: input.system,
    tools: input.tools,
    stopWhen: stepCountIs(input.maxSteps ?? 12)
  });
}
