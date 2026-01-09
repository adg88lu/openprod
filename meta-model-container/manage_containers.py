#!/usr/bin/env python3
"""
Meta-Model Container Management Script
Allows the AI model to create/manage Docker containers
"""
import docker
import sys
import json

client = docker.from_env()

def list_containers():
    """List all containers"""
    containers = client.containers.list(all=True)
    return [{
        'id': c.id[:12],
        'name': c.name,
        'status': c.status,
        'image': c.image.tags[0] if c.image.tags else 'none'
    } for c in containers]

def create_model_container(model_id, model_path, port=9100):
    """Create a new model container"""
    try:
        container = client.containers.run(
            'ghcr.io/ggerganov/llama.cpp:server',
            name=f'meta-created-{model_id.replace("/", "-")}',
            detach=True,
            ports={f'{port}/tcp': port},
            volumes={
                model_path: {'bind': '/model', 'mode': 'ro'}
            },
            command=[
                'llama-server',
                '--host', '0.0.0.0',
                '--port', str(port),
                '--model', '/model',
                '--threads', '8', # Optimized for M4/M5 Performance cores
                '--ctx-size', '4096'
            ],
            labels={
                'lb.ai.meta-created': 'true',
                'lb.ai.model_id': model_id
            }
        )
        return {'success': True, 'container_id': container.id, 'port': port}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def stop_container(container_name_or_id):
    """Stop a container"""
    try:
        container = client.containers.get(container_name_or_id)
        container.stop()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def restart_container(container_name_or_id):
    """Restart a container"""
    try:
        container = client.containers.get(container_name_or_id)
        container.restart()
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({'error': 'No command specified'}))
        sys.exit(1)
    
    command = sys.argv[1]
    
    if command == 'list':
        print(json.dumps(list_containers()))
    elif command == 'create' and len(sys.argv) >= 4:
        model_id = sys.argv[2]
        model_path = sys.argv[3]
        port = int(sys.argv[4]) if len(sys.argv) > 4 else 9100
        print(json.dumps(create_model_container(model_id, model_path, port)))
    elif command == 'stop' and len(sys.argv) >= 3:
        print(json.dumps(stop_container(sys.argv[2])))
    elif command == 'restart' and len(sys.argv) >= 3:
        print(json.dumps(restart_container(sys.argv[2])))
    else:
        print(json.dumps({'error': 'Invalid command'}))

