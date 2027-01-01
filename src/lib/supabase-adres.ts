// Adres en publieke sleutel van de server, los van de client. Een formulier dat alleen
// een bericht stuurt, hoeft zo niet de hele Supabase-bibliotheek te laden.
//
// De anon-sleutel is bewust publiek: alle beveiliging zit in Row-Level Security
// op de database. De service-role-sleutel hoort hier NOOIT.
export const SUPABASE_URL = 'https://api.rittenregistratie.app';
export const SUPABASE_ANON = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc4MTM1MTI4MCwiZXhwIjo0OTM3MDI0ODgwLCJyb2xlIjoiYW5vbiJ9.gRMEKh7zlSnybT2gUINvFC6Y0pQturuF5_Njwk9nkp4';
