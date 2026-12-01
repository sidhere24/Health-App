import { type PhotoIdentifyResult } from '../src/utils/aiPhoto.ts';
import { AiOrchestrator, AiPhotoOutputSchema } from './ai/orchestrator.ts';

export async function identifyFromPhoto(
  imageDataUrl: string,
  orchestrator = new AiOrchestrator(),
  userId?: string
): Promise<PhotoIdentifyResult> {
  const [header, base64] = imageDataUrl.split(',');
  const mime = (header ?? '').replace('data:', '').replace(';base64', '').trim() || 'image/jpeg';

  const prompt = `Analyze this photo of a meal/plate. Return ONLY a JSON object:
{"foods":[{"name":"<ingredient name>","grams":<estimated grams>}], "note":"<one short line describing the plate>"}
Rules:
- List the main food items (protein, carbs, veggies) with estimated gram weights.
- Keep to the 10 most prominent items, grams should be reasonable estimates.
- Return only the JSON object, no markdown.`;

  const result = await orchestrator.runStructuredJson({
    operation: 'photo',
    schema: AiPhotoOutputSchema,
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: mime, data: base64 ?? '' } },
          { text: prompt },
        ],
      },
    ],
    temperature: 0.4,
    userId,
  });

  return {
    foods: result.foods,
    note: result.note ?? 'AI meal estimate',
  };
}
