import { DurableObject } from "cloudflare:workers";
import { z } from "zod";

const idSchema = z.string();

export class Directory extends DurableObject {
  public linkIssue(issueId: string, threadId: string) {
    this.ctx.storage.kv.put(`issue:${issueId}`, threadId);
  }

  public threadForIssue(issueId: string) {
    return idSchema.safeParse(this.ctx.storage.kv.get(`issue:${issueId}`)).data ?? null;
  }
}

export type DirectoryClient = {
  linkIssue: (issueId: string, threadId: string) => Promise<void>;
  threadForIssue: (issueId: string) => Promise<string | null>;
};
