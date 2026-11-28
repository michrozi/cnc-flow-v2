FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    tesseract-ocr-pol \
    tesseract-ocr-eng \
    libgl1 \
    libglib2.0-0 \
    libxrender1 \
    libxext6 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY ars_extract /app/ars_extract
COPY server.py /app/server.py

ENV EXTRACTOR_HOST=0.0.0.0
ENV EXTRACTOR_PORT=8799
ENV OMP_THREAD_LIMIT=1
ENV MALLOC_ARENA_MAX=2
ENV PYTHONUNBUFFERED=1
EXPOSE 8799

CMD ["python3", "server.py"]
