import { zValidator } from "@hono/zod-validator";
import { HTTPException } from "hono/http-exception";

import type { ErrorHandler, NotFoundHandler, ValidationTargets } from "hono";
import type { z } from "zod";

type ErrorResponse = { error: string };

export type GlobalResponses = {
  400: { json: ErrorResponse };
  404: { json: ErrorResponse };
  426: { json: ErrorResponse };
  500: { json: ErrorResponse };
};

export const validate = <Target extends keyof ValidationTargets, Schema extends z.ZodType>(
  target: Target,
  schema: Schema,
) =>
  zValidator(target, schema, (result) => {
    if (!result.success) {
      throw new HTTPException(400, { cause: result.error, message: "Invalid request" });
    }
  });

export const handleError: ErrorHandler = (error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ error: error.message } satisfies ErrorResponse, error.status);
  }
  console.error("Unhandled API error", error);
  return c.json({ error: "Internal Server Error" } satisfies ErrorResponse, 500);
};

export const handleNotFound: NotFoundHandler = (c) =>
  c.json({ error: "Not Found" } satisfies ErrorResponse, 404);
