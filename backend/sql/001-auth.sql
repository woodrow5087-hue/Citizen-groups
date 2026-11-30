-- Reviewed migration candidate. Apply only to a new isolated synthetic database.
BEGIN;
DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='rally_backend') THEN CREATE ROLE rally_backend NOLOGIN NOSUPERUSER NOBYPASSRLS; END IF; END $$;
CREATE SCHEMA rally_auth;
REVOKE ALL ON SCHEMA rally_auth FROM PUBLIC;
GRANT USAGE ON SCHEMA rally_auth TO rally_backend;
CREATE TABLE rally_auth.organizations (org_id text PRIMARY KEY, slug text UNIQUE NOT NULL, CHECK(length(org_id) BETWEEN 1 AND 100));
CREATE TABLE rally_auth.grants (
 org_id text NOT NULL REFERENCES rally_auth.organizations, grant_id text NOT NULL,
 issuer text NOT NULL, subject text NOT NULL, provider_org text NOT NULL,
 person_id text NOT NULL, group_id text NOT NULL, version text NOT NULL,
 role text NOT NULL CHECK(role IN ('member','leader')),
 scope text NOT NULL CHECK(scope='groups:read'), active boolean NOT NULL,
 adult boolean NOT NULL, consent boolean NOT NULL,
 PRIMARY KEY(org_id,grant_id), UNIQUE(org_id,issuer,subject,provider_org)
);
-- Any authorization-affecting registry edit invalidates existing session versions,
-- even if an operator forgets to advance a manually supplied version.
CREATE FUNCTION rally_auth.advance_grant_version() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF ROW(NEW.issuer,NEW.subject,NEW.provider_org,NEW.person_id,NEW.group_id,NEW.role,NEW.scope,NEW.active,NEW.adult,NEW.consent) IS DISTINCT FROM ROW(OLD.issuer,OLD.subject,OLD.provider_org,OLD.person_id,OLD.group_id,OLD.role,OLD.scope,OLD.active,OLD.adult,OLD.consent) THEN NEW.version='g-'||gen_random_uuid()::text; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER grant_version BEFORE UPDATE ON rally_auth.grants FOR EACH ROW EXECUTE FUNCTION rally_auth.advance_grant_version();
CREATE TABLE rally_auth.bindings (org_id text NOT NULL REFERENCES rally_auth.organizations, digest text NOT NULL, csrf_hash text NOT NULL, generation text NOT NULL DEFAULT '', expires bigint NOT NULL, PRIMARY KEY(org_id,digest));
CREATE TABLE rally_auth.pending (org_id text NOT NULL REFERENCES rally_auth.organizations, state_hash text NOT NULL, binding_hash text NOT NULL, envelope jsonb NOT NULL, expires bigint NOT NULL, PRIMARY KEY(org_id,state_hash));
CREATE TABLE rally_auth.redemptions (org_id text NOT NULL REFERENCES rally_auth.organizations, digest text NOT NULL, expires bigint NOT NULL, PRIMARY KEY(org_id,digest));
CREATE TABLE rally_auth.credentials (org_id text NOT NULL, credential_id text NOT NULL, grant_id text NOT NULL, envelope jsonb NOT NULL, expires bigint NOT NULL, PRIMARY KEY(org_id,credential_id), FOREIGN KEY(org_id,grant_id) REFERENCES rally_auth.grants);
CREATE TABLE rally_auth.sessions (
 org_id text NOT NULL, digest text NOT NULL, grant_id text NOT NULL, grant_version text NOT NULL,
 credential_id text NOT NULL, created bigint NOT NULL, last_seen bigint NOT NULL, expires bigint NOT NULL,
 PRIMARY KEY(org_id,digest), FOREIGN KEY(org_id,grant_id) REFERENCES rally_auth.grants,
 FOREIGN KEY(org_id,credential_id) REFERENCES rally_auth.credentials,
 CHECK(created>=0 AND last_seen>=created AND expires>created AND expires-created<=28800000)
);
CREATE TABLE rally_auth.budgets (org_id text NOT NULL REFERENCES rally_auth.organizations, key text NOT NULL, bucket_window bigint NOT NULL, used integer NOT NULL CHECK(used>0), PRIMARY KEY(org_id,key,bucket_window));
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['grants','bindings','pending','redemptions','credentials','sessions','budgets'] LOOP
  EXECUTE format('ALTER TABLE rally_auth.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE rally_auth.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY organization_boundary ON rally_auth.%I TO rally_backend USING (org_id = current_setting(''rally.organization_id'',true)) WITH CHECK (org_id = current_setting(''rally.organization_id'',true))',t);
  IF t='grants' THEN
   -- Approved identities/roles are administered outside the application role.
   -- The handler may only read them and withdraw existing consent.
   EXECUTE format('GRANT SELECT,UPDATE(consent) ON rally_auth.%I TO rally_backend',t);
  ELSE
   EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON rally_auth.%I TO rally_backend',t);
  END IF;
 END LOOP;
END $$;
GRANT SELECT ON rally_auth.organizations TO rally_backend;
REVOKE ALL ON ALL TABLES IN SCHEMA rally_auth FROM PUBLIC;
COMMIT;
