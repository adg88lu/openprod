"""
Access Control - role + scope policy enforcement

Checks DB policies: can_use_model, get_allowed_data_scopes, decorator.
"""
import logging
import json
from typing import List, Optional
from functools import wraps
from flask import jsonify, request
from flask_jwt_extended import get_jwt_identity, get_jwt
from logging_db import get_connection
from logging_service import log_access_event

logger = logging.getLogger(__name__)

def get_user_role(username: str) -> str:
    """Get user role from DB (fallback: 'user')."""
    try:
        conn = get_connection()
        cursor = conn.cursor()
        row = cursor.execute('SELECT role FROM users WHERE username=?', (username,)).fetchone()
        conn.close()
        return row['role'] if row else 'user'
    except Exception as e:
        logger.warning(f"Failed to get user role for {username}: {e}")
        return 'user'

def can_use_model(username: str, model_id: str) -> bool:
    """
    Check if user can use model (based on role + policies).
    
    For now: admin can use any; others need explicit policy or no restrictions.
    """
    role = get_user_role(username)
    if role == 'admin':
        return True
    
    try:
        conn = get_connection()
        cursor = conn.cursor()
        # Check if model exists
        model = cursor.execute('SELECT id FROM models WHERE id=?', (model_id,)).fetchone()
        if not model:
            logger.warning(f"Model {model_id} not found in registry")
            return False
        
        # Check policies (if any exist for this model, user must have matching role)
        policies = cursor.execute('''
            SELECT allowed_roles_json FROM model_scope_policy WHERE model_id=?
        ''', (model_id,)).fetchall()
        
        if not policies:
            # No policies = open access
            conn.close()
            return True
        
        # Check if user role is in any policy
        for policy in policies:
            allowed_roles = json.loads(policy['allowed_roles_json'] or '[]')
            if role in allowed_roles:
                conn.close()
                return True
        
        conn.close()
        return False
    except Exception as e:
        logger.error(f"Access check error for {username}/{model_id}: {e}")
        return False

def get_allowed_data_scopes(username: str, model_id: str) -> List[str]:
    """
    Get list of allowed scope keys for user+model combination.
    
    Returns: ['code:backend', 'docs:compliance', ...]
    """
    role = get_user_role(username)
    if role == 'admin':
        # Admin gets all scopes
        try:
            conn = get_connection()
            cursor = conn.cursor()
            scopes = cursor.execute('SELECT key FROM data_scopes').fetchall()
            conn.close()
            return [s['key'] for s in scopes]
        except Exception:
            return []
    
    try:
        conn = get_connection()
        cursor = conn.cursor()
        # Get scopes from policies where user role is allowed
        policies = cursor.execute('''
            SELECT msp.scope_id, msp.allowed_roles_json, ds.key
            FROM model_scope_policy msp
            JOIN data_scopes ds ON msp.scope_id = ds.id
            WHERE msp.model_id=?
        ''', (model_id,)).fetchall()
        
        allowed_keys = []
        for policy in policies:
            allowed_roles = json.loads(policy['allowed_roles_json'] or '[]')
            if role in allowed_roles:
                allowed_keys.append(policy['key'])
        
        conn.close()
        return allowed_keys
    except Exception as e:
        logger.error(f"Failed to get scopes for {username}/{model_id}: {e}")
        return []

def require_model_access(model_id_param: str = 'model_id'):
    """
    Decorator to enforce model access check.
    
    Usage:
        @require_model_access('model_id')  # reads from request JSON or args
        def my_endpoint():
            ...
    """
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            try:
                username = get_jwt_identity()
                if not username:
                    return jsonify({'error': 'Authentication required'}), 401
                
                # Get model_id from request
                model_id = None
                if request.is_json:
                    model_id = request.get_json().get(model_id_param)
                if not model_id:
                    model_id = request.args.get(model_id_param)
                if not model_id:
                    model_id = kwargs.get(model_id_param)
                
                if not model_id:
                    # No model specified - allow (will be handled by endpoint)
                    return f(*args, **kwargs)
                
                # Check access
                if not can_use_model(username, model_id):
                    log_access_event(username, model_id, None, 'denied', 
                                    reason='User role not authorized for model')
                    logger.warning(f"❌ Access denied: {username} → {model_id}")
                    return jsonify({'error': f'Access denied for model: {model_id}'}), 403
                
                # Log granted
                log_access_event(username, model_id, None, 'granted')
                return f(*args, **kwargs)
                
            except Exception as e:
                logger.error(f"Access control error: {e}", exc_info=True)
                return jsonify({'error': 'Access control failed'}), 500
        
        return decorated_function
    return decorator
