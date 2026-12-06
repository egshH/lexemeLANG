BEGIN;

CREATE TABLE IF NOT EXISTS lexeme.auth_rate_limits (
    scope TEXT NOT NULL,
    identifier_hash TEXT NOT NULL,
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    attempts INTEGER NOT NULL CHECK (attempts > 0),
    PRIMARY KEY (scope, identifier_hash)
);
CREATE INDEX IF NOT EXISTS auth_rate_limits_window_idx ON lexeme.auth_rate_limits (window_started_at);

INSERT INTO lexeme.roles(code,description) VALUES
  ('user','Regular user'),('editor','Content editor'),('admin','Administrator')
ON CONFLICT(code) DO NOTHING;

INSERT INTO lexeme.permissions(code,description) VALUES
  ('content.read_drafts','Read drafts'),('content.manage','Manage pages and documentation'),
  ('releases.manage','Manage releases'),('users.manage','Manage users'),
  ('settings.manage','Manage settings'),('audit.read','Read audit logs'),
  ('early_access.manage','Review requests and manage grants')
ON CONFLICT(code) DO NOTHING;

INSERT INTO lexeme.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM lexeme.roles r JOIN lexeme.permissions p ON
  (r.code='admin' AND p.code IN ('content.read_drafts','content.manage','releases.manage','users.manage','settings.manage','audit.read','early_access.manage'))
  OR (r.code='editor' AND p.code IN ('content.read_drafts','content.manage'))
ON CONFLICT DO NOTHING;

INSERT INTO lexeme.site_settings(key,value) VALUES
  ('allow_registration','true'),('downloads_enabled','false')
ON CONFLICT(key) DO NOTHING;

COMMIT;
