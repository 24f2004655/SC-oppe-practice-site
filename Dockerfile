# OPPE practice runner: real GNU bash / sed / gawk behind a token-protected HTTP API.
FROM debian:bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      tini python3 bash sed gawk coreutils findutils grep procps util-linux bc file tar gzip unzip tree ncal locales \
 && sed -i 's/^# *en_US.UTF-8/en_US.UTF-8/' /etc/locale.gen && locale-gen \
 && rm -rf /var/lib/apt/lists/*

# run as an unprivileged user (uid 1000 also matches Hugging Face Spaces)
RUN useradd -m -u 1000 runner
WORKDIR /app
COPY oppe_helper.py .
USER runner

ENV PORT=7860 OPPE_HOST=0.0.0.0 PYTHONUNBUFFERED=1
EXPOSE 7860
ENTRYPOINT ["tini", "--"]
CMD ["python3", "-I", "oppe_helper.py"]
