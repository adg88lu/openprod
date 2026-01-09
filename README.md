# LocalManager

**One local system to manage, run, and monitor multiple AI models with a single command.**

All data, models, and analytics stay on your device — no cloud required.

---

## 🎯 Project Vision

LocalManager is a **local-first AI orchestration platform** optimized for **Apple Silicon (M4/M5 chips)** that:
- Runs multiple AI models simultaneously with optimized hardware acceleration
- Provides comprehensive logging and observability
- Separates approved models from AI-generated experiments
- Tracks every request through any model for compliance
- Includes a meta-model that can manage other containers
- Keeps everything local, secure, and transparent

---

## 💻 Hardware Optimization (M4/M5)

This system is specifically architected to leverage the unified memory and Neural Engine capabilities of **Apple M4 and M5 chips**:
- **Unified Memory**: Optimized GGUF loading to utilize high-bandwidth memory.
- **Thermal Monitoring**: Real-time CPU temperature and load tracking to prevent throttling.
- **Efficient Inference**: Pre-configured thread counts (8-10 threads) for Performance/Efficiency core balance.
- **Local-Only**: Zero latency by keeping all computation on the SoC.

---

See [Project Vision](docs/aims/project-vision.md) for the complete vision.

---

## 🚀 Quick Start

```bash
# Start the entire stack (frontend, backend, meta-model)
./start.sh

# Start with observability (Prometheus, Grafana, Loki)
./start.sh --profile monitoring

# Stop everything
./stop.sh
```

**Default Access:**
- Frontend: http://localhost:3000
- Backend API: http://localhost:5001
- Meta-Model: http://localhost:8082
- Grafana: http://localhost:3001
- Prometheus: http://localhost:9090
- n8n (workflows): http://localhost:5678

**Default Login:**
- Username: `Admin00000001`
- Password: `Hallo123!`

---

## 📁 Directory Structure

```
localManager/
├── frontend/                   # Next.js UI (copied from old project)
├── backend/                    # FastAPI backend
│   ├── api/                    # API routes (auth, llm, models, services, admin)
│   ├── audit/                  # Request logging & audit service
│   ├── services/               # Business logic (security, license, meta-model)
│   ├── registry/               # Model & data registries
│   └── app.py                  # Main application
├── models/                     # Model storage & manifests
│   ├── approved/               # Production-ready models
│   ├── generated/              # AI-generated models
│   ├── quarantine/             # Blocked models
│   └── manifests/              # YAML metadata (id, tags, data sources)
├── data/                       # Data sources & access control
│   ├── sources/                # Data source definitions
│   ├── access/                 # Access policies
│   ├── schemas/                # Data schemas
│   └── lineage/                # Data lineage tracking
├── passwords/                  # Encrypted credentials
│   ├── login-access.md.enc     # Encrypted user auth
│   ├── model-approval.md.enc   # Encrypted model approvals
│   └── data-approval.md.enc    # Encrypted data grants
├── observability/              # Monitoring & logging
│   ├── prometheus/             # Metrics storage
│   ├── grafana/                # Dashboards
│   ├── loki/                   # Log aggregation
│   └── dashboards/             # Dashboard definitions
├── licenses/                   # License files
│   ├── models/                 # Model licenses
│   ├── data/                   # Data licenses
│   └── dependencies/           # Dependency licenses
├── meta-model-container/       # Self-managing AI container
├── config/                     # Observability configs (Prometheus, Grafana, Loki, Fluent Bit)
└── docker-compose.yml          # Complete stack definition
```

---

## 🧩 Core Principles

1. **Plug-and-Play**: Start everything with `./start.sh`
2. **Local-First**: No cloud dependencies, all data stays local
3. **Secure by Default**: Encrypted credentials, read-only mounts, API auth
4. **Observable**: Every request logged with full context (request_id, user_id, model_id, source_id)
5. **Extensible**: Easy to add new models, data sources, and workflows

---

## 🔥 Key Features

### 💬 Chat with Local Models
- Multiple models via Ollama, llama.cpp, or LM Studio
- Auto-install missing models
- OpenAI-compatible API (`/api/llm/chat`)
- Every chat logged with answer_id

### 🤖 Meta-Model (Auto-Start)
- Small AI model (`qwen2.5-0.5b`) that starts automatically
- Can create and manage other model containers
- Read-only Docker socket access
- Documented in [autostart-model.md](docs/operations/autostart-model.md)

