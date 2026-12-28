FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY schema.sql audit.sql generate.py seed.py ./
RUN useradd --create-home app
USER app
# Non-destructive by default. Destructive reset: python seed.py reset --confirm lab
CMD ["python", "seed.py", "init"]
