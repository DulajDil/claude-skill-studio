FROM node:20-alpine AS base
# The image mirrors the repo layout so paths resolved relative to the server
# bundle (the starter set, the built client) work the same here as in dev.
WORKDIR /repo

# Install server deps
FROM base AS server-deps
COPY app/server/package.json ./app/server/
RUN cd app/server && npm install --production=false

# Install client deps
FROM base AS client-deps
COPY app/client/package.json ./app/client/
RUN cd app/client && npm install

# Build client
FROM client-deps AS client-build
COPY app/client/ ./app/client/
RUN cd app/client && npm run build

# Build server
FROM server-deps AS server-build
COPY app/server/ ./app/server/
RUN cd app/server && npm run build

# Production image
FROM node:20-alpine AS production
WORKDIR /repo

COPY app/server/package.json ./app/server/
RUN cd app/server && npm install --omit=dev

COPY --from=server-build /repo/app/server/dist ./app/server/dist
COPY --from=client-build /repo/app/client/dist ./app/client/dist

# The starter set is resolved relative to app/server/dist, so it has to ship too.
COPY skills ./skills

EXPOSE 3002

ENV NODE_ENV=production

CMD ["node", "app/server/dist/index.js"]
