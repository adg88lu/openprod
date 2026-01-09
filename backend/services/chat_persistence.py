"""
Chat Persistence Module

Stores chat conversations in SQLite for audit logging and history retrieval.
Each conversation includes:
- conversation_id, user_id, timestamps
- Full payload sent to LM Studio (messages + model/temperature/max_tokens/system_prompt)
- Full LM Studio response (content + reasoning + metrics)
- Provenance metadata (source_ids, prompt_hash, model_version)
- GDPR compliance fields (legal_basis, consent_id, retention_until)
"""

import sqlite3
import json
import os
import logging
import hashlib
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional
from pathlib import Path
from security import security_manager

from config import config

logger = logging.getLogger(__name__)

# Configuration for GDPR compliance
ENCRYPT_PII = os.getenv('ENCRYPT_PII', 'false').lower() == 'true'
DEFAULT_RETENTION_DAYS = int(os.getenv('DEFAULT_RETENTION_DAYS', '365'))

class ChatPersistence:
    """SQLite-based chat conversation storage for audit logging."""
    
    def __init__(self, db_path: str = None):
        """
        Initialize chat persistence database.
        
        Args:
            db_path: Path to SQLite database file. Defaults to data/chats.db
        """
        if db_path is None:
            # Use config.DATA_DIR if available, otherwise default to "data"
            data_dir = Path(config.DATA_DIR if hasattr(config, 'DATA_DIR') else "data")
            data_dir.mkdir(parents=True, exist_ok=True)
            db_path = str(data_dir / "chats.db")
        
        self.db_path = db_path
        self.use_encryption = config.DB_ENCRYPT if hasattr(config, 'DB_ENCRYPT') else False
        self.encryption_key = config.DB_ENCRYPT_KEY if hasattr(config, 'DB_ENCRYPT_KEY') else None
        
        if self.use_encryption and not self.encryption_key:
            logger.warning("DB_ENCRYPT=true but DB_ENCRYPT_KEY not set. Database will not be encrypted.")
            self.use_encryption = False
        
        self.init_database()
    
    def _get_connection(self):
        """
        Get database connection, with encryption support if enabled.
        
        Returns:
            sqlite3.Connection or pysqlcipher3.dbapi2.Connection
        """
        if self.use_encryption:
            try:
                import pysqlcipher3.dbapi2 as sqlcipher
                conn = sqlcipher.connect(self.db_path)
                # Set encryption key
                conn.execute(f"PRAGMA key='{self.encryption_key}'")
                return conn
            except ImportError:
                logger.error("pysqlcipher3 not installed. Install with: pip install pysqlcipher3")
                logger.warning("Falling back to unencrypted SQLite")
                self.use_encryption = False
            except Exception as e:
                logger.error(f"Failed to open encrypted database: {e}")
                logger.warning("Falling back to unencrypted SQLite")
                self.use_encryption = False
        
        return sqlite3.connect(self.db_path)
    
    def init_database(self):
        """Initialize SQLite database with optimized schema and FTS5 full-text search."""
        conn = self._get_connection()
        conn.execute("PRAGMA journal_mode=WAL")  # Write-ahead logging for performance
        conn.execute("PRAGMA synchronous=NORMAL")
        conn.execute("PRAGMA cache_size=10000")
        
        # Create conversations table with credential/API key tracking and GDPR fields
        conn.execute("""
            CREATE TABLE IF NOT EXISTS conversations (
                conversation_id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                user_id_hash TEXT,
                api_key_hash TEXT,
                credential_source TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                title TEXT,
                model TEXT,
                temperature REAL,
                max_tokens INTEGER,
                system_prompt TEXT,
                legal_basis TEXT,
                consent_id TEXT,
                retention_until TIMESTAMP,
                deleted_at TIMESTAMP,
                anonymized BOOLEAN DEFAULT 0
            )
        """)
        
        # Create messages table with provenance and access control
        conn.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                conversation_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT,
                reasoning TEXT,
                timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                latency_ms REAL,
                tokens_input INTEGER,
                tokens_output INTEGER,
                total_tokens INTEGER,
                model_used TEXT,
                model_version TEXT,
                request_id TEXT,
                error TEXT,
                access_level TEXT DEFAULT 'user',
                source_ids TEXT,
                prompt_hash TEXT,
                message_hash TEXT,
                FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id)
            )
        """)
        
        # Create FTS5 virtual table for full-text search on all content
        conn.execute("""
            CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
                content,
                reasoning,
                conversation_id UNINDEXED,
                role UNINDEXED,
                content_rowid='id',
                content='messages'
            )
        """)
        
        # Create triggers to keep FTS5 in sync with messages table
        conn.execute("""
            CREATE TRIGGER IF NOT EXISTS messages_fts_insert AFTER INSERT ON messages BEGIN
                INSERT INTO messages_fts(rowid, content, reasoning, conversation_id, role)
                VALUES (new.id, new.content, new.reasoning, new.conversation_id, new.role);
            END
        """)
        
        conn.execute("""
            CREATE TRIGGER IF NOT EXISTS messages_fts_delete AFTER DELETE ON messages BEGIN
                DELETE FROM messages_fts WHERE rowid = old.id;
            END
        """)
        
        conn.execute("""
            CREATE TRIGGER IF NOT EXISTS messages_fts_update AFTER UPDATE ON messages BEGIN
                DELETE FROM messages_fts WHERE rowid = old.id;
                INSERT INTO messages_fts(rowid, content, reasoning, conversation_id, role)
                VALUES (new.id, new.content, new.reasoning, new.conversation_id, new.role);
            END
        """)
        
        # Create indexes for performance and GDPR compliance
        conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp DESC)")  # DESC for faster ORDER BY timestamp DESC
        conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_role ON messages(role)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_access_level ON messages(access_level)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_prompt_hash ON messages(prompt_hash)")
        # Composite index for common query pattern: timestamp + role + access_level
        conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_timestamp_role_access ON messages(timestamp DESC, role, access_level)")
        # Composite index for conversation + timestamp (for conversation history)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_conv_timestamp ON messages(conversation_id, timestamp DESC)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conversations_user_hash ON conversations(user_id_hash)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conversations_updated ON conversations(updated_at)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conversations_api_key ON conversations(api_key_hash)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conversations_retention ON conversations(retention_until)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conversations_deleted ON conversations(deleted_at)")
        # Composite index for user + timestamp (for user-specific queries)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conversations_user_updated ON conversations(user_id, updated_at DESC)")
        
        # Migration: Add missing columns to messages table if they don't exist
        try:
            cursor = conn.cursor()
            cursor.execute("PRAGMA table_info(messages)")
            message_columns = [row[1] for row in cursor.fetchall()]
            
            if 'deleted_at' not in message_columns:
                conn.execute("ALTER TABLE messages ADD COLUMN deleted_at TIMESTAMP")
                logger.info("Added deleted_at column to messages table")
            
            if 'anonymized' not in message_columns:
                conn.execute("ALTER TABLE messages ADD COLUMN anonymized BOOLEAN DEFAULT 0")
                logger.info("Added anonymized column to messages table")
        except Exception as e:
            logger.warning(f"Messages migration check failed (may already exist): {e}")
        
        # Migration: Add missing columns to conversations table if they don't exist
        try:
            cursor = conn.cursor()
            cursor.execute("PRAGMA table_info(conversations)")
            conv_columns = [row[1] for row in cursor.fetchall()]
            
            if 'user_id_hash' not in conv_columns:
                conn.execute("ALTER TABLE conversations ADD COLUMN user_id_hash TEXT")
                logger.info("Added user_id_hash column to conversations table")
            
            if 'retention_until' not in conv_columns:
                conn.execute("ALTER TABLE conversations ADD COLUMN retention_until TIMESTAMP")
                logger.info("Added retention_until column to conversations table")
            
            if 'legal_basis' not in conv_columns:
                conn.execute("ALTER TABLE conversations ADD COLUMN legal_basis TEXT DEFAULT 'contractual'")
                logger.info("Added legal_basis column to conversations table")
            
            if 'consent_id' not in conv_columns:
                conn.execute("ALTER TABLE conversations ADD COLUMN consent_id TEXT")
                logger.info("Added consent_id column to conversations table")
        except Exception as e:
            logger.warning(f"Conversations migration check failed (may already exist): {e}")
        
        conn.commit()
        conn.close()
        logger.info(f"Chat persistence database initialized at {self.db_path} with FTS5 search")
    
    def save_message(
        self,
        conversation_id: str,
        user_id: str,
        role: str,
        content: str = None,
        reasoning: str = None,
        payload: Dict[str, Any] = None,
        response: Dict[str, Any] = None,
        error: str = None,
        api_key_hash: str = None,
        credential_source: str = None,
        access_level: str = 'user',
        source_ids: List[str] = None,
        prompt_hash: str = None,
        legal_basis: str = None,
        consent_id: str = None
    ) -> bool:
        """
        Save a chat message to the database.
        
        Args:
            conversation_id: Unique conversation identifier
            user_id: User identifier (from JWT)
            role: Message role ("user" or "assistant")
            content: Message content (for assistant messages, from LM Studio)
            reasoning: Reasoning text (for assistant messages, from LM Studio)
            payload: Full request payload sent to LM Studio
            response: Full response from LM Studio (includes metrics)
            error: Error message if request failed
        
        Returns:
            True if successful, False otherwise
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            # Extract data from payload and response
            model = payload.get("model") if payload else None
            temperature = payload.get("temperature") if payload else None
            max_tokens = payload.get("max_tokens") if payload else None
            system_prompt = payload.get("system_prompt") if payload else None
            
            latency_ms = response.get("latency_ms") if response else None
            usage = response.get("usage", {}) if response else {}
            tokens_input = usage.get("prompt_tokens", 0)
            tokens_output = usage.get("completion_tokens", 0)
            total_tokens = usage.get("total_tokens", tokens_input + tokens_output)
            model_used = response.get("model") if response else None
            request_id = response.get("request_id") if response else None
            
            # For user messages, content comes from payload
            if role == "user" and payload:
                user_messages = payload.get("messages", [])
                if user_messages:
                    last_user_msg = user_messages[-1]
                    if last_user_msg.get("role") == "user":
                        content = last_user_msg.get("content", "")
            
            # For assistant messages, extract from response
            if role == "assistant" and response:
                content = response.get("content", "") or response.get("answer", "")
                reasoning = response.get("reasoning", "")
            
            # Encrypt PII if enabled
            if ENCRYPT_PII:
                if content:
                    content = security_manager.encrypt_pii(content)
                if reasoning:
                    reasoning = security_manager.encrypt_pii(reasoning)
                if system_prompt:
                    system_prompt = security_manager.encrypt_pii(system_prompt)
            
            # Hash user ID for data minimization (optional)
            user_id_hash = security_manager.hash_user_id(user_id)
            
            # Calculate message hash for tamper detection
            timestamp_str = datetime.now().isoformat()
            message_content = f"{content or ''}{reasoning or ''}{timestamp_str}"
            message_hash = hashlib.sha256(message_content.encode()).hexdigest()
            
            # Calculate prompt hash for provenance
            if not prompt_hash and payload:
                prompt_text = json.dumps(payload.get("messages", []), sort_keys=True)
                prompt_hash = hashlib.sha256(prompt_text.encode()).hexdigest()
            
            # Set retention date (GDPR compliance)
            retention_until = datetime.now() + timedelta(days=DEFAULT_RETENTION_DAYS)
            
            # Insert or update conversation
            cursor.execute("""
                INSERT OR REPLACE INTO conversations (
                    conversation_id, user_id, user_id_hash, updated_at, model, temperature, max_tokens, system_prompt,
                    api_key_hash, credential_source, legal_basis, consent_id, retention_until
                ) VALUES (?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                conversation_id, user_id, user_id_hash, model, temperature, max_tokens, system_prompt,
                api_key_hash, credential_source, legal_basis, consent_id, retention_until
            ))
            
            # Insert message (FTS5 will be updated automatically via trigger)
            source_ids_json = json.dumps(source_ids) if source_ids else None
            model_version = response.get("model_version") if response else None
            
            cursor.execute("""
                INSERT INTO messages (
                    conversation_id, role, content, reasoning, latency_ms,
                    tokens_input, tokens_output, total_tokens, model_used, model_version,
                    request_id, error, access_level, source_ids, prompt_hash, message_hash
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                conversation_id, role, content, reasoning, latency_ms,
                tokens_input, tokens_output, total_tokens, model_used, model_version,
                request_id, error, access_level, source_ids_json, prompt_hash, message_hash
            ))
            
            conn.commit()
            conn.close()
            return True
            
        except Exception as e:
            logger.error(f"Failed to save message: {e}")
            return False
    
    def get_conversation(self, conversation_id: str) -> Optional[Dict[str, Any]]:
        """
        Retrieve a conversation with all messages.
        
        Args:
            conversation_id: Conversation identifier
        
        Returns:
            Dictionary with conversation metadata and messages, or None if not found
        """
        try:
            conn = self._get_connection()
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            # Get conversation metadata
            cursor.execute("SELECT * FROM conversations WHERE conversation_id = ?", (conversation_id,))
            conv_row = cursor.fetchone()
            
            if not conv_row:
                conn.close()
                return None
            
            # Get all messages
            cursor.execute("""
                SELECT * FROM messages 
                WHERE conversation_id = ? 
                ORDER BY timestamp ASC
            """, (conversation_id,))
            message_rows = cursor.fetchall()
            
            conn.close()
            
            # Convert to dict and decrypt PII if enabled
            conversation = dict(conv_row)
            messages = []
            for row in message_rows:
                msg_dict = dict(row)
                if ENCRYPT_PII:
                    if msg_dict.get('content'):
                        msg_dict['content'] = security_manager.decrypt_pii(msg_dict['content'])
                    if msg_dict.get('reasoning'):
                        msg_dict['reasoning'] = security_manager.decrypt_pii(msg_dict['reasoning'])
                messages.append(msg_dict)
            conversation["messages"] = messages
            
            return conversation
            
        except Exception as e:
            logger.error(f"Failed to get conversation: {e}")
            return None
    
    def get_user_conversations(self, user_id: str, limit: int = 10) -> List[Dict[str, Any]]:
        """
        Get recent conversations for a user.
        
        Args:
            user_id: User identifier
            limit: Maximum number of conversations to return
        
        Returns:
            List of conversation dictionaries (without messages)
        """
        try:
            conn = self._get_connection()
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            cursor.execute("""
                SELECT * FROM conversations 
                WHERE user_id = ? 
                ORDER BY updated_at DESC 
                LIMIT ?
            """, (user_id, limit))
            
            rows = cursor.fetchall()
            conn.close()
            
            return [dict(row) for row in rows]
            
        except Exception as e:
            logger.error(f"Failed to get user conversations: {e}")
            return []
    
    def get_latest_conversation(self, user_id: str) -> Optional[Dict[str, Any]]:
        """
        Get the most recent conversation for a user.
        
        Args:
            user_id: User identifier
        
        Returns:
            Latest conversation with messages, or None if no conversations exist
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            cursor.execute("""
                SELECT conversation_id FROM conversations 
                WHERE user_id = ? 
                ORDER BY updated_at DESC 
                LIMIT 1
            """, (user_id,))
            
            row = cursor.fetchone()
            conn.close()
            
            if row:
                conversation_id = row[0]
                return self.get_conversation(conversation_id)
            
            return None
            
        except Exception as e:
            logger.error(f"Failed to get latest conversation: {e}")
            return None
    
    def search_messages(
        self,
        query: str,
        user_id: str = None,
        api_key_hash: str = None,
        user_access_level: str = 'user',
        limit: int = 50,
        offset: int = 0
    ) -> List[Dict[str, Any]]:
        """
        Full-text search across all messages using FTS5.
        
        Args:
            query: Search query string
            user_id: Filter by user ID (optional)
            api_key_hash: Filter by API key hash (optional, for credential-based access)
            limit: Maximum number of results
            offset: Offset for pagination
        
        Returns:
            List of matching messages with conversation context
        """
        try:
            conn = self._get_connection()
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            # Build WHERE clause for access control and GDPR compliance
            where_clauses = []
            params = []
            
            # MANDATORY: User ID must be provided (no anonymous default)
            if not user_id:
                logger.warning("search_messages called without user_id - rejecting for security")
                return []
            
            where_clauses.append("c.user_id = ?")
            params.append(user_id)
            
            # API key filter (if provided)
            if api_key_hash:
                where_clauses.append("c.api_key_hash = ?")
                params.append(api_key_hash)
            
            # Access level enforcement - user can only see messages at their level or below
            where_clauses.append("""
                (m.access_level = 'user' OR 
                 (m.access_level = 'developer' AND ? IN ('developer', 'admin')) OR
                 (m.access_level = 'admin' AND ? = 'admin'))
            """)
            params.append(user_access_level)
            params.append(user_access_level)
            
            # GDPR: Exclude deleted/anonymized conversations
            where_clauses.append("(c.deleted_at IS NULL AND c.anonymized = 0)")
            
            where_sql = " AND " + " AND ".join(where_clauses) if where_clauses else ""
            
            # FTS5 search query
            params.insert(0, query)  # Add query as first parameter
            
            cursor.execute(f"""
                SELECT 
                    m.id, m.conversation_id, m.role, m.content, m.reasoning,
                    m.timestamp, m.latency_ms, m.tokens_input, m.tokens_output,
                    m.total_tokens, m.model_used, m.model_version, m.request_id, m.error, m.access_level,
                    m.source_ids, m.prompt_hash, m.message_hash,
                    c.user_id, c.title, c.model, c.created_at
                FROM messages_fts fts
                JOIN messages m ON fts.rowid = m.id
                JOIN conversations c ON m.conversation_id = c.conversation_id
                WHERE messages_fts MATCH ? {where_sql}
                ORDER BY m.timestamp DESC
                LIMIT ? OFFSET ?
            """, params + [limit, offset])
            
            rows = cursor.fetchall()
            
            # Decrypt PII if enabled
            if ENCRYPT_PII:
                decrypted_rows = []
                for row in rows:
                    row_dict = dict(row)
                    if row_dict.get('content'):
                        row_dict['content'] = security_manager.decrypt_pii(row_dict['content'])
                    if row_dict.get('reasoning'):
                        row_dict['reasoning'] = security_manager.decrypt_pii(row_dict['reasoning'])
                    decrypted_rows.append(row_dict)
                rows = decrypted_rows
            
            rows = cursor.fetchall()
            conn.close()
            
            return [dict(row) for row in rows]
            
        except Exception as e:
            logger.error(f"Failed to search messages: {e}")
            return []
    
    def get_messages_by_credential(
        self,
        api_key_hash: str,
        limit: int = 100
    ) -> List[Dict[str, Any]]:
        """
        Get all messages accessible by a specific API key/credential.
        
        Args:
            api_key_hash: Hashed API key or credential identifier
            limit: Maximum number of messages to return
        
        Returns:
            List of messages accessible with this credential
        """
        try:
            conn = self._get_connection()
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            cursor.execute("""
                SELECT 
                    m.*, c.user_id, c.title, c.model, c.credential_source
                FROM messages m
                JOIN conversations c ON m.conversation_id = c.conversation_id
                WHERE c.api_key_hash = ?
                ORDER BY m.timestamp DESC
                LIMIT ?
            """, (api_key_hash, limit))
            
            rows = cursor.fetchall()
            conn.close()
            
            return [dict(row) for row in rows]
            
        except Exception as e:
            logger.error(f"Failed to get messages by credential: {e}")
            return []
    
    def get_statistics(self, user_id: str = None) -> Dict[str, Any]:
        """
        Get database statistics for monitoring and analytics.
        
        Args:
            user_id: Filter by user ID (optional)
        
        Returns:
            Dictionary with statistics
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            stats = {}
            
            # Total conversations
            if user_id:
                cursor.execute("SELECT COUNT(*) FROM conversations WHERE user_id = ?", (user_id,))
            else:
                cursor.execute("SELECT COUNT(*) FROM conversations")
            stats['total_conversations'] = cursor.fetchone()[0]
            
            # Total messages
            if user_id:
                cursor.execute("""
                    SELECT COUNT(*) FROM messages m
                    JOIN conversations c ON m.conversation_id = c.conversation_id
                    WHERE c.user_id = ?
                """, (user_id,))
            else:
                cursor.execute("SELECT COUNT(*) FROM messages")
            stats['total_messages'] = cursor.fetchone()[0]
            
            # Total tokens
            if user_id:
                cursor.execute("""
                    SELECT 
                        SUM(total_tokens) as total,
                        SUM(tokens_input) as input,
                        SUM(tokens_output) as output
                    FROM messages m
                    JOIN conversations c ON m.conversation_id = c.conversation_id
                    WHERE c.user_id = ? AND total_tokens IS NOT NULL
                """, (user_id,))
            else:
                cursor.execute("""
                    SELECT 
                        SUM(total_tokens) as total,
                        SUM(tokens_input) as input,
                        SUM(tokens_output) as output
                    FROM messages
                    WHERE total_tokens IS NOT NULL
                """)
            token_row = cursor.fetchone()
            stats['total_tokens'] = token_row[0] or 0
            stats['tokens_input'] = token_row[1] or 0
            stats['tokens_output'] = token_row[2] or 0
            
            # Average latency
            if user_id:
                cursor.execute("""
                    SELECT AVG(latency_ms) FROM messages m
                    JOIN conversations c ON m.conversation_id = c.conversation_id
                    WHERE c.user_id = ? AND latency_ms IS NOT NULL
                """, (user_id,))
            else:
                cursor.execute("SELECT AVG(latency_ms) FROM messages WHERE latency_ms IS NOT NULL")
            stats['avg_latency_ms'] = cursor.fetchone()[0] or 0
            
            conn.close()
            return stats
            
        except Exception as e:
            logger.error(f"Failed to get statistics: {e}")
            return {}
    
    def delete_user_data(self, user_id: str, anonymize: bool = True) -> int:
        """
        Delete or anonymize all data for a user (GDPR "Right to be Forgotten").
        
        Args:
            user_id: User ID to delete/anonymize
            anonymize: If True, anonymize data instead of deleting (for audit trail)
        
        Returns:
            Number of conversations affected
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            user_id_hash = security_manager.hash_user_id(user_id)
            
            if anonymize:
                # Anonymize user data
                cursor.execute("""
                    UPDATE conversations 
                    SET user_id = ?, user_id_hash = ?, anonymized = 1, deleted_at = CURRENT_TIMESTAMP
                    WHERE user_id = ? AND deleted_at IS NULL
                """, (f"anon_{user_id_hash}", security_manager.hash_user_id(f"anon_{user_id}"), user_id))
            else:
                # Hard delete
                cursor.execute("""
                    UPDATE conversations 
                    SET deleted_at = CURRENT_TIMESTAMP
                    WHERE user_id = ? AND deleted_at IS NULL
                """, (user_id,))
            
            affected = cursor.rowcount
            conn.commit()
            conn.close()
            
            logger.info(f"Deleted/anonymized {affected} conversations for user {user_id}")
            return affected
            
        except Exception as e:
            logger.error(f"Failed to delete user data: {e}")
            return 0
    
    def purge_expired_data(self) -> int:
        """
        Purge conversations past retention period (GDPR compliance).
        
        Returns:
            Number of conversations purged
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            cursor.execute("""
                UPDATE conversations 
                SET deleted_at = CURRENT_TIMESTAMP
                WHERE retention_until < CURRENT_TIMESTAMP 
                AND deleted_at IS NULL
            """)
            
            affected = cursor.rowcount
            conn.commit()
            conn.close()
            
            logger.info(f"Purged {affected} expired conversations")
            return affected
            
        except Exception as e:
            logger.error(f"Failed to purge expired data: {e}")
            return 0

    def get_logging_preview(self) -> Dict[str, Any]:
        """
        Get a thin preview of the database for the logging card.
        Returns stats and recent conversations/messages.
        Optimized for speed - uses COUNT(*) and minimal data.
        """
        try:
            conn = self._get_connection()
            cursor = conn.cursor()
            
            # Quick counts (much faster than get_statistics which does multiple queries)
            cursor.execute("SELECT COUNT(*) FROM conversations WHERE deleted_at IS NULL")
            total_conversations = cursor.fetchone()[0] or 0
            
            cursor.execute("SELECT COUNT(*) FROM messages WHERE deleted_at IS NULL")
            total_messages = cursor.fetchone()[0] or 0
            
            # Get only 3 most recent conversations (minimal data)
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute("""
                SELECT 
                    conversation_id, updated_at, model
                FROM conversations
                WHERE deleted_at IS NULL
                ORDER BY updated_at DESC
                LIMIT 3
            """)
            recent_conversations = [
                {
                    'conversation_id': row[0],
                    'updated_at': row[1],
                    'model': row[2]
                }
                for row in cursor.fetchall()
            ]
            
            # Calculate requests per minute (last 5 minutes) - BEFORE closing connection
            cursor.execute("""
                SELECT COUNT(*) FROM messages
                WHERE timestamp > datetime('now', '-5 minutes')
                AND role = 'user'
                AND deleted_at IS NULL
            """)
            recent_requests = cursor.fetchone()[0] or 0
            requests_per_minute = recent_requests / 5.0 if recent_requests > 0 else 0
            
            # Calculate workflow executions per minute (last 5 minutes)
            cursor.execute("""
                SELECT COUNT(*) FROM messages
                WHERE timestamp > datetime('now', '-5 minutes')
                AND role = 'system'
                AND content LIKE 'Workflow execution:%'
                AND deleted_at IS NULL
            """)
            recent_workflows = cursor.fetchone()[0] or 0
            workflows_per_minute = recent_workflows / 5.0 if recent_workflows > 0 else 0
            
            conn.close()
            
            return {
                'total_conversations': total_conversations,
                'total_messages': total_messages,
                'requests_per_minute': round(requests_per_minute, 1),
                'workflows_per_minute': round(workflows_per_minute, 1),
                'recent_conversations': recent_conversations,
                'recent_messages': []  # Skip recent messages for speed
            }
            
        except Exception as e:
            logger.error(f"Failed to get logging preview: {e}")
            return {
                'total_conversations': 0,
                'total_messages': 0,
                'recent_conversations': [],
                'recent_messages': []
            }

    def get_database_data(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        user_id: Optional[str] = None,
        role: Optional[str] = None,
        access_level: Optional[str] = None,
        search_query: Optional[str] = None,
        limit: int = 100,
        offset: int = 0,
        preview: bool = False
    ) -> Dict[str, Any]:
        """
        Get full database data for the database view with filtering.
        Supports date range, user_id, role, access_level, and full-text search.
        Returns paginated results with total count.
        """
        try:
            conn = self._get_connection()
            # Optimize for read-only queries in preview mode
            if preview:
                conn.execute("PRAGMA read_uncommitted=1")  # Allow dirty reads for better performance
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            # Build WHERE clause - start with tautology to allow AND conditions
            where_clauses = ["1=1", "c.deleted_at IS NULL", "m.deleted_at IS NULL"]
            params = []
            
            if start_date:
                where_clauses.append("m.timestamp >= ?")
                params.append(start_date)
            
            if end_date:
                where_clauses.append("m.timestamp <= ?")
                params.append(end_date)
            
            if user_id:
                where_clauses.append("c.user_id = ?")
                params.append(user_id)
            
            if role:
                where_clauses.append("m.role = ?")
                params.append(role)
            
            if access_level:
                where_clauses.append("m.access_level = ?")
                params.append(access_level)
            
            where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"
            
            # Select fields - exclude content and reasoning in preview mode for faster loading
            if preview:
                # Preview mode: completely exclude content and reasoning (don't even load them from DB)
                # This makes loading MUCH faster as we don't transfer large text fields
                select_fields = """
                    m.id, m.conversation_id, m.role,
                    NULL as content,
                    NULL as reasoning,
                    m.timestamp, m.latency_ms, m.tokens_input, m.tokens_output,
                    m.total_tokens, m.model_used, m.model_version, m.request_id,
                    m.error, m.access_level, m.source_ids, m.prompt_hash,
                    c.user_id, c.title, c.model, c.created_at, c.credential_source
                """
            else:
                # Full mode: include all fields
                select_fields = """
                    m.id, m.conversation_id, m.role, m.content, m.reasoning,
                    m.timestamp, m.latency_ms, m.tokens_input, m.tokens_output,
                    m.total_tokens, m.model_used, m.model_version, m.request_id,
                    m.error, m.access_level, m.source_ids, m.prompt_hash,
                    c.user_id, c.title, c.model, c.created_at, c.credential_source
                """
            
            # If search query, use FTS5
            if search_query:
                # For FTS queries, we need to add AND before the additional conditions
                # Remove "1=1" from where_sql since FTS MATCH already provides the WHERE clause
                additional_conditions = [c for c in where_clauses if c != "1=1"]
                additional_sql = " AND " + " AND ".join(additional_conditions) if additional_conditions else ""
                
                cursor.execute(f"""
                    SELECT {select_fields}
                    FROM messages_fts fts
                    JOIN messages m ON fts.rowid = m.id
                    JOIN conversations c ON m.conversation_id = c.conversation_id
                    WHERE messages_fts MATCH ?{additional_sql}
                    ORDER BY m.timestamp DESC
                    LIMIT ? OFFSET ?
                """, [search_query] + params + [limit, offset])
            else:
                cursor.execute(f"""
                    SELECT {select_fields}
                    FROM messages m
                    JOIN conversations c ON m.conversation_id = c.conversation_id
                    WHERE {where_sql}
                    ORDER BY m.timestamp DESC
                    LIMIT ? OFFSET ?
                """, params + [limit, offset])
            
            rows = cursor.fetchall()
            
            # Get total count for pagination
            if search_query:
                # Use same additional conditions as main query
                additional_conditions = [c for c in where_clauses if c != "1=1"]
                additional_sql = " AND " + " AND ".join(additional_conditions) if additional_conditions else ""
                
                cursor.execute(f"""
                    SELECT COUNT(*) FROM messages_fts fts
                    JOIN messages m ON fts.rowid = m.id
                    JOIN conversations c ON m.conversation_id = c.conversation_id
                    WHERE messages_fts MATCH ?{additional_sql}
                """, [search_query] + params)
            else:
                cursor.execute(f"""
                    SELECT COUNT(*) FROM messages m
                    JOIN conversations c ON m.conversation_id = c.conversation_id
                    WHERE {where_sql}
                """, params)
            
            total_count = cursor.fetchone()[0]
            
            conn.close()
            
            # Decrypt PII if enabled (only in full mode, not preview)
            if not preview:
                try:
                    from security import security_manager
                    ENCRYPT_PII = os.getenv('ENCRYPT_PII', 'false').lower() == 'true'
                    if ENCRYPT_PII:
                        decrypted_rows = []
                        for row in rows:
                            row_dict = dict(row)
                            if row_dict.get('content'):
                                row_dict['content'] = security_manager.decrypt_pii(row_dict['content'])
                            if row_dict.get('reasoning'):
                                row_dict['reasoning'] = security_manager.decrypt_pii(row_dict['reasoning'])
                            decrypted_rows.append(row_dict)
                        rows = decrypted_rows
                except:
                    pass  # If encryption not available, continue without decryption
            
            return {
                'data': [dict(row) for row in rows],
                'total': total_count,
                'limit': limit,
                'offset': offset
            }
            
        except Exception as e:
            logger.error(f"Failed to get database data: {e}")
            return {
                'data': [],
                'total': 0,
                'limit': limit,
                'offset': offset
            }
    
    def export_user_data(self, user_id: str) -> Dict[str, Any]:
        """
        Export all user data (GDPR "Right to Access").
        
        Args:
            user_id: User ID to export data for
        
        Returns:
            Dictionary with all user data
        """
        try:
            conversations = self.get_user_conversations(user_id, limit=10000)
            full_data = []
            
            for conv in conversations:
                conv_id = conv.get('conversation_id')
                if conv_id:
                    full_conv = self.get_conversation(conv_id)
                    if full_conv:
                        full_data.append(full_conv)
            
            return {
                'user_id': user_id,
                'exported_at': datetime.now().isoformat(),
                'conversations': full_data,
                'count': len(full_data)
            }
            
        except Exception as e:
            logger.error(f"Failed to export user data: {e}")
            return {'error': str(e)}

