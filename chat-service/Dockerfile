FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY --chown=node:node . .
USER node
EXPOSE 7017
CMD ["npm", "start"]
