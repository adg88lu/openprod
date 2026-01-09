# Meta-Model Container - Can create/manage other containers
FROM ghcr.io/ggerganov/llama.cpp:server

# Install Docker CLI (to control host Docker)
RUN apt-get update && apt-get install -y \
    curl \
    ca-certificates \
    && curl -fsSL https://get.docker.com -o get-docker.sh \
    && sh get-docker.sh \
    && rm get-docker.sh \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install Python for scripting
RUN apt-get update && apt-get install -y python3 python3-pip && \
    pip3 install requests docker && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# Create tools directory
RUN mkdir -p /tools

# Add helper script for container management
COPY manage_containers.py /tools/manage_containers.py
RUN chmod +x /tools/manage_containers.py

# Expose port for model API
EXPOSE 9100

# Healthcheck
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
    CMD curl -f http://localhost:9100/health || exit 1

# Default command will be overridden with model path
# Note: Entrypoint is already /app/llama-server, so we just pass args
CMD ["--host", "0.0.0.0", "--port", "9100"]

