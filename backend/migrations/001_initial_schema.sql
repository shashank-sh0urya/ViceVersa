-- VICEVERSE Production Schema Migration 001
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Migration tracking table
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Core Users & Auth Credentials
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT,
  firebase_uid VARCHAR(128) UNIQUE,
  birth_date DATE NOT NULL,
  is_age_verified BOOLEAN NOT NULL DEFAULT FALSE,
  role VARCHAR(20) NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'moderator', 'admin')),
  privacy_allow_invites BOOLEAN NOT NULL DEFAULT TRUE,
  privacy_show_online BOOLEAN NOT NULL DEFAULT TRUE,
  quality_preset VARCHAR(10) NOT NULL DEFAULT 'medium' CHECK (quality_preset IN ('low', 'medium', 'high')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_adult_age CHECK (birth_date <= (CURRENT_DATE - INTERVAL '18 years'))
);

-- 2. Hashed Refresh Tokens for Rotation & Revocation
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  device_id VARCHAR(128) NOT NULL DEFAULT 'unknown',
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);

-- 3. Public Player Profiles (Zero PII)
CREATE TABLE IF NOT EXISTS player_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  username VARCHAR(24) NOT NULL UNIQUE,
  bio VARCHAR(160) NOT NULL DEFAULT '',
  avatar_config JSONB NOT NULL,
  equipped_vehicle_id VARCHAR(40) NOT NULL DEFAULT 'breeze_cabrio',
  equipped_vehicle_color CHAR(7) NOT NULL DEFAULT '#06b6d4',
  last_district_id VARCHAR(40) NOT NULL DEFAULT 'ocean_blvd',
  presence_status VARCHAR(12) NOT NULL DEFAULT 'offline' CHECK (presence_status IN ('online', 'idle', 'offline')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Virtual Economy: Wallets & Immutable Double-Entry Ledger
CREATE TABLE IF NOT EXISTS wallets (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  vice_coins BIGINT NOT NULL DEFAULT 0 CHECK (vice_coins >= 0 AND vice_coins <= 100000000),
  version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  delta BIGINT NOT NULL CHECK (delta <> 0),
  balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
  tx_type VARCHAR(32) NOT NULL CHECK (tx_type IN (
    'signup_bonus', 'item_purchase', 'gift_sent', 'gift_received',
    'iap_credit', 'event_reward', 'admin_adjustment'
  )),
  reference_id VARCHAR(128) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user_created ON wallet_ledger(user_id, created_at DESC);

-- 5. Server-Authoritative Catalog & Player Inventory
CREATE TABLE IF NOT EXISTS catalog_items (
  id VARCHAR(40) PRIMARY KEY,
  category VARCHAR(20) NOT NULL CHECK (category IN ('outfit', 'vehicle', 'emote', 'apartment', 'furniture', 'gift')),
  name VARCHAR(80) NOT NULL,
  price_vc BIGINT NOT NULL CHECK (price_vc >= 0),
  description TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS user_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id VARCHAR(40) NOT NULL REFERENCES catalog_items(id),
  customization JSONB NOT NULL DEFAULT '{}'::jsonb,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_user_inventory_user ON user_inventory(user_id);

-- 6. Player Apartment Ownership & Interior Furniture Layout
CREATE TABLE IF NOT EXISTS user_apartments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  apartment_item_id VARCHAR(40) NOT NULL REFERENCES catalog_items(id),
  interior_theme VARCHAR(40) NOT NULL DEFAULT 'coastal_modern',
  custom_name VARCHAR(48) NOT NULL DEFAULT 'Vice Bay Residence',
  allow_partner_access BOOLEAN NOT NULL DEFAULT TRUE,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, apartment_item_id)
);

CREATE TABLE IF NOT EXISTS apartment_furniture (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apartment_id UUID NOT NULL REFERENCES user_apartments(id) ON DELETE CASCADE,
  furniture_item_id VARCHAR(40) NOT NULL REFERENCES catalog_items(id),
  pos_x DOUBLE PRECISION NOT NULL,
  pos_y DOUBLE PRECISION NOT NULL,
  pos_z DOUBLE PRECISION NOT NULL,
  rot_y DOUBLE PRECISION NOT NULL DEFAULT 0,
  color_hex CHAR(7) NOT NULL DEFAULT '#ffffff',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_apartment_furniture_apt ON apartment_furniture(apartment_id);

-- 7. Consent-Gated Social & Date Requests
CREATE TABLE IF NOT EXISTS social_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(30) NOT NULL CHECK (kind IN (
    'friend', 'chat_unlock', 'cafe_date', 'beach_date', 'rooftop_date',
    'nightclub_date', 'city_ride', 'yacht_date', 'relationship_upgrade'
  )),
  status VARCHAR(15) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  venue_id VARCHAR(40) NOT NULL DEFAULT '',
  target_stage VARCHAR(30) NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_no_self_request CHECK (from_user_id <> to_user_id)
);
CREATE INDEX IF NOT EXISTS idx_social_req_to_status ON social_requests(to_user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_req_from_status ON social_requests(from_user_id, status, created_at DESC);

-- 8. Mutual Relationships & Shared Memories
CREATE TABLE IF NOT EXISTS relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage VARCHAR(20) NOT NULL DEFAULT 'friends' CHECK (stage IN ('friends', 'getting_closer', 'dating', 'virtual_couple')),
  affinity_points INT NOT NULL DEFAULT 0 CHECK (affinity_points >= 0 AND affinity_points <= 100000),
  couple_title VARCHAR(40) NOT NULL DEFAULT '',
  initiated_by_id UUID NOT NULL REFERENCES users(id),
  pending_stage_proposal VARCHAR(20) NOT NULL DEFAULT '',
  proposal_by_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rel_pair_order CHECK (user_a_id < user_b_id),
  UNIQUE (user_a_id, user_b_id)
);
CREATE INDEX IF NOT EXISTS idx_relationships_user_a ON relationships(user_a_id);
CREATE INDEX IF NOT EXISTS idx_relationships_user_b ON relationships(user_b_id);

CREATE TABLE IF NOT EXISTS relationship_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  relationship_id UUID NOT NULL REFERENCES relationships(id) ON DELETE CASCADE,
  description VARCHAR(240) NOT NULL,
  venue_id VARCHAR(40) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rel_memories_rel ON relationship_memories(relationship_id, created_at DESC);

-- 9. Private Conversations & Messages
CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_unlocked BOOLEAN NOT NULL DEFAULT TRUE,
  last_message_preview VARCHAR(120) NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_conv_pair_order CHECK (user_a_id < user_b_id),
  UNIQUE (user_a_id, user_b_id)
);
CREATE INDEX IF NOT EXISTS idx_conv_user_a_upd ON conversations(user_a_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conv_user_b_upd ON conversations(user_b_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('text', 'suggested', 'gift', 'date_moment')),
  moderation_status VARCHAR(16) NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'flagged', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages(conversation_id, created_at DESC);

-- 10. Safety: Blocks, Reports, Sanctions & Date Sessions
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT chk_no_self_block CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON user_blocks(blocked_id);

CREATE TABLE IF NOT EXISTS safety_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(30) NOT NULL CHECK (reason IN ('harassment', 'spam', 'inappropriate_chat', 'underage_concern', 'position_spoofing', 'other')),
  details TEXT NOT NULL CHECK (char_length(details) BETWEEN 1 AND 400),
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reports_status_created ON safety_reports(status, created_at ASC);

CREATE TABLE IF NOT EXISTS date_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  venue_id VARCHAR(40) NOT NULL,
  shard_id VARCHAR(64) NOT NULL,
  status VARCHAR(15) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS user_sanctions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sanction_type VARCHAR(16) NOT NULL CHECK (sanction_type IN ('mute', 'temp_ban', 'perm_ban')),
  reason TEXT NOT NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sanctions_user_exp ON user_sanctions(user_id, expires_at);
