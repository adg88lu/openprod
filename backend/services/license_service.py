"""
License Service - Based on docker-ai-manager copy 2/backend/license_manager.py
===============================================================================

Manages offline license validation and user accounts.
"""

import json
import os
from datetime import datetime
import logging
from pathlib import Path
from typing import Optional, Dict, Any

from services.security_service import security_service

logger = logging.getLogger(__name__)


class LicenseService:
    """Manages offline license validation and user accounts"""
    
    def __init__(self, license_path='/app/licenses/license.json'):
        self.license_path = Path(license_path)
        self._license_data = None
        self._load_license()
        self._ensure_default_admin()
    
    def _load_license(self):
        """Load license from file"""
        try:
            if self.license_path.exists():
                with open(self.license_path, 'r') as f:
                    self._license_data = json.load(f)
                logger.info("License loaded successfully")
            else:
                logger.warning(f"License file not found: {self.license_path}")
                self._license_data = None
        except Exception as e:
            logger.error(f"Failed to load license: {str(e)}")
            self._license_data = None
    
    def _ensure_default_admin(self):
        """Ensure default admin account exists"""
        if not self._license_data:
            # Create default license with admin account
            self.license_path.parent.mkdir(parents=True, exist_ok=True)
            
            hashed_password = security_service.hash_password("Hallo123!")
            
            self._license_data = {
                "valid": True,
                "expires": "2026-12-31",
                "features": ["models", "apps", "terminal", "custom_models", "workflows", "meta_model"],
                "users": [
                    {
                        "username": "Admin00000001",
                        "password_hash": hashed_password,
                        "role": "admin",
                        "access_level": "admin",
                        "permissions": ["*"],
                        "created": datetime.now().isoformat()
                    }
                ],
                "organization": "LBdanton",
                "license_type": "enterprise"
            }
            
            # Save the default license
            with open(self.license_path, 'w') as f:
                json.dump(self._license_data, f, indent=2)
            
            logger.info("Created default license with admin account: Admin00000001")
    
    def authenticate_user(self, username: str, password: str) -> Optional[Dict[str, Any]]:
        """
        Authenticate user with username and password.
        
        Args:
            username: Username
            password: Password
            
        Returns:
            User data if authenticated, None otherwise
        """
        if not self._license_data or not self.is_valid():
            return None
        
        users = self._license_data.get('users', [])
        user = next((u for u in users if u['username'] == username), None)
        
        if not user:
            return None
        
        if security_service.verify_password(password, user['password_hash']):
            return {
                'username': user['username'],
                'role': user.get('role', 'user'),
                'access_level': user.get('access_level', 'user'),
                'permissions': user.get('permissions', ['chat', 'models:read'])
            }
        
        return None
    
    def is_valid(self) -> bool:
        """Check if license is valid"""
        if not self._license_data:
            return False
        
        # Check if license is marked as valid
        if not self._license_data.get('valid', False):
            return False
        
        # Check expiration date
        expires = self._license_data.get('expires')
        if expires:
            try:
                expire_date = datetime.strptime(expires, '%Y-%m-%d')
                if datetime.now() > expire_date:
                    logger.warning("License has expired")
                    return False
            except ValueError:
                logger.error("Invalid expiration date format in license")
                return False
        
        return True
    
    def get_license_info(self) -> Dict[str, Any]:
        """Get license information"""
        if not self._license_data:
            return {
                'valid': False,
                'error': 'No license found'
            }
        
        return {
            'valid': self.is_valid(),
            'expires': self._license_data.get('expires'),
            'features': self._license_data.get('features', []),
            'organization': self._license_data.get('organization', 'unknown'),
            'license_type': self._license_data.get('license_type', 'unknown')
        }
    
    def has_feature(self, feature: str) -> bool:
        """Check if license includes a specific feature"""
        if not self.is_valid():
            return False
        
        features = self._license_data.get('features', [])
        return feature in features


# Global instance
license_service = LicenseService()

