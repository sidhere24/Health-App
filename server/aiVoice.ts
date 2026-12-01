import { FOODS_BY_ID, MEALS_BY_ID } from '../src/utils/nutrition.ts';
import { normalizeVoiceResponse, type VoiceAction } from '../src/utils/aiVoice.ts';
import {
  AiOrchestrator,
  AiVoiceOutputSchema,
  stripPiiFromPrompt,
} from './ai/orchestrator.ts';
import type { AiPlanInput } from './types';

export async function parseVoiceCommand(
  text: string,
  input: AiPlanInput,
  orchestrator = new AiOrchestrator(),
  userId?: string
): Promise<VoiceAction> {
  const library = Object.values(MEALS_BY_ID);
  const libraryText = library
    .map((m) =>
      `${m.id} | slot=${m.slot} | ${m.name} | ${m.hormonalBenefit} | ${m.ingredients.map((i) => FOODS_BY_ID[i.foodId]?.name ?? i.foodId).join(', ')}`
    )
    .join('\n');

  const safeTranscript = stripPiiFromPrompt(text.trim());
  const prompt = `You are a meal logger for HydraPrep, a wellness meal planner.

The user spoke a short voice command. Parse it.

Context:
- Goal: ${input.profile.goal}, diet: ${input.profile.diet ?? 'non-veg'}, age: ${input.profile.age}, weight: ${input.profile.weightKg}kg
- Available meals (use these IDs):
${libraryText}

User transcript: "${safeTranscript}"

Rules:
- If the user ate something ("I ate the oat bowl", "just had chicken rice"), return {"action":"consume","mealId":"<best-matching meal id>","note":"<short summary>"}.
- If they want something in their plan ("add the oat bowl to dinner", "plan X for dinner"), return {"action":"plan","mealId":"<best-matching meal id>","note":"<short summary>"}.
- If no meal matches or they said something else, return {"action":"none"}.
- "mealId" must be one of the IDs listed. If none fits, return {"action":"none"}.
- Return ONLY a JSON object with keys "action", "mealId", "note" (note optional, short).
`;

  const rawAction = await orchestrator.runStructuredJson({
    operation: 'voice',
    schema: AiVoiceOutputSchema,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    temperature: 0.4,
    userId,
  });

  return normalizeVoiceResponse(JSON.stringify(rawAction), MEALS_BY_ID);
}
