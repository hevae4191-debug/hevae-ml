FROM node:22-bookworm-slim
WORKDIR /app
COPY . .
EXPOSE 4173
CMD ["npm", "run", "dev"]
