import { DurableObject } from "cloudflare:workers";
import { z } from "zod";

export class Directory extends DurableObject {
  public linkIssue(issueId: string, threadId: string) {
    this.ctx.storage.kv.put(`issue:${issueId}`, threadId);
  }

  public threadForIssue(issueId: string) {
    return z.string().safeParse(this.ctx.storage.kv.get(`issue:${issueId}`)).data ?? null;
  }
}
