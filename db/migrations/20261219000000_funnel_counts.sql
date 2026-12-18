-- migrate:up
-- Anonymous sign-up steps (2026-12-18): one row per day, step, platform and app version with a count.
-- Deliberately no user, device, session or IP column: the numbers cannot be traced to a person.
CREATE TABLE funnel_counts (
  day         date        NOT NULL,
  step        varchar(40) NOT NULL,
  platform    varchar(10) NOT NULL CHECK (platform IN ('ios', 'android')),
  app_version varchar(20) NOT NULL,
  count       integer     NOT NULL DEFAULT 0,
  PRIMARY KEY (day, step, platform, app_version)
);

-- migrate:down
DROP TABLE funnel_counts;
