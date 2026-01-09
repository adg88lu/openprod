"""
Data Registry - Manages data sources and access policies
=========================================================

Tracks which models can access which data sources.
"""

import yaml
import json
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional

logger = logging.getLogger(__name__)


class DataRegistry:
    """
    Central registry for data sources.
    
    Structure:
        data/
            sources/        - Data source definitions
            connectors/     - Connector configurations
            schemas/        - Data schemas
            lineage/        - Data lineage records
            access/         - Access policies
    """
    
    def __init__(self, base_path: str = "/app/data"):
        self.base_path = Path(base_path)
        self.sources: Dict[str, Dict[str, Any]] = {}
        self.sources_path = self.base_path / "sources"
        self.access_path = self.base_path / "access"
    
    def load(self):
        """Load all data source definitions"""
        if not self.sources_path.exists():
            logger.warning(f"Sources path does not exist: {self.sources_path}")
            self._load_defaults()
            return
        
        # Load YAML source definitions
        for source_file in self.sources_path.glob("*.yml"):
            try:
                with open(source_file, 'r') as f:
                    source = yaml.safe_load(f)
                    
                    source_id = source.get("id")
                    if source_id:
                        self.sources[source_id] = source
                        logger.info(f"Loaded data source: {source_id}")
            except Exception as e:
                logger.error(f"Failed to load source {source_file}: {e}")
        
        logger.info(f"Loaded {len(self.sources)} data sources from registry")
        
        if not self.sources:
            self._load_defaults()
    
    def _load_defaults(self):
        """Load default data sources"""
        default_sources = [
            {
                "id": "local-files",
                "name": "Local Files",
                "type": "filesystem",
                "path": "/app/data/sources/local",
                "allowed_models": ["*"],
                "tags": ["local", "filesystem"],
                "read_only": True
            }
        ]
        
        for source in default_sources:
            self.sources[source["id"]] = source
        
        logger.info(f"Loaded {len(default_sources)} default data sources")
    
    def get_source(self, source_id: str) -> Optional[Dict[str, Any]]:
        """Get data source by ID"""
        return self.sources.get(source_id)
    
    def list_sources(self) -> List[Dict[str, Any]]:
        """List all data sources"""
        return list(self.sources.values())
    
    def check_access(self, model_id: str, source_id: str) -> bool:
        """
        Check if a model can access a data source.
        
        Args:
            model_id: Model identifier
            source_id: Data source identifier
        
        Returns:
            True if access is allowed
        """
        source = self.get_source(source_id)
        
        if not source:
            return False
        
        allowed_models = source.get("allowed_models", [])
        
        # Wildcard allows all models
        if "*" in allowed_models:
            return True
        
        # Check explicit allow list
        return model_id in allowed_models


# Global instance
data_registry = DataRegistry()

