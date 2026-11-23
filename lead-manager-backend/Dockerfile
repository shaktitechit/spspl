FROM node:20-alpine
RUN apk add --no-cache ghostscript
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node . .
USER node
EXPOSE 7009
CMD ["npm", "start"]
