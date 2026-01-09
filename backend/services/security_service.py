"""
Security Service - Based on docker-ai-manager copy 2/backend/security.py
=========================================================================

Provides:
- API key hashing (HMAC-SHA256)
- PII encryption (Fernet + PBKDF2)
- Access control checks
- Password hashing (bcrypt)
"""

import os
import hmac
import hashlib
import logging
import bcrypt
from typing import Optional, Dict, Any
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.backends import default_backend
import base64

logger = logging.getLogger(__name__)


class SecurityService:
    """Manages encryption, hashing, and access control"""
    
    def __init__(self):
        # Get secret key from environment or generate one
        self.secret_key = os.getenv('API_SECRET_KEY', self._generate_secret_key())
        self.encryption_key = self._derive_encryption_key()
        self.cipher = Fernet(self.encryption_key)
    
    def _generate_secret_key(self) -> str:
        """Generate a secret key for HMAC"""
        return base64.urlsafe_b64encode(os.urandom(32)).decode()
    
    def _derive_encryption_key(self) -> bytes:
        """Derive encryption key from secret using PBKDF2"""
        kdf = PBKDF2HMAC(
            algorithm=hashes.SHA256(),
            length=32,
            salt=b'localmanager_salt',  # In production, use random salt per encryption
            iterations=100000,
            backend=default_backend()
        )
        key = base64.urlsafe_b64encode(kdf.derive(self.secret_key.encode()))
        return key
    
    def hash_api_key(self, api_key: str) -> str:
        """
        Hash API key using HMAC-SHA256.
        
        Args:
            api_key: Plain API key
            
        Returns:
            HMAC-SHA256 hash of the API key
        """
        return hmac.new(
            self.secret_key.encode(),
            api_key.encode(),
            hashlib.sha256
        ).hexdigest()
    
    def verify_api_key(self, api_key: str, stored_hash: str) -> bool:
        """
        Verify API key against stored hash.
        
        Args:
            api_key: Plain API key to verify
            stored_hash: Stored hash to compare against
            
        Returns:
            True if API key matches hash
        """
        computed_hash = self.hash_api_key(api_key)
        return hmac.compare_digest(computed_hash, stored_hash)
    
    def encrypt_pii(self, data: str) -> str:
        """
        Encrypt PII data at rest (for GDPR compliance).
        
        Args:
            data: Plain text data to encrypt
            
        Returns:
            Encrypted data (base64 encoded)
        """
        if not data:
            return data
        try:
            encrypted = self.cipher.encrypt(data.encode())
            return base64.urlsafe_b64encode(encrypted).decode()
        except Exception as e:
            logger.error(f"Failed to encrypt data: {e}")
            return data  # Fallback to plain text if encryption fails
    
    def decrypt_pii(self, encrypted_data: str) -> str:
        """
        Decrypt PII data.
        
        Args:
            encrypted_data: Encrypted data (base64 encoded)
            
        Returns:
            Decrypted plain text
        """
        if not encrypted_data:
            return encrypted_data
        try:
            decoded = base64.urlsafe_b64decode(encrypted_data.encode())
            decrypted = self.cipher.decrypt(decoded)
            return decrypted.decode()
        except Exception as e:
            logger.error(f"Failed to decrypt data: {e}")
            return encrypted_data  # Return as-is if decryption fails
    
    def hash_password(self, password: str) -> str:
        """
        Hash password using bcrypt.
        
        Args:
            password: Plain password
            
        Returns:
            Bcrypt hash
        """
        return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
    
    def verify_password(self, password: str, password_hash: str) -> bool:
        """
        Verify password against hash.
        
        Args:
            password: Plain password
            password_hash: Stored hash
            
        Returns:
            True if password matches
        """
        try:
            return bcrypt.checkpw(password.encode('utf-8'), password_hash.encode('utf-8'))
        except Exception as e:
            logger.error(f"Password verification error: {e}")
            return False
    
    def hash_user_id(self, user_id: str) -> str:
        """
        Hash user ID for data minimization (GDPR).
        
        Args:
            user_id: Plain user ID
            
        Returns:
            SHA256 hash of user ID
        """
        return hashlib.sha256(user_id.encode()).hexdigest()
    
    def check_access_level(self, user_access_level: str, required_level: str) -> bool:
        """
        Check if user has sufficient access level.
        
        Access hierarchy: admin > developer > user
        
        Args:
            user_access_level: User's access level
            required_level: Required access level
            
        Returns:
            True if user has sufficient access
        """
        levels = {'user': 1, 'developer': 2, 'admin': 3}
        user_level = levels.get(user_access_level, 0)
        required = levels.get(required_level, 1)
        return user_level >= required


# Global instance
security_service = SecurityService()

