FROM node:20-alpine
WORKDIR /app
COPY --from=proto_contracts package.json package-lock.json /proto-contracts/
RUN cd /proto-contracts && npm ci --omit=dev
COPY --from=proto_contracts proto /proto-contracts/proto
COPY --from=proto_contracts src /proto-contracts/src
COPY package*.json ./
RUN npm install --production
COPY src ./src
EXPOSE 7024 50057
CMD ["node", "src/server.js"]
