from fastapi import APIRouter, HTTPException, Depends, Query
from typing import Optional
import logging
from api.auth import verify_token
from logging_db import get_database_data

router = APIRouter(prefix="/api/logging", tags=["logging"])
logger = logging.getLogger(__name__)

def require_admin(user: dict = Depends(verify_token)) -> dict:
    """Require admin access level"""
    if user.get("access_level") != "admin" and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

@router.get("/database")
async def get_logging_database(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user_id: Optional[str] = None,
    role: Optional[str] = None,
    access_level: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    preview: bool = True,
    user: dict = Depends(verify_token)
):
    """
    Get full database data for the database view.
    Admins see everything, others see only their own.
    """
    try:
        is_admin = user.get("access_level") == "admin" or user.get("role") == "admin"
        
        # If not admin, force user_id to be their own
        if not is_admin:
            user_id = user.get("username")
            # Clear other filters that might leak data
            role = None
            access_level = None
            
        result = get_database_data(
            start_date=start_date,
            end_date=end_date,
            user_id=user_id,
            role=role,
            access_level=access_level,
            search_query=search,
            limit=limit,
            offset=offset,
            preview=preview
        )
        return result
    except Exception as e:
        logger.error(f"Error getting database data: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/metrics")
async def get_logging_metrics(user: dict = Depends(verify_token)):
    """
    Get time-series metrics from the logging database.
    Shows request distribution over time.
    """
    try:
        from logging_db import get_connection
        import datetime
        
        conn = get_connection()
        cursor = conn.cursor()
        
        # Get last 24 hours distribution by hour
        cursor.execute("""
            SELECT 
                strftime('%H', created_at) as hour,
                input_type,
                COUNT(*) as count
            FROM requests
            WHERE created_at > datetime('now', '-24 hours')
            GROUP BY hour, input_type
            ORDER BY hour ASC
        """)
        
        rows = cursor.fetchall()
        conn.close()
        
        # Format data for frontend
        hours = {}
        for row in rows:
            hr = row['hour']
            if hr not in hours:
                hours[hr] = {"hour": hr, "chat": 0, "agent": 0, "n8n": 0, "other": 0}
            
            src = row['input_type'] or "other"
            if "chat" in src: hours[hr]["chat"] += row['count']
            elif "agent" in src or "brain" in src: hours[hr]["agent"] += row['count']
            elif "n8n" in src: hours[hr]["n8n"] += row['count']
            else: hours[hr]["other"] += row['count']
            
        return list(hours.values())
    except Exception as e:
        logger.error(f"Error getting logging metrics: {e}")
        return []

@router.get("/preview")
async def get_logging_preview(user: dict = Depends(verify_token)):
    """
    Get a thin preview of the database for the logging card.
    Uses SQLite Logging DB for structured data.
    Admins see total stats, users see their own.
    """
    try:
        from logging_db import get_connection
        conn = get_connection()
        cursor = conn.cursor()
        
        is_admin = user.get("access_level") == "admin" or user.get("role") == "admin"
        username = user.get("username")
        
        if is_admin:
            # Get total requests
            cursor.execute("SELECT COUNT(*) FROM requests")
            total_requests = cursor.fetchone()[0] or 0
            
            # Get total responses
            cursor.execute("SELECT COUNT(*) FROM responses")
            total_responses = cursor.fetchone()[0] or 0
            
            # Get requests in last 5 minutes
            cursor.execute("SELECT COUNT(*) FROM requests WHERE created_at > datetime('now', '-5 minutes')")
            recent_requests = cursor.fetchone()[0] or 0
        else:
            # Get user specific stats
            cursor.execute("SELECT COUNT(*) FROM requests WHERE user_id = ?", (username,))
            total_requests = cursor.fetchone()[0] or 0
            
            cursor.execute("SELECT COUNT(*) FROM responses WHERE request_id IN (SELECT id FROM requests WHERE user_id = ?)", (username,))
            total_responses = cursor.fetchone()[0] or 0
            
            cursor.execute("SELECT COUNT(*) FROM requests WHERE user_id = ? AND created_at > datetime('now', '-5 minutes')", (username,))
            recent_requests = cursor.fetchone()[0] or 0
        
        conn.close()
        
        return {
            "total_conversations": total_requests,
            "total_messages": total_responses,
            "requests_per_minute": round(recent_requests / 5.0, 1)
        }
    except Exception as e:
        logger.error(f"Error getting logging preview: {e}")
        return {
            "total_conversations": 0,
            "total_messages": 0,
            "requests_per_minute": 0
        }

