FROM node:20-alpine
RUN apk add --no-cache ghostscript
WORKDIR /app
ENV NODE_ENV=production
COPY --from=proto_contracts package.json package-lock.json /proto-contracts/
RUN cd /proto-contracts && npm ci --omit=dev
COPY --from=proto_contracts proto /proto-contracts/proto
COPY --from=proto_contracts src /proto-contracts/src
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node . .
USER node
EXPOSE 7009
CMD ["npm", "start"]