### 📊 Comprehensive Logging
- **Backend-only logging** (frontend never logs directly)
- Every model request captured: `request_id`, `user_id`, `model_id`, `source_id`, `timestamp`
- Structured JSON logs (JSONL format)
- Sent to Prometheus (metrics) and Loki (logs)
- Visualized in Grafana dashboards

### 🗃️ Model & Data Registry
- Models organized by status: `approved`, `generated`, `quarantine`
- YAML manifests with tags, licenses, and data source links
- Access policies control which models can access which data

### 🔒 Security & Compliance
- JWT authentication
- Bcrypt password hashing
- API key HMAC hashing
- PII encryption (Fernet + PBKDF2)
- Post-quantum-ready (X25519 + ML-KEM planned)
- EU AI Act audit logging

### 📈 Observability Stack (Optional)
- **Prometheus**: Metrics collection (30-day retention)
- **Grafana**: Dashboards for models, requests, and resources
- **Loki**: Log aggregation
- **Fluent Bit**: Log forwarding
- Start with `./start.sh --profile monitoring`

---

## 🔧 Configuration

### Environment Variables

Create `.env` file:

```bash
# Security
JWT_SECRET_KEY=your-secret-key-here
API_SECRET_KEY=your-encryption-key-here

# Meta-Model
META_MODEL_AUTO_START=true
META_MODEL_PATH=/models/qwen2.5-0.5b-instruct-q4_k_m.gguf

# LLM Services
LLAMA_SERVER_URL=http://host.docker.internal:8081/v1
LMSTUDIO_BASE_URL=http://host.docker.internal:1234/v1

# Observability
LOG_LEVEL=INFO
LOG_FORMAT=json
PROMETHEUS_PUSHGATEWAY=http://prometheus:9090

# Grafana
GRAFANA_USER=admin
GRAFANA_PASSWORD=admin

# n8n (optional)
N8N_USERNAME=admin
N8N_PASSWORD=admin
```

### Model Manifests

Add models in `models/manifests/*.yml`:

```yaml
id: my-model
name: My Model
type: llm
status: approved
url: http://localhost:9100
tags: [custom, experimental]
data_sources: [local-files]
license: MIT
auto_start: false
```

### Data Sources

Add sources in `data/sources/*.yml`:

```yaml
id: my-data
name: My Data Source
type: filesystem
path: /app/data/sources/my-data
read_only: true
allowed_models: ["*"]
```

---

## 📖 Documentation

- [Project Vision](docs/aims/project-vision.md) - Complete MVP goals
- [Frontend-Backend Contract](docs/architecture/frontend-backend.md) - API endpoints
- [Request Logging](docs/dataflow/request-logging.md) - Audit flow
- [Auto-Start Model](docs/operations/autostart-model.md) - Meta-model setup
- [Security Baseline](docs/operations/security-baseline.md) - Security controls
- [Encrypted Passwords](passwords/README.md) - Credential management

---

## 🧪 Development

### Requirements

- Docker & Docker Compose
- Models stored locally (e.g., `/Users/lukasbormann/Models/`)
- Optional: LM Studio or llama-server running on host

### Backend Development

```bash
cd backend
pip install -r requirements.txt
uvicorn app:app --reload --port 5000
```

### Frontend Development

```bash
cd frontend
pnpm install
pnpm dev
```

### Run Tests

```bash
# Backend tests
cd backend
pytest

# Frontend tests
cd frontend
pnpm test
```

---

## 🔐 License

See [licenses/](licenses/) for all software licenses:
- Models: Apache-2.0, MIT, etc.
- Dependencies: Various open-source licenses
- Third-party: Documented in [licenses/third-party/](licenses/third-party/)

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Add tests
4. Submit a pull request

---

## 📞 Support

For issues or questions:
1. Check [docs/](docs/) for documentation
2. Review [GitHub Issues](https://github.com/yourusername/localmanager/issues)
3. Contact: your-email@example.com

---

## 🎉 Acknowledgments

Built on top of:
- [llama.cpp](https://github.com/ggerganov/llama.cpp) - Fast LLM inference
- [Ollama](https://ollama.ai/) - Easy model management
- [FastAPI](https://fastapi.tiangolo.com/) - Modern Python web framework
- [Next.js](https://nextjs.org/) - React framework
- [Prometheus](https://prometheus.io/) - Metrics & monitoring
- [Grafana](https://grafana.com/) - Visualization
- [Docker](https://www.docker.com/) - Containerization

---

**LocalManager** - *Your local AI command center* 🚀
