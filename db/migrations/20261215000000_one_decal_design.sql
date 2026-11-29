-- migrate:up
-- One decal design for everyone (owner decision 2026-11-29): owners no longer choose a template or a
-- headline. Every code gets the design of the column defaults („Klassisch“, „Kontaktieren Sie mich“,
-- `DECAL_DESIGN` in packages/shared). Every renderer uses that design anyway; this keeps the stored
-- values in line with what is printed. Order snapshots stay as they were confirmed (history).
UPDATE qr_tokens
   SET design_template_id = 'classic',
       cta_header = 'Kontaktieren Sie mich'
 WHERE design_template_id <> 'classic'
    OR cta_header <> 'Kontaktieren Sie mich';

-- migrate:down
-- The owners' former choices are not kept; nothing to restore.
SELECT 1;
