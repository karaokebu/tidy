import type { Access, Feedback, FeedbackChannel } from "#/server/feedback/lib/feedback.ts";

export class SendFeedbackUsecase {
  private readonly channel: FeedbackChannel;

  public constructor(channel: FeedbackChannel) {
    this.channel = channel;
  }

  public async execute(feedback: Feedback, access: Access) {
    await this.channel.post(feedback, access);
  }
}
