FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=proto_contracts package.json package-lock.json /proto-contracts/
RUN cd /proto-contracts && npm ci --omit=dev
COPY --from=proto_contracts proto /proto-contracts/proto
COPY --from=proto_contracts src /proto-contracts/src
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY --chown=node:node . .
USER node
EXPOSE 7023 50058
CMD ["node", "src/server.js"]
