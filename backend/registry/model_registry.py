"""
Model Registry - Manages approved and generated models
=======================================================

Loads model manifests from the models/ directory structure.
"""

import yaml
import json
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional

logger = logging.getLogger(__name__)


class ModelRegistry:
    """
    Central registry for all models.
    
    Structure:
        models/
            approved/       - Vetted, production-ready models
            generated/      - AI-generated models
            quarantine/     - Blocked or untested models
            manifests/      - YAML manifests with metadata
    """
    
    def __init__(self, base_path: str = "/app/models"):
        self.base_path = Path(base_path)
        self.models: Dict[str, Dict[str, Any]] = {}
        self.manifests_path = self.base_path / "manifests"
    
    def load(self):
        """Load all model manifests"""
        if not self.manifests_path.exists():
            logger.warning(f"Manifests path does not exist: {self.manifests_path}")
            self._load_defaults()
            return
        
        # Load YAML manifests
        for manifest_file in self.manifests_path.glob("*.yml"):
            try:
                with open(manifest_file, 'r') as f:
                    manifest = yaml.safe_load(f)
                    
                    model_id = manifest.get("id")
                    if model_id:
                        self.models[model_id] = manifest
                        logger.info(f"Loaded model manifest: {model_id}")
            except Exception as e:
                logger.error(f"Failed to load manifest {manifest_file}: {e}")
        
        logger.info(f"Loaded {len(self.models)} models from registry")
        
        # If no models loaded, use defaults
        if not self.models:
            self._load_defaults()
    
    def _load_defaults(self):
        """Load default models if no manifests found"""
        default_models = [
            {
                "id": "qwen2.5-0.5b",
                "name": "Qwen 2.5 0.5B",
                "type": "llm",
                "status": "approved",
                "url": "http://host.docker.internal:8082",
                "tags": ["meta-model", "auto-start", "small"],
                "data_sources": [],
                "license": "Apache-2.0"
            },
            {
                "id": "default",
                "name": "Default LLM",
                "type": "llm",
                "status": "approved",
                "url": "http://host.docker.internal:8081/v1",
                "tags": ["default"],
                "data_sources": [],
                "license": "Unknown"
            }
        ]
        
        for model in default_models:
            self.models[model["id"]] = model
        
        logger.info(f"Loaded {len(default_models)} default models")
    
    def get_model(self, model_id: str) -> Optional[Dict[str, Any]]:
        """Get model by ID"""
        return self.models.get(model_id)
    
    def list_models(self, status: Optional[str] = None) -> List[Dict[str, Any]]:
        """
        List all models, optionally filtered by status.
        
        Args:
            status: Filter by status (approved, generated, quarantine)
        
        Returns:
            List of model dicts
        """
        models = list(self.models.values())
        
        if status:
            models = [m for m in models if m.get("status") == status]
        
        return models
    
    def get_model_manifest(self, model_id: str) -> Optional[Dict[str, Any]]:
        """Get full manifest for a model"""
        manifest_file = self.manifests_path / f"{model_id}.yml"
        
        if not manifest_file.exists():
            return self.get_model(model_id)  # Return in-memory data
        
        try:
            with open(manifest_file, 'r') as f:
                return yaml.safe_load(f)
        except Exception as e:
            logger.error(f"Failed to load manifest for {model_id}: {e}")
            return None


# Global instance
model_registry = ModelRegistry()

