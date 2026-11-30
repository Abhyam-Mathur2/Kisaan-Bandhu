-- ADDITIONAL FEATURES FOR KISAAN BANDHU

-- 1. Crop Disease Detection Table
CREATE TABLE IF NOT EXISTS disease_reports (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  field_id UUID REFERENCES fields(id),
  image_url TEXT, -- Path to uploaded plant image
  disease_name TEXT,
  confidence DECIMAL(4, 3),
  treatment_advice TEXT,
  status TEXT DEFAULT 'analyzed', -- 'pending', 'analyzed'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Weather Alerts Table (External triggers)
CREATE TABLE IF NOT EXISTS weather_alerts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  location_name TEXT NOT NULL,
  alert_type TEXT NOT NULL,
  description TEXT,
  severity TEXT NOT NULL,
  starts_at TIMESTAMP WITH TIME ZONE,
  ends_at TIMESTAMP WITH TIME ZONE,
  risk_score DOUBLE PRECISION,
  feature_drivers JSONB NOT NULL DEFAULT '[]'::jsonb,
  event_key TEXT UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE weather_alerts ADD COLUMN IF NOT EXISTS risk_score DOUBLE PRECISION;
ALTER TABLE weather_alerts ADD COLUMN IF NOT EXISTS feature_drivers JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE weather_alerts ADD COLUMN IF NOT EXISTS event_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS weather_alerts_event_key_key ON weather_alerts (event_key);
CREATE INDEX IF NOT EXISTS weather_alerts_location_created_at_idx
  ON weather_alerts (location_name, created_at DESC);

ALTER TABLE weather_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Weather alerts are readable by everyone" ON weather_alerts;
CREATE POLICY "Weather alerts are readable by everyone"
  ON weather_alerts FOR SELECT USING (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'weather_alerts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.weather_alerts;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS climate_risk_assessments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  location_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  risk_score DOUBLE PRECISION NOT NULL,
  risk_tier TEXT NOT NULL CHECK (risk_tier IN ('low', 'moderate', 'high')),
  weather_features JSONB NOT NULL,
  feature_drivers JSONB NOT NULL,
  mitigation_advice TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE climate_risk_assessments ENABLE ROW LEVEL SECURITY;

-- 3. Finance & Government Schemes Table
CREATE TABLE IF NOT EXISTS finance_schemes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  eligibility_criteria TEXT,
  application_link TEXT,
  category TEXT, -- 'Subsidy', 'Loan', 'Insurance'
  state TEXT, -- 'Central', 'Maharashtra', 'Punjab', etc.
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. User Subscriptions to Schemes
CREATE TABLE IF NOT EXISTS user_scheme_applications (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  scheme_id UUID REFERENCES finance_schemes(id),
  status TEXT DEFAULT 'interested', -- 'interested', 'applied', 'approved'
  applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
