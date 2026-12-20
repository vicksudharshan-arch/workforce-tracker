import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { groupPhrases } from "./smart-match.server";
import { MAX_PHRASES, MAX_PHRASE_LENGTH } from "./smart-match.shared";


const inputSchema = z
  .object({
    phrases: z.array(z.string().min(1).max(MAX_PHRASE_LENGTH)).min(2).max(MAX_PHRASES),
  })
  .strict(); // rejects any extra field, so nothing but phrases can be sent

/**
 * The app's only server call. Accepts responsibility phrases and nothing else;
 * the input is neither logged nor stored.
 */
export const matchResponsibilities = createServerFn({ method: "POST" })
  .inputValidator((data) => {
    const result = inputSchema.safeParse(data);
    // Generic message on purpose: validation details could echo the input.
    if (!result.success) throw new Error("Invalid smart matching request");
    return result.data;
  })
  .handler(async ({ data }) => groupPhrases(data.phrases));
