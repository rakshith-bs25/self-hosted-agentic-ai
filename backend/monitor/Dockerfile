FROM python:3.12-slim
WORKDIR /app
COPY netparse.py flows.py capture.py service.py ./
# Runs as root inside its own container but with all capabilities dropped except
# NET_RAW (set in Compose); it shares only the target's network namespace.
EXPOSE 9100
CMD ["python", "service.py"]
