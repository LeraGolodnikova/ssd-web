
FROM node:18-bullseye


RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    python3-venv \
    && rm -rf /var/lib/apt/lists/*


WORKDIR /app


COPY package*.json ./
RUN npm install


RUN pip3 install --no-cache-dir \
    psycopg2-binary \
    openpyxl

COPY . .


ENV PYTHONUNBUFFERED=1


EXPOSE 3001

CMD ["node", "server.js"]
