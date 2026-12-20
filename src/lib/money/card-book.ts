import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const recordCard = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ session: z.string().regex(/^cs_[A-Za-z0-9_]+$/).max(120) }).parse(input))
  .handler(async ({ data }) => {
    const { recordCardPaid } = await import("./book.server");
    return recordCardPaid(data.session);
  });
