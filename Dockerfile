FROM node:24-alpine

WORKDIR /app
COPY server.mjs ./
COPY public ./public
COPY dados ./dados
RUN mkdir -p /app/estado && chown node:node /app/estado

USER node
EXPOSE 3000
CMD ["node", "server.mjs"]
