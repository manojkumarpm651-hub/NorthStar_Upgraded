import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { checkRateLimit, readJsonWithLimit } from "./security";

const TtsRequestSchema = z.object({
  text: z.string().trim().min(1).max(1600),
});

let cachedAudioAi: GoogleGenAI | null = null;
function getAudioClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedAudioAi;
}

export async function handleTtsRequest(request: Request): Promise<Response> {
  const limitCheck = checkRateLimit(request, "tts", 25, 60_000);
  if (!limitCheck.allowed) {
    return Response.json(
      {
        error: `Too many read-aloud requests. Please wait ${limitCheck.retryAfterSec} seconds and try again.`,
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limitCheck.retryAfterSec),
        },
      },
    );
  }

  const bodyResult = await readJsonWithLimit(request, 8 * 1024);
  if (!bodyResult.ok) {
    return Response.json({ error: bodyResult.error }, { status: bodyResult.status });
  }

  const parsed = TtsRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return Response.json({ error: "Text must be 1 to 1,600 characters." }, { status: 400 });
  }

  try {
    const audioAi = getAudioClient();
    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text: parsed.data.text,
          annotations: [
            {
              type: "speech_metadata",
              style: "Calm, warm, reassuring plain-language healthcare navigator voice",
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [{ language: "en-US", voice: "Kore" }],
      },
      store: false,
    });

    const base64Audio = interaction.output_audio?.data;
    if (!base64Audio) {
      return Response.json({ error: "No audio output returned." }, { status: 502 });
    }

    const wavBytes = Buffer.from(base64Audio, "base64");
    return new Response(wavBytes, {
      status: 200,
      headers: {
        "Content-Type": interaction.output_audio?.mime_type || "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("Northstar /api/tts error:", msg);
    if (msg === "GEMINI_API_KEY_MISSING") {
      return Response.json(
        { error: "Add GEMINI_API_KEY in Settings > Secrets to enable read-aloud audio." },
        { status: 503 },
      );
    }
    return Response.json({ error: "Could not synthesize audio right now." }, { status: 502 });
  }
}
