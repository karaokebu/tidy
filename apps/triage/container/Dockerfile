FROM node:24-trixie-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl git jq \
  && rm -rf /var/lib/apt/lists/* \
  && npm install --global cf@1.1.0 \
  && mkdir /workspace

WORKDIR /workspace
CMD ["sleep", "infinity"]
