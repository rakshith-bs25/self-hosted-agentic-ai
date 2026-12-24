FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY schema.sql generate.py seed.py ./
RUN useradd --create-home app
USER app
CMD ["python", "seed.py"]
