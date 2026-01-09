"""
Logging DB - Encrypted SQLite for requests/responses/access/metrics

Schema: users, models, data_scopes, model_scope_policy, requests, responses,
        access_events, container_blueprints, container_metrics
"""
import sqlite3
import os
import logging
from datetime import datetime
from typing import Optional

logger = logging.getLogger(__name__)

DB_PATH = os.getenv('LOG_DB_PATH', '/app/data/logging.db')
DB_ENCRYPT = os.getenv('DB_ENCRYPT', 'false').lower() == 'true'
DB_KEY = os.getenv('LOG_DB_KEY', '')

def get_connection():
    """Get DB connection (with encryption if enabled)."""
    # Ensure directory exists
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    
    conn = sqlite3.connect(DB_PATH)
    if DB_ENCRYPT and DB_KEY:
        # SQLCipher pragma (requires pysqlcipher3 or sqlcipher build)
        try:
            conn.execute(f"PRAGMA key = '{DB_KEY}'")
        except Exception as e:
            logger.warning(f"Encryption pragma failed (SQLCipher not available?): {e}")
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    """Initialize schema with all tables + indexes."""
    conn = get_connection()
    cursor = conn.cursor()
    
    # Users
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            role TEXT NOT NULL,
            azure_oid TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Models (registry source of truth)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS models (
            id TEXT PRIMARY KEY,
            type TEXT NOT NULL,
            name TEXT NOT NULL,
            base_url TEXT,
            version TEXT,
            capabilities_json TEXT,
            allowed_scopes_json TEXT,
            status TEXT DEFAULT 'unknown',
            config_hash TEXT,
            last_health_at TEXT,
            baseline INTEGER DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    
    # Data Scopes
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS data_scopes (
            id TEXT PRIMARY KEY,
            key TEXT UNIQUE NOT NULL,
            description TEXT,
            default_ro INTEGER DEFAULT 1,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    ''', [])
    
    # Model Scope Policy
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS model_scope_policy (
            id TEXT PRIMARY KEY,
            model_id TEXT NOT NULL,
            scope_id TEXT NOT NULL,
            allowed_roles_json TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(model_id) REFERENCES models(id),
            FOREIGN KEY(scope_id) REFERENCES data_scopes(id)
        )
    ''')
    
    # Requests
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS requests (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            model_id TEXT,
            conversation_id TEXT,
            title TEXT,
            input_preview TEXT,
            scopes_json TEXT,
            access_level TEXT,
            input_type TEXT,
            status TEXT DEFAULT 'pending',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(model_id) REFERENCES models(id)
        )
    ''')
    
    # Responses (1:1 with requests)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS responses (
            request_id TEXT PRIMARY KEY,
            output_preview TEXT,
            output_type TEXT,
            token_usage_json TEXT,
            latency_ms REAL,
            status TEXT,
            artefact_refs_json TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(request_id) REFERENCES requests(id)
        )
    ''')
    
    # Access Events
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS access_events (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            model_id TEXT,
            scope_id TEXT,
            action TEXT NOT NULL,
            reason TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(model_id) REFERENCES models(id),
            FOREIGN KEY(scope_id) REFERENCES data_scopes(id)
        )
    ''')
    
    # Container Blueprints (meta-model outputs)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS container_blueprints (
            id TEXT PRIMARY KEY,
            author_model_id TEXT,
            target_type TEXT,
            blueprint_text TEXT NOT NULL,
            config_hash TEXT,
            applied_flag INTEGER DEFAULT 0,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(author_model_id) REFERENCES models(id)
        )
    ''')
    
    # Container Metrics (optional, can also export to Prometheus directly)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS container_metrics (
            id TEXT PRIMARY KEY,
            model_id TEXT NOT NULL,
            cpu_pct REAL,
            mem_mb REAL,
            req_count INTEGER,
            error_rate REAL,
            observed_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(model_id) REFERENCES models(id)
        )
    ''')
    
    # Indexes
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_requests_model_created ON requests(model_id, created_at)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_requests_user_created ON requests(user_id, created_at)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_responses_status ON responses(status)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_access_events_scope_created ON access_events(scope_id, created_at)')
    cursor.execute('CREATE INDEX IF NOT EXISTS idx_container_metrics_model_observed ON container_metrics(model_id, observed_at)')
    
    conn.commit()
    conn.close()
    logger.info(f"✅ Logging DB initialized at {DB_PATH} (encrypt={DB_ENCRYPT})")

def upsert_model(conn, model_id, **kwargs):
    """Upsert model entry."""
    cursor = conn.cursor()
    existing = cursor.execute('SELECT id FROM models WHERE id=?', (model_id,)).fetchone()
    if existing:
        set_clause = ', '.join([f'{k}=?' for k in kwargs.keys()]) + ', updated_at=?'
        cursor.execute(f'UPDATE models SET {set_clause} WHERE id=?',
                      list(kwargs.values()) + [datetime.utcnow().isoformat(), model_id])
    else:
        cols = ['id'] + list(kwargs.keys()) + ['created_at', 'updated_at']
        vals = [model_id] + list(kwargs.values()) + [datetime.utcnow().isoformat(), datetime.utcnow().isoformat()]
        placeholders = ','.join(['?']*len(cols))
        cursor.execute(f'INSERT INTO models ({",".join(cols)}) VALUES ({placeholders})', vals)
    conn.commit()

def get_database_data(
    start_date=None,
    end_date=None,
    user_id=None,
    role=None,
    access_level=None,
    search_query=None,
    limit=100,
    offset=0,
    preview=True
):
    """Get full database data for the database view with filtering."""
    conn = get_connection()
    cursor = conn.cursor()
    
    query = """
        SELECT 
            r.id,
            r.created_at as timestamp,
            'user' as role,
            r.user_id,
            r.input_preview as content,
            r.model_id as model,
            r.access_level,
            res.token_usage_json,
            res.latency_ms,
            res.status
        FROM requests r
        LEFT JOIN responses res ON r.id = res.request_id
        WHERE 1=1
    """
    
    # We use a UNION to show both requests and responses if needed, 
    # but the frontend expect rows with a 'role' field.
    # In the new schema, requests and responses are 1:1.
    # We'll return one row per request, enriched with response data.
    
    params = []
    
    if start_date:
        query += " AND r.created_at >= ?"
        params.append(start_date)
    if end_date:
        query += " AND r.created_at <= ?"
        params.append(end_date)
    if user_id:
        query += " AND r.user_id LIKE ?"
        params.append(f"%{user_id}%")
    if access_level:
        query += " AND r.access_level = ?"
        params.append(access_level)
    if search_query:
        query += " AND (r.input_preview LIKE ? OR res.output_preview LIKE ?)"
        params.append(f"%{search_query}%")
        params.append(f"%{search_query}%")
        
    # Get total count before pagination
    count_query = f"SELECT COUNT(*) FROM ({query})"
    cursor.execute(count_query, params)
    total = cursor.fetchone()[0]
    
    # Sort and paginate
    query += " ORDER BY r.created_at DESC LIMIT ? OFFSET ?"
    params.extend([limit, offset])
    
    cursor.execute(query, params)
    rows = cursor.fetchall()
    
    data = []
    for row in rows:
        row_dict = dict(row)
        # Parse JSON fields if necessary
        if row_dict.get('token_usage_json'):
            import json
            try:
                usage = json.loads(row_dict['token_usage_json'])
                row_dict['tokens_input'] = usage.get('prompt_tokens', 0)
                row_dict['tokens_output'] = usage.get('completion_tokens', 0)
                row_dict['total_tokens'] = usage.get('total_tokens', usage.get('prompt_tokens', 0) + usage.get('completion_tokens', 0))
            except:
                pass
        
        # In preview mode, we might want to truncate content
        if preview and row_dict.get('content'):
            row_dict['content'] = row_dict['content'][:100] + "..." if len(row_dict['content']) > 100 else row_dict['content']
            
        data.append(row_dict)
        
    conn.close()
    return {
        "data": data,
        "total": total,
        "limit": limit,
        "offset": offset
    }

if __name__ == '__main__':
    init_db()
    print("Schema created successfully!")

