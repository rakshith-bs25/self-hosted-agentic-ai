FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py store.py runs.py control_auth.py policy.py ./
RUN useradd --create-home app
USER app
EXPOSE 8100
CMD ["python", "server.py"]
