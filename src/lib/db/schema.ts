export const SCHEMA_SQL = `
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.auth_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES public.auth_users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 24),
  team text NOT NULL CHECK (team IN ('White', 'Black')),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 180),
  avatar_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_lower_name_idx
  ON public.profiles (lower(trim(name)));

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS user_roles_single_admin_idx
  ON public.user_roles (role)
  WHERE role = 'admin';

CREATE TABLE IF NOT EXISTS public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  starts_at timestamptz NOT NULL,
  stadium text NOT NULL DEFAULT 'Kod Šabe' CHECK (stadium = 'Kod Šabe'),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled', 'completed')),
  white_goals integer CHECK (white_goals IS NULL OR white_goals >= 0),
  black_goals integer CHECK (black_goals IS NULL OR black_goals >= 0),
  voting_status text NOT NULL DEFAULT 'not_open' CHECK (voting_status IN ('not_open', 'open', 'closed')),
  mvp_player_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS matches_starts_at_idx
  ON public.matches (starts_at DESC);

CREATE TABLE IF NOT EXISTS public.checkins (
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('coming', 'cant_play')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.votes (
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  voter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, voter_id),
  CHECK (voter_id <> candidate_id)
);

CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION public.has_role(p_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = public.current_app_user_id()
      AND role = p_role
  );
$$;

CREATE OR REPLACE FUNCTION public.has_user_role(p_user_id uuid, p_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = p_user_id
      AND role = p_role
  );
$$;

CREATE OR REPLACE FUNCTION public.get_match_vote_tally(p_match_id uuid)
RETURNS TABLE (
  candidate_id uuid,
  candidate_name text,
  candidate_team text,
  candidate_avatar_path text,
  vote_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_voting_status text;
  v_match_status text;
  v_has_voted boolean;
  v_is_admin boolean;
BEGIN
  v_uid := public.current_app_user_id();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT m.voting_status, m.status
  INTO v_voting_status, v_match_status
  FROM public.matches m
  WHERE m.id = p_match_id;

  IF v_match_status IS NULL THEN
    RAISE EXCEPTION 'Match not found';
  END IF;

  IF v_match_status <> 'completed' OR v_voting_status = 'not_open' THEN
    RAISE EXCEPTION 'Voting is not open for this match';
  END IF;

  v_is_admin := public.has_role('admin');
  SELECT EXISTS (
    SELECT 1
    FROM public.votes v
    WHERE v.match_id = p_match_id
      AND v.voter_id = v_uid
  ) INTO v_has_voted;

  IF v_voting_status = 'open' AND NOT v_has_voted AND NOT v_is_admin THEN
    RAISE EXCEPTION 'You must submit your vote before viewing live counts';
  END IF;

  RETURN QUERY
  SELECT
    p.id AS candidate_id,
    p.name AS candidate_name,
    p.team AS candidate_team,
    p.avatar_path AS candidate_avatar_path,
    COUNT(v.voter_id)::bigint AS vote_count
  FROM public.checkins c
  JOIN public.profiles p ON p.id = c.player_id
  LEFT JOIN public.votes v
    ON v.match_id = c.match_id
   AND v.candidate_id = c.player_id
  WHERE c.match_id = p_match_id
    AND c.status = 'coming'
  GROUP BY p.id, p.name, p.team, p.avatar_path
  ORDER BY vote_count DESC, p.name ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_profile_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.team IS DISTINCT FROM OLD.team OR NEW.name IS DISTINCT FROM OLD.name THEN
    IF current_user <> 'postgres' AND NOT public.has_role('admin') THEN
      RAISE EXCEPTION 'Only the admin can change a player name or team';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_immutability ON public.profiles;
CREATE TRIGGER trg_profiles_immutability
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_profile_immutability();

CREATE OR REPLACE FUNCTION public.prevent_admin_self_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.id = public.current_app_user_id() AND public.has_user_role(OLD.id, 'admin') THEN
    RAISE EXCEPTION 'Admin cannot remove their own account';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_admin_self_delete ON public.profiles;
CREATE TRIGGER trg_prevent_admin_self_delete
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_admin_self_delete();

CREATE OR REPLACE FUNCTION public.cleanup_auth_user_on_profile_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.auth_users WHERE id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_cleanup_auth_user ON public.profiles;
CREATE TRIGGER trg_cleanup_auth_user
  AFTER DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_auth_user_on_profile_delete();

CREATE OR REPLACE FUNCTION public.validate_match_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.stadium := 'Kod Šabe';

  IF NEW.status = 'completed' THEN
    IF NEW.white_goals IS NULL OR NEW.black_goals IS NULL THEN
      RAISE EXCEPTION 'Completed matches require both white_goals and black_goals';
    END IF;
    IF NEW.white_goals < 0 OR NEW.black_goals < 0 THEN
      RAISE EXCEPTION 'Goals cannot be negative';
    END IF;
  ELSE
    IF NEW.white_goals IS NOT NULL OR NEW.black_goals IS NOT NULL THEN
      RAISE EXCEPTION 'Only completed matches can have scores';
    END IF;
    IF NEW.voting_status <> 'not_open' THEN
      RAISE EXCEPTION 'Only completed matches can have open or closed voting';
    END IF;
    IF NEW.mvp_player_id IS NOT NULL THEN
      RAISE EXCEPTION 'Only completed matches can have an MVP';
    END IF;
  END IF;

  IF NEW.mvp_player_id IS NOT NULL THEN
    IF NEW.voting_status <> 'closed' THEN
      RAISE EXCEPTION 'MVP can only be assigned when voting is closed';
    END IF;
    IF NOT EXISTS (
      SELECT 1
      FROM public.checkins c
      WHERE c.match_id = NEW.id
        AND c.player_id = NEW.mvp_player_id
        AND c.status = 'coming'
    ) THEN
      RAISE EXCEPTION 'MVP must be a player who checked in as coming for this match';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_match_row ON public.matches;
CREATE TRIGGER trg_validate_match_row
  BEFORE INSERT OR UPDATE ON public.matches
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_match_row();

CREATE OR REPLACE FUNCTION public.validate_vote_row()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_voting_status text;
BEGIN
  SELECT m.status, m.voting_status
  INTO v_status, v_voting_status
  FROM public.matches m
  WHERE m.id = NEW.match_id;

  IF v_status IS NULL OR v_status <> 'completed' OR v_voting_status <> 'open' THEN
    RAISE EXCEPTION 'Voting is not currently open for this match';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.checkins c
    WHERE c.match_id = NEW.match_id
      AND c.player_id = NEW.candidate_id
      AND c.status = 'coming'
  ) THEN
    RAISE EXCEPTION 'Candidate must have checked in as coming for this match';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_vote_row ON public.votes;
CREATE TRIGGER trg_validate_vote_row
  BEFORE INSERT ON public.votes
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_vote_row();

CREATE OR REPLACE VIEW public.match_stats
WITH (security_invoker = true) AS
SELECT
  COUNT(*)::int AS games_played,
  COUNT(*) FILTER (WHERE white_goals > black_goals)::int AS white_wins,
  COUNT(*) FILTER (WHERE black_goals > white_goals)::int AS black_wins,
  COUNT(*) FILTER (WHERE white_goals = black_goals)::int AS draws,
  COALESCE(SUM(white_goals), 0)::int AS white_goals,
  COALESCE(SUM(black_goals), 0)::int AS black_goals,
  COALESCE(SUM(white_goals + black_goals), 0)::int AS total_goals
FROM public.matches
WHERE status = 'completed';

CREATE OR REPLACE VIEW public.player_stats
WITH (security_invoker = true) AS
SELECT
  p.id AS player_id,
  (
    SELECT COUNT(*)::int
    FROM public.checkins c
    JOIN public.matches m ON m.id = c.match_id
    WHERE c.player_id = p.id
      AND c.status = 'coming'
      AND m.status = 'completed'
  ) AS games_played,
  (
    SELECT COUNT(*)::int
    FROM public.matches m
    WHERE m.mvp_player_id = p.id
      AND m.status = 'completed'
  ) AS mvp_count
FROM public.profiles p;

GRANT USAGE ON SCHEMA public TO app_user;
REVOKE ALL ON public.auth_users FROM PUBLIC, app_user;
GRANT SELECT, UPDATE, DELETE ON public.profiles TO app_user;
GRANT SELECT ON public.user_roles TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.matches TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.checkins TO app_user;
GRANT SELECT, INSERT ON public.votes TO app_user;
GRANT SELECT ON public.match_stats TO app_user;
GRANT SELECT ON public.player_stats TO app_user;
GRANT EXECUTE ON FUNCTION public.current_app_user_id() TO app_user;
GRANT EXECUTE ON FUNCTION public.has_role(text) TO app_user;
GRANT EXECUTE ON FUNCTION public.has_user_role(uuid, text) TO app_user;
GRANT EXECUTE ON FUNCTION public.get_match_vote_tally(uuid) TO app_user;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_select_auth ON public.profiles;
CREATE POLICY profiles_select_auth ON public.profiles
  FOR SELECT TO app_user
  USING (public.current_app_user_id() IS NOT NULL);

DROP POLICY IF EXISTS profiles_update_self_or_admin ON public.profiles;
CREATE POLICY profiles_update_self_or_admin ON public.profiles
  FOR UPDATE TO app_user
  USING (id = public.current_app_user_id() OR public.has_role('admin'))
  WITH CHECK (id = public.current_app_user_id() OR public.has_role('admin'));

DROP POLICY IF EXISTS profiles_delete_admin_not_self ON public.profiles;
CREATE POLICY profiles_delete_admin_not_self ON public.profiles
  FOR DELETE TO app_user
  USING (public.has_role('admin') AND id <> public.current_app_user_id());

DROP POLICY IF EXISTS user_roles_select_self_or_admin ON public.user_roles;
CREATE POLICY user_roles_select_self_or_admin ON public.user_roles
  FOR SELECT TO app_user
  USING (user_id = public.current_app_user_id() OR public.has_role('admin'));

DROP POLICY IF EXISTS matches_select_auth ON public.matches;
CREATE POLICY matches_select_auth ON public.matches
  FOR SELECT TO app_user
  USING (public.current_app_user_id() IS NOT NULL);

DROP POLICY IF EXISTS matches_insert_admin ON public.matches;
CREATE POLICY matches_insert_admin ON public.matches
  FOR INSERT TO app_user
  WITH CHECK (public.has_role('admin'));

DROP POLICY IF EXISTS matches_update_admin ON public.matches;
CREATE POLICY matches_update_admin ON public.matches
  FOR UPDATE TO app_user
  USING (public.has_role('admin'))
  WITH CHECK (public.has_role('admin'));

DROP POLICY IF EXISTS matches_delete_admin ON public.matches;
CREATE POLICY matches_delete_admin ON public.matches
  FOR DELETE TO app_user
  USING (public.has_role('admin'));

DROP POLICY IF EXISTS checkins_select_auth ON public.checkins;
CREATE POLICY checkins_select_auth ON public.checkins
  FOR SELECT TO app_user
  USING (public.current_app_user_id() IS NOT NULL);

DROP POLICY IF EXISTS checkins_insert_own_before_kickoff ON public.checkins;
CREATE POLICY checkins_insert_own_before_kickoff ON public.checkins
  FOR INSERT TO app_user
  WITH CHECK (
    player_id = public.current_app_user_id()
    AND EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id = match_id
        AND m.status = 'scheduled'
        AND now() < m.starts_at
    )
  );

DROP POLICY IF EXISTS checkins_update_own_before_kickoff ON public.checkins;
CREATE POLICY checkins_update_own_before_kickoff ON public.checkins
  FOR UPDATE TO app_user
  USING (
    player_id = public.current_app_user_id()
    AND EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id = match_id
        AND m.status = 'scheduled'
        AND now() < m.starts_at
    )
  )
  WITH CHECK (
    player_id = public.current_app_user_id()
    AND EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id = match_id
        AND m.status = 'scheduled'
        AND now() < m.starts_at
    )
  );

DROP POLICY IF EXISTS checkins_delete_admin ON public.checkins;
CREATE POLICY checkins_delete_admin ON public.checkins
  FOR DELETE TO app_user
  USING (public.has_role('admin'));

DROP POLICY IF EXISTS votes_select_own ON public.votes;
CREATE POLICY votes_select_own ON public.votes
  FOR SELECT TO app_user
  USING (voter_id = public.current_app_user_id());

DROP POLICY IF EXISTS votes_insert_own ON public.votes;
CREATE POLICY votes_insert_own ON public.votes
  FOR INSERT TO app_user
  WITH CHECK (
    voter_id = public.current_app_user_id()
    AND voter_id <> candidate_id
  );
`;
