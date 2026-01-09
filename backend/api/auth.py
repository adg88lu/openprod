"""
Authentication API - Based on existing projects
================================================

Handles login, JWT tokens, and user authentication.
"""

from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
from jose import JWTError, jwt
from datetime import datetime, timedelta
import logging
import os

from services.license_service import license_service

logger = logging.getLogger(__name__)

router = APIRouter()
security = HTTPBearer()

# JWT configuration
JWT_SECRET = os.getenv("JWT_SECRET_KEY", "change-me-in-production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str
    user: dict


def create_access_token(user_data: dict) -> str:
    """Create JWT access token"""
    expires = datetime.utcnow() + timedelta(hours=JWT_EXPIRATION_HOURS)
    to_encode = {
        **user_data,
        "exp": expires,
        "iat": datetime.utcnow()
    }
    return jwt.encode(to_encode, JWT_SECRET, algorithm=JWT_ALGORITHM)


def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    """Verify JWT token and return user data"""
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except JWTError as e:
        logger.warning(f"Invalid token: {e}")
        raise HTTPException(status_code=401, detail="Invalid or expired token")


@router.post("/login", response_model=LoginResponse)
async def login(request: LoginRequest):
    """
    Authenticate user and return JWT token.
    
    Request:
        {
            "username": "Admin00000001",
            "password": "Hallo123!"
        }
    
    Response:
        {
            "access_token": "eyJ...",
            "token_type": "bearer",
            "user": {
                "username": "Admin00000001",
                "role": "admin",
                "access_level": "admin",
                "permissions": ["*"]
            }
        }
    """
    # Validate license
    if not license_service.is_valid():
        raise HTTPException(
            status_code=403,
            detail="Invalid or expired license"
        )
    
    # Authenticate user
    user = license_service.authenticate_user(request.username, request.password)
    
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password"
        )
    
    # Create JWT token
    access_token = create_access_token(user)
    
    logger.info(f"User logged in: {user['username']} (role={user['role']})")
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.get("/me")
async def get_current_user(user: dict = Depends(verify_token)):
    """Get current user info from token"""
    return {
        "username": user.get("username"),
        "role": user.get("role"),
        "access_level": user.get("access_level"),
        "permissions": user.get("permissions", [])
    }


@router.get("/status")
async def get_auth_status(user: dict = Depends(verify_token)):
    """
    Check auth status and return user info.
    Matches the expected format for the frontend AuthContext.
    """
    return {
        "authenticated": True,
        "user": user,
        "access_level": user.get("access_level", "user")
    }


@router.get("/license")
async def get_license_info(user: dict = Depends(verify_token)):
    """Get license information"""
    return license_service.get_license_info()

