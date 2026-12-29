FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TZ=UTC
WORKDIR /task
COPY starter /task/starter
COPY starter/ /task/
COPY starter/main.py /task/main.py
COPY case.json /task/reference/case.json
CMD ["sleep", "infinity"]
