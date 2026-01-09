"""
n8n Auto-Setup Script

Automatically creates OpenAI credential and AI Agent workflow in n8n.
This script runs on backend startup to ensure n8n is ready to use.
"""

import os
import json
import logging
import requests
import time
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)


class N8nSetup:
    """Automatically sets up n8n with OpenAI credential and AI Agent workflow"""
    
    def __init__(self, n8n_base_url: str = "http://n8n:5678", backend_url: str = "http://host.docker.internal:5001", n8n_api_key: str = "n8n-localmanager-api-key-2026"):
        """
        Initialize n8n setup.
        
        Args:
            n8n_base_url: Base URL for n8n (default: http://n8n:5678 for Docker)
            backend_url: Backend URL for OpenAI API (default: http://host.docker.internal:5001)
            n8n_api_key: n8n API Key for API access
        """
        self.n8n_base_url = n8n_base_url.rstrip('/')
        self.n8n_api_url = f"{self.n8n_base_url}/api/v1"
        self.backend_url = backend_url.rstrip('/')
        self.n8n_auth = ("admin", "admin")  # Default n8n credentials
        self.n8n_api_key = n8n_api_key
        self.n8n_username = "admin"
        self.n8n_password = "admin"
        self.credential_name = "LM Studio OpenAI"
        self.workflow_name = "AI Agent"
    
    def wait_for_n8n(self, max_retries: int = 30, delay: int = 2) -> bool:
        """
        Wait for n8n to be ready.
        
        Args:
            max_retries: Maximum number of retries
            delay: Delay between retries in seconds
        
        Returns:
            True if n8n is ready, False otherwise
        """
        logger.info("Waiting for n8n to be ready...")
        for i in range(max_retries):
            try:
                response = requests.get(
                    f"{self.n8n_base_url}/healthz",
                    timeout=5
                )
                if response.status_code == 200:
                    logger.info("✅ n8n is ready")
                    return True
            except:
                pass
            
            if i < max_retries - 1:
                time.sleep(delay)
        
        logger.warning("⚠️ n8n is not ready after waiting")
        return False
    
    def create_openai_credential(self) -> Optional[str]:
        """
        Check if OpenAI credential exists in n8n.
        
        Note: Credentials must be created manually via n8n UI because the API requires an API key.
        This function only checks if the credential exists.
        
        Returns:
            Credential ID if found, None otherwise
        """
        try:
            # Check if credential already exists
            existing_creds = self._list_credentials()
            for cred in existing_creds:
                if cred.get("name") == self.credential_name:
                    logger.info(f"✅ Credential '{self.credential_name}' found (ID: {cred.get('id')})")
                    return cred.get("id")
            
            # Credential not found - user needs to create it manually
            logger.warning(f"⚠️ Credential '{self.credential_name}' not found. Please create it manually in n8n UI.")
            logger.info(f"   Instructions: Go to n8n → Credentials → Add → OpenAI API")
            logger.info(f"   Name: {self.credential_name}")
            logger.info(f"   API Key: test (any value)")
            logger.info(f"   Base URL: {self.backend_url}/api/llm/v1")
            return None
                
        except Exception as e:
            logger.error(f"❌ Error checking credentials: {str(e)}", exc_info=True)
            return None
    
    def _list_credentials(self) -> list:
        """List all credentials from n8n"""
        try:
            session = requests.Session()
            session.auth = self.n8n_auth
            session.headers.update({"X-N8N-API-KEY": self.n8n_api_key})
            response = session.get(
                f"{self.n8n_api_url}/credentials",
                timeout=10
            )
            if response.status_code == 200:
                return response.json().get("data", [])
            return []
        except:
            return []
    
    def create_ai_agent_workflow(self, credential_id: Optional[str] = None) -> Optional[str]:
        """
        Create AI Agent workflow with OpenAI credential.
        
        Args:
            credential_id: Credential ID to use
        
        Returns:
            Workflow ID if successful, None otherwise
        """
        try:
            # Check if workflow already exists
            existing_workflows = self._list_workflows()
            for workflow in existing_workflows:
                if workflow.get("name") == self.workflow_name:
                    workflow_id = workflow.get("id")
                    logger.info(f"✅ Workflow '{self.workflow_name}' already exists (ID: {workflow_id})")
                    # Make sure it's active
                    self._activate_workflow(workflow_id)
                    return workflow_id
            
            # Create workflow with Webhook trigger + OpenAI Chat node
            # Webhook allows execution via API, Manual Trigger for UI testing
            workflow_data = {
                "name": self.workflow_name,
                "nodes": [
                    {
                        "parameters": {
                            "httpMethod": "POST",
                            "path": "ai-agent",
                            "options": {}
                        },
                        "id": "webhook-trigger-1",
                        "name": "Webhook",
                        "type": "n8n-nodes-base.webhook",
                        "typeVersion": 1,
                        "position": [250, 300],
                        "webhookId": ""  # Will be generated by n8n
                    },
                    {
                        "parameters": {},
                        "id": "manual-trigger-1",
                        "name": "Manual Trigger",
                        "type": "n8n-nodes-base.manualTrigger",
                        "typeVersion": 1,
                        "position": [250, 500]
                    },
                    {
                        "parameters": {
                            "operation": "complete",
                            "model": "gpt-4",
                            "messages": {
                                "values": [
                                    {
                                        "role": "user",
                                        "content": "={{ $json.body.query || $json.query || 'Hello' }}"
                                    }
                                ]
                            },
                            "options": {}
                        },
                        "id": "openai-chat-1",
                        "name": "OpenAI Chat",
                        "type": "n8n-nodes-base.openAi",
                        "typeVersion": 1,
                        "position": [450, 300],
                        "credentials": {
                            "openAiApi": {
                                "id": credential_id,
                                "name": self.credential_name
                            }
                        } if credential_id else {}
                    }
                ],
                "connections": {
                    "Webhook": {
                        "main": [
                            [
                                {
                                    "node": "OpenAI Chat",
                                    "type": "main",
                                    "index": 0
                                }
                            ]
                        ]
                    },
                    "Manual Trigger": {
                        "main": [
                            [
                                {
                                    "node": "OpenAI Chat",
                                    "type": "main",
                                    "index": 0
                                }
                            ]
                        ]
                    }
                },
                "active": True,
                "settings": {
                    "executionOrder": "v1"
                }
            }
            
            # Use session with Basic Auth + API Key for workflows API
            session = requests.Session()
            session.auth = self.n8n_auth
            session.headers.update({"X-N8N-API-KEY": self.n8n_api_key})
            
            response = session.post(
                f"{self.n8n_api_url}/workflows",
                json=workflow_data,
                timeout=10
            )
            
            if response.status_code in [200, 201]:
                workflow_id = response.json().get("id")
                logger.info(f"✅ Created workflow '{self.workflow_name}' (ID: {workflow_id})")
                return workflow_id
            else:
                logger.error(f"❌ Failed to create workflow: {response.status_code} - {response.text}")
                return None
                
        except Exception as e:
            logger.error(f"❌ Error creating workflow: {str(e)}", exc_info=True)
            return None
    
    def _list_workflows(self) -> list:
        """List all workflows from n8n"""
        try:
            session = requests.Session()
            session.auth = self.n8n_auth
            session.headers.update({"X-N8N-API-KEY": self.n8n_api_key})
            response = session.get(
                f"{self.n8n_api_url}/workflows",
                timeout=10
            )
            if response.status_code == 200:
                return response.json().get("data", [])
            return []
        except:
            return []
    
    def _activate_workflow(self, workflow_id: str) -> bool:
        """Activate a workflow"""
        try:
            session = requests.Session()
            session.auth = self.n8n_auth
            session.headers.update({"X-N8N-API-KEY": self.n8n_api_key})
            response = session.post(
                f"{self.n8n_api_url}/workflows/{workflow_id}/activate",
                timeout=10
            )
            return response.status_code in [200, 201]
        except:
            return False
    
    def setup(self) -> Dict[str, Any]:
        """
        Run complete setup: wait for n8n, create credential, create workflow.
        
        Returns:
            Dict with setup results
        """
        logger.info("🚀 Starting n8n auto-setup...")
        
        # Wait for n8n to be ready
        if not self.wait_for_n8n():
            return {
                "success": False,
                "error": "n8n is not ready",
                "credential_id": None,
                "workflow_id": None
            }
        
        # Check for credential (must be created manually)
        credential_id = self.create_openai_credential()
        
        # Create workflow anyway (will work once credential is created)
        # Use a placeholder credential ID if not found
        if not credential_id:
            logger.warning("⚠️ Creating workflow without credential - credential must be added manually")
            # Try to create workflow anyway - user can connect credential later
            credential_id = "placeholder"  # Will be replaced when credential is found
        
        # Wait a bit
        time.sleep(2)
        
        # Create workflow
        workflow_id = self.create_ai_agent_workflow(credential_id if credential_id != "placeholder" else None)
        if not workflow_id:
            return {
                "success": False,
                "error": "Failed to create workflow",
                "credential_id": credential_id,
                "workflow_id": None
            }
        
        logger.info("✅ n8n setup complete!")
        return {
            "success": True,
            "error": None,
            "credential_id": credential_id,
            "workflow_id": workflow_id,
            "credential_name": self.credential_name,
            "workflow_name": self.workflow_name
        }


def setup_n8n():
    """Main setup function - can be called from app.py"""
    # Determine backend URL based on environment
    if os.path.exists('/.dockerenv'):
        # Running in Docker
        backend_url = os.getenv('BACKEND_URL', 'http://host.docker.internal:5001')
    else:
        # Running on host
        backend_url = os.getenv('BACKEND_URL', 'http://localhost:5001')
    
    n8n_url = os.getenv('N8N_URL', 'http://n8n:5678')
    
    setup = N8nSetup(n8n_base_url=n8n_url, backend_url=backend_url)
    return setup.setup()


if __name__ == "__main__":
    # Run setup when called directly
    logging.basicConfig(level=logging.INFO)
    result = setup_n8n()
    print(json.dumps(result, indent=2))

