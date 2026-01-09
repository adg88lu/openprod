# Encrypted Password Management
================================

This folder contains encrypted credential documents that control access to the system.

## Structure

```
passwords/
├── plaintext/                  # Templates (never contain real passwords!)
│   ├── login-access.md        # User auth template
│   ├── model-approval.md      # Model approval template  
│   └── data-approval.md       # Data access template
├── login-access.md.enc        # Encrypted user credentials
├── model-approval.md.enc      # Encrypted model approvals
└── data-approval.md.enc       # Encrypted data grants
```

## Security Features

1. **File-level encryption**: Each document is encrypted with AES-256-GCM
2. **Hybrid key exchange**: X25519 + ML-KEM (Kyber) for post-quantum resistance
3. **12-month rotation**: Keys rotate automatically every 12 months
4. **Audit logging**: All decrypt operations are logged

## Usage

### Decryption

To decrypt a file for editing:

```bash
# Decrypt login credentials
python scripts/decrypt_passwords.py login-access.md.enc > temp_login.md

# Edit
nano temp_login.md

# Re-encrypt
python scripts/encrypt_passwords.py temp_login.md login-access.md.enc

# Securely delete temp file
shred -u temp_login.md
```

### Integration

The backend can decrypt these files at runtime to:
- Authenticate users (`login-access.md.enc`)
- Check model approvals (`model-approval.md.enc`)
- Verify data access grants (`data-approval.md.enc`)

## Document Schemas

### login-access.md

```markdown
# Login Access Control

## Users

### Admin00000001
- Role: admin
- Access Level: admin
- Permissions: ["*"]
- Password Hash: bcrypt$2b$...
- Created: 2026-01-05
- Last Rotation: 2026-01-05
- Next Rotation: 2027-01-05
```

### model-approval.md

```markdown
# Model Approval Registry

## Approved Models

### qwen2.5-0.5b
- Status: approved
- Version: 1.0
- Approved By: Admin00000001
- Approved Date: 2026-01-05
- License Verified: Yes
- Security Scan: Passed
- Auto-Start: Yes
```

### data-approval.md

```markdown
# Data Access Approval

## Data Sources

### local-files
- Status: approved
- Type: filesystem
- Path: /app/data/sources/local
- Read Only: Yes
- Allowed Models: ["*"]
- Approved By: Admin00000001
- Approved Date: 2026-01-05
```

## Key Management

Keys are stored separately from encrypted files:
- Primary key: Environment variable `PASSWORD_ENCRYPTION_KEY`
- Backup key: Hardware security module (HSM) or secure vault
- Recovery key: Offline backup (printed QR code)

## Compliance

This setup supports:
- **GDPR**: Data minimization, encryption at rest
- **EU AI Act**: Audit trail for model access
- **SOC 2**: Access control, encryption, logging
- **Post-Quantum**: ML-KEM (Kyber) key exchange

## Next Steps

1. Generate encryption keys
2. Encrypt template files with real credentials
3. Test decrypt/encrypt cycle
4. Set up key rotation automation
5. Create recovery procedures
