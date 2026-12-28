FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi
COPY --chown=node:node . .
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads
USER node
EXPOSE 7021
CMD ["npm", "start"]
