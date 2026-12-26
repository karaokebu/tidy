import {
  pipelineRequest,
  runVideoPipeline,
  type PipelineResponse,
} from "#/pages/puzzle-admin/model/video-pipeline.ts";

const post = (response: PipelineResponse) => {
  postMessage(response, { transfer: [] });
};

const handle = runVideoPipeline(post);

addEventListener("message", (event: MessageEvent) => {
  const request = pipelineRequest.safeParse(event.data);
  if (!request.success) {
    post({ message: "The pipeline got a message it does not understand", type: "error" });
    return;
  }
  handle(request.data);
});
